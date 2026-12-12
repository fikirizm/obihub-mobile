// Aşama 4 / P8 — cari tahsilatı (C2 kalıbı).  Web: components/customers/CollectionDialogOS.jsx + CustomersPage.handleTahsilatSave.
// POST /customers/{id}/payments + Idempotency-Key.  Dağıtım: Otomatik (alan gönderilmez, sunucu en eski vadeden dağıtır) |
// Ben seçeyim (satır tutarları) | Faturalara işleme (allocations: []; tutar alacak bakiyesinde kalır, K10).  K4: taslak faturalar listelenmez.
// Tutar dize gider; belirsiz sonuçta alanlar kilitlenir ve AYNI anahtarla yeniden gönderilir (src/useMoneyWrite).
import { parasutOnlyInvoices } from "../../src/allocation";
import { COLLECT_IN_PARASUT_TEXT } from "../../src/mirror";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getCashAccounts } from "../../src/api";
import { accountsForCurrency, getAllocationState, type AllocationState } from "../../src/api-finans";
import { collectPartyPaymentCompat, istanbulToday } from "../../src/api-gider";
import { fxAccounts, isFxAccount } from "../../src/fx-pay";
import { FxTlFields, useFxTl } from "../../src/components/FxTlFields";
import {
  allocatableInvoices,
  allocationBody,
  allocationErrorText,
  autoFill,
  balanceNote,
  buildAllocations,
  collectAllocationError,
  collectDoneTexts,
  formatMinor,
  fromMinor,
  parseTrAmount,
  toMinor,
  toTrInput,
  type AllocationMode,
} from "../../src/allocation";
import { CUSTOMER_METHODS } from "../../src/collection-actions";
import { isChequeMethod } from "../../src/cheques";
import { moneySubmitLabel, useMoneyWrite } from "../../src/useMoneyWrite";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { AccountOption } from "../../src/components/AccountOption";
import { AllocationRows } from "../../src/components/AllocationRows";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, WalletIcon } from "../../src/components/Icons";
import { Skeleton } from "../../src/components/Skeleton";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { SummaryHero } from "../../src/ui/SummaryHero";
import { LineGroup, SectionTitle } from "../../src/ui/ListRow";
import type { CashAccount } from "../../src/types";

const trDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
};
function parseDateInput(text: string): string {
  const t = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}
const shiftDay = (iso: string, days: number) => {
  const [y, mo, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
};
// Ekrandan gelen bakiye (sayı metni) → kuruş; float hatası olmasın diye 2 haneye sabitlenir.
const balanceMinor = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? toMinor(n.toFixed(2)) : null;
};
const MODES: { value: AllocationMode; label: string }[] = [
  { value: "auto", label: "Otomatik (en eski vade)" },
  { value: "manual", label: "Ben seçeyim" },
  { value: "advance", label: "Faturalara işleme" },
];

