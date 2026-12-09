// Firma Bilgileri (web: Ayarlar → Firma Bilgileri). Görüntüleme settings izni, düzenleme settings yönetme izni ister.
import React, { useCallback, useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../src/auth/AuthProvider";
import { canAccess, canManage } from "../src/auth/permissions";
import { request } from "../src/api";
import { buildPatch, LEGAL_FORMS, LOGO_PATH, logoUpload, PROFILE_PATH, profileError, returnedLabels, SECTIONS, SOURCE_LABEL, taxNumberProblem, toDraft, type Draft } from "../src/company-profile";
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
  const { toast, confirm } = useFeedback();
  const canView = canAccess(user, "settings");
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
    // Sunucu okumayı her üyeye açar; ekran yetkisiz rolde hiç istek atmaz.
    if (!token || !canView) return;
    setLoadError("");
    try {
      apply(await request<any>(PROFILE_PATH, { method: "GET" }, token));
    } catch (e: any) {
      setLoadError(e?.message || "Firma bilgileri yüklenemedi.");
    }
  }, [token, canView]);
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
    // Yalnız değiştirilen vergi no denetlenir (eski kayıt başka alanın kaydını engellemez).
    const taxText = "tax_number" in patch ? taxNumberProblem(draft.tax_number) : "";
    if (taxText) return setErrors({ tax_number: taxText });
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

  // Alan değişikliği yazmayan işlemler (kaynağa dön, logo): yanıt ekrana uygulanır.
  const send = async (path: string, method: "PUT" | "DELETE", body: unknown, done: string) => {
    if (!token || busy) return;
    setBusy(true);
    try {
      apply(await request<any>(path, { method, body: body ? JSON.stringify(body) : undefined }, token));
      toast(done, "success");
    } catch (e: any) {
      toast(profileError(e).text, "error");
    } finally {
      setBusy(false);
    }
  };
  const pickLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast("Fotoğraflara erişim izni verilmedi.", "error");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, base64: true, allowsEditing: true });
    if (res.canceled || !res.assets?.[0]) return;
    const logo = logoUpload(res.assets[0]);
    if ("error" in logo) return toast(logo.error, "error");
    await send(LOGO_PATH, "PUT", { data_url: logo.dataUrl }, "Logo yüklendi");
  };
  const removeLogo = async () => {
    if (await confirm({ title: "Logo kaldırılsın mı?", message: "Belgelerde logo görünmez.", confirmLabel: "Kaldır", destructive: true }))
      await send(LOGO_PATH, "DELETE", null, "Logo kaldırıldı");
  };

  if (!canView)
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="company-profile-screen">
        <StackHeader title="Firma Bilgileri" />
        <View style={styles.pad}>
          <Text style={[type.body, { color: colors.textSecondary }]}>Firma bilgilerini görme yetkiniz yok.</Text>
        </View>
      </View>
    );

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
            <SectionTitle title="Logo" />
            <View style={styles.fields}>
              {data.logo?.data_url ? (
                <Image source={{ uri: data.logo.data_url }} style={styles.logo} resizeMode="contain" accessibilityLabel="Firma logosu" />
              ) : (
                <Text style={[type.caption, { color: colors.textTertiary }]}>Logo yok</Text>
              )}
              {canEdit ? (
                <>
                  <Text style={[type.caption, { color: colors.textTertiary }]}>PNG ya da JPEG, en çok 256 KB</Text>
                  <Button testID="company-logo-pick" variant="secondary" label={data.logo?.has_logo ? "Logoyu değiştir" : "Logo yükle"} onPress={pickLogo} disabled={busy || dirty} />
                  {data.logo?.has_logo ? <Button testID="company-logo-delete" variant="ghost" label="Logoyu kaldır" onPress={removeLogo} disabled={busy || dirty} /> : null}
                </>
              ) : null}
            </View>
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
                      <View key={f.key}>
                      <FormField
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
                      {canEdit && source === "obihub" && !dirty ? (
                        <Button testID={`company-reset-${f.key}`} variant="ghost" size="sm" label="Kaynağa dön" disabled={busy}
                          onPress={() => send(PROFILE_PATH, "PUT", { [f.key]: null }, "Alan kaynağa döndürüldü")} />
                      ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
            {canEdit ? <Button testID="company-save" label={busy ? "Kaydediliyor…" : "Kaydet"} onPress={save} disabled={!dirty || busy} style={styles.save} /> : null}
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
  logo: { height: 80, width: "100%" },
  save: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
});
