// Raporlar › Stok Değeri (salt okuma) — GET /reports/stock-value. Web: pages/reports/StockValueReportPage.jsx (Excel dışında aynı).
// Süzgeçler: ürün arama, depo, stoğu olmayanlar, sıralama; sayfalar "Daha fazla" ile eklenir. Kurallar: src/stock-value.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { errorText, figs, forbidden, notes, PER_PAGE, rowView, SORTS, valuePath } from "../../src/stock-value";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { Notice } from "../../src/ui/Studio";
import { SearchField } from "../../src/ui/SearchField";

export default function StockValueScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const [q, setQ] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [includeZero, setIncludeZero] = useState(false);
  const [sort, setSort] = useState("name");
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<any>(null);
  const [items, setItems] = useState<any[] | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<any>(null);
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
    async (nextPage = 1) => {
      if (!token) return;
      const my = ++seq.current;
      if (nextPage > 1) setMore(true);
      try {
        const r = await request<any>(valuePath({ warehouseId, q, includeZero, sort, page: nextPage }), { method: "GET" }, token);
        if (my !== seq.current) return;
        const list = Array.isArray(r?.items) ? r.items : [];
        setData(r);
        setItems((prev) => (nextPage > 1 && prev ? [...prev, ...list] : list));
        setPage(nextPage);
        setError(null);
      } catch (e: any) {
        if (my === seq.current) setError(e);
      } finally {
        if (my === seq.current) {
          setMore(false);
          setRefreshing(false);
        }
      }
    },
    [token, warehouseId, q, includeZero, sort]
  );
  useEffect(() => {
    setItems(null);
    const t = setTimeout(() => load(1), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const cur = String(data?.currency || "TRY");
  const totalCount = Number(data?.total) || 0;
  const hasMore = Boolean(items && items.length < totalCount && items.length >= page * PER_PAGE);
  const filtered = Boolean(q || warehouseId || includeZero);

  if (error && forbidden(error)) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Stok değeri" />
        <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Bu raporu görmek için yetkiniz yok" description="Raporlar yetkisi olan bir yönetici bu sayfayı görebilir." />
      </View>
    );
  }
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="stock-value-screen">
      <StackHeader title="Stok değeri" subtitle="Alış ve satış değeri, potansiyel kâr" />
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xs }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load(1))} tintColor={colors.primary} />}
      >
        {data?.totals ? (
          <View style={[styles.block, styles.grid, { borderColor: colors.border }]} testID="stock-value-figs">
            {figs(data.totals, cur).map((f) => (
              <View key={f.label} style={styles.fig}>
                <Text style={[styles.figLabel, { color: colors.textSecondary }]} numberOfLines={1}>{f.label}</Text>
                <Text style={[styles.figValue, tabular, { color: f.negative ? colors.copper : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {f.value}
                </Text>
                <Text style={[type.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={2}>{f.hint}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {notes(data?.totals).map((n) => (
          <Notice key={n.text} tone={n.tone === "warning" ? "warn" : "info"} text={n.text} last style={styles.block} />
        ))}
        <View style={{ marginTop: spacing.xs }}>
          <SearchField testID="stock-value-search" value={q} onChangeText={setQ} placeholder="Ürün, kod ya da barkod ara" />
        </View>
        <ChipRow>
          {SORTS.map((s) => (
            <Chip key={s.id} testID={`stock-value-sort-${s.id}`} label={s.label} selected={sort === s.id} onPress={() => setSort(s.id)} />
          ))}
        </ChipRow>
        <ChipRow>
          {warehouses.length > 1 ? <Chip testID="stock-value-wh-all" label="Tüm depolar" selected={!warehouseId} onPress={() => setWarehouseId("")} /> : null}
          {warehouses.length > 1
            ? warehouses.map((w) => <Chip key={w.id} testID={`stock-value-wh-${w.id}`} label={w.name} selected={warehouseId === w.id} onPress={() => setWarehouseId(w.id)} />)
            : null}
          <Chip testID="stock-value-zero" label="Stoğu olmayanlar" selected={includeZero} onPress={() => setIncludeZero((v) => !v)} />
        </ChipRow>

        {error && !items?.length ? (
          <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Rapor yüklenemedi" description={errorText(error)} actionLabel="Tekrar dene" onAction={() => load(1)} />
        ) : items === null ? (
          <FormSkeleton fields={4} label="Rapor hazırlanıyor" />
        ) : !items.length ? (
          <EmptyState
            icon={<PackageIcon size={30} color={colors.textTertiary} />}
            title={filtered ? "Bu süzgeçle ürün yok" : "Stokta ürün yok"}
            description={filtered ? "Süzgeçleri gevşetin." : "Stok takibi açık ve stoğu olan ürün yok. Stoğu 0 olanlar için \"Stoğu olmayanlar\"ı açın."}
          />
        ) : (
          <LineGroup style={styles.block}>
            {items.map((r, i) => {
              const v = rowView(r, cur);
              return (
                  <ListRow
                    key={r.product_id}
                    divider={i > 0}
                    testID={`stock-value-${r.product_id}`}
                    title={v.title}
                    subtitle={v.subtitle}
                    meta={v.values || v.cost}
                    trailing={
                      <>
                        <Text style={[type.bodyStrong, tabular, { color: v.negative ? colors.copper : colors.textPrimary }]}>{v.qty}</Text>
                        {v.archived ? <StatusBadge label="Arşivde" kind="neutral" size="sm" /> : v.negative ? <StatusBadge label="Eksi stok" kind="error" size="sm" /> : null}
                      </>
                    }
                    footer={
                      v.detail ? (
                        <Text style={[type.caption, tabular, { color: colors.textSecondary }]} numberOfLines={2}>
                          {v.detail}
                        </Text>
                      ) : undefined
                    }
                    chevron
                    onPress={() => router.push({ pathname: "/products/[id]", params: { id: r.product_id } } as any)}
                  />
              );
            })}
          </LineGroup>
        )}
        {hasMore ? (
          <View style={[styles.block, { marginTop: spacing.xs }]}>
            <Button testID="stock-value-more" variant="secondary" size="sm" label="Daha fazla" busy={more} onPress={() => load(page + 1)} />
          </View>
        ) : null}
        {items?.length ? (
          <Text style={[type.caption, styles.block, { color: colors.textTertiary, textAlign: "center", marginTop: spacing.xs }]}>{`${items.length} / ${totalCount} ürün`}</Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  fig: { width: "50%", paddingRight: spacing.sm },
  figLabel: { fontSize: 12, fontWeight: "600" },
  figValue: { fontSize: 18, fontWeight: "700", marginTop: 4, letterSpacing: -0.4 },
});
