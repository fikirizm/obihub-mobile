import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { type } from "../theme/tokens";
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

  // T-0145 Design Lab: rozet zeminsizdir — nokta + yazı. plain (liste satırı sağı): hata/uyarı tonlu, diğerleri soluk;
  // varsayılan: yazı durum renginde.
  const tone: Record<StatusKind, string> = {
    success: colors.success,
    info: colors.primary,
    warning: colors.amber,
    error: colors.error,
    neutral: colors.textSecondary,
  };
  const fg = plain ? (kind === "error" ? colors.error : kind === "warning" ? colors.amber : colors.textSecondary) : tone[kind];
  return (
    <View style={[styles.plain, !plain && { alignSelf: "flex-start", paddingVertical: size === "sm" ? 1 : 3 }]}>
      <View style={[styles.dot, { backgroundColor: kind === "neutral" ? colors.textTertiary : tone[kind] }]} />
      <Text style={[type.caption, { color: fg, fontWeight: plain ? "500" : "600" }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plain: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
