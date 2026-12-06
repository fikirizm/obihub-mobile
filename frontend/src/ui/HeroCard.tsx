import React, { useId } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";
import { palette, radius, spacing } from "../theme/tokens";

// Koyu gradyanlı vurgu kartı. Her iki temada da koyu zeminlidir; içindeki yazılar ON_HERO renklerini kullanır.
export const ON_HERO = { text: "#FFFFFF", soft: "#CBD5E1", faint: "rgba(255,255,255,0.14)", live: "#21C6C7", ink: "#0B1220" };

const TONES = {
  // İmza yüzeyi: koyu lacivert taban + sağ üstte turkuaz ışık (iki temada da koyu; tema belirteçlerinden okunur).
  brand: { from: "#13213A", to: "#0B1424", glow: "#21C6C7" },
  blue: { from: "#1E3A8A", to: "#0B1220", glow: "#60A5FA" },
  emerald: { from: "#065F46", to: "#06201A", glow: "#34D399" },
  violet: { from: "#4C1D95", to: "#140B2E", glow: "#A78BFA" },
};

export function HeroCard({ tone = "brand", children, style }: { tone?: keyof typeof TONES; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { shadows, mode } = useTheme();
  const t = tone === "brand" ? { from: palette[mode].heroGradientStart, to: palette[mode].heroGradientEnd, glow: palette[mode].accentGlow } : TONES[tone];
  // Kimlik her kart için benzersizdir: web'de aynı kimlikli iki gradyan (ör. liste ve detay ekranı birlikte açıkken) çakışır.
  const id = `hero-${tone}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // Gölge dış kutuda, kırpma iç kutuda: iOS aynı kutuda ikisini birlikte çizmez.
  return (
    <View style={[styles.shadowWrap, { backgroundColor: t.to }, shadows.lg, style]}>
      <View style={styles.card}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={t.from} />
                <Stop offset="1" stopColor={t.to} />
              </LinearGradient>
              <RadialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={t.glow} stopOpacity={tone === "brand" ? (mode === "dark" ? "0.30" : "0.34") : "0.28"} />
                <Stop offset="1" stopColor={t.glow} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-bg)`} />
            <Circle cx="100%" cy="0%" r="190" fill={`url(#${id}-glow)`} />
          </Svg>
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowWrap: { marginHorizontal: spacing.lg, borderRadius: radius.xxl },
  card: { borderRadius: radius.xxl, padding: spacing.lg, overflow: "hidden" },
});
