// T-0136 (sözleşme T-0134): "Satışı iptal et" — web ile aynı onay penceresi. Plan (GET /pos/receipts/{id}/cancel-plan, yazmaz):
// bağlı fatura (taslaksa silinir; kesilmişse e-belge + faturaya bağlı tahsilatlar + fatura iptali), fişin tahsilatı (kasa/banka ya da
// açık hesap), stok iadesi. Onay → POST cancel-sale {confirm:true}. Faturasız fiş onay istemez (eski silme ile aynı). Sunucu idempotent:
// yarım kalan iptal aynı istekle kaldığı yerden sürer; sağlayıcıda bulunamayan e-belge yalnız "sağlayıcıda silinmiş" onayıyla.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { cancelReceiptSale, getReceiptCancelPlan } from "../../src/api-finans";
import { REMOTE_MISSING_TEXT, chainErrorKind, saleCancelBody, saleCancelDoneText, salePlanView } from "../../src/cancel-chain";
import { lifecycleErrorText } from "../../src/document-lifecycle";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatMoney } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon } from "../../src/components/Icons";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../src/ui/ListRow";

export default function CancelSaleScreen() {
  const id = String(useLocalSearchParams<{ id: string }>().id || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [plan, setPlan] = useState<any>(null);
  const [loadError, setLoadError] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [returnFor, setReturnFor] = useState("");

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      setPlan(await getReceiptCancelPlan(token, id));
      setLoadError("");
    } catch (e: any) {
      setLoadError(lifecycleErrorText(e, "İptal planı alınamadı."));
    }
  }, [token, id]);
  useEffect(() => {
    load();
  }, [load]);

  const send = async (ack: boolean): Promise<void> => {
    if (!token) return;
    try {
      const r = await cancelReceiptSale(token, id, saleCancelBody(reason, ack, plan));
      if (r?.deleted) {
        toast(saleCancelDoneText(r), "success");
        router.back();
        return;
      }
      setNotice(saleCancelDoneText(r));
    } catch (e: any) {
      if (Number(e?.status) === 0) {
        const again = await confirm({ title: "Sonuç alınamadı", message: "İptal kaydedilmiş olabilir. Aynı işlemi yeniden gönderebilirsiniz; ikinci kez işlenmez.", confirmLabel: "Yeniden gönder" });
        if (again) return send(ack);
        setError("Sonuç alınamadı. Satış fişini kontrol edin.");
        return;
      }
      const k = chainErrorKind(e);
      if (k.kind === "plan_changed") {
        setPlan(k.plan);
        setError(e?.code === "PLAN_CHANGED" ? "Satışın bağlı kayıtları siz onaylarken değişti. Güncel planı kontrol edip yeniden onaylayın." : lifecycleErrorText(e, "Planı kontrol edip yeniden onaylayın."));
        return;
      }
      if (k.kind === "remote_missing") {
        const ok = await confirm({ title: "Fatura Paraşüt'te bulunamadı", message: REMOTE_MISSING_TEXT, confirmLabel: "Paraşüt'te silinmiş, devam et", destructive: true });
        if (ok) return send(true);
      }
      setReturnFor(k.kind === "suggest_return" ? String(plan?.invoice_plan?.invoice?.id || "") : "");
      setError(lifecycleErrorText(e, "Satış iptal edilemedi."));
    }
  };

  const submit = async () => {
    if (!token || busy || !plan) return;
    const v = salePlanView(plan);
    const ok = await confirm({
      title: "Satış iptal edilsin mi?",
      message: [v.number, v.confirmText || "Fişin tahsilatı geri alınır, ürünler stoğa döner."].join("\n\n"),
      confirmLabel: "Satışı iptal et",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    setNotice("");
    setReturnFor("");
    try {
      await send(false);
    } finally {
      setBusy(false);
    }
  };

  if (!plan)
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Satışı iptal et" />
        {loadError ? <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="İptal planı açılamadı" description={loadError} actionLabel="Tekrar dene" onAction={load} /> : <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />}
      </View>
    );
  const v = salePlanView(plan);
  const money = (n: number, c: string) => <Text style={[type.callout, tabular, { color: colors.textPrimary }]}>{formatMoney(n, c)}</Text>;
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="sale-cancel-screen">
      <StackHeader title="Satışı iptal et" subtitle={v.number} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {v.blocked ? (
            <View testID="sale-cancel-blocked" style={[styles.note, { backgroundColor: colors.errorBg }]} accessibilityRole="alert">
              <Text style={[type.footnote, { color: colors.error }]}>{v.blocked}</Text>
            </View>
          ) : null}
          {v.invoice ? (
            <>
              <SectionTitle title={`Bağlı fatura · ${v.invoice.number}`} />
              <LineGroup>
                {v.invoice.steps.map((s, i) => (
                  <ListRow key={s} divider={i > 0} title={s} />
                ))}
                {v.invoice.payments.map((p, i) => (
                  <ListRow key={p.id || `p${i}`} divider title={`Faturanın tahsilatı · ${p.actionLabel}`} subtitle={p.where || undefined} meta={p.text || undefined} trailing={money(p.amount, p.currency)} />
                ))}
              </LineGroup>
            </>
          ) : null}
          {v.payments.length ? (
            <>
              <SectionTitle title="Fişin tahsilatı" />
              <LineGroup>
                {v.payments.map((p, i) => (
                  <ListRow key={i} divider={i > 0} title={p.label} subtitle={p.where || undefined} meta={p.text || undefined} trailing={money(p.amount, p.currency)} />
                ))}
              </LineGroup>
            </>
          ) : null}
          {v.stock.length ? (
            <>
              <SectionTitle title="Stoğa dönecek ürünler" />
              <LineGroup>
                {v.stock.map((s, i) => (
                  <ListRow key={i} divider={i > 0} title={s} />
                ))}
              </LineGroup>
            </>
          ) : null}
          {v.invoice ? (
            <FormField
              testID="sale-cancel-reason"
              label="İptal gerekçesi (isteğe bağlı)"
              value={reason}
              onChangeText={(t) => {
                setReason(t);
                if (error) setError("");
              }}
              placeholder="Örn. Müşteri vazgeçti"
              multiline
              maxLength={500}
              hint="Faturanın geçmişinde görünür."
            />
          ) : null}
          {notice ? (
            <View testID="sale-cancel-notice" style={[styles.note, { backgroundColor: colors.warningBg }]} accessibilityRole="alert">
              <Text style={[type.footnote, { color: colors.textPrimary }]}>{notice}</Text>
            </View>
          ) : null}
          {error ? (
            <Text testID="sale-cancel-error" accessibilityRole="alert" style={[type.footnote, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          {returnFor ? (
            <Button testID="sale-cancel-return" variant="secondary" label="İade faturası oluştur" onPress={() => router.replace({ pathname: "/local-invoices/returns", params: { id: returnFor, title: v.invoice?.number || "" } })} />
          ) : null}
          {!v.blocked ? <Button testID="sale-cancel-confirm" variant="destructive" label={busy ? "İptal ediliyor…" : "Satışı iptal et"} busy={busy} disabled={busy} onPress={submit} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md },
  note: { padding: spacing.sm, borderRadius: radius.md },
});
