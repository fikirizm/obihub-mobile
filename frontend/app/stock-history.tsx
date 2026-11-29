// Stok geçmişi — GET /stock/history (depo, hareket türü grubu, dönem, ürün araması, imleçli "Daha fazla"). Web: pages/stock/StockHistoryPage.jsx.
// Parametre: ?product_id=&product_name= (ürün detayından), ?warehouse_id= . Okuma yetkisi inventory.view. Kurallar: src/stock-history.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/auth/AuthProvider";
import { request } from "../src/api";
import { docLink, errorText, historyPath, PERIODS, periodRange, rowView, TYPE_FILTERS } from "../src/stock-history";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../src/theme/tokens";
import { EmptyState } from "../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../src/components/Icons";
import { FormSkeleton } from "../src/components/Skeleton";
import { StatusBadge } from "../src/components/StatusBadge";
import { Button } from "../src/ui/Button";
import { Chip, ChipRow } from "../src/ui/Chip";
import { StackHeader } from "../src/ui/Header";
import { Card } from "../src/ui/ListRow";
import { SearchField } from "../src/ui/SearchField";

export default function StockHistoryScreen() {
  const p = useLocalSearchParams<{ product_id?: string; product_name?: string; warehouse_id?: string }>();
  const { token } = useAuth();
  const { colors } = useTheme();
  const [productId, setProductId] = useState(String(p.product_id || ""));
  const productName = String(p.product_name || "");
  const [warehouseId, setWarehouseId] = useState(String(p.warehouse_id || ""));
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [kind, setKind] = useState("");
  const [period, setPeriod] = useState("30");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!token) return;
    request<any>("/warehouses?include_archived=0&with_totals=0", { method: "GET" }, token)
      .then((r) => setWarehouses((Array.isArray(r?.items) ? r.items : []).filter((w: any) => !w.archived)))
      .catch(() => setWarehouses([]));
  }, [token]);

  const load = useCallback(
    async (next: string | null = null) => {
      if (!token) return;
      const my = ++seq.current;
      const range = periodRange(period);
      if (next) setMore(true);
      try {
        const r = await request<any>(
          historyPath({ productId, warehouseId, type: kind, dateFrom: range.from, dateTo: range.to, q: productId ? "" : q, cursor: next }),
          { method: "GET" },
          token
        );
        if (my !== seq.current) return;
        const list = Array.isArray(r?.items) ? r.items : [];
        setItems((prev) => (next && prev ? [...prev, ...list] : list));
        setCursor(r?.next_cursor || null);
        setError("");
      } catch (e: any) {
        if (my === seq.current) setError(errorText(e));
      } finally {
        if (my === seq.current) {
          setMore(false);
          setRefreshing(false);
        }
      }
    },
    [token, productId, warehouseId, kind, period, q]
  );
  useEffect(() => {
    setItems(null);
    const t = setTimeout(() => load(null), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const filtered = Boolean(kind || warehouseId || q || period !== "all");
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="stock-history-screen">
      <StackHeader title="Stok geçmişi" subtitle={productId ? "Tek ürün" : "Tüm ürünler"} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load(null))} tintColor={colors.primary} />}
      >
        {productId ? (
          <ChipRow>
            <Chip testID="history-product-clear" label={`${productName || "Seçili ürün"}  ×`} selected onPress={() => setProductId("")} />
          </ChipRow>
        ) : (
          <View style={{ marginTop: spacing.sm }}>
            <SearchField testID="history-search" value={q} onChangeText={setQ} placeholder="Ürün adı, stok kodu ya da barkod" />
          </View>
        )}
        <ChipRow>
          {TYPE_FILTERS.map((f) => (
            <Chip key={f.id || "all"} testID={`history-type-${f.id || "all"}`} label={f.label} selected={kind === f.id} onPress={() => setKind(f.id)} />
          ))}
        </ChipRow>
        <ChipRow>
          {PERIODS.map((f) => (
            <Chip key={f.id} testID={`history-period-${f.id}`} label={f.label} selected={period === f.id} onPress={() => setPeriod(f.id)} />
          ))}
        </ChipRow>
        {warehouses.length > 1 ? (
          <ChipRow>
            <Chip testID="history-wh-all" label="Tüm depolar" selected={!warehouseId} onPress={() => setWarehouseId("")} />
            {warehouses.map((w) => (
              <Chip key={w.id} testID={`history-wh-${w.id}`} label={w.name} selected={warehouseId === w.id} onPress={() => setWarehouseId(w.id)} />
            ))}
          </ChipRow>
        ) : null}

        {error ? (
          <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Stok geçmişi okunamadı" description={error} actionLabel="Tekrar dene" onAction={() => load(null)} />
        ) : items === null ? (
          <FormSkeleton fields={4} label="Stok geçmişi yükleniyor" />
        ) : !items.length ? (
          <EmptyState
            icon={<PackageIcon size={30} color={colors.textTertiary} />}
            title={filtered ? "Bu süzgeçte hareket yok" : "Henüz stok hareketi yok"}
            description={filtered ? "Dönemi genişletin ya da süzgeçleri kaldırın." : "Satış, alış, sayım ve transferler burada listelenir."}
          />
        ) : (
          items.map((r) => {
            const v = rowView(r);
            const doc = docLink(r.document);
            return (
              <Card key={r.id} style={styles.block}>
                <View style={styles.row} testID={`history-row-${r.id}`}>
                  <View style={styles.top}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>{v.title}</Text>
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{v.when}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Text style={[type.headline, tabular, { color: v.tone === "success" ? colors.success : v.tone === "error" ? colors.error : colors.textPrimary }]}>{v.qty}</Text>
                      <StatusBadge label={v.label} kind={v.tone} size="sm" />
                    </View>
                  </View>
                  {v.meta ? <Text style={[type.caption, { color: colors.textSecondary }]}>{v.meta}</Text> : null}
                  {v.note ? <Text style={[type.caption, { color: colors.textTertiary }]}>{v.note}</Text> : null}
                  {doc ? (
                    doc.pathname ? (
                      <Text
                        testID={`history-doc-${r.id}`}
                        accessibilityRole="link"
                        onPress={() => router.push({ pathname: doc.pathname, params: { id: doc.id } } as any)}
                        style={[type.caption, { color: colors.primary, fontWeight: "600" }]}
                      >
                        {`Belge: ${doc.label}`}
                      </Text>
                    ) : (
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{`Belge: ${doc.label}`}</Text>
                    )
                  ) : null}
                </View>
              </Card>
            );
          })
        )}
        {cursor && items?.length && !error ? (
          <View style={[styles.block, { marginTop: spacing.xs }]}>
            <Button testID="history-more" variant="secondary" size="sm" label="Daha fazla" busy={more} onPress={() => load(cursor)} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  row: { padding: spacing.md, gap: 4 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
});
