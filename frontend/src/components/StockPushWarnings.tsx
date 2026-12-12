// Mağaza düzeyinde duran stok gönderimi (sunucu stock_push_warning; ör. Amazon SP-API Listings yetkisi yok).
// Web karşılığı: ProductStockListPage.js "stock-push-warnings". Her mağaza bir kez, adıyla.
import React from "react";
import { View } from "react-native";
import { storeStockWarnings } from "../amazon-stock-push";
import { Notice } from "../ui/Studio";
import type { ChannelRef } from "../types";

export function StockPushWarnings({ channels, style }: { channels: ChannelRef[]; style?: any }) {
  const items = storeStockWarnings(channels);
  if (!items.length) return null;
  return (
    <View testID="stock-push-warnings" accessibilityRole="alert" style={style}>
      {items.map((w, i) => (
        <Notice key={w.id} testID={`stock-push-warning-${w.id}`} tone="warn" text={w.text} last={i === items.length - 1} />
      ))}
    </View>
  );
}
