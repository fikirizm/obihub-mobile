// Sipariş ayrıntısının düz başlığı: kanal · no, müşteri adı, tutar, tarih ve durum (imza yüzeyi kullanılmaz).
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing, tabular, type } from "../../theme/tokens";
import { PressableScale } from "../KPICard";

export function OrderHead({ eyebrow, name, total, meta, badges, onNamePress }: { eyebrow: string; name: string; total: string; meta: string; badges: React.ReactNode; onNamePress: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[type.footnote, styles.eyebrow, { color: colors.textSecondary }]} numberOfLines={1}>
        {eyebrow.toLocaleUpperCase("tr-TR")}
      </Text>
      <PressableScale testID="hero-customer" onPress={onNamePress} accessibilityRole="button" accessibilityLabel={`${name}, Müşteri bilgileri`}>
        <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]} numberOfLines={2}>
          {name}
        </Text>
      </PressableScale>
      <Text testID="order-total" style={[styles.total, tabular, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
        {total}
      </Text>
      <Text style={[type.body, { color: colors.textSecondary }]}>{meta}</Text>
      <View style={styles.badges}>{badges}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.xxs },
  eyebrow: { fontWeight: "600", letterSpacing: 0.3 },
  name: { fontSize: 28, lineHeight: 33, fontWeight: "700", letterSpacing: -0.6, marginTop: 2 },
  total: { fontSize: 36, lineHeight: 44, fontWeight: "700", letterSpacing: -1, marginTop: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.xs },
});