export default function CustomerCollectScreen() {
  const params = useLocalSearchParams<{ id: string; name?: string; currency?: string; balance?: string }>();
  const id = String(params.id || "");
  const currency = String(params.currency || "TRY").toUpperCase().replace("TRL", "TRY");
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const mayWrite = canManage(user, "customers") || canManage(user, "billing");
  const write = useMoneyWrite("party-pay", allocationErrorText);

  const due = useMemo(() => {
    const b = balanceMinor(params.balance);
    return b !== null && b > 0n ? b : null;
  }, [params.balance]);
  const [accounts, setAccounts] = useState<CashAccount[] | null>(null);
  const [accountsFailed, setAccountsFailed] = useState(false);
  // null = yükleniyor; "error" = okunamadı (tahsilat otomatik dağıtımla kaydedilir).
  const [allocState, setAllocState] = useState<AllocationState | "error" | null>(null);
  const [amountText, setAmountText] = useState(() => (due ? toTrInput(fromMinor(due)) : ""));
  const today = istanbulToday();
  const [dateText, setDateText] = useState(trDate(today));
  const [method, setMethod] = useState("nakit");
  const [accountId, setAccountId] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<AllocationMode>("auto");
  const [values, setValues] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [allocError, setAllocError] = useState("");

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    try {
      // T-0083: dövizli caride TL hesaplar da listelenir (TL tutar + kur → carinin dövizinden düşer).
      const all = await getCashAccounts(token);
      const own = accountsForCurrency(all, currency);
      const list = fxAccounts(currency, own, accountsForCurrency(all, "TRY"));
      setAccounts(list);
      setAccountsFailed(false);
      // Tek uygun hesap varsa o seçilir; birden çoksa kullanıcı seçer (sunucu belirsizde 400 ACCOUNT_REQUIRED döner).
      const only = own.length === 1 ? own[0] : list.length === 1 ? list[0] : null;
      if (only) setAccountId((prev) => prev || only.id);
    } catch {
      setAccounts([]);
      setAccountsFailed(true);
    }
  }, [token, currency]);
  const loadAllocation = useCallback(async () => {
    if (!token || !id) return;
    try {
      setAllocState(await getAllocationState(token, id));
    } catch {
      setAllocState("error");
    }
  }, [token, id]);
  useEffect(() => {
    loadAccounts();
    loadAllocation();
  }, [loadAccounts, loadAllocation]);

  const invoices = allocState && allocState !== "error" ? allocatableInvoices(allocState.open_invoices) : [];
  const parasutOnly = allocState && allocState !== "error" ? parasutOnlyInvoices(allocState.open_invoices) : [];
  const advance = allocState && allocState !== "error" ? toMinor(allocState.advance) ?? 0n : 0n;
  const amountDot = parseTrAmount(amountText);
  const amt = amountDot ? toMinor(amountDot) : null;
  const date = parseDateInput(dateText);
  const alloc = buildAllocations(invoices, values, currency);
  const note$ = balanceNote(due, amt, currency);
  const amountErr = tried && (amt === null || amt <= 0n) ? "Geçerli bir tutar girin (ör. 1.250,50)." : undefined;
  const dateErr = tried && !date ? "Geçerli bir tarih girin (GG.AA.YYYY)." : undefined;
  const accountErr = tried && accounts && accounts.length > 0 && !accountId ? `${currency} para biriminde bir kasa veya banka hesabı seçin.` : "";
  const locked = write.locked || write.saving;
  const fxMode = !isChequeMethod(method) && isFxAccount(currency, accounts?.find((a) => a.id === accountId));
  const fx = useFxTl({ active: fxMode, token, currency, day: date, foreign: amountText, setForeign: setAmountText });
  const setForeignAmount = (v: string) => (fxMode ? fx.onForeign(v) : setAmountText(v));

  const submit = async () => {
    setTried(true);
    if (!token || write.blocked) return;
    if (amt === null || amt <= 0n || !date) return;
    // Dalga 3: çek kasa tahsilatı değil — çek alma ekranına (aynı tutar ve dağıtımla) geçilir; çek portföye girer.
    if (isChequeMethod(method)) {
      const aErr0 = invoices.length ? collectAllocationError(mode, alloc, amt) : "";
      setAllocError(aErr0);
      if (aErr0) return;
      const allocs = invoices.length ? allocationBody(mode, alloc.items) : undefined;
      router.replace({ pathname: "/cheques/receive", params: { customerId: id, amount: fromMinor(amt), title: String(params.name || ""), ...(allocs && allocs.length ? { allocations: JSON.stringify(allocs) } : {}) } } as any);
      return;
    }
    if (accounts === null) return;
    if (accounts.length > 0 && !accountId) return;
    if (fxMode && (!fx.tlDot || !fx.rateOk)) return;
    const aErr = invoices.length ? collectAllocationError(mode, alloc, amt) : "";
    setAllocError(aErr);
    if (aErr) return;
    const body = {
      amount: fromMinor(amt),
      payment_method: method,
      note: note.trim() || undefined,
      payment_date: date,
      account_id: accountId || null,
      allocations: invoices.length ? allocationBody(mode, alloc.items) : undefined,
      ...(fxMode ? { cash_amount: fx.tlDot! } : {}),
    };
    const out = await write.run((key) => collectPartyPaymentCompat(token, id, body, key));
    if (out.kind === "done") {
      toast([...collectDoneTexts(out.result, currency), ...(fxMode ? [`Hesaba ₺${toTrInput(fx.tlDot!)} girdi.`] : [])].join(" "), "success");
      if (router.canGoBack()) router.back();
      return;
    }
    if (out.kind === "pending" || out.kind === "partial") toast(allocationErrorText(out.error), "info");
    // Fatura bu arada değiştiyse (kalan aşıldı / geçersiz dağıtım) liste yenilenir.
    if (["PAYMENT_EXCEEDS_REMAINING", "ALLOCATION_INVALID", "INVOICE_NOT_ISSUED"].includes(out.error?.code)) loadAllocation();
  };

  const body = () => {
    if (!mayWrite)
      return <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Yetkiniz yok" description="Tahsilat için cari ya da fatura yönetimi yetkisi gerekir." />;
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <SummaryHero
            testID="collect-amount-preview"
            label="Tahsil edilecek"
            value={formatMinor(amt ?? 0n, currency)}
            facts={[
              { label: "Açık bakiye", value: formatMinor(due ?? 0n, currency) },
              { label: "Mevcut alacak bakiyesi", value: formatMinor(advance, currency) },
            ]}
          />

          <View style={styles.form}>
            {fxMode ? null : <FormField testID="collect-amount" label={`Tutar (${currency})`} value={amountText} onChangeText={setAmountText} editable={!locked} keyboardType="decimal-pad" placeholder="0,00" error={amountErr} />}
            {due !== null ? (
              <View style={styles.inline}>
                <Button testID="collect-full" size="sm" variant="secondary" label="Tamamını tahsil et" disabled={locked} onPress={() => setForeignAmount(toTrInput(fromMinor(due)))} />
              </View>
            ) : null}
            {note$ ? (
              <Text testID="collect-balance-note" style={[type.footnote, { color: note$.tone === "ok" ? colors.success : colors.amber }]}>
                {note$.text}
              </Text>
            ) : null}
            <View style={{ gap: spacing.xs }}>
              <FormField testID="collect-date" label="Tarih" value={dateText} onChangeText={setDateText} editable={!locked} placeholder="GG.AA.YYYY" error={dateErr} />
              <View style={{ marginHorizontal: -spacing.lg }}>
                <ChipRow>
                  <Chip label="Bugün" selected={date === today} onPress={() => !locked && setDateText(trDate(today))} />
                  <Chip label="Dün" selected={date === shiftDay(today, -1)} onPress={() => !locked && setDateText(trDate(shiftDay(today, -1)))} />
                </ChipRow>
              </View>
            </View>
          </View>

          <SectionTitle title="Ödeme yöntemi" />
          <ChipRow>
            {CUSTOMER_METHODS.map((m) => (
              <Chip key={m.value} testID={`collect-method-${m.value}`} label={m.label} selected={method === m.value} onPress={() => !locked && setMethod(m.value)} />
            ))}
          </ChipRow>

          <SectionTitle title="Kasa / banka hesabı" />
          {accounts === null ? (
            <View style={styles.block}>
              <Skeleton height={60} borderRadius={radius.md} />
            </View>
          ) : accounts.length === 0 ? (
            <LineGroup padded style={styles.block}>
              <Text style={[type.body, { color: colors.amber }]}>
                {accountsFailed
                  ? "Hesaplar okunamadı; tahsilat varsayılan hesaba yazılır."
                  : `${currency} para biriminde kasa/banka hesabı görünmüyor; tahsilat varsayılan hesaba yazılır.`}
              </Text>
            </LineGroup>
          ) : (
            <LineGroup style={styles.block}>
              <View accessibilityRole="radiogroup">
                {accounts.map((a, i) => (
                  <AccountOption key={a.id} testID={`collect-account-${a.id}`} account={a} selected={a.id === accountId} divider={i > 0} onPress={() => !locked && setAccountId(a.id)} />
                ))}
              </View>
            </LineGroup>
          )}
          {accountErr ? <Text style={[type.caption, styles.err, { color: colors.error }]}>{accountErr}</Text> : null}
          {fxMode ? (
            <View style={styles.form}>
              <FxTlFields fx={fx} editable={!locked} foreignError={amountErr}
                tlError={tried && !fx.tlDot ? "Hesaba geçen TL tutarını girin (ör. 3.450,00)." : undefined}
                rateError={tried && !fx.rateOk ? "Kuru girin (ör. 36,5000)." : undefined} />
            </View>
          ) : null}

          <SectionTitle title="Açık faturalara dağıt" />
          {parasutOnly.length ? (
            <Text testID="collect-parasut-only" style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginBottom: spacing.xs }]}>
              {`${parasutOnly.length} fatura Paraşüt'te (${parasutOnly.map((i) => i.invoice_number || "Fatura").slice(0, 3).join(", ")}${parasutOnly.length > 3 ? "…" : ""}): ${COLLECT_IN_PARASUT_TEXT}.`}
            </Text>
          ) : null}
          <View testID="collect-allocation">
            {allocState === null ? (
              <View style={[styles.block, { gap: spacing.sm }]}>
                <Skeleton height={14} width={160} />
                <Skeleton height={56} borderRadius={radius.md} />
              </View>
            ) : allocState === "error" ? (
              <LineGroup padded style={styles.block}>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>Açık faturalar okunamadı; tahsilat otomatik dağıtımla (en eski vadeden) kaydedilir.</Text>
              </LineGroup>
            ) : !invoices.length ? (
              <LineGroup padded style={styles.block}>
                <Text testID="collect-no-invoices" style={[type.footnote, { color: colors.textSecondary }]}>
                  {`Açık fatura yok; tahsilat cari hesapta alacak bakiyesi olarak kalır.${advance > 0n ? ` Mevcut alacak bakiyesi ${formatMinor(advance, currency)}.` : ""}`}
                </Text>
              </LineGroup>
            ) : (
              <>
                <ChipRow>
                  {MODES.map((m) => (
                    <Chip key={m.value} testID={`collect-mode-${m.value}`} label={m.label} selected={mode === m.value} onPress={() => { if (!locked) { setMode(m.value); setAllocError(""); } }} />
                  ))}
                </ChipRow>
                <View style={styles.form}>
                  {mode === "auto" ? (
                    <Text style={[type.footnote, { color: colors.textSecondary }]}>Tutar açık faturalara en eski vadeden başlayarak işlenir; artan kısım carinin alacak bakiyesinde kalır.</Text>
                  ) : null}
                  {mode === "advance" ? (
                    <Text style={[type.footnote, { color: colors.textSecondary }]}>Tahsilat faturalara işlenmez; tamamı carinin alacak bakiyesinde kalır. Sonradan "Faturalarla eşleştir" ile bağlayabilirsiniz; yeni kesilen fatura da bu bakiyeden kendiliğinden kapanır.</Text>
                  ) : null}
                </View>
                {mode === "manual" ? (
                  <>
                    <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
                      <AllocationRows invoices={invoices} values={values} errors={alloc.errors} currency={currency} disabled={locked} onChange={(k, v) => { setAllocError(""); setValues((p) => ({ ...p, [k]: v })); }} />
                    </LineGroup>
                    <ButtonGroup style={[styles.inline, styles.form]}>
                      <Button testID="collect-autofill" size="sm" variant="secondary" label="En eski vadeden doldur" disabled={locked || !amt || amt <= 0n} onPress={() => amt && setValues(autoFill(invoices, amt))} />
                      <Button testID="collect-clear" size="sm" variant="secondary" label="Temizle" disabled={locked} onPress={() => setValues({})} />
                    </ButtonGroup>
                    <View testID="collect-alloc-summary" style={[styles.summary, styles.block]}>
                      <Text style={[type.callout, tabular, { color: colors.textPrimary }]}>{`Dağıtılan ${formatMinor(alloc.total, currency)}`}</Text>
                      {amt ? (
                        <Text style={[type.callout, tabular, { color: alloc.total > amt ? colors.error : colors.textSecondary }]}>
                          {`Alacak bakiyesinde kalan ${formatMinor(alloc.total > amt ? 0n : amt - alloc.total, currency)}`}
                        </Text>
                      ) : null}
                    </View>
                    {!alloc.items.length ? (
                      <Text style={[type.caption, styles.err, { color: colors.textTertiary }]}>Hiçbir fatura seçmezseniz tutar otomatik (en eski vadeden) dağıtılır.</Text>
                    ) : null}
                  </>
                ) : null}
                {allocError ? (
                  <Text testID="collect-alloc-error" accessibilityRole="alert" style={[type.caption, styles.err, { color: colors.error }]}>
                    {allocError}
                  </Text>
                ) : null}
              </>
            )}
          </View>

          <View style={styles.form}>
            <FormField testID="collect-note" label="Not (isteğe bağlı)" value={note} onChangeText={setNote} editable={!locked} maxLength={200} placeholder="ör. Kasım ödemesi" />
            {write.locked ? (
              <View testID="collect-uncertain" style={[styles.box, { backgroundColor: colors.warningBg }]}>
                <AlertIcon size={16} color={colors.amber} />
                <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>
                  Önceki gönderimin sonucu alınamadı; tahsilat kaydedilmiş olabilir. Bilgiler kilitlendi: aynı tahsilatı yeniden gönderebilirsiniz, ikinci kez kaydedilmez.
                </Text>
              </View>
            ) : null}
            {write.error ? (
              <View testID="collect-error" accessibilityRole="alert" style={[styles.box, { backgroundColor: colors.errorBg }]}>
                <AlertIcon size={16} color={colors.error} />
                <Text style={[type.footnote, { color: colors.error, flex: 1 }]}>{write.error}</Text>
              </View>
            ) : null}
            {write.blocked ? (
              <Button testID="collect-close" variant="secondary" label="Kapat" onPress={() => router.canGoBack() && router.back()} />
            ) : (
              <Button testID="collect-submit" label={moneySubmitLabel(write, "Tahsilatı kaydet")} icon={<WalletIcon size={18} color={colors.onPrimary} />} busy={write.saving} onPress={submit} />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="collect-screen">
      <StackHeader title="Tahsilat al" subtitle={params.name ? String(params.name) : undefined} />
      {body()}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { paddingTop: spacing.xs, paddingBottom: spacing.huge },
  block: { marginHorizontal: spacing.lg },
  form: { paddingHorizontal: spacing.lg, gap: spacing.md, marginTop: spacing.md },
  inline: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  summary: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm, marginTop: spacing.md },
  err: { marginHorizontal: spacing.lg, marginTop: spacing.xs },
  box: { flexDirection: "row", gap: spacing.xs, alignItems: "flex-start", padding: spacing.sm, borderRadius: radius.md },
});
