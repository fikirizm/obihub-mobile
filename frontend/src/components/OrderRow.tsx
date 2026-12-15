import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { displayOrderNo, displayOrderStatus, formatTry, providerLabel, relativeDateLabel, statusKindFromOrder } from "../utils";
import type { Order } from "../types";
import { rememberOrderRow } from "../api-siparis";
import { returnBadge } from "../recurring";
import { PressableScale } from "./KPICard";
import { PlatformLogo } from "./PlatformLogo";
import { awaitingTransfer, TRANSFER_LABEL } from "../web-order";
import { StatusBadge } from "./StatusBadge";

export function orderProvider(o: Order) {
  return String(o.integration_provider || o.provider || o.channel || "");
}

// Tüm sipariş listelerinde kullanılan satır.
// divider eski çağrılar için kabul edilir; çizgi satırın altındadır (last: son satırda çizgi yok).
export function OrderRow({ order, flagInvoice, last }: { order: Order; divider?: boolean; flagInvoice?: boolean; last?: boolean }) {
  const { colors } = useTheme();
  const provider = orderProvider(order);
  const status = displayOrderStatus(order, provider);
  // Elle ilerletilmiş ama parası gelmemiş web siparişi: durumun yanında ayrıca "Havale bekleniyor" (web liste rozeti).
  const transfer = awaitingTransfer(order as any) && status !== TRANSFER_LABEL;
  const amount = formatTry(order.total_amount || 0);
  const kind = statusKindFromOrder(order, provider);
  // Dalga 5a: pazaryeri iade talebi işareti (sipariş durumu ve stok değişmez).
  const ret = returnBadge(order as any);
  // Sıradaki adım gruplarında kesilemeyen fatura satırda belirtilir.
  const invoiceFailed = flagInvoice && Boolean((order as any).invoice_error && !(order as any).local_invoice_id);
  return (
    <PressableScale
      testID={`order-row-${order.id}`}
      onPress={() => {
        // Detay ucu bazı alanları atar; detay ekranı bu satırla birleştirir.
        rememberOrderRow(order);
        router.push({ pathname: "/orders/[id]", params: { id: order.id, provider } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${providerLabel(provider)} siparişi ${displayOrderNo(order)}, ${order.customer_name || "müşteri"}, ${amount}, ${status}${transfer ? `, ${TRANSFER_LABEL}` : ""}`}
    >
      {/* T-0144 Design Lab: ince çizgili satır; çerçeveli kanal logosu, sağda tutar ve noktalı durum. */}
      <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }]}>
        <PlatformLogo provider={provider} framed />
        <View style={styles.body}>
          <View style={styles.line}>
            <Text style={[styles.name, styles.grow, { color: colors.textPrimary }]} numberOfLines={1}>
              {order.customer_name || "Müşteri"}
            </Text>
            <Text style={[styles.amount, tabular, styles.fixed, { color: colors.textPrimary }]} numberOfLines={1}>
              {amount}
            </Text>
          </View>
          <View style={styles.line}>
            <Text style={[type.caption, tabular, styles.grow, { color: invoiceFailed ? colors.error : colors.textSecondary }]} numberOfLines={1} ellipsizeMode="middle">
              {invoiceFailed ? "Fatura kesilemedi" : `#${displayOrderNo(order)} · ${relativeDateLabel(order)}`}
            </Text>
            <View style={[styles.fixed, { flexDirection: "row", gap: 6, maxWidth: "68%" }]}>
              {ret ? <StatusBadge label={ret.label} kind={ret.kind} size="sm" plain /> : null}
              {transfer ? <StatusBadge label={TRANSFER_LABEL} kind="warning" size="sm" plain /> : null}
              <StatusBadge label={status} kind={kind} size="sm" plain />
            </View>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 12, minHeight: 66 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  amount: { fontSize: 14, fontWeight: "700", letterSpacing: -0.2 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  grow: { flex: 1, minWidth: 0 },
  fixed: { flexShrink: 0 },
});
