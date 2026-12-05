// Firma Bilgileri (web: Ayarlar → Firma Bilgileri). Görüntüleme settings izni, düzenleme settings yönetme izni ister.
// Logo yükleme web panelindedir.
import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { canManage } from "../src/auth/permissions";
import { request } from "../src/api";
import { buildPatch, LEGAL_FORMS, PROFILE_PATH, profileError, returnedLabels, SECTIONS, SOURCE_LABEL, toDraft, type Draft } from "../src/company-profile";
import { OptionPicker } from "../src/components/OptionPicker";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, type } from "../src/theme/tokens";
import { Button } from "../src/ui/Button";
import { useFeedback } from "../src/ui/Feedback";
import { FormField } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";
import { SectionTitle } from "../src/ui/ListRow";

export default function CompanyProfileScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const canEdit = canManage(user, "settings");
  const [data, setData] = useState<any>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = (res: any) => {
    setData(res);
    setDraft(toDraft(res?.profile));
    setErrors({});
  };
  const load = useCallback(async () => {
    if (!token) return;
    setLoadError("");
    try {
      apply(await request<any>(PROFILE_PATH, { method: "GET" }, token));
    } catch (e: any) {
      setLoadError(e?.message || "Firma bilgileri yüklenemedi.");
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);

  const patch = data ? buildPatch(toDraft(data.profile), draft) : {};
  const dirty = Object.keys(patch).length > 0;
  const set = (key: string, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  };

  const save = async () => {
    if (!token || !dirty || busy) return;
    setBusy(true);
    try {
      const res = await request<any>(PROFILE_PATH, { method: "PUT", body: JSON.stringify(patch) }, token);
      apply(res);
      const back = returnedLabels(patch, res?.profile);
      if (back.length) toast(`${back.join(", ")}: boş bırakılan alan kaynaktaki değere döndü.`, "info");
      else toast("Firma bilgileri kaydedildi", "success");
    } catch (e: any) {
      const { field, text } = profileError(e);
      if (field) setErrors({ [field]: text });
      toast(text, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="company-profile-screen">
      <StackHeader title="Firma Bilgileri" />
      {!data ? (
        <View style={styles.pad}>
          <Text style={[type.body, { color: colors.textSecondary }]}>{loadError || "Yükleniyor…"}</Text>
          {loadError ? <Button label="Tekrar dene" onPress={load} /> : null}
        </View>
      ) : (
        <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
            {!canEdit ? <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Düzenlemek için ayar yönetme yetkisi gerekir.</Text> : null}
            {data.parasut?.connected ? (
              <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>
                Burada değiştirdiğiniz alan yalnızca ObiHub belgelerinde geçerli olur; Paraşüt&apos;e yazılmaz.
              </Text>
            ) : null}
            {SECTIONS.map((s) => (
              <View key={s.title}>
                <SectionTitle title={s.title} />
                <View style={styles.fields}>
                  {s.fields.map((f) => {
                    const source = data.sources?.[f.key];
                    if (f.key === "legal_form")
                      return (
                        <View key={f.key} style={styles.row}>
                          <OptionPicker
                            testID="company-legal_form"
                            label={f.label}
                            disabled={!canEdit}
                            options={LEGAL_FORMS}
                            value={LEGAL_FORMS.find((o) => o.id === (draft.legal_form || "")) || null}
                            onSelect={(o) => set("legal_form", o.id)}
                          />
                        </View>
                      );
                    return (
                      <FormField
                        key={f.key}
                        testID={`company-${f.key}`}
                        label={f.label}
                        value={draft[f.key] ?? ""}
                        onChangeText={(v) => set(f.key, v)}
                        editable={canEdit}
                        maxLength={f.max}
                        keyboardType={f.keyboard}
                        autoCapitalize={f.keyboard === "email-address" ? "none" : undefined}
                        multiline={f.multiline}
                        error={errors[f.key]}
                        hint={source && SOURCE_LABEL[source] ? `Kaynak: ${SOURCE_LABEL[source]}` : undefined}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
            {canEdit ? <Button label={busy ? "Kaydediliyor…" : "Kaydet"} onPress={save} disabled={!dirty || busy} style={styles.save} /> : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.md },
  note: { paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  fields: { paddingHorizontal: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row" },
  save: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
});
