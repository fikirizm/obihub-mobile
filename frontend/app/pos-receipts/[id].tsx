// Faz A (M2a): Satış fişi detayı — GET /pos/receipts/{id} (404 "Satış fişi bulunamadı."). Web: pages/POSReceiptsPage.jsx.
// T-0130: fatura durumu (otomatik fatura: bekliyor/kesildi/hata) + "Faturalandır ve e-postayla gönder" / "Yeniden dene" (POST /pos/checkout/sales/{id}/invoice).
// T-0136: "Satışı iptal et" (⋯ menüsü) → app/pos-receipts/cancel.tsx (iptal zinciri: bağlı fatura/e-belge, tahsilat, stok); fişin tahsilatı listelenir.
// M3a/M3b (eski): fiş silme (DELETE, açık onay, pending → yeniden denenebilir) ve faturaya dönüştürme (POST …/invoice → taslak fatura).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canSell } from "../../src/auth/permissions";
import { receiptActions, receiptErrorText } from "../../src/pos-invoice";
import { getReceiptCancelPlan } from "../../src/api-finans";
import { salePlanView } from "../../src/cancel-chain";
import { request } from "../../src/api";
import { invoiceCheckoutSale } from "../../src/api-pos-checkout";
import { invoiceState } from "../../src/pos-checkout";
import { readError, receiptDetail, receiptPath } from "../../src/pos-receipts";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatMoney, formatTry } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon } from "../../src/components/Icons";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../src/ui/ListRow";

