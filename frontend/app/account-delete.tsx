// Hesabı ve firmayı sil (App Store 5.1.1(v); PM 1 Ara sözleşmesi). GET/POST/DELETE /account/deletion-request.
// Yalnız firma sahibi talep açar; talep 30 gün sonra uygulanır ve o güne kadar iptal edilebilir. Kurallar: src/account-deletion.ts.
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { isOwner } from "../src/auth/permissions";
import { request } from "../src/api";
import { confirmCopy, DELETION_PATH, errorText, OWNER_ONLY_TEXT, requestBody, statusView, unavailable, validatePassword } from "../src/account-deletion";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, type } from "../src/theme/tokens";
import { FormSkeleton } from "../src/components/Skeleton";
import { Note } from "../src/components/sms/SmsParts";
import { Button } from "../src/ui/Button";
import { useFeedback } from "../src/ui/Feedback";
import { FormField } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";
import { LineGroup } from "../src/ui/ListRow";

export default function AccountDeleteScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { confirm, toast } = useFeedback();
  const owner = isOwner(user);
  const [status, setStatus] = useState<any>(null);
  const [loadError, setLoadError] = useState<any>(null);
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setStatus(await request<any>(DELETION_PATH, { method: "GET" }, token));
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e);
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);

  const v = statusView(status);

  const submit = async () => {
    if (!token || busy) return;
    const err = validatePassword(password);
    if (err) return setError(err);
    setError("");
    const ok = await confirm({ ...confirmCopy(String(user?.company_name || "")), destructive: true });
    if (!ok) return;
    setBusy(true);
    try {
      setStatus(await request<any>(DELETION_PATH, { method: "POST", body: JSON.stringify(requestBody(password, reason)) }, token));
      setPassword("");
      setReason("");
      toast("Silme talebiniz alındı.", "success");
    } catch (e: any) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!token || busy) return;
    const ok = await confirm({ title: "Silme talebi iptal edilsin mi?", message: "Hesabınız ve firmanız silinmez; her şey olduğu gibi kalır.", confirmLabel: "Talebi iptal et" });
    if (!ok) return;
    setBusy(true);
    try {
      await request<any>(DELETION_PATH, { method: "DELETE" }, token);
      toast("Silme talebi iptal edildi.", "success");
      await load();
    } catch (e: any) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="account-delete-screen">
      <StackHeader title="Hesabı ve firmayı sil" />
      <ScrollView contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        {!owner ? (
          <View style={styles.block}>
            <Note tone="info" testID="account-delete-owner-only">{OWNER_ONLY_TEXT}</Note>
          </View>
        ) : loadError && unavailable(loadError) ? (
          <View style={styles.block}>
            <Note tone="info" testID="account-delete-unavailable">Hesap silme talebi henüz açılamıyor. Biraz sonra yeniden deneyin.</Note>
          </View>
        ) : loadError ? (
          <View style={[styles.block, { gap: spacing.sm }]}>
            <Note tone="error">{errorText(loadError)}</Note>
            <Button size="sm" variant="secondary" label="Tekrar dene" onPress={load} />
          </View>
        ) : status === null ? (
          <FormSkeleton fields={2} label="Yükleniyor" />
        ) : v.pending ? (
          <LineGroup padded style={styles.block}>
            <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Silme talebi bekliyor</Text>
            <Text style={[type.footnote, { color: colors.textSecondary, marginTop: spacing.xs }]} testID="account-delete-pending">
              {v.text}
            </Text>
            <Button testID="account-delete-cancel" label="Talebi iptal et" variant="secondary" busy={busy} disabled={busy} onPress={cancel} style={{ marginTop: spacing.md }} />
          </LineGroup>
        ) : (
          <LineGroup padded style={styles.block}>
            <Text style={[type.footnote, { color: colors.textSecondary }]}>
              Talep açtığınızda hesabınız, ekibinizin erişimi ve firmanıza ait tüm veriler (siparişler, ürünler, cariler, faturalar, bağlantılar) 30 gün sonra kalıcı olarak silinir. Bu süre içinde talebi buradan iptal edebilirsiniz.
            </Text>
            {error ? (
              <View style={{ marginTop: spacing.sm }}>
                <Note tone="error" testID="account-delete-error">{error}</Note>
              </View>
            ) : null}
            <FormField
              testID="account-delete-password"
              label="Parolanız"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              style={{ marginTop: spacing.md }}
            />
            <FormField
              testID="account-delete-reason"
              label="Neden ayrılıyorsunuz? (isteğe bağlı)"
              value={reason}
              onChangeText={(t) => setReason(t.slice(0, 500))}
              multiline
              style={{ marginTop: spacing.sm }}
            />
            <Button testID="account-delete-submit" label="Silme talebi aç" busy={busy} disabled={busy} onPress={submit} style={{ marginTop: spacing.md, backgroundColor: colors.error }} />
          </LineGroup>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg } });
