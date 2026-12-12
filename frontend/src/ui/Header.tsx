import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthProvider";
import { useNotifications } from "../notifications/store";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { BrandLogo } from "../brand/BrandLogo";
import { ArrowLeftIcon, BellIcon, ChevronDownIcon, LogoutIcon, MoonIcon, ObiMarkIcon, SunIcon } from "../components/Icons";
import { TopTint } from "./Gradient";
import { PressableScale } from "../components/KPICard";
import { SafeAnimatedView } from "../components/SafeAnimatedView";
import { useFeedback } from "./Feedback";

// Sekme ekranlarının üst çubuğu (T-0144 Design Lab): solda logo ve altında firma (dokununca Ayarlar); sağda tema, zil, çıkış
// (çıkış düşük vurgulu). Altında ekranın büyük başlığı; eyebrow/subtitle başlığın altında soluk tek satır.
// action: büyük başlığın sağındaki tek kısayol. title boşsa (Panel) başlık satırı çizilmez.
export function TabHeader({ title, eyebrow, subtitle, action }: { title: string; eyebrow?: string; subtitle?: string; action?: React.ReactNode; company?: string }) {
  const insets = useSafeAreaInsets();
  const { colors, mode, toggle } = useTheme();
  const { user, logout } = useAuth();
  const { unread } = useNotifications();
  const { confirm } = useFeedback();
  const lead = subtitle || eyebrow;

  const onLogout = async () => {
    const ok = await confirm({ title: "Çıkış yapılsın mı?", message: "Hesabınıza tekrar giriş yapmanız gerekir.", confirmLabel: "Çıkış yap", destructive: true });
    if (ok) await logout();
  };

  const btn = styles.tabIconBtn;
  const ink = colors.textPrimary;

  return (
    <View style={[styles.tabWrap, { paddingTop: Math.max(insets.top, 12) }]}>
      <TopTint />
      <View style={styles.barRow}>
        <PressableScale
          testID="header-profile"
          onPress={() => router.push("/settings")}
          accessibilityRole="button"
          accessibilityLabel={`${user?.company_name || "Firma"}, profil ve ayarlar`}
          style={styles.identity}
        >
          <BrandLogo height={24} />
          {user?.company_name ? (
            <View style={styles.firmRow}>
              <Text testID="header-company" style={[styles.firm, { color: colors.textSecondary }]} numberOfLines={1}>
                {user.company_name}
              </Text>
              <ChevronDownIcon size={13} color={colors.textSecondary} />
            </View>
          ) : null}
        </PressableScale>

        <PressableScale
          testID="header-theme-toggle"
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={mode === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
          style={btn}
        >
          {mode === "dark" ? <SunIcon size={21} color={ink} strokeWidth={1.7} /> : <MoonIcon size={21} color={ink} strokeWidth={1.7} />}
        </PressableScale>
        <PressableScale
          testID="header-notifications"
          onPress={() => router.push("/notifications")}
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Bildirimler, ${unread} okunmamış` : "Bildirimler"}
          style={btn}
        >
          <BellIcon size={21} color={ink} strokeWidth={1.7} />
          {unread > 0 ? <View testID="header-unread-dot" style={[styles.dot, { backgroundColor: colors.primary, borderColor: colors.background }]} /> : null}
        </PressableScale>
        <PressableScale testID="header-logout" onPress={onLogout} accessibilityRole="button" accessibilityLabel="Çıkış yap" style={[btn, { marginRight: -8 }]}>
          <LogoutIcon size={21} color={colors.textTertiary} strokeWidth={1.7} />
        </PressableScale>
      </View>

      {title ? (
        <SafeAnimatedView entering={FadeInDown.duration(300)} style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={[styles.h1, { color: colors.textPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            {action ? <View style={styles.titleAction}>{action}</View> : null}
          </View>
          {lead ? (
            <Text style={[type.footnote, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
              {lead}
            </Text>
          ) : null}
        </SafeAnimatedView>
      ) : null}
    </View>
  );
}

// İçeri girilen ekranların üst çubuğu (T-0144): geri · ortalı başlık · Obi. right verilirse Obi yerine o durur.
export function StackHeader({ title, subtitle, right, obi = true }: { title: string; subtitle?: string; right?: React.ReactNode; obi?: boolean }) {
  const insets = useSafeAreaInsets();
  const { colors, studio } = useTheme();
  return (
    <View style={[styles.stackWrap, { paddingTop: Math.max(insets.top, 12) }]}>
      <TopTint />
      <PressableScale
        testID="back-btn"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/dashboard"))}
        accessibilityRole="button"
        accessibilityLabel="Geri"
        style={styles.tabIconBtn}
      >
        <ArrowLeftIcon size={22} color={colors.textPrimary} strokeWidth={1.9} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0, alignItems: "center" }}>
        <Text accessibilityRole="header" style={[styles.stackTitle, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.caption, { color: colors.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.rightSlot}>
        {right ??
          (obi ? (
            <PressableScale testID="header-obi" onPress={() => router.push("/obi/new" as any)} accessibilityRole="button" accessibilityLabel="Obi'ye sor" style={styles.tabIconBtn}>
              <ObiMarkIcon colors={studio.obiText} size={22} />
            </PressableScale>
          ) : null)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  barRow: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 56 },
  identity: { flex: 1, minWidth: 0, justifyContent: "center", gap: 5, paddingVertical: 4 },
  firmRow: { flexDirection: "row", alignItems: "center", gap: 3, maxWidth: "92%" },
  firm: { fontSize: 12.5, fontWeight: "500", flexShrink: 1 },
  titleBlock: { marginTop: spacing.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48 },
  titleAction: { marginLeft: "auto" },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.9, flexShrink: 1 },
  stackWrap: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  stackTitle: { fontSize: 17, lineHeight: 22, fontWeight: "700", letterSpacing: -0.4 },
  tabIconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  rightSlot: { minWidth: 44, alignItems: "flex-end" },
  dot: { position: "absolute", top: 10, right: 11, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
});
