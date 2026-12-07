import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { useAuth } from "../auth/AuthProvider";
import { INACTIVE_TEXT } from "../store-safe";
import { useTheme } from "../theme/ThemeProvider";
import { fontWeight, radius, spacing } from "../theme/tokens";
import { ClockIcon } from "./Icons";
import { PressableScale } from "./KPICard";
import { Button } from "../ui/Button";

// Etkin olmayan hesapta her veri çağrısı 403 döner. Boş ekranlar yerine nötr bir açıklama gösterir.
// Uygulama içinde satın alma sunulmaz; dışarı yönlendiren cümle de yok (App Store 3.1.1/3.1.3, PM 28 Kas).
export function SubscriptionLockOverlay() {
  const { token, subscriptionLock, retrySubscription, logout } = useAuth();
  const { colors, shadows } = useTheme();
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
      style={[
        StyleSheet.absoluteFill,
        styles.wrap,
        { backgroundColor: colors.background, paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <View style={[styles.card, { backgroundColor: colors.surface }, shadows.md]}>
        <View style={[styles.iconWrap, { backgroundColor: colors.warningBg }]}>
          <ClockIcon size={26} color={colors.warning} />
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {INACTIVE_TEXT}
        </Text>

        <Button testID="subscription-lock-retry" label="Tekrar dene" onPress={retry} busy={busy} style={{ alignSelf: "stretch" }} />
        <PressableScale testID="subscription-lock-support" onPress={() => router.push("/support")} style={[styles.secondaryBtn, { borderColor: colors.border }]}>
          <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>Destek</Text>
        </PressableScale>
        <PressableScale
          testID="subscription-lock-logout"
          onPress={() => logout()}
          style={[styles.secondaryBtn, { borderColor: colors.border }]}
        >
          <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>Çıkış yap</Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  card: {
    width: "100%",
    maxWidth: 420,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: "center",
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: { fontSize: 20, fontWeight: fontWeight.bold, letterSpacing: -0.4, textAlign: "center", marginBottom: spacing.lg },
  secondaryBtn: {
    alignSelf: "stretch",
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  secondaryBtnText: { fontSize: 16, fontWeight: fontWeight.semibold },
});
