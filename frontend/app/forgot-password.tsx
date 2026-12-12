import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeInDown } from "react-native-reanimated";
import { SafeAnimatedView } from "../src/components/SafeAnimatedView";
import { useTheme } from "../src/theme/ThemeProvider";
import { hitTarget, radius, spacing, tabular, type } from "../src/theme/tokens";
import { PressableScale } from "../src/components/KPICard";
import { AlertIcon, ArrowLeftIcon, CheckIcon } from "../src/components/Icons";
import { Button } from "../src/ui/Button";
import { BrandLogo } from "../src/brand/BrandLogo";
import { TopTint } from "../src/ui/Gradient";
import { confirmPasswordReset, requestPasswordReset } from "../src/api";
import { PASSWORD_HINT, passwordProblem, requestCodeErrorText, resetErrorText } from "../src/password-rule";

type Step = "email" | "code";

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("email");
  // Giriş ekranından (ör. şifre süresi doldu) e-postayla dolu açılır.
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(() => (typeof params.email === "string" ? params.email : ""));
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleRequestCode = async () => {
    if (!email.trim()) {
      setError("E-posta adresinizi girin.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim().toLowerCase());
      setStep("code");
    } catch (e: any) {
      setError(requestCodeErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!code.trim()) {
      setError("Doğrulama kodunu girin.");
      return;
    }
    const weak = passwordProblem(newPassword, email);
    if (weak) {
      setError(weak);
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setError("Şifreler eşleşmiyor.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await confirmPasswordReset(email.trim().toLowerCase(), code.trim(), newPassword);
      setSuccess(true);
    } catch (e: any) {
      setError(resetErrorText(e));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <TopTint height={420} />
        <View style={styles.center}>
          <View style={[styles.successBadge, { borderColor: colors.border }]}>
            <CheckIcon size={30} color={colors.primary} />
          </View>
          <Text accessibilityRole="header" style={[styles.h1, styles.centerText, { color: colors.textPrimary }]}>
            Şifreniz güncellendi
          </Text>
          <Text style={[type.callout, styles.centerText, { color: colors.textSecondary }]}>
            Yeni şifrenizle giriş yapabilirsiniz.
          </Text>
          <Button label="Giriş yap" onPress={() => router.replace("/")} style={styles.successBtn} />
        </View>
      </View>
    );
  }

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border },
  ];
  const labelStyle = [type.caption, styles.label, { color: colors.textSecondary }];
  const errorBox = error ? (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorBox}>
      <AlertIcon size={17} color={colors.error} />
      <Text style={[type.footnote, styles.errorText, { color: colors.error, flex: 1, minWidth: 0 }]}>{error}</Text>
    </View>
  ) : null;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* T-0144 E: hafif marka ışıması; geri · resmî logo; büyük başlık; ince çerçeveli alanlar; tek gradyanlı ana düğme. */}
      <TopTint height={420} />
      {/* StackHeader ile aynı görünüm; geri düğmesi kod adımında e-posta adımına döndüğü için yerel. */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
        <PressableScale
          onPress={() => (step === "code" ? setStep("email") : router.back())}
          accessibilityRole="button"
          accessibilityLabel="Geri"
          style={styles.iconBtn}
        >
          <ArrowLeftIcon size={22} color={colors.textPrimary} strokeWidth={1.9} />
        </PressableScale>
        <View style={styles.headerTitle}>
          <BrandLogo height={24} />
        </View>
        <View style={styles.headerRight} />
      </View>

      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <SafeAnimatedView
            entering={FadeInDown.duration(400)}
            style={styles.card}
          >
            <Text accessibilityRole="header" style={[styles.h1, { color: colors.textPrimary }]} numberOfLines={2}>
              {step === "email" ? "Şifremi unuttum" : "Kodu doğrulayın"}
            </Text>
            {step === "email" ? (
              <>
                <Text style={[type.callout, styles.desc, { color: colors.textSecondary }]}>
                  Hesabınıza bağlı e-posta adresini girin. Şifre sıfırlama kodu gönderilecektir.
                </Text>
                <Text style={labelStyle}>E-posta</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  accessibilityLabel="E-posta"
                  placeholder="ornek@firma.com"
                  placeholderTextColor={colors.textTertiary}
                  style={inputStyle}
                />
                {errorBox}
                <Button label="Kod gönder" onPress={handleRequestCode} busy={loading} style={styles.submitBtn} />
              </>
            ) : (
              <>
                <Text style={[type.callout, styles.desc, { color: colors.textSecondary }]}>
                  <Text style={styles.strong}>{email}</Text> adresine gönderilen 6 haneli kodu ve yeni şifrenizi girin.
                </Text>
                <Text style={labelStyle}>Doğrulama kodu</Text>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  accessibilityLabel="Doğrulama kodu"
                  placeholder="123456"
                  placeholderTextColor={colors.textTertiary}
                  maxLength={6}
                  style={[inputStyle, tabular]}
                />
                <Text style={[labelStyle, styles.labelGap]}>Yeni şifre</Text>
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  accessibilityLabel="Yeni şifre"
                  accessibilityHint={PASSWORD_HINT}
                  placeholder="En az 12 karakter"
                  placeholderTextColor={colors.textTertiary}
                  style={inputStyle}
                  testID="reset-new-password"
                />
                <Text testID="reset-password-rule" style={[type.caption, { color: colors.textTertiary, marginTop: 6 }]}>
                  {`${PASSWORD_HINT}. E-posta adresinizin ya da adınızın bir bölümünü içeremez; son 10 şifrenizden biri olamaz.`}
                </Text>
                <Text style={[labelStyle, styles.labelGap]}>Yeni şifre (tekrar)</Text>
                <TextInput
                  value={newPasswordConfirm}
                  onChangeText={setNewPasswordConfirm}
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  accessibilityLabel="Yeni şifre, tekrar"
                  placeholder="Şifreyi tekrar girin"
                  placeholderTextColor={colors.textTertiary}
                  style={inputStyle}
                />
                {errorBox}
                <Button
                  label="Şifreyi güncelle"
                  onPress={handleConfirm}
                  busy={loading}
                  style={styles.submitBtn}
                />
                <PressableScale
                  onPress={handleRequestCode}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: loading }}
                  style={styles.resendBtn}
                >
                  <Text style={[type.callout, styles.strongLink, { color: colors.textSecondary }]}>Kodu tekrar gönder</Text>
                </PressableScale>
              </>
            )}
          </SafeAnimatedView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.xs },
  centerText: { textAlign: "center" },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.9, marginBottom: spacing.xs },
  successBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  successBtn: { alignSelf: "stretch", marginTop: spacing.md },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerTitle: { flex: 1, minWidth: 0, alignItems: "center" },
  headerRight: { minWidth: hitTarget },
  iconBtn: {
    width: hitTarget,
    height: hitTarget,
    marginLeft: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.huge },
  card: { paddingTop: spacing.md },
  desc: { marginBottom: spacing.md },
  strong: { fontWeight: "700" },
  label: { marginBottom: 6, fontWeight: "600" },
  labelGap: { marginTop: spacing.sm },
  input: {
    height: 50,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  errorBox: { marginTop: spacing.sm, flexDirection: "row", alignItems: "flex-start", gap: spacing.xs, paddingVertical: spacing.xs },
  errorText: { fontWeight: "600" },
  submitBtn: { marginTop: spacing.lg },
  resendBtn: { alignItems: "center", justifyContent: "center", minHeight: hitTarget, marginTop: spacing.xs },
  strongLink: { fontWeight: "600" },
});
