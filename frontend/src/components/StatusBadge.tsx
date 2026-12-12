import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius, type } from "../theme/tokens";
import type { StatusKind } from "../utils";

export function StatusBadge({
  label,
  kind = "neutral",
  size = "md",
  plain,
}: {
  label: string;
  kind?: StatusKind;
  size?: "sm" | "md";
  // T-0144: zeminsiz nokta + yazı (liste satırının sağında); hata/uyarı yazısı tonlu, diğerleri soluk.
  plain?: boolean;
}) {
  const { colors } = useTheme();

  const colorMap: Record<StatusKind, { bg: string; fg: string; dot: string }> = {
    success: { bg: colors.successBg, fg: colors.success, dot: colors.success },
    info: { bg: colors.infoBg, fg: colors.info, dot: colors.info },
    warning: { bg: colors.warningBg, fg: colors.warning, dot: colors.warning },
    error: { bg: colors.errorBg, fg: colors.error, dot: colors.error },
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary, dot: colors.textTertiary },
  };

  const c = colorMap[kind];
  if (plain) {
    const fg = kind === "error" ? colors.error : kind === "warning" ? colors.amber : colors.textSecondary;
    return (
      <View style={styles.plain}>
        <View style={[styles.dot, { backgroundColor: kind === "neutral" ? colors.textTertiary : c.dot }]} />
        <Text style={[type.caption, { color: fg, fontWeight: "500" }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  }
  const pad = size === "sm" ? { px: 8, py: 3 } : { px: 10, py: 5 };

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: c.bg,
          paddingHorizontal: pad.px,
          paddingVertical: pad.py,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: c.dot }]} />
      <Text style={[type.caption, { color: c.fg, fontWeight: "600", letterSpacing: 0.1 }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plain: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    gap: 6,
    alignSelf: "flex-start",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
