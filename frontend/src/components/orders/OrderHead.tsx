// Sipariş ayrıntısının başlığı (T-0144 Design Lab): çerçeveli kanal logosu · "Kanal · #no" · tarih; büyük tutar (kuruş küçük);
// altında durum (noktalı, zeminsiz) ve müşteri adı (dokununca müşteri bölümüne kayar).
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/tokens";
import { PressableScale } from "../KPICard";
import { PlatformLogo } from "../PlatformLogo";
import { BigAmount } from "../../ui/Studio";

export function OrderHead({
  eyebrow,
  name,
  total,
  amount,
  meta,
  badges,
  onNamePress,
  provider,
  date,
}: {
  eyebrow: string;
  name: string;
  total: string;
  amount: number;
  meta: string;
  badges: React.ReactNode;
  onNamePress: () => void;
  provider: string;
  date: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <PlatformLogo provider={provider} framed />
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]} numberOfLines={1}>
          {eyebrow}
        </Text>
        <Text style={[styles.date, { color: colors.textSecondary }]} numberOfLines={1}>
          {date}
        </Text>
      </View>
      <View testID="order-total" accessible accessibilityLabel={`Toplam ${total}`}>
        <BigAmount value={amount} size={44} />
      </View>
      <View style={styles.badges}>{badges}</View>
      <PressableScale testID="hero-customer" onPress={onNamePress} accessibilityRole="button" accessibilityLabel={`${name}, Müşteri bilgileri`}>
        <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]} numberOfLines={2}>
          {name}
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{`  ·  ${meta}`}</Text>
        </Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.xxs },
  top: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  eyebrow: { flex: 1, fontSize: 13, fontWeight: "500" },
  date: { fontSize: 12.5, fontWeight: "500" },
  name: { fontSize: 16, lineHeight: 22, fontWeight: "600", letterSpacing: -0.3, marginTop: 8 },
  meta: { fontSize: 13, fontWeight: "500" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
});
