// Transfer fişi detayı — GET /stock/transfers/{id}. PDF / yazdır (GET /{id}/pdf), iptal (POST /{id}/cancel {reason}; yalnız
// uygulandı/tamamlanamadı; uygulanmış satırlar ters kayıtla çıkış deposuna döner), Paraşüt'e yeniden gönder (POST /{id}/parasut-sync).
// Uygulanıyor / iptal ediliyor durumunda kısa aralıkla yenilenir. Web: pages/stock/TransferDetailPage.jsx. Kurallar: src/stock-transfer.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { API_BASE_URL, newIdempotencyKey, request } from "../../src/api";
import { bytesToBase64 } from "../../src/inbox-ui";
import { printOrShare } from "../../src/pdf";
import { canCancel, cancelPath, detailPath, errorText, isPending, lineNegative, lineState, parasutView, pdfPath, retryPath, statusView } from "../../src/stock-transfer";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon } from "../../src/components/Icons";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Note } from "../../src/components/sms/SmsParts";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../src/ui/ListRow";

const POLL_MS = 3000;

export default function StockTransferDetailScreen() {
  const id = String(useLocalSearchParams<{ id: string }>().id || "");
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const mayWrite = canManage(user, "inventory");
  const [t, setT] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const cancelKey = useRef(newIdempotencyKey("trfc"));

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      setT(await request<any>(detailPath(id), { method: "GET" }, token));
      setError("");
    } catch (e: any) {
      setError(Number(e?.status) === 404 ? "Transfer fişi bulunamadı." : errorText(e));
    }
  }, [token, id]);
  useEffect(() => {
    load();
  }, [load]);
  const pending = isPending(t);
  useEffect(() => {
    if (!pending) return;
    const h = setTimeout(load, POLL_MS);
    return () => clearTimeout(h);
  }, [pending, t, load]);

  const pdf = async () => {
    if (!token || busy) return;
    setBusy("pdf");
    try {
      const res = await fetch(`${API_BASE_URL}${pdfPath(id)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw { status: res.status };
      const b64 = bytesToBase64(new Uint8Array(await res.arrayBuffer()));
      if (Platform.OS === "web") toast("PDF hazır (web önizlemesinde açılmaz).", "info");
      else {
        const file = `${FileSystem.cacheDirectory}${String(t?.number || "transfer").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
        await FileSystem.writeAsStringAsync(file, b64, { encoding: FileSystem.EncodingType.Base64 });
        await printOrShare(file);
      }
    } catch {
      toast("Transfer fişi oluşturulamadı. Biraz sonra yeniden deneyin.", "error");
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    if (!token || busy) return;
    const text = reason.trim();
    if (text.length < 3) return setReasonError("İptal gerekçesi zorunlu (en az 3 karakter).");
    const ok = await confirm({
      title: "Transfer iptal edilsin mi?",
      message: "Uygulanmış satırlar ters kayıtla çıkış deposuna geri alınır. Bu işlem geri alınamaz.",
      confirmLabel: "İptal et",
      destructive: true,
    });
    if (!ok) return;
    setBusy("cancel");
    try {
      setT(await request<any>(cancelPath(id), { method: "POST", body: JSON.stringify({ reason: text }), headers: { "Idempotency-Key": cancelKey.current } }, token));
      cancelKey.current = newIdempotencyKey("trfc");
      setCancelOpen(false);
      setReason("");
      toast("Transfer iptal edildi.", "success");
    } catch (e: any) {
      toast(errorText(e), "error");
      if (Number(e?.status) < 500 && Number(e?.status) > 0) cancelKey.current = newIdempotencyKey("trfc");
      load();
    } finally {
      setBusy("");
    }
  };

  const retry = async () => {
    if (!token || busy) return;
    setBusy("retry");
    try {
      const fresh = await request<any>(retryPath(id), { method: "POST", body: "{}" }, token);
      setT(fresh);
      const ps = parasutView(fresh);
      toast(ps?.kind === "success" ? "Paraşüt'e iletildi." : ps?.text || "Paraşüt'e gönderim yeniden denendi.", ps?.kind === "success" ? "success" : "info");
    } catch (e: any) {
      toast(errorText(e), "error");
    } finally {
      setBusy("");
    }
  };

  if (error || !t)
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Transfer" />
        {error ? (
          <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Transfer açılamadı" description={error} actionLabel="Tekrar dene" onAction={load} />
        ) : (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
        )}
      </View>
    );

  const s = statusView(t.status);
  const ps = parasutView(t);
  const lines: any[] = Array.isArray(t.lines) ? t.lines : [];
  const failedLine = t.error?.line_index !== undefined && t.error?.line_index !== null ? ` (${Number(t.error.line_index) + 1}. satır)` : "";
  const value = (v: string) => <Text style={[type.callout, { color: colors.textPrimary, flexShrink: 1, textAlign: "right" }]}>{v}</Text>;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="transfer-detail">
      <StackHeader title={t.number || "Transfer"} subtitle={`${t.name || "Depo transferi"} · ${formatDate(t.date)}`} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }} keyboardShouldPersistTaps="handled">
        <View style={[styles.block, styles.badges]}>
          <StatusBadge label={s.label} kind={s.kind} size="sm" />
          {ps ? <StatusBadge label={ps.label} kind={ps.kind} size="sm" /> : null}
        </View>
        <View style={[styles.block, { gap: spacing.xs }]}>
          {pending ? <Note tone="info" testID="trf-pending">Transfer tamamlanıyor; birkaç saniye içinde güncellenir.</Note> : null}
          {t.status === "failed" ? (
            <Note tone="error" testID="trf-failed">
              {`Transfer tamamlanamadı${failedLine}. Stok yarım taşınmış olabilir. İptal ederseniz yalnız uygulanmış satırlar çıkış deposuna geri alınır.`}
            </Note>
          ) : null}
          {ps?.text ? (
            <Note tone={ps.kind === "error" ? "error" : "info"} testID="trf-parasut">
              {[ps.text, ...ps.rejected.map((r) => `• ${r}`)].join("\n")}
            </Note>
          ) : null}
        </View>

        <SectionTitle title="Bilgiler" />
        <LineGroup style={styles.block}>
          <ListRow title="Çıkış deposu" trailing={value(t.from_warehouse_name || "—")} />
          <ListRow divider title="Giriş deposu" trailing={value(t.to_warehouse_name || "—")} />
          <ListRow divider title="Tarih" trailing={value(formatDate(t.date))} />
          {t.note ? <ListRow divider title="Not" subtitle={t.note} /> : null}
          {t.status === "cancelled" ? (
            <ListRow divider title={`İptal edildi${t.cancelled_at ? ` · ${formatDate(t.cancelled_at)}` : ""}`} subtitle={`Gerekçe: ${t.cancel_reason || "—"}`} />
          ) : null}
        </LineGroup>

        <SectionTitle title="Ürünler" action={<Text style={[type.caption, { color: colors.textTertiary }]}>{`${lines.length} ürün`}</Text>} />
        <LineGroup style={styles.block}>
          {lines.map((l, i) => (
            <ListRow
              key={l.line_index ?? i}
              divider={i > 0}
              title={l.product_name || l.product_id}
              subtitle={[l.sku, lineState(l), lineNegative(l) ? "Çıkış deposunda stok eksiye düştü" : ""].filter(Boolean).join(" · ")}
              trailing={<Text style={[type.bodyStrong, tabular, { color: colors.textPrimary }]}>{`${l.quantity} adet`}</Text>}
            />
          ))}
        </LineGroup>

        <View style={[styles.block, { gap: spacing.xs, marginTop: spacing.md }]}>
          <Button testID="trf-pdf" variant="secondary" label="Fiş PDF / Yazdır" busy={busy === "pdf"} onPress={pdf} />
          {mayWrite && ps?.retryable ? <Button testID="trf-parasut-retry" variant="secondary" label="Paraşüt'e yeniden gönder" busy={busy === "retry"} onPress={retry} /> : null}
          {mayWrite && canCancel(t) && !cancelOpen ? <Button testID="trf-cancel-open" variant="ghost" label="Transferi iptal et" onPress={() => setCancelOpen(true)} /> : null}
          {mayWrite && canCancel(t) && cancelOpen ? (
            <LineGroup style={{ marginHorizontal: 0 }}>
              <View style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
                <FormField
                  testID="trf-cancel-reason"
                  label="İptal gerekçesi"
                  value={reason}
                  maxLength={300}
                  multiline
                  error={reasonError || undefined}
                  onChangeText={(v) => (setReason(v), setReasonError(""))}
                />
                <ButtonGroup style={{ flexDirection: "row", gap: spacing.sm }}>
                  <Button variant="secondary" label="Vazgeç" onPress={() => (setCancelOpen(false), setReasonError(""))} />
                  <Button testID="trf-cancel" label="İptal et" busy={busy === "cancel"} onPress={cancel} />
                </ButtonGroup>
              </View>
            </LineGroup>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg }, badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs } });
