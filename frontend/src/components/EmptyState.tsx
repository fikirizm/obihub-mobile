import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Button } from "../ui/Button";
import { neutralIcon } from "./InlineEmpty";
import { FadeInDown, SafeAnimatedView } from "./SafeAnimatedView";
import { spacing, type } from "../theme/tokens";

type EmptyStateProps = {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

// Boş liste ve "kayıt yok" durumları (T-0145 Design Lab): zeminsiz nötr simge, tek net cümle, isteğe bağlı tek sonraki adım.
export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <SafeAnimatedView entering={FadeInDown.duration(380)} style={styles.wrap}>
      <View style={styles.iconWrap}>{neutralIcon(icon, colors.textTertiary)}</View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <Text style={[styles.desc, { color: colors.textSecondary }]}>{description}</Text>
      {actionLabel && onAction ? (
        <Button variant="secondary" label={actionLabel} onPress={onAction} style={styles.actionBtn} />
      ) : null}
    </SafeAnimatedView>
  );
}

const ICON = 56;

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xxl },
  iconWrap: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5, marginBottom: spacing.xs, textAlign: "center" },
  desc: { ...type.body, textAlign: "center", maxWidth: 300 },
  actionBtn: { marginTop: spacing.xl, minWidth: 180 },
});
