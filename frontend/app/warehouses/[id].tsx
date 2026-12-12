// Depo detayı (salt okunur) — GET /warehouses/{id}?with_totals=1 ve /warehouses/{id}/stock (yalnız stoklu ürünler, arama, imleç).
// Web: pages/stock/WarehouseDetailPage.jsx (Ürünler sekmesi; Geçmiş sekmesi mobilde stok geçmişi ekranına depo süzgeciyle gider).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { detailPath, errorText, formatQty, moneyText, rowView, stockPath, stockRowView, sumMoney } from "../../src/warehouses";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { Figures } from "../../src/ui/Studio";
import { SearchField } from "../../src/ui/SearchField";

export default function WarehouseDetailScreen() {
  const p = useLocalSearchParams<{ id: string; name?: string }>();
  const id = String(p.id || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const [w, setW] = useState<any>(null);
  const [wError, setWError] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const loadWarehouse = useCallback(async () => {
    if (!token || !id) return;
    try {
      setW(await request<any>(detailPath(id), { method: "GET" }, token));
      setWError("");
    } catch (e: any) {
      setWError(errorText(e));
    }
  }, [token, id]);
  useEffect(() => {
    loadWarehouse();
  }, [loadWarehouse]);

  const load = useCallback(
    async (next: string | null = null) => {
      if (!token || !id) return;
      const my = ++seq.current;
      if (next) setMore(true);
      try {
        const r = await request<any>(stockPath(id, { q, cursor: next }), { method: "GET" }, token);
        if (my !== seq.current) return;
        const list = Array.isArray(r?.items) ? r.items : [];
        setRows((prev) => (next && prev ? [...prev, ...list] : list));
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
    [token, id, q]
  );
  useEffect(() => {
    setRows(null);
    const t = setTimeout(() => load(null), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const title = String(w?.name || p.name || "Depo");
  const v = w ? rowView(w, Boolean(w?.parasut)) : null;
  const purchase = rows ? sumMoney(rows.map((r) => r.purchase_value)) : null;
  const sales = rows ? sumMoney(rows.map((r) => r.sales_value)) : null;

  if (wError && !w) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title={title} />
        <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Depo açılamadı" description={wError} actionLabel="Tekrar dene" onAction={loadWarehouse} />
      </View>
    );
  }
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="warehouse-detail-screen">
      <StackHeader title={title} subtitle={v?.subtitle || "Depo"} />
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xs }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), loadWarehouse(), load(null))} tintColor={colors.primary} />}
      >
        {v?.badges.length ? (
          <View style={[styles.block, styles.badges]}>
            {v.badges.map((b) => (
              <StatusBadge key={b.label} label={b.label} kind={b.kind} size="sm" />
            ))}
          </View>
        ) : null}
        {w?.totals ? (
          <Figures
            style={styles.block}
            items={[
              { label: "Ürün", value: formatQty(w.totals.products) },
              { label: "Toplam adet", value: formatQty(w.totals.quantity) },
              { label: "Eksi stoklu", value: formatQty(w.totals.negative_products), tone: Number(w.totals.negative_products) > 0 ? "bad" : undefined },
            ]}
          />
        ) : null}
        <View style={styles.block}>
          <Button
            testID="wh-history"
            size="sm"
            variant="secondary"
            label="Depo hareketleri"
            onPress={() => router.push({ pathname: "/stock-history", params: { warehouse_id: id } } as any)}
          />
        </View>
        <View style={{ marginTop: spacing.xs }}>
          <SearchField testID="wh-stock-search" value={q} onChangeText={setQ} placeholder="Depoda ürün ara" />
        </View>
        {rows && rows.length && (purchase || sales) ? (
          <View style={[styles.block, styles.sum, { borderBottomColor: colors.border }]} testID="wh-value-sum">
            {[
              ["Alış değeri", purchase],
              ["Satış değeri", sales],
            ].map(([label, val]) => (
              <View key={label as string} style={{ flex: 1 }}>
                <Text style={[type.caption, { color: colors.textSecondary, fontWeight: "600" }]} numberOfLines={1}>
                  {`${label}${cursor ? " (yüklenen)" : ""}`}
                </Text>
                <Text style={[type.bodyStrong, tabular, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                  {val ? moneyText(val) : "—"}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {error && !rows?.length ? (
          <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Depo ürünleri yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={() => load(null)} />
        ) : rows === null ? (
          <FormSkeleton fields={4} label="Depo ürünleri yükleniyor" />
        ) : !rows.length ? (
          <EmptyState
            icon={<PackageIcon size={30} color={colors.textTertiary} />}
            title={q ? "Eşleşen ürün yok" : "Bu depoda stoklu ürün yok"}
            description={q ? "Aramayı değiştirin." : "Stok girişi ya da transferle ürün eklendiğinde burada listelenir."}
          />
        ) : (
          <LineGroup style={styles.block}>
            {rows.map((r, i) => {
              const s = stockRowView(r);
              return (
                <ListRow
                  key={r.product_id}
                  divider={i > 0}
                  testID={`wh-stock-${r.product_id}`}
                  title={s.title}
                  subtitle={s.subtitle}
                  meta={s.values || undefined}
                  trailing={
                    <>
                      <Text style={[styles.qty, tabular, { color: s.negative ? colors.error : colors.textPrimary }]} numberOfLines={1}>{`${s.qty} adet`}</Text>
                      {s.negative ? <StatusBadge label="Eksi stok" kind="error" size="sm" /> : null}
                    </>
                  }
                  chevron
                  onPress={() => router.push({ pathname: "/products/[id]", params: { id: r.product_id } } as any)}
                />
              );
            })}
          </LineGroup>
        )}
        {cursor && rows?.length ? (
          <View style={[styles.block, { marginTop: spacing.xs }]}>
            <Button testID="wh-stock-more" variant="secondary" size="sm" label="Daha fazla" busy={more} onPress={() => load(cursor)} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  sum: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  qty: { fontSize: 14, fontWeight: "700" },
});
