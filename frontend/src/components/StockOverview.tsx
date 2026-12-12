// Dalga 2 / B2 — web "Stok" sayfasının mobil karşılığı (Ürünler ekranının başında, liste içi; gezinme değişmez).
// GET /stock/summary toplamları: Elde / Ayrılmış / Satılabilir. Altında açılır "Son stok hareketleri" (tüm ürünler).
// T-0142 madde 4: varsayılan tek satırlık katlanır bant (src/product-screen stockBand); dokununca tam kart açılır. Arama ve ürünler ilk ekranda.
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../auth/AuthProvider";
import { getStockSummary, type StockTotals } from "../api-urun-stok";
import { haptic } from "../haptics";
import { stockCountCells, stockCountsNote } from "../low-stock";
import { stockBand } from "../product-screen";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { ArrowRightIcon, PackageIcon } from "./Icons";
import { Skeleton } from "./Skeleton";
import { StockMovements } from "./StockMovements";

const fmt = (n: number) => Number(n || 0).toLocaleString("tr-TR");

export function StockOverview({ refreshKey = 0, onFilter }: { refreshKey?: number; onFilter?: (f: "out" | "low") => void }) {
  const { token } = useAuth();
  const { colors } = useTheme();
  const [totals, setTotals] = useState<StockTotals | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden">("loading");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [moveKey, setMoveKey] = useState(0);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const t = await getStockSummary(token);
      setTotals(t);
      setState(t ? "ready" : "hidden");
    } catch {
      // Web gibi: özet alınamazsa alan gösterilmez.
      setState((s) => (s === "ready" ? "ready" : "hidden"));
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);
  useFocusEffect(
    useCallback(() => {
      load();
      setMoveKey((k) => k + 1);
    }, [load])
  );

  if (state === "hidden") return null;

  const band = stockBand(totals);
  if (!expanded) {
    return (
      <Pressable
        testID="stock-band"
        onPress={() => {
          haptic.select();
          setExpanded(true);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        accessibilityLabel={`Stok özeti: ${band?.text || "yükleniyor"}. Ayrıntı için dokunun`}
        style={[styles.band, { borderBottomColor: colors.border }]}
      >
        <View style={styles.iconTile}>
          <PackageIcon size={18} color={band?.alert ? colors.amber : colors.textPrimary} />
        </View>
        {band ? (
          <Text style={[type.footnote, tabular, { color: colors.textPrimary, flex: 1, minWidth: 0, fontWeight: "600" }]} numberOfLines={1}>
            {band.text}
          </Text>
        ) : (
          <Skeleton width={180} height={12} style={{ flex: 1 }} />
        )}
        <View style={{ transform: [{ rotate: "90deg" }] }}>
          <ArrowRightIcon size={16} color={colors.textTertiary} />
        </View>
      </Pressable>
    );
  }

  const cells: { key: string; label: string; value: number; tone?: string }[] = totals
    ? [
        { key: "onhand", label: "Elde", value: totals.onHand },
        { key: "reserved", label: "Ayrılmış", value: totals.reserved, tone: totals.reserved > 0 ? colors.amber : undefined },
        { key: "sellable", label: "Satılabilir", value: totals.sellable, tone: colors.primary },
      ]
    : [];

  return (
    <View style={styles.wrap} testID="stock-overview">
      <View style={[styles.card, { borderBottomColor: colors.border }]}>
        <Pressable
          testID="stock-band-collapse"
          onPress={() => {
            haptic.select();
            setExpanded(false);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: true }}
          accessibilityLabel="Stok özetini daralt"
          style={styles.head}
        >
          <View style={styles.iconTile}>
            <PackageIcon size={18} color={colors.textPrimary} />
          </View>
          <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>Stok özeti</Text>
          {totals ? (
            <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{`${fmt(totals.products)} ürün`}</Text>
          ) : null}
          <View style={{ transform: [{ rotate: "-90deg" }] }}>
            <ArrowRightIcon size={16} color={colors.textTertiary} />
          </View>
        </Pressable>
        <View style={[styles.cells, { borderTopColor: colors.border }]}>
          {state === "loading"
            ? [0, 1, 2].map((i) => (
                <View key={i} style={styles.cell}>
                  <Skeleton width={48} height={11} />
                  <Skeleton width={64} height={22} style={{ marginTop: 6 }} />
                </View>
              ))
            : cells.map((c) => (
                <View key={c.key} style={styles.cell} testID={`stock-total-${c.key}`}>
                  <Text style={[type.caption, { color: colors.textSecondary }]}>{c.label}</Text>
                  <Text
                    style={[styles.big, tabular, { color: c.tone || colors.textPrimary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {fmt(c.value)}
                  </Text>
                </View>
              ))}
        </View>
        {totals && stockCountCells(totals.counts).length > 0 ? (
          <View style={[styles.cells, { borderTopColor: colors.border }]}>
            {stockCountCells(totals.counts).map((c) => (
              <Pressable
                key={c.key}
                testID={`stock-count-${c.key}`}
                disabled={!c.filter || !onFilter}
                onPress={() => c.filter && onFilter?.(c.filter)}
                accessibilityRole={c.filter && onFilter ? "button" : undefined}
                accessibilityLabel={`${c.label}: ${fmt(c.value)}`}
                style={styles.cell}
              >
                <Text style={[type.caption, { color: colors.textSecondary }]}>{c.label}</Text>
                <Text style={[styles.big, tabular, { color: c.value > 0 && c.key !== "low" ? colors.error : c.value > 0 ? colors.amber : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                  {fmt(c.value)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {totals && stockCountsNote(totals.counts) ? (
          <Text testID="stock-counts-note" style={[type.caption, styles.hint, { color: colors.textTertiary }]}>{stockCountsNote(totals.counts)}</Text>
        ) : null}
        {totals && totals.reserved > 0 ? (
          <Text style={[type.caption, styles.hint, { color: colors.textTertiary }]}>
            Ayrılmış: stoğu düşülmüş, henüz kargoya verilmemiş siparişler.
          </Text>
        ) : null}
        <Pressable
          testID="stock-moves-toggle"
          onPress={() => {
            haptic.select();
            setOpen((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={[styles.toggle, { borderTopColor: colors.border }]}
        >
          <Text style={[type.callout, { color: colors.primary, fontWeight: "600", flex: 1 }]}>
            {open ? "Son hareketleri gizle" : "Son stok hareketleri"}
          </Text>
          <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
            <ArrowRightIcon size={16} color={colors.primary} />
          </View>
        </Pressable>
      </View>
      {open ? (
        <View style={styles.moves}>
          <StockMovements
            token={token}
            productId=""
            title="Son stok hareketleri"
            pageSize={10}
            refreshKey={moveKey}
            onOpenProduct={(pid) => router.push({ pathname: "/products/[id]", params: { id: pid } })}
          />
          {/* 29 Kas: web Stok geçmişi eşdeğeri (depo, tür, dönem süzgeçli tam liste). */}
          <Pressable testID="stock-history-open" accessibilityRole="link" onPress={() => router.push("/stock-history" as any)} style={styles.allLink}>
            <Text style={[type.callout, { color: colors.primary, fontWeight: "600" }]}>Tüm stok geçmişi</Text>
            <ArrowRightIcon size={14} color={colors.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.sm },
  band: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 48, paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth * 2, marginBottom: spacing.sm },
  card: { borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  head: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 48, paddingVertical: spacing.xs },
  iconTile: { width: 22, alignItems: "center", justifyContent: "center" },
  cells: { flexDirection: "row", gap: 8, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  cell: { flex: 1, minWidth: 0, justifyContent: "space-between" },
  big: { fontSize: 22, fontWeight: "700", letterSpacing: -0.5, marginTop: 6 },
  hint: { paddingBottom: spacing.sm },
  toggle: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth * 2, minHeight: 44 },
  moves: { marginTop: spacing.sm, marginHorizontal: -spacing.lg },
  allLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, marginTop: spacing.xs },
});
