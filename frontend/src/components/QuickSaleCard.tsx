// D1 — Panel'deki "Hızlı satış" kısayolu (PM kararı 12 Kas 2026). Yalnız fatura/kasa yönetme yetkisinde görünür.
// T-0088: tam genişlikte dolu birincil düğme (turkuaz); davranış aynı.
import React from "react";
import { StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { BarcodeIcon } from "./Icons";
import { PressableScale } from "./KPICard";

export function QuickSaleCard() {
  const { colors } = useTheme();
  return (
    <PressableScale
      testID="quick-sale-card"
      onPress={() => router.push("/pos")}
      accessibilityRole="button"
      accessibilityLabel="Hızlı satış: barkod okut, sepete ekle, tahsil et"
      style={[styles.btn, { backgroundColor: colors.primary }]}
    >
      <BarcodeIcon size={22} color={colors.onPrimary} />
      <Text style={[type.headline, { color: colors.onPrimary }]}>Hızlı satış</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.md, minHeight: 50, borderRadius: 14 },
});
