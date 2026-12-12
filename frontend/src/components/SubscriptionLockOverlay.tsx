import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { useAuth } from "../auth/AuthProvider";
import { INACTIVE_TEXT } from "../store-safe";
import { useTheme } from "../theme/ThemeProvider";
import { fontWeight, spacing } from "../theme/tokens";
import { ClockIcon } from "./Icons";
import { Button } from "../ui/Button";

// Etkin olmayan hesapta her veri çağrısı 403 döner. Boş ekranlar yerine nötr bir açıklama gösterir.
// Uygulama içinde satın alma sunulmaz; dışarı yönlendiren cümle de yok (App Store 3.1.1/3.1.3, PM 28 Kas).
export function SubscriptionLockOverlay() {
  const { token, subscriptionLock, retrySubscription, logout } = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const pathname = usePathname() || "";

  if (!token || !subscriptionLock) return null;
  // Kilitte destek ekranları açık kalır (sunucu da bu uçlara izin verir).
  if (/^\/support(\/|$)/.test(pathname)) return null;

  const retry = async () => {
    setBusy(true);
    try {
      await retrySubscription();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      testID="subscription-lock"
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
    >
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <ClockIcon size={26} color={colors.warning} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {INACTIVE_TEXT}
        </Text>

        <Button testID="subscription-lock-retry" label="Tekrar dene" onPress={retry} busy={busy} style={{ alignSelf: "stretch" }} />
        <Button testID="subscription-lock-support" variant="secondary" label="Destek" onPress={() => router.push("/support")} style={styles.secondaryBtn} />
        <Button testID="subscription-lock-logout" variant="secondary" label="Çıkış yap" onPress={() => logout()} style={styles.secondaryBtn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  card: {
    width: "100%",
    maxWidth: 420,
    paddingVertical: spacing.xl,
    alignItems: "center",
  },
  iconWrap: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: { fontSize: 20, fontWeight: fontWeight.bold, letterSpacing: -0.4, textAlign: "center", marginBottom: spacing.lg },
  secondaryBtn: { alignSelf: "stretch", marginTop: spacing.sm },
});
