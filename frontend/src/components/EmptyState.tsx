import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { PressableScale } from "./KPICard";
import { FadeInDown, SafeAnimatedView } from "./SafeAnimatedView";
import { radius, spacing, type } from "../theme/tokens";

type EmptyStateProps = {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

// Boş liste ve "kayıt yok" durumları: turkuaz zeminli daire simge, tek net cümle, isteğe bağlı tek sonraki adım.
export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <SafeAnimatedView entering={FadeInDown.duration(380)} style={styles.wrap}>
      <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>{icon}</View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <Text style={[styles.desc, { color: colors.textSecondary }]}>{description}</Text>
      {actionLabel && onAction ? (
        <PressableScale
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={[styles.actionBtn, { backgroundColor: colors.primarySoft }]}
        >
          <Text style={[type.bodyStrong, { color: colors.primaryStrong }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </SafeAnimatedView>
  );
}

const ICON = 76;

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xxl },
  iconWrap: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  title: { ...type.title, marginBottom: spacing.xs, textAlign: "center" },
  desc: { ...type.body, textAlign: "center", maxWidth: 300 },
  actionBtn: { marginTop: spacing.xl, height: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", maxWidth: "100%" },
});
