// D1 — Panel'deki "Hızlı satış" kısayolu (PM kararı 12 Kas 2026). Yalnız fatura/kasa yönetme yetkisinde görünür.
// T-0088: tam genişlikte dolu birincil düğme (turkuaz); davranış aynı.
import React from "react";
import { router } from "expo-router";
import { useTheme } from "../theme/ThemeProvider";
import { spacing } from "../theme/tokens";
import { Button } from "../ui/Button";
import { BarcodeIcon } from "./Icons";

export function QuickSaleCard() {
  const { colors } = useTheme();
  return (
    <Button
      testID="quick-sale-card"
      label="Hızlı satış"
      accessibilityLabel="Hızlı satış: barkod okut, sepete ekle, tahsil et"
      icon={<BarcodeIcon size={22} color={colors.onPrimary} />}
      onPress={() => router.push("/pos")}
      style={{ marginHorizontal: spacing.lg, marginTop: spacing.md }}
    />
  );
}
