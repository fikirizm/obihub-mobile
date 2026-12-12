// T-0136 (sözleşme T-0134): "Faturayı iptal et" zinciri — web ile aynı. Önce plan (GET cancel-plan, yazmaz): e-belge iptali,
// bağlı tahsilatlar (iptal / eşleşme kalkar), ters kaydı yazılacak kasa/banka hesapları. Onayla tek akış (POST cancel-chain):
// e-belge → tahsilatlar → fatura. Tahsilat kümesi sabitlenir (değişirse 409 PLAN_CHANGED → plan yenilenir); sağlayıcıda bulunamayan
// e-belge yalnız "sağlayıcıda silinmiş" onayıyla yerelde damgalanır; e-Fatura iptal edilemez → iade faturası önerilir.
// Sunucu idempotent: yarım kalan ya da sonucu bilinmeyen istek aynı gövdeyle yeniden gönderilir.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { cancelInvoiceChain, getInvoiceCancelPlan } from "../../src/api-finans";
import { REMOTE_MISSING_TEXT, chainBody, chainDoneText, chainErrorKind, invoicePlanView } from "../../src/cancel-chain";
import { cancelReasonProblem, lifecycleErrorText } from "../../src/document-lifecycle";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatMoney } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon } from "../../src/components/Icons";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../src/ui/ListRow";

export default function CancelInvoiceScreen() {
  const params = useLocalSearchParams<{ id: string; title?: string }>();
  const id = String(params.id || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [plan, setPlan] = useState<any>(null);
  const [loadError, setLoadError] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestReturn, setSuggestReturn] = useState(false);

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      setPlan(await getInvoiceCancelPlan(token, id));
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
      const r = await cancelInvoiceChain(token, id, chainBody(plan, reason, ack));
      toast(chainDoneText(r), "success");
      router.back();
    } catch (e: any) {
      if (Number(e?.status) === 0) {
        const again = await confirm({ title: "Sonuç alınamadı", message: "İptal kaydedilmiş olabilir. Aynı işlemi yeniden gönderebilirsiniz; ikinci kez işlenmez.", confirmLabel: "Yeniden gönder" });
        if (again) return send(ack);
        setError("Sonuç alınamadı. Faturayı kontrol edin.");
        return;
      }
      const k = chainErrorKind(e);
      if (k.kind === "plan_changed") {
        setPlan(k.plan);
        setError(e?.code === "PLAN_CHANGED" ? "Fatura siz onaylarken değişti. Güncel planı kontrol edip yeniden onaylayın." : lifecycleErrorText(e, "Planı kontrol edip yeniden onaylayın."));
        return;
      }
      if (k.kind === "remote_missing") {
        const ok = await confirm({ title: "Fatura Paraşüt'te bulunamadı", message: REMOTE_MISSING_TEXT, confirmLabel: "Paraşüt'te silinmiş, devam et", destructive: true });
        if (ok) return send(true);
      }
      setSuggestReturn(k.kind === "suggest_return");
      setError(lifecycleErrorText(e, "Fatura iptal edilemedi."));
    }
  };

  const submit = async () => {
    if (!token || busy || !plan) return;
    const problem = cancelReasonProblem(reason);
    if (problem) return setError(problem);
    const v = invoicePlanView(plan);
    const ok = await confirm({
      title: "Fatura iptal edilsin mi?",
      message: [params.title || v.number, v.confirmText || "İptal geri alınamaz. Carinin alacağı ve çıkışı yapılan stok geri alınır; ters kayıt geçmişte görünür."].join("\n\n"),
      confirmLabel: "Faturayı iptal et",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    setSuggestReturn(false);
    try {
      await send(false);
    } finally {
      setBusy(false);
    }
  };

  if (!plan)
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Faturayı iptal et" subtitle={params.title ? String(params.title) : undefined} />
        {loadError ? <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="İptal planı açılamadı" description={loadError} actionLabel="Tekrar dene" onAction={load} /> : <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />}
      </View>
    );
  const v = invoicePlanView(plan);
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="invoice-cancel-screen">
      <StackHeader title="Faturayı iptal et" subtitle={params.title ? String(params.title) : v.number} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {v.blocked ? (
            <View testID="cancel-blocked" style={[styles.note, { backgroundColor: colors.errorBg }]} accessibilityRole="alert">
              <Text style={[type.footnote, { color: colors.error }]}>{v.blocked}</Text>
            </View>
          ) : (
            <>
              <SectionTitle title="Yapılacaklar" />
              <LineGroup>
                {v.steps.map((s, i) => (
                  <ListRow key={s} divider={i > 0} title={`${i + 1}. ${s}`} />
                ))}
              </LineGroup>
            </>
          )}
          {v.payments.length ? (
            <>
              <SectionTitle title="Bağlı tahsilatlar" />
              <LineGroup>
                {v.payments.map((p, i) => (
                  <ListRow
                    key={p.id || i}
                    divider={i > 0}
                    title={formatMoney(p.amount, p.currency)}
                    subtitle={[p.where, p.date].filter(Boolean).join(" · ") || undefined}
                    meta={p.text || undefined}
                    trailing={<StatusBadge label={p.actionLabel} kind={p.tone} size="sm" />}
                  />
                ))}
              </LineGroup>
            </>
          ) : null}
          {v.accounts.length ? (
            <>
              <SectionTitle title="Ters kaydı yazılacak hesaplar" />
              <LineGroup>
                {v.accounts.map((a, i) => (
                  <ListRow key={a.name + i} divider={i > 0} title={a.name} trailing={<Text style={[type.callout, tabular, { color: colors.textPrimary }]}>{`−${formatMoney(a.amount, a.currency)}`}</Text>} />
                ))}
              </LineGroup>
            </>
          ) : null}
          {v.prepaidNote ? <Text style={[type.footnote, { color: colors.textSecondary }]}>{v.prepaidNote}</Text> : null}
          {!v.blocked ? (
            <FormField
              testID="cancel-reason"
              label="İptal gerekçesi"
              value={reason}
              onChangeText={(t) => {
                setReason(t);
                if (error) setError("");
              }}
              placeholder="Örn. Yanlış müşteriye kesildi"
              multiline
              maxLength={500}
              hint="Belge geçmişinde görünür."
            />
          ) : null}
          {error ? (
            <Text testID="cancel-error" accessibilityRole="alert" style={[type.footnote, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          {suggestReturn ? (
            <Button
              testID="cancel-suggest-return"
              variant="secondary"
              label="İade faturası oluştur"
              onPress={() => router.replace({ pathname: "/local-invoices/returns", params: { id, title: params.title ? String(params.title) : "" } })}
            />
          ) : null}
          {!v.blocked ? <Button testID="cancel-confirm" variant="destructive" label={busy ? "İptal ediliyor…" : "Faturayı iptal et"} busy={busy} disabled={busy} onPress={submit} /> : null}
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
