import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getPickableAccounts, newIdempotencyKey } from "../../src/api";
import { createTransfer, getFxRates, moneyRetryable } from "../../src/api-finans";
import { defaultTransferRate, fxErrorText, parseTr, transferRateLabel, transferTargetAmount, type Rates } from "../../src/fx";
import { todayIso } from "../../src/finance";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { formatDate, formatMoney } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { ArrowRightIcon, WalletIcon } from "../../src/components/Icons";
import { Button } from "../../src/ui/Button";
import { parseAmount, useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { BigText, GUTTER } from "../../src/ui/Studio";
import { LineGroup, SectionTitle } from "../../src/ui/ListRow";
import type { CashAccount } from "../../src/types";
import { AccountOption } from "../../src/components/AccountOption";

const cur = (a?: CashAccount | null) => String(a?.currency || "TRY").toUpperCase();

export default function TransferScreen() {
  const params = useLocalSearchParams<{ from?: string }>();
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fromId, setFromId] = useState(String(params.from || ""));
  const [toId, setToId] = useState("");
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");
  const [tried, setTried] = useState(false);
  // Dalga 3: farklı para birimli virman — kur (TCMB'den önerilir) ve karşı hesaba geçen tutar (to_amount).
  const [rates, setRates] = useState<Rates>(null);
  const [rateText, setRateText] = useState("");
  const [toAmountText, setToAmountText] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  // Önceki gönderimin sonucu belirsiz kaldıysa (yanıt alınamadı) doğrudur; yeniden gönderim ayrıca onaylatılır.
  const [uncertain, setUncertain] = useState(false);
  // Aşama 4 P1: virman başına bir anahtar; belirsiz sonuçta alanlar kilitlenir ve AYNI anahtarla gönderilir.
  const keyRef = useRef<string | null>(null);
  const mayWrite = canManage(user, "billing");

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const rows = await getPickableAccounts(token);
      setAccounts(rows);
      setFromId((prev) => (rows.some((a) => a.id === prev) ? prev : rows[0]?.id || ""));
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Hesaplar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    if (token) getFxRates(token).then((r) => setRates(r?.rates || null)).catch(() => setRates(null));
  }, [load, token]);

  const source = accounts.find((a) => a.id === fromId) || null;
  // Dalga 3: farklı para birimli hesaba da virman yapılır (karşı tutar zorunlu); aynı birimdekiler önce.
  const targets = useMemo(
    () => accounts.filter((a) => a.id !== fromId).sort((x, y) => Number(cur(y) === cur(source)) - Number(cur(x) === cur(source))),
    [accounts, fromId, source]
  );
  const target = targets.find((a) => a.id === toId) || null;
  const cross = Boolean(source && target && cur(source) !== cur(target));
  // Kaynak/hedef değişince kur önerisi ve karşı tutar yenilenir.
  useEffect(() => {
    if (!cross || !source || !target) return;
    setRateText(defaultTransferRate(cur(source), cur(target), rates));
  }, [cross, source?.id, target?.id, rates]);
  useEffect(() => {
    if (!cross || !source || !target) return;
    setToAmountText(transferTargetAmount(amountText, rateText, cur(source), cur(target)));
  }, [cross, amountText, rateText, source?.id, target?.id]);
  const toAmount = cross ? parseTr(toAmountText) : null;

  // Kaynak değişince hedef geçersiz kaldıysa ilk uygun hesap seçilir.
  useEffect(() => {
    if (!targets.some((a) => a.id === toId)) setToId(targets[0]?.id || "");
  }, [targets, toId]);

  const amount = parseAmount(amountText, true);
  const amountError = tried && (!amount || amount <= 0) ? "Geçerli bir tutar girin: en çok 2 ondalık, ör. 1.234,56." : undefined;

  const submit = async () => {
    setTried(true);
    if (!token || !source || !target || !amount || amount <= 0 || sending.current) return;
    if (cross && !(toAmount && toAmount > 0)) return;
    const after = Number(source.balance || 0) - amount;
    const ok = await confirm({
      title: uncertain ? "Aynı virman yeniden gönderilsin mi?" : "Virman kaydedilsin mi?",
      message:
        (uncertain ? "Önceki gönderimin sonucu alınamadı. Aynı virman aynı anahtarla gönderilir; kaydedildiyse ikinci kez aktarılmaz.\n" : "") +
        `${source.name} hesabından ${target.name} hesabına ${formatMoney(amount, source.currency)} aktarılacak.` +
        (cross && toAmount ? `\n${target.name} hesabına geçen: ${formatMoney(toAmount, target.currency)}` : "") +
        `\nTarih: ${formatDate(todayIso())}` +
        (after < 0 ? `\nDikkat: ${source.name} bakiyesi ${formatMoney(after, source.currency)} olacak.` : ""),
      confirmLabel: uncertain ? "Yeniden gönder" : "Virmanı kaydet",
    });
    if (!ok || sending.current) return;
    sending.current = true;
    setBusy(true);
    if (!uncertain || !keyRef.current) keyRef.current = newIdempotencyKey("trf");
    try {
      const r = await createTransfer(token, {
        from_account_id: source.id,
        to_account_id: target.id,
        amount,
        entry_date: todayIso(),
        description: description.trim(),
        reference: "",
        ...(cross && toAmount ? { to_amount: toAmount.toFixed(2) } : {}),
      }, keyRef.current);
      toast(r?.replayed ? "Virman zaten kaydedilmişti." : "Virman kaydedildi", "success");
      router.back();
    } catch (e: any) {
      if (moneyRetryable(e)) {
        // İstek sunucuda işlenmiş olabilir: alanlar kilitlenir, yeniden gönderim aynı anahtarla yapılır.
        setUncertain(true);
        toast("Sonuç alınamadı. Aynı virmanı yeniden gönderebilirsiniz; ikinci kez aktarılmaz.", "error");
        load();
      } else if (e?.code === "MONEY_PARTIAL") {
        toast(e?.message || "İşlem yarım kaldı; yeniden göndermeden önce hesap hareketlerini kontrol edin.", "error");
        load();
      } else {
        keyRef.current = null;
        toast(fxErrorText(e) || "Virman kaydedilemedi.", "error");
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const body = () => {
    if (!mayWrite)
      return <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Yetkiniz yok" description="Virman kaydı için fatura ve kasa yönetimi yetkisi gerekir." />;
    if (loading) return <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Yükleniyor" description="Hesaplar getiriliyor." />;
    if (error)
      return <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={load} />;
    if (accounts.length < 2)
      return (
        <EmptyState
          icon={<WalletIcon size={30} color={colors.textTertiary} />}
          title="İkinci hesap gerekli"
          description="Virman için en az iki hesap olmalıdır. Önce yeni bir kasa ya da banka hesabı ekleyin."
        />
      );
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* T-0145 Design Lab: koyu kutu yerine düz başlık — büyük tutar, altında ince çizgili kaynak → hedef satırı. */}
          <View style={styles.head}>
            <Text style={[styles.headLabel, { color: colors.textSecondary }]}>Aktarılacak tutar</Text>
            <BigText testID="transfer-amount-preview" text={formatMoney(amount || 0, source?.currency)} />
            <View style={[styles.headRoute, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
              <Text style={[styles.headRouteText, { color: colors.textPrimary }]} numberOfLines={1}>
                {source?.name || "Kaynak"}
              </Text>
              <ArrowRightIcon size={16} color={colors.primary} />
              <Text style={[styles.headRouteText, { textAlign: "right", color: target ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1}>
                {target?.name || "Hedef seçin"}
              </Text>
            </View>
          </View>

          <SectionTitle title="Kaynak hesap" />
          <LineGroup style={styles.block}>
            <View accessibilityRole="radiogroup">
              {accounts.map((a, i) => (
                <AccountOption key={a.id} testID={`transfer-from-${a.id}`} account={a} selected={a.id === fromId} divider={i > 0} onPress={() => !uncertain && setFromId(a.id)} />
              ))}
            </View>
          </LineGroup>

          <SectionTitle title="Hedef hesap" />
          {targets.length === 0 ? (
            <LineGroup padded style={styles.block}>
              <Text style={[type.body, { color: colors.amber }]}>Aktarılabilecek başka hesap yok.</Text>
            </LineGroup>
          ) : (
            <LineGroup style={styles.block}>
              <View accessibilityRole="radiogroup">
                {targets.map((a, i) => (
                  <AccountOption key={a.id} testID={`transfer-to-${a.id}`} account={a} selected={a.id === toId} divider={i > 0} onPress={() => !uncertain && setToId(a.id)} />
                ))}
              </View>
            </LineGroup>
          )}

          <View style={styles.fields}>
            <FormField
              testID="transfer-amount"
              label={`Tutar (${cur(source)})`}
              value={amountText}
              onChangeText={setAmountText}
              editable={!uncertain}
              placeholder="0,00"
              keyboardType="decimal-pad"
              suffix={cur(source)}
              error={amountError}
            />
            {cross && source && target ? (
              <>
                <FormField
                  testID="transfer-rate"
                  label={transferRateLabel(cur(source), cur(target))}
                  value={rateText}
                  onChangeText={setRateText}
                  editable={!uncertain}
                  keyboardType="decimal-pad"
                  hint="TCMB döviz alış kuruyla önerilir; bankanızın kuruyla değiştirebilirsiniz."
                />
                <FormField
                  testID="transfer-to-amount"
                  label={`${target.name} hesabına geçen tutar (${cur(target)})`}
                  value={toAmountText}
                  onChangeText={setToAmountText}
                  editable={!uncertain}
                  keyboardType="decimal-pad"
                  suffix={cur(target)}
                  error={tried && !(toAmount && toAmount > 0) ? "Karşı hesaba geçen tutarı girin." : undefined}
                />
              </>
            ) : null}
            <FormField
              testID="transfer-description"
              label="Açıklama (isteğe bağlı)"
              value={description}
              onChangeText={setDescription}
              editable={!uncertain}
              placeholder="Örn. Kasadan bankaya yatırılan"
              maxLength={140}
              returnKeyType="done"
            />
            <Text style={[type.caption, { color: colors.textTertiary }]}>
              Virman bugünün tarihiyle kaydedilir; kaynak hesapta çıkış, hedef hesapta giriş hareketi oluşur.
            </Text>
            {uncertain ? (
              <Text testID="transfer-uncertain" style={[type.callout, { color: colors.amber }]}>
                Önceki gönderimin sonucu alınamadı. Virman kaydedilmiş olabilir; yeniden göndermeden önce hesap hareketlerini ve yukarıdaki bakiyeleri kontrol edin.
              </Text>
            ) : null}
            <Button testID="transfer-submit" label={uncertain ? "Virmanı yeniden gönder" : "Virmanı kaydet"} busy={busy} disabled={!target} onPress={submit} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="cash-transfer-screen">
      <StackHeader title="Virman" subtitle="Hesaplar arası aktarım" />
      {body()}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { paddingTop: spacing.xs, paddingBottom: spacing.huge },
  block: { marginHorizontal: spacing.lg },
  option: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  fields: { marginHorizontal: spacing.lg, marginTop: spacing.xl, gap: spacing.md },
  head: { marginHorizontal: GUTTER, marginTop: 4 },
  headLabel: { fontSize: 13, fontWeight: "600", marginBottom: 2 },
  headRoute: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  headRouteText: { flex: 1, fontSize: 14, fontWeight: "600" },
});
