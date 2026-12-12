// T-0139: Ürünler > "Gruplu" görünüm (web T-0138 eşdeğeri; sunucu GET /product-groups/catalog).
// Ana ürün satırı: ad, model kodu, varyant sayısı + toplam stok, fiyat aralığı; dokununca varyantlar altında açılır.
// Bağsız kart tek satır. Varyant/kart satırı ürün ayrıntısını açar.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { getGroup, getGroupedCatalog, rememberVariant } from "../api-varyant";
import { groupStockText, priceRange, type CatalogRow, type VariantProduct } from "../variants";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { formatTry } from "../utils";
import { LineGroup, ListRow } from "../ui/ListRow";
import { Button } from "../ui/Button";
import { EmptyState } from "./EmptyState";
import { PackageIcon } from "./Icons";

const PAGE = 30;

function stockText(n: number) {
  return n <= 0 ? "Stok yok" : `${n} adet`;
}

export function GroupedCatalog({ token, search, canManage, header }: { token: string; search: string; canManage: boolean; header?: React.ReactNode }) {
  const { colors } = useTheme();
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Record<string, VariantProduct[] | "loading" | "error">>({});
  const req = useRef(0);

  const load = useCallback(
    async (skip: number, mode: "reset" | "more" | "refresh") => {
      const id = ++req.current;
      if (mode === "reset") setLoading(true);
      if (mode === "more") setMore(true);
      try {
        const r = await getGroupedCatalog(token, { search, skip, limit: PAGE });
        if (id !== req.current) return;
        setRows((prev) => (mode === "more" ? [...prev, ...r.rows] : r.rows));
        setTotal(r.total);
        setError("");
        if (mode !== "more") setOpen({});
      } catch (e: any) {
        if (id !== req.current) return;
        setError(e?.message || "Ürünler yüklenemedi.");
      } finally {
        if (id === req.current) {
          setLoading(false);
          setMore(false);
          setRefreshing(false);
        }
      }
    },
    [token, search]
  );
  useEffect(() => {
    load(0, "reset");
  }, [load]);

  const toggle = async (gid: string) => {
    if (open[gid]) {
      setOpen((o) => {
        const { [gid]: _x, ...rest } = o;
        return rest;
      });
      return;
    }
    setOpen((o) => ({ ...o, [gid]: "loading" }));
    try {
      const d = await getGroup(token, gid);
      setOpen((o) => (o[gid] ? { ...o, [gid]: d.variants } : o));
    } catch {
      setOpen((o) => (o[gid] ? { ...o, [gid]: "error" } : o));
    }
  };

  const openProduct = (v: VariantProduct) => {
    rememberVariant(v);
    router.push({ pathname: "/products/[id]", params: { id: v.id } });
  };

  if (loading) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />;

  return (
    <FlatList
      testID="products-grouped"
      data={rows}
      keyExtractor={(r) => (r.kind === "group" ? `g-${r.id}` : `p-${r.product.id}`)}
      contentContainerStyle={styles.list}
      keyboardDismissMode="on-drag"
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (rows.length < total && !more) load(rows.length, "more");
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(0, "refresh"); }} tintColor={colors.primary} />}
      ListHeaderComponent={<>{header}</>}
      ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
      extraData={open}
      renderItem={({ item }) => {
        if (item.kind === "product") {
          const p = item.product;
          return (
            <LineGroup>
              <ListRow
                testID={`grouped-product-${p.id}`}
                title={p.displayName}
                subtitle={[p.sku && `SKU ${p.sku}`, p.barcode].filter(Boolean).join(" · ") || "Kod yok"}
                trailing={<Trailing price={formatTry(p.price)} stock={stockText(p.stock)} out={p.stock <= 0} />}
                onPress={() => openProduct(p)}
              />
            </LineGroup>
          );
        }
        const g = item;
        const state = open[g.id];
        const price = priceRange(g.priceMin, g.priceMax, formatTry);
        return (
          <LineGroup>
            <ListRow
              testID={`grouped-group-${g.id}`}
              title={g.name}
              subtitle={groupStockText(g)}
              meta={[g.modelCode && `Model ${g.modelCode}`, price].filter(Boolean).join(" · ") || undefined}
              trailing={<Text style={[type.caption, { color: colors.primary, fontWeight: "700" }]}>{state ? "Kapat" : "Varyantlar"}</Text>}
              accessibilityLabel={`${g.name}, ${groupStockText(g)}, varyantları ${state ? "kapat" : "aç"}`}
              onPress={() => toggle(g.id)}
            />
            {state === "loading" ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.sm }} /> : null}
            {state === "error" ? (
              <Text style={[type.caption, { color: colors.error, paddingHorizontal: spacing.md, paddingBottom: spacing.sm }]}>Varyantlar okunamadı. Kapatıp yeniden açın.</Text>
            ) : null}
            {Array.isArray(state)
              ? state.map((v) => (
                  <ListRow
                    key={v.id}
                    divider
                    testID={`grouped-variant-${v.id}`}
                    title={v.label || v.displayName}
                    subtitle={[v.sku && `SKU ${v.sku}`, v.barcode].filter(Boolean).join(" · ") || "Kod yok"}
                    trailing={<Trailing price={formatTry(v.price)} stock={stockText(v.stock)} out={v.stock <= 0} />}
                    onPress={() => openProduct(v)}
                  />
                ))
              : null}
            {Array.isArray(state) ? (
              <ListRow divider chevron testID={`grouped-open-${g.id}`} title="Ana ürünü aç" onPress={() => router.push({ pathname: "/products/group/[id]", params: { id: g.id } } as any)} />
            ) : null}
          </LineGroup>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          icon={<PackageIcon size={30} color={error ? colors.error : colors.primary} />}
          title={error ? "Ürünler yüklenemedi" : search ? "Sonuç bulunamadı" : "Ürün yok"}
          description={error || (search ? "Farklı bir ad, SKU veya barkod deneyin." : canManage ? "Varyantlı ürün oluşturabilir ya da önerilerden ana ürün açabilirsiniz." : "Ürünler web panelinden eklenir.")}
          actionLabel={error ? "Tekrar dene" : undefined}
          onAction={error ? () => load(0, "reset") : undefined}
        />
      }
      ListFooterComponent={more ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} /> : null}
    />
  );
}

function Trailing({ price, stock, out }: { price: string; stock: string; out: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "flex-end", gap: 2 }}>
      <Text style={[type.callout, tabular, { color: colors.textPrimary, fontWeight: "700" }]} numberOfLines={1}>
        {price}
      </Text>
      <Text style={[type.caption, tabular, { color: out ? colors.error : colors.textSecondary, fontWeight: "600" }]} numberOfLines={1}>
        {stock}
      </Text>
    </View>
  );
}

// Gruplu görünümün üst eylemleri (katalog yönetimi yetkisi): varyantlı ürün oluştur, öneriler.
export function GroupedActions() {
  return (
    <View style={styles.actions}>
      <Button testID="products-variant-new" size="sm" variant="secondary" label="Varyantlı ürün" onPress={() => router.push("/products/variant-new" as any)} />
      <Button testID="products-variant-suggestions" size="sm" variant="ghost" label="Varyant önerileri" onPress={() => router.push("/products/variant-suggestions" as any)} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.huge },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.sm },
});