const dateTime = (v: string) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("tr-TR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const qty = (n: number) => String(n).replace(".", ",");

export default function PosReceiptScreen() {
  const id = String(useLocalSearchParams<{ id: string }>().id || "");
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast, choose } = useFeedback();
  const [raw, setRaw] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "convert" | "invoice">("");
  const [pays, setPays] = useState<ReturnType<typeof salePlanView>["payments"]>([]);
  const op = useRef(false);

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      setRaw(await request<any>(receiptPath(id), { method: "GET" }, token));
      setError("");
    } catch (e: any) {
      setError(readError(e));
    }
  }, [token, id]);
  // İptal ekranından dönünce fiş yenilenir (iptal edildiyse "Silindi" görünür).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  // Fişin tahsilatı (kasa/banka ya da açık hesap): plan ucu yazmaz; okunamazsa bölüm gizli kalır.
  useEffect(() => {
    if (!token || !id || !raw || raw.deleted) return;
    let on = true;
    getReceiptCancelPlan(token, id)
      .then((p) => on && setPays(salePlanView(p).payments))
      .catch(() => on && setPays([]));
    return () => {
      on = false;
    };
  }, [token, id, raw?.deleted, raw?.invoice_id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fatura kesilirken (arka plan) durum birkaç saniyede bir yenilenir.
  const pendingInvoice = invoiceState(raw).state === "pending";
  useEffect(() => {
    if (!pendingInvoice) return;
    const t = setTimeout(load, 4000);
    return () => clearTimeout(t);
  }, [pendingInvoice, raw, load]);

  // Faturalandır + resmileştir + e-posta; biten adım tekrarlanmaz (sunucu idempotent). Sonuç fişte görünür.
  const invoice = async () => {
    if (!token || op.current) return;
    op.current = true;
    setBusy("invoice");
    try {
      const r = await invoiceCheckoutSale(token, id);
      const st = invoiceState({ ...raw, auto_invoice: r?.auto_invoice });
      toast(st.state === "failed" ? st.message : st.state === "done" ? st.message : "Fatura kesiliyor.", st.state === "failed" ? "error" : "success");
      load();
    } catch (e: any) {
      toast(receiptErrorText(e, "convert"), "error");
    } finally {
      op.current = false;
      setBusy("");
    }
  };

  // Faturaya dönüştür: taslak fatura açılır (tekrarında aynı fatura döner). Bağlıysa yalnız açılır.
  const convert = async () => {
    if (!token || op.current) return;
    if (raw?.invoice_id && raw?.status === "completed") {
      router.push({ pathname: "/local-invoices/[id]", params: { id: String(raw.invoice_id) } });
      return;
    }
    op.current = true;
    setBusy("convert");
    try {
      const r = await request<any>(`${receiptPath(id)}/invoice`, { method: "POST", body: "{}" }, token);
      if (r?.invoice_id) router.push({ pathname: "/local-invoices/[id]", params: { id: String(r.invoice_id) } });
      load();
    } catch (e: any) {
      toast(receiptErrorText(e, "convert"), "error");
    } finally {
      op.current = false;
      setBusy("");
    }
  };

  // T-0070: iptal birincil işlem değil; başlıktaki ⋯ menüsünde (web ile aynı). Onay penceresi iptal ekranında.
  const openMenu = async () => {
    const pick = await choose({ title: "Satış fişi", options: [{ value: "cancel", label: "Satışı iptal et" }] });
    if (pick === "cancel") router.push({ pathname: "/pos-receipts/cancel", params: { id } } as any);
  };

  if (error || !raw)
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Satış fişi" />
        {error ? <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Satış fişi açılamadı" description={error} actionLabel="Tekrar dene" onAction={load} /> : <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />}
      </View>
    );
  const d = receiptDetail(raw);
  const acts = receiptActions(raw);
  const inv = invoiceState(raw);
  const value = (t: string, c = colors.textPrimary) => <Text style={[type.callout, tabular, { color: c }]}>{t}</Text>;
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="pos-receipt-detail">
      <StackHeader
        title={d.number}
        subtitle="Satış fişi"
        right={
          canSell(user) && acts.remove ? (
            <Pressable testID="pos-receipt-menu" onPress={openMenu} disabled={!!busy} hitSlop={10} accessibilityRole="button" accessibilityLabel="Diğer işlemler" style={{ paddingHorizontal: spacing.sm }}>
              <Text style={[type.headline, { color: colors.textPrimary }]}>⋯</Text>
            </Pressable>
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }}>
        <View style={[styles.block, styles.badges]}>
          <StatusBadge label={d.status} kind={d.status === "Tamamlandı" ? "success" : d.status === "İşlem tamamlanıyor" ? "info" : "warning"} size="sm" />
          {d.badges.map((b) => (
            <StatusBadge key={b.label} label={b.label} kind={b.tone === "neutral" ? "info" : b.tone} size="sm" />
          ))}
        </View>
        <SectionTitle title="Bilgiler" />
        <LineGroup style={styles.block}>
          <ListRow title="Müşteri" trailing={value(d.customer)} />
          <ListRow divider title="Satış tarihi" trailing={value(dateTime(d.createdAt))} />
          <ListRow divider title="Ödeme yöntemi" trailing={value(d.method)} />
          {d.invoiceId ? (
            <ListRow
              divider
              title="Fatura"
              trailing={value(raw.invoice_number || "Aç", colors.primary)}
              chevron
              onPress={() => router.push({ pathname: "/local-invoices/[id]", params: { id: d.invoiceId! } })}
            />
          ) : null}
        </LineGroup>
        <SectionTitle title="Kalemler" action={<Text style={[type.caption, { color: colors.textTertiary }]}>{`${d.lines.length} kalem`}</Text>} />
        <LineGroup style={styles.block}>
          {d.lines.map((l, i) => (
            <ListRow
              key={i}
              divider={i > 0}
              title={l.name}
              subtitle={[`${qty(l.quantity)} × ${formatTry(l.unitPrice)}`, l.discountPercent ? `İndirim %${qty(l.discountPercent)}` : null, `KDV %${qty(l.vatRate)}`, l.sku || null].filter(Boolean).join(" · ")}
              trailing={<Text style={[type.bodyStrong, tabular, { color: colors.textPrimary }]}>{formatTry(l.total)}</Text>}
            />
          ))}
        </LineGroup>
        <SectionTitle title="Tutar" />
        <LineGroup style={styles.block}>
          <ListRow title="Ara toplam" trailing={value(formatTry(d.subtotal))} />
          {d.discount ? <ListRow divider title="Genel indirim" trailing={value(`−${formatTry(d.discount)}`)} /> : null}
          <ListRow divider title="KDV (dahil)" trailing={value(formatTry(d.vat))} />
          <ListRow divider title="Toplam" trailing={<Text style={[type.bodyStrong, tabular, { color: colors.textPrimary }]} testID="pos-receipt-total">{formatTry(d.total)}</Text>} />
        </LineGroup>
        {inv.state !== "none" ? (
          <View testID="pos-receipt-invoice-state" style={[styles.block, styles.notice, { backgroundColor: inv.tone === "error" ? colors.errorBg : inv.tone === "success" ? colors.successBg : colors.infoBg, gap: 4 }]} accessibilityRole={inv.tone === "error" ? "alert" : undefined}>
            <View style={styles.badges}>
              <StatusBadge label={inv.label} kind={inv.tone} size="sm" />
              {inv.state === "pending" ? <ActivityIndicator size="small" color={colors.info} /> : null}
            </View>
            <Text style={[type.footnote, { color: inv.tone === "error" ? colors.error : colors.textPrimary }]}>{inv.message}</Text>
          </View>
        ) : null}
        {d.notes ? <Text style={[type.footnote, styles.block, { color: colors.textSecondary }]}>{d.notes}</Text> : null}
        {pays.length ? (
          <>
            <SectionTitle title="Tahsilat" />
            <LineGroup style={styles.block}>
              {pays.map((p, i) => (
                <ListRow key={i} divider={i > 0} title={p.label} subtitle={p.where || undefined} trailing={value(formatMoney(p.amount, p.currency))} />
              ))}
            </LineGroup>
            <Text style={[type.caption, styles.block, { color: colors.textTertiary }]}>Fişin tahsilatı satış iptaliyle birlikte geri alınır.</Text>
          </>
        ) : null}
        {canSell(user) ? (
          <View style={[styles.block, { gap: spacing.xs, marginTop: spacing.md }]}>
            {inv.action && !raw.cancel_requested_at ? <Button testID="pos-receipt-invoice" label={inv.action} busy={busy === "invoice"} disabled={!!busy} onPress={invoice} /> : null}
            {acts.convert ? <Button testID="pos-receipt-convert" variant={inv.action ? "secondary" : undefined} label={acts.convert} busy={busy === "convert"} disabled={!!busy} onPress={convert} /> : null}
            {acts.removeNote ? <Text style={[type.caption, { color: colors.textTertiary }]}>{acts.removeNote}</Text> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg }, badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, notice: { padding: spacing.md, borderRadius: 12 } });
