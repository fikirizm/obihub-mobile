// PayTR NeoPOS bağlantısı: her firma kendi PayTR bilgisini girer. Anahtarlar yalnız sunucuya gönderilir, geri okunmaz.
import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { getNeoposSettings, saveNeoposSettings, type NeoposSettings } from "../src/api-neopos";
import { NEOPOS_APPS_TEXT, NEOPOS_FIELDS, NEOPOS_NOTE, settingsBody } from "../src/pos-neopos";
import { useTheme } from "../src/theme/ThemeProvider";
import { radius, spacing, type } from "../src/theme/tokens";
import { Button } from "../src/ui/Button";
import { useFeedback } from "../src/ui/Feedback";
import { FormField } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";

export default function NeoposSettingsScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [saved, setSaved] = useState<NeoposSettings | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!token) return;
    getNeoposSettings(token)
      .then(setSaved)
      .catch((e) => setError(e?.message || "Ayar okunamadı."));
  }, [token]);
  useEffect(load, [load]);

  const save = async () => {
    const body = settingsBody(values);
    if (!token || !Object.keys(body).length) return setError("Kaydedilecek bilgi girin.");
    setError("");
    setBusy(true);
    try {
      await saveNeoposSettings(token, body);
      setValues({});
      toast("PayTR NeoPOS bilgileri kaydedildi.", "success");
      load();
    } catch (e: any) {
      setError(e?.message || "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="neopos-settings">
      <StackHeader title="PayTR NeoPOS" subtitle="Telefonla temassız kart tahsilatı" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: colors.infoBg, borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs }}>
            <Text style={[type.footnote, { color: colors.textPrimary }]}>{NEOPOS_NOTE}</Text>
            <Text style={[type.footnote, { color: colors.textPrimary }]}>PayTR mağazanızda NeoPOS yetkisi açık olmalı (Mağaza Paneli, SDK API Kullanıcıları).</Text>
            <Text style={[type.footnote, { color: colors.textPrimary }]}>{`Tahsilat yalnız Android'de yapılır. ${NEOPOS_APPS_TEXT}`}</Text>
          </View>
          {saved ? (
            <Text style={[type.bodyStrong, { color: saved.ready ? colors.success : colors.textSecondary }]} testID="neopos-status">
              {saved.ready ? "Bağlantı hazır" : saved.configured ? "Bilgiler kayıtlı, bağlantı henüz doğrulanmadı" : "Henüz bağlanmadı"}
            </Text>
          ) : null}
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
          {error ? <Text style={[type.footnote, { color: colors.error }]} accessibilityRole="alert">{error}</Text> : null}
          <Button testID="neopos-save" label="Kaydet" busy={busy} onPress={save} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
