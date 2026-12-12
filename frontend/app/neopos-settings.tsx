// PayTR NeoPOS bağlantısı: her firma kendi PayTR bilgisini girer. Anahtarlar yalnız sunucuya gönderilir, geri okunmaz.
// Yazma yalnız firma sahibinde (sunucu: owner_write); diğer rollerde ekran salt okunurdur.
import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { isOwner } from "../src/auth/permissions";
import { getNeoposAccounts, getNeoposSettings, saveNeoposSettings, type NeoposSettings } from "../src/api-neopos";
import { NEOPOS_APPS_TEXT, NEOPOS_FIELDS, NEOPOS_NOTE, NEOPOS_OWNER_ONLY, neoposStatusText, settingsPatch, type NeoposAccount } from "../src/pos-neopos";
import { useTheme } from "../src/theme/ThemeProvider";
import { radius, spacing, type } from "../src/theme/tokens";
import { Button } from "../src/ui/Button";
import { Chip, ChipRow, SegmentedControl } from "../src/ui/Chip";
import { useFeedback } from "../src/ui/Feedback";
import { FormField } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";
import { Notice } from "../src/ui/Studio";

export default function NeoposSettingsScreen() {
  const { token, user } = useAuth();
  const owner = isOwner(user);
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [saved, setSaved] = useState<NeoposSettings | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [testMode, setTestMode] = useState(true);
  const [accountId, setAccountId] = useState("");
  const [accounts, setAccounts] = useState<NeoposAccount[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!token) return;
    getNeoposSettings(token)
      .then((s) => {
        setSaved(s);
        setTestMode(s.testMode);
        setAccountId(s.accountId);
      })
      .catch((e) => setError(e?.message || "Ayar okunamadı."));
  }, [token]);
  useEffect(load, [load]);
  useEffect(() => {
    if (!token || !owner) return;
    getNeoposAccounts(token)
      .then(setAccounts)
      .catch(() => setAccounts([]));
  }, [token, owner]);

  const save = async () => {
    if (!token || !saved) return;
    const body = settingsPatch(saved, { values, testMode, accountId });
    if (!Object.keys(body).length) return setError("Değişiklik yok.");
    setError("");
    setBusy(true);
    try {
      await saveNeoposSettings(token, body);
      setValues({});
      toast("PayTR NeoPOS ayarı kaydedildi.", "success");
      load();
    } catch (e: any) {
      setError(e?.message || "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const picked = accounts?.find((a) => a.id === accountId);
  const accountText = picked?.name || saved?.accountName || "Seçilmedi";
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="neopos-settings">
      <StackHeader title="PayTR NeoPOS" subtitle="Telefonla temassız kart tahsilatı" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
          <Notice
            tone="info"
            style={{ paddingTop: 0 }}
            text={
              <View style={{ gap: spacing.xs }}>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>{NEOPOS_NOTE}</Text>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>PayTR mağazanızda NeoPOS yetkisi açık olmalı (Mağaza Paneli, SDK API Kullanıcıları).</Text>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>{`Tahsilat yalnız Android'de yapılır. ${NEOPOS_APPS_TEXT}`}</Text>
              </View>
            }
          />
          {saved ? (
            <Text style={[type.bodyStrong, { color: saved.ready ? colors.success : colors.textSecondary }]} testID="neopos-status">
              {neoposStatusText(saved)}
            </Text>
          ) : null}
          {!owner ? (
            <View style={{ gap: spacing.xs }} testID="neopos-readonly">
              <Text style={[type.callout, { color: colors.textSecondary }]}>{`Mağaza no: ${saved?.merchantId || "—"}`}</Text>
              <Text style={[type.callout, { color: colors.textSecondary }]}>{`Ortam: ${saved?.testMode === false ? "Canlı" : "Test"}`}</Text>
              <Text style={[type.callout, { color: colors.textSecondary }]}>{`Tahsilat hesabı: ${accountText}`}</Text>
              <Text style={[type.footnote, { color: colors.textTertiary }]}>{NEOPOS_OWNER_ONLY}</Text>
            </View>
          ) : (
            <>
              <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Ortam</Text>
              <View style={{ marginHorizontal: -spacing.lg }}>
                <SegmentedControl
                  value={testMode ? "test" : "live"}
                  onChange={(v) => setTestMode(v === "test")}
                  options={[
                    { value: "test", label: "Test" },
                    { value: "live", label: "Canlı" },
                  ]}
                />
              </View>
              {NEOPOS_FIELDS.map((f) => (
                <FormField
                  key={f.key}
                  testID={`neopos-${f.key}`}
                  label={f.label}
                  value={values[f.key] || ""}
                  onChangeText={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
                  secureTextEntry={f.secret}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={f.key === "merchant_id" ? "number-pad" : "default"}
                  placeholder={f.key === "merchant_id" ? saved?.merchantId || "" : saved?.configured ? "Kayıtlı (değiştirmek için yazın)" : ""}
                />
              ))}
              <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Tahsilat hesabı</Text>
              <Text style={[type.caption, { color: colors.textTertiary }]}>NeoPOS satışlarının yazılacağı hesap. Para PayTR bakiyenize geçer; PayTR hesabınız varsa onu seçin.</Text>
              {accounts === null ? null : accounts.length ? (
                <View style={{ marginHorizontal: -spacing.lg }}>
                  <ChipRow>
                    {accounts.map((a) => (
                      <Chip key={a.id} testID={`neopos-account-${a.id}`} label={a.suggested ? `${a.name} · önerilen` : a.name} selected={accountId === a.id} onPress={() => setAccountId(a.id)} />
                    ))}
                  </ChipRow>
                </View>
              ) : (
                <Text style={[type.footnote, { color: colors.textTertiary }]}>Seçilebilir hesap yok. Kasa ve Bankalar'dan PayTR (POS ya da banka) hesabı ekleyin.</Text>
              )}
            </>
          )}
          {error ? (
            <Text style={[type.footnote, { color: colors.error }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          {owner ? <Button testID="neopos-save" label="Kaydet" busy={busy} onPress={save} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
