import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { cashWarnings, type WarnAccount } from "../cash-warnings";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { formatMoney } from "../utils";

export function CashWarnings({ accounts }: { accounts: WarnAccount[] }) {
  const { colors } = useTheme();
  return (
    <>
      {cashWarnings(accounts, formatMoney).map((w) => (
        <View key={w.key} testID={`cash-warning-${w.key}`} style={[styles.box, { backgroundColor: colors.warningBg }]}>
          <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{w.title}</Text>
          <Text style={[type.footnote, { color: colors.textSecondary, marginTop: 2 }]}>{w.text}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.lg, marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.lg },
});
