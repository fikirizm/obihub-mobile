import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { FadeIn, FadeInDown, FadeInUp } from "react-native-reanimated";
import { SafeAnimatedView } from "../src/components/SafeAnimatedView";
import { router } from "expo-router";
import { useAuth } from "../src/auth/AuthProvider";
import { loginErrorText } from "../src/login-errors";
import { useTheme } from "../src/theme/ThemeProvider";
import { hitTarget, radius, spacing, type } from "../src/theme/tokens";
import { Button } from "../src/ui/Button";
import { PressableScale } from "../src/components/KPICard";
import { AlertIcon, MoonIcon, SunIcon } from "../src/components/Icons";
import { BrandLogo } from "../src/brand/BrandLogo";
import { TopTint } from "../src/ui/Gradient";

export default function Index() {
  const { token, bootLoading, login } = useAuth();
  const { colors, mode, toggle } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Şifre süresi doldu / çok fazla deneme: hata kutusunda "Şifremi unuttum" düğmesi (e-postayla dolu sıfırlama).
  const [errorReset, setErrorReset] = useState(false);
  const openReset = () => router.push({ pathname: "/forgot-password", params: email.trim() ? { email: email.trim().toLowerCase() } : {} });
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const navigated = useRef(false);

  useEffect(() => {
    if (!bootLoading && token && !navigated.current) {
      navigated.current = true;
      router.replace("/(tabs)/dashboard");
    }
  }, [bootLoading, token]);

  // Hide login form once we know the user is authenticated to avoid flash
  if (!bootLoading && token) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    setErrorReset(false);
    try {
      // Yönlendirmeyi yukarıdaki effect yapar; burada ikinci kez yapılmaz.
      const r = await login(email.trim(), password);
      // Yeni cihaz: e-posta kodu ekranı (güvenilir cihazda oturum doğrudan açılır).
      if (r?.verify) {
        router.push({ pathname: "/verify-code", params: { email: r.verify.email, resendAfter: String(r.verify.resendAfter), message: r.verify.message || "" } });
      }
    } catch (e: any) {
      // Sunucunun makine okunur kodu (INVALID_CREDENTIALS, ACCOUNT_SUSPENDED, LOGIN_LOCKED…) ile Türkçe metin.
      const view = loginErrorText(e);
      setError(view.text);
      setErrorReset(view.reset);
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = (focused: boolean) => [
    styles.input,
    {
      backgroundColor: colors.surface,
      color: colors.textPrimary,
      borderColor: focused ? colors.primary : colors.border,
    },
  ];

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="login-screen">
      {/* T-0144 E: sayfa üstünde hafif marka ışıması (Design Lab). */}
      <TopTint height={420} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <SafeAnimatedView entering={FadeIn.duration(500)} style={styles.topBar}>
            {/* Resmî logo (koyu temada beyaz). */}
            <BrandLogo height={28} />
            <PressableScale
              onPress={toggle}
              testID="theme-toggle"
              accessibilityRole="button"
              accessibilityLabel={mode === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
              style={styles.themeBtn}
            >
              {mode === "dark" ? <SunIcon size={21} color={colors.textPrimary} strokeWidth={1.7} /> : <MoonIcon size={21} color={colors.textPrimary} strokeWidth={1.7} />}
            </PressableScale>
          </SafeAnimatedView>

          <SafeAnimatedView entering={FadeInDown.delay(80).duration(500)} style={styles.heroBlock}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>Bağlayın, eşitleyin, büyütün</Text>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
              Tüm pazaryerleriniz tek panelde
            </Text>
            <Text style={[type.callout, styles.heroSub, { color: colors.textSecondary }]}>
              Trendyol, Hepsiburada, n11 ve WooCommerce siparişlerinizi, faturalarınızı ve raporlarınızı tek yerden yönetin.
            </Text>
          </SafeAnimatedView>

          <SafeAnimatedView
            entering={FadeInUp.delay(160).duration(550)}
            style={styles.card}
          >
            <Text style={[type.caption, styles.formLabel, { color: colors.textSecondary }]}>E-posta</Text>
            <TextInput
              testID="login-email-input"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              autoComplete="email"
              accessibilityLabel="E-posta"
              placeholder="ornek@firma.com"
              placeholderTextColor={colors.textTertiary}
              onFocus={() => setEmailFocused(true)}
              onBlur={() => setEmailFocused(false)}
              style={inputStyle(emailFocused)}
            />

            <Text style={[type.caption, styles.formLabel, { color: colors.textSecondary, marginTop: spacing.sm }]}>Şifre</Text>
            <TextInput
              testID="login-password-input"
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textTertiary}
              secureTextEntry
              textContentType="password"
              autoComplete="current-password"
              accessibilityLabel="Şifre"
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
              style={inputStyle(passwordFocused)}
            />

            {error ? (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={styles.errorBox}
              >
                <AlertIcon size={17} color={colors.error} />
                <View style={styles.errorBody}>
                  <Text style={[type.footnote, styles.errorText, { color: colors.error }]}>{error}</Text>
                  {errorReset ? (
                    <Button testID="login-reset-password" size="sm" variant="secondary" label="Şifremi unuttum" onPress={openReset} style={styles.resetBtn} />
                  ) : null}
                </View>
              </View>
            ) : null}

            <Button
              label="Giriş yap"
              onPress={handleSubmit}
              testID="login-submit-button"
              busy={submitting}
              style={styles.submitBtn}
            />

            {/* Hata kutusunda aynı düğme varken ikinci kez gösterilmez. */}
            {!errorReset ? (
              <PressableScale onPress={openReset} accessibilityRole="link" style={styles.forgotBtn}>
                <Text style={[type.callout, styles.forgotText, { color: colors.textSecondary }]}>Şifremi unuttum</Text>
              </PressableScale>
            ) : null}

            <Text style={[type.caption, styles.legal, { color: colors.textTertiary }]}>
              Devam ederek ObiHub Hizmet Şartlarını kabul etmiş olursunuz.
            </Text>
          </SafeAnimatedView>

          <SafeAnimatedView entering={FadeIn.delay(360).duration(500)} style={styles.footer}>
            <Text style={[type.caption, { color: colors.textTertiary }]}>© {new Date().getFullYear()} ObiHub</Text>
          </SafeAnimatedView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  resetBtn: { alignSelf: "flex-start", marginTop: spacing.sm },
  wrap: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: Platform.OS === "ios" ? spacing.huge : spacing.xxl,
    paddingBottom: spacing.huge,
  },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xxl, minHeight: hitTarget },
  themeBtn: { width: hitTarget, height: hitTarget, alignItems: "center", justifyContent: "center", marginRight: -10 },
  heroBlock: { gap: 6, marginBottom: spacing.lg },
  eyebrow: { fontSize: 13, fontWeight: "700", letterSpacing: -0.1 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "700", letterSpacing: -1 },
  heroSub: { marginTop: 2 },
  card: { marginTop: spacing.sm },
  formLabel: { marginBottom: 6, fontWeight: "600" },
  input: {
    height: 50,
    borderRadius: 13,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontWeight: "500",
    borderWidth: 1,
  },
  errorBox: { marginTop: spacing.sm, flexDirection: "row", alignItems: "flex-start", gap: spacing.xs, paddingVertical: spacing.xs },
  errorBody: { flex: 1, minWidth: 0 },
  errorText: { fontWeight: "600" },
  submitBtn: { marginTop: spacing.lg },
  forgotBtn: { alignItems: "center", justifyContent: "center", minHeight: hitTarget, marginTop: spacing.xs },
  forgotText: { fontWeight: "600" },
  legal: { textAlign: "center", marginTop: spacing.xs },
  footer: { alignItems: "center", marginTop: spacing.xl },
});
