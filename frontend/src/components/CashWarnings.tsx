import React from "react";
import { View } from "react-native";
import { cashWarnings, type WarnAccount } from "../cash-warnings";
import { GUTTER, Notice } from "../ui/Studio";
import { formatMoney } from "../utils";

// T-0145: kasa uyarıları zeminsiz Notice satırı (anlam rengi yalnız simgede), sayfa kenar boşluğunda.
export function CashWarnings({ accounts }: { accounts: WarnAccount[] }) {
  const items = cashWarnings(accounts, formatMoney);
  if (!items.length) return null;
  return (
    <View style={{ marginHorizontal: GUTTER }}>
      {items.map((w) => (
        <Notice key={w.key} testID={`cash-warning-${w.key}`} tone="warn" title={w.title} text={w.text} />
      ))}
    </View>
  );
}
