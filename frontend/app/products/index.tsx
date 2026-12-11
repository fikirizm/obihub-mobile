import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image as ExpoImage } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess, canManage, canSell } from "../../src/auth/permissions";
import { getCatalog, request } from "../../src/api";
import { consumeCatalogDirty, recallProduct, rememberCatalog } from "../../src/catalogCache";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatTry } from "../../src/utils";
import { PackageIcon, Path, SearchIcon, Svg, PlusIcon, WalletIcon } from "../../src/components/Icons";
import { AccountingDifferences } from "../../src/components/AccountingDifferences";
import { StockOverview } from "../../src/components/StockOverview";
import { StockPushWarnings } from "../../src/components/StockPushWarnings";
import { EmptyState } from "../../src/components/EmptyState";
import { PressableScale } from "../../src/components/KPICard";
import {
  FadeInDown,
  SafeAnimatedView,
} from "../../src/components/SafeAnimatedView";
import { Skeleton } from "../../src/components/Skeleton";
import { useDebounce } from "../../src/hooks/useDebounce";
import { Button, IconButton } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { SearchField } from "../../src/ui/SearchField";
import { lowStockIds } from "../../src/low-stock";
import { stockTools } from "../../src/product-screen";
import { emptyCopy, emptyKind } from "../../src/empty-kind";
import { useFeedback } from "../../src/ui/Feedback";
import type { CatalogProduct, ChannelRef } from "../../src/types";
import { GroupedActions, GroupedCatalog } from "../../src/components/GroupedCatalog";

const PER_PAGE = 30;
// Düşük stok / stok bitti görünümü: ürünler 100'erli sayfalarla taranır, sunucunun kümesiyle süzülür (src/low-stock.ts).
const SCAN_PER_PAGE = 100;
const SCAN_MAX_PAGES = 30;
const SCAN_PARALLEL = 3;
// Barkod okutma simgesi: köşe çerçevesi içinde çizgiler.
function BarcodeIcon({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2" />
      <Path d="M8 8v8M12 8v8M16 8v8" />
    </Svg>
  );
}

// Yükleme sırasında ürün satırıyla aynı biçimde yer tutucu.
function ProductRowSkeleton() {
  const { colors, shadows } = useTheme();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface },
      ]}
    >
      <Skeleton width={52} height={52} borderRadius={radius.md} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="78%" height={14} />
        <Skeleton width="52%" height={11} />
      </View>
      <View style={{ alignItems: "flex-end", gap: 8 }}>
        <Skeleton width={68} height={14} />
        <Skeleton width={58} height={22} borderRadius={11} />
      </View>
    </View>
  );
}

export default function ProductsScreen() {
  const params = useLocalSearchParams<{
    q?: string;
    t?: string;
    filter?: string;
  }>();
  const { token, user } = useAuth();
  // Ürün kartı oluşturmak katalog yönetme izni ister.
  const canCreate = canManage(user, "catalog");
  // D1: hızlı satış girişi (PM kararı) fatura/kasa yönetme yetkisinde.
  const canPos = canSell(user);
  const tools = stockTools({ read: canAccess(user, "inventory"), manage: canManage(user, "inventory") });
  const { choose } = useFeedback();
  const { colors, shadows } = useTheme();
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 350);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channels, setChannels] = useState<ChannelRef[]>([]);
  // Panel uyarısından gelindiğinde ilgili süzgeç açık gelir. "out" = web "Stok bitti" (sunucuda stock_state=zero).
  // T-0139: "grouped" = ana ürün altında varyantlar (GET /product-groups/catalog; GroupedCatalog kendi listesini okur).
  const [filter, setFilter] = useState<"all" | "low" | "out" | "grouped">(
    params.filter === "low" || params.filter === "out" || params.filter === "grouped" ? params.filter : "all",
  );
  const grouped = filter === "grouped";
  const filtered = filter === "low" || filter === "out";
  const readFilterIds = () => (filter === "out" ? lowStockIds((path) => request<unknown>(path, { method: "GET" }, token || undefined), "zero") : readLowIds());
  const readFilterIdsRef = useRef(readFilterIds);
  readFilterIdsRef.current = readFilterIds;
  // Sunucunun düşük stok kümesi: satır rozeti ve düşük stok görünümü aynı kümeyi kullanır.
  const [lowIds, setLowIds] = useState<Set<string>>(() => new Set());
  const lowIdsRef = useRef(lowIds);
  lowIdsRef.current = lowIds;
  const readLowIds = useCallback(async () => {
    const ids = await lowStockIds((path) => request<unknown>(path, { method: "GET" }, token || undefined));
    lowIdsRef.current = ids;
    setLowIds(ids);
    return ids;
  }, [token]);
  // Tarama sınırı aşıldıysa taranan ürün sayısı; liste eksik olabilir.
  const [scanLimit, setScanLimit] = useState<number | null>(null);
  const requestId = useRef(0);

  // Barkod okuyucudan dönen değer arama kutusuna yazılır.
  useEffect(() => {
    if (params.q) setSearch(String(params.q));
  }, [params.q, params.t]);

  const fetchPage = useCallback(
    async (nextPage: number, mode: "reset" | "more" | "refresh") => {
      if (!token) return;
      const id = ++requestId.current;
      if (grouped) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (mode === "reset") setLoading(true);
      if (mode === "more") setLoadingMore(true);
      try {
        if (filtered) {
          const ids = await readFilterIdsRef.current();
          const search = debounced || undefined;
          const first = await getCatalog(token, {
            page: 1,
            perPage: SCAN_PER_PAGE,
            search,
          });
          if (id !== requestId.current) return;
          const all = [...first.products];
          const pages = Math.min(
            SCAN_MAX_PAGES,
            Math.ceil(first.total / SCAN_PER_PAGE),
          );
          for (let p = 2; p <= pages; p += SCAN_PARALLEL) {
            const batch = [];
            for (let q = p; q < p + SCAN_PARALLEL && q <= pages; q += 1)
              batch.push(
                getCatalog(token, { page: q, perPage: SCAN_PER_PAGE, search }),
              );
            const results = await Promise.all(batch);
            if (id !== requestId.current) return;
            results.forEach((r) => all.push(...r.products));
          }
          rememberCatalog(all, first.channels);
          setChannels(first.channels);
          const seen = new Set<string>();
          const low = all
            .filter((p) => ids.has(p.id) && !seen.has(p.id) && Boolean(seen.add(p.id)))
            .sort((a, b) => a.stock - b.stock);
          setProducts(low);
          setTotal(low.length);
          setPage(1);
          setScanLimit(
            first.total > pages * SCAN_PER_PAGE ? pages * SCAN_PER_PAGE : null,
          );
          setError(null);
          return;
        }
        // Rozet okunamazsa liste yine açılır (rozetsiz); yerel tahmin yapılmaz.
        if (mode !== "more") readLowIds().catch(() => {});
        const res = await getCatalog(token, {
          page: nextPage,
          perPage: PER_PAGE,
          search: debounced || undefined,
        });
        if (id !== requestId.current) return;
        rememberCatalog(res.products, res.channels);
        setChannels(res.channels);
        setProducts((prev) => {
          if (mode !== "more") return res.products;
          const known = new Set(prev.map((p) => p.id));
          return [...prev, ...res.products.filter((p) => !known.has(p.id))];
        });
        setTotal(res.total);
        setPage(nextPage);
        setScanLimit(null);
        setError(null);
      } catch (e: any) {
        if (id !== requestId.current) return;
        setError(e?.message || "Ürünler yüklenemedi.");
        // Eksik taramayla yanlış sayı gösterilmez; hata durumu "Tekrar dene" ile görünür.
        if (filtered) {
          setProducts([]);
          setTotal(0);
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    // "filter" ref üzerinden okunur ama bağımlılıkta kalmalı: düşük ↔ bitti geçişinde liste yeniden okunur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, debounced, filter, filtered, grouped, readLowIds],
  );

  useEffect(() => {
    fetchPage(1, "reset");
  }, [fetchPage]);
  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;

  // Ürün detayından ya da bilgi düzenleme ekranından dönüldüğünde satırlar önbellekteki güncel hâliyle gösterilir.
  // Düşük stok görünümünde stoğu yükselen ürün listeden ve sayıdan düşer.
  const productsRef = useRef(products);
  productsRef.current = products;
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  useFocusEffect(
    useCallback(() => {
      // Yeni ürün eklendiyse liste baştan okunur.
      if (consumeCatalogDirty()) {
        fetchPageRef.current?.(1, "refresh");
        return;
      }
      const prev = productsRef.current;
      let changed = false;
      const merged = prev.map((p) => {
        const cached = recallProduct(p.id);
        if (cached && cached !== p) {
          changed = true;
          return cached;
        }
        return p;
      });
      if (!changed) return;
      setProducts(merged);
      // Stok değişmiş olabilir: kural sunucuda, küme yeniden okunur.
      readLowIds().catch(() => {});
      if (!filteredRef.current) return;
      readFilterIdsRef.current()
        .then((ids) => {
          const next = merged.filter((p) => ids.has(p.id));
          setProducts(next);
          setTotal(next.length);
        })
        .catch(() => {});
    }, [readLowIds]),
  );

  const hasMore = products.length < total;

  return (
    <View
      style={[styles.wrap, { backgroundColor: colors.background }]}
      testID="products-screen"
    >
      <StackHeader
        title="Ürünler"
        subtitle={
          loading
            ? undefined
            : grouped
              ? "Ana ürün ve varyantlar"
              : filtered
                ? `${total} ${filter === "out" ? "stoğu biten" : "düşük stoklu"} ürün`
                : `${total} ürün`
        }
        right={
          canCreate ? (
            <IconButton testID="products-new" icon={PlusIcon} label="Yeni ürün" onPress={() => router.push("/products/new")} />
          ) : undefined
        }
      />
      <SearchField
        testID="products-search"
        value={search}
        onChangeText={setSearch}
        placeholder="Ürün adı, SKU veya barkod"
      />
      {Platform.OS !== "web" || canPos ? (
        <SafeAnimatedView entering={FadeInDown.delay(60).duration(380)} style={styles.actionRow}>
          {Platform.OS !== "web" ? (
            <View style={[{ flex: 1 }, shadows.primary]}>
              <Button
                testID="products-scan"
                label="Barkod okut"
                icon={<BarcodeIcon size={18} color={colors.onPrimary} />}
                onPress={() => router.push("/products/scan")}
                style={styles.scanBtn}
              />
            </View>
          ) : null}
          {canPos ? (
            <View style={{ flex: 1 }}>
              <Button
                testID="products-pos"
                label="Satış yap"
                variant="secondary"
                icon={<WalletIcon size={18} color={colors.textPrimary} />}
                onPress={() => router.push("/pos")}
                style={styles.scanBtn}
              />
            </View>
          ) : null}
        </SafeAnimatedView>
      ) : null}
      {/* Dalga 4 sayım, 29 Kas depo/transfer. T-0142 madde 4: üçü tek "Stok araçları" menüsünde (yetki aynı). */}
      {tools.length > 0 ? (
        <View style={styles.stockActions}>
          <Button
            testID="products-stock-tools"
            size="sm"
            variant="ghost"
            label="Stok araçları"
            icon={<PackageIcon size={16} color={colors.primary} />}
            onPress={async () => {
              const key = await choose({ title: "Stok araçları", options: tools.map((x) => ({ value: x.key, label: x.label })) });
              const tool = tools.find((x) => x.key === key);
              if (tool) router.push(tool.route as any);
            }}
          />
        </View>
      ) : null}
      <ChipRow>
        <Chip
          label="Tümü"
          selected={filter === "all"}
          onPress={() => setFilter("all")}
          testID="products-filter-all"
        />
        <Chip
          label="Düşük stok"
          selected={filter === "low"}
          onPress={() => setFilter("low")}
          testID="products-filter-low"
        />
        <Chip
          label="Stok bitti"
          selected={filter === "out"}
          onPress={() => setFilter("out")}
          testID="products-filter-out"
        />
        <Chip
          label="Gruplu"
          selected={grouped}
          onPress={() => setFilter("grouped")}
          testID="products-filter-grouped"
        />
      </ChipRow>
      {grouped && token ? (
        <GroupedCatalog token={token} search={debounced} canManage={canCreate} header={canCreate ? <GroupedActions /> : undefined} />
      ) : loading ? (
        <View
          style={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            gap: spacing.xs,
          }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ProductRowSkeleton key={i} />
          ))}
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          keyboardDismissMode="on-drag"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasMore && !loadingMore) fetchPage(page + 1, "more");
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchPage(1, "refresh");
              }}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <>
              {/* Mağaza düzeyinde duran stok gönderimi (ör. Amazon Listings yetkisi yok). */}
              <StockPushWarnings channels={channels} style={styles.pushWarn} />
              {/* Muhasebe farkları yalnız tüm ürünler görünümünde; açık fark yoksa hiç görünmez. */}
              {!filtered && !debounced ? (
                <AccountingDifferences
                  onChanged={() => fetchPage(1, "refresh")}
                />
              ) : null}
              {/* Web "Stok" sayfası: toplamlar ve son hareketler, yalnız tüm ürünler görünümünde. */}
              {!filtered && !debounced ? <StockOverview onFilter={setFilter} /> : null}
              {filtered && products.length > 0 ? (
                <View style={styles.resultHead}>
                  <SearchIcon size={14} color={colors.textTertiary} />
                  <Text
                    style={[
                      type.caption,
                      { color: colors.textSecondary, flex: 1 },
                    ]}
                    numberOfLines={2}
                  >
                    {filter === "out" ? "Stoğu biten ürünler" : "Kritik stok seviyesine inen ürünler"}
                    {scanLimit
                      ? ` · yalnızca ilk ${scanLimit} ürün tarandı`
                      : ""}
                  </Text>
                </View>
              ) : debounced && products.length > 0 ? (
                <View style={styles.resultHead}>
                  <SearchIcon size={14} color={colors.textTertiary} />
                  <Text
                    style={[
                      type.caption,
                      { color: colors.textSecondary, flex: 1 },
                    ]}
                    numberOfLines={1}
                  >
                    “{debounced}” için{" "}
                    <Text
                      style={[
                        tabular,
                        { color: colors.textPrimary, fontWeight: "700" },
                      ]}
                    >
                      {total}
                    </Text>{" "}
                    sonuç
                  </Text>
                </View>
              ) : null}
            </>
          }
          ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
          extraData={lowIds}
          renderItem={({ item, index }) => {
            const out = item.stock <= 0;
            const low = !out && lowIds.has(item.id);
            const stateColor = out
              ? colors.error
              : low
                ? colors.warning
                : undefined;
            const pillBg = out
              ? colors.errorBg
              : low
                ? colors.warningBg
                : colors.surfaceMuted;
            const pillFg = out
              ? colors.error
              : low
                ? colors.amber
                : colors.textSecondary;
            const stockText =
              item.stock === 0
                ? "Stok yok"
                : low
                  ? `Az stok · ${item.stock}`
                  : `${item.stock} adet`;
            const row = (
              <PressableScale
                testID={`product-${item.id}`}
                onPress={() =>
                  router.push({
                    pathname: "/products/[id]",
                    params: { id: item.id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, stok ${item.stock}, fiyat ${formatTry(item.price)}`}
                style={[
                  styles.row,
                  {
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                {stateColor ? (
                  <View
                    style={[styles.accent, { backgroundColor: stateColor }]}
                  />
                ) : null}
                <View
                  style={[
                    styles.thumb,
                    {
                      backgroundColor: colors.primarySoft,
                    },
                  ]}
                >
                  {item.image_url && /^https?:\/\//i.test(item.image_url) ? (
                    <ExpoImage
                      source={{ uri: item.image_url }}
                      style={styles.thumbImg}
                      contentFit="cover"
                      transition={150}
                    />
                  ) : (
                    <PackageIcon size={22} color={colors.primary} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[type.bodyStrong, { color: colors.textPrimary }]}
                    numberOfLines={2}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      type.caption,
                      tabular,
                      { color: colors.textTertiary, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {[item.sku && `SKU ${item.sku}`, item.barcode]
                      .filter(Boolean)
                      .join(" · ") || "Kod yok"}
                  </Text>
                </View>
                <View style={styles.trailing}>
                  <Text
                    style={[
                      type.bodyStrong,
                      tabular,
                      { color: colors.textPrimary },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {formatTry(item.price)}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: pillBg }]}>
                    {stateColor ? (
                      <View
                        style={[styles.dot, { backgroundColor: stateColor }]}
                      />
                    ) : null}
                    <Text
                      style={[
                        type.caption,
                        tabular,
                        { color: pillFg, fontWeight: "700" },
                      ]}
                      numberOfLines={1}
                    >
                      {stockText}
                    </Text>
                  </View>
                </View>
              </PressableScale>
            );
            // İlk ekrandaki satırlar sırayla kayarak gelir; sonradan yüklenenler beklemeden görünür.
            return index < 10 ? (
              <SafeAnimatedView
                entering={FadeInDown.delay(index * 35).duration(320)}
              >
                {row}
              </SafeAnimatedView>
            ) : (
              row
            );
          }}
          ListEmptyComponent={(() => {
            // T-0142 madde 6: hata / süzgeç-arama sonucu boş (Filtreleri temizle) / gerçekten ürün yok ayrımı.
            const kind = emptyKind({ error, filtersActive: filtered || Boolean(debounced) });
            const c = emptyCopy("products", kind, { error: error || undefined, canImport: canManage(user, "catalog"), canCreate });
            const desc = kind === "filtered" && filtered && scanLimit ? `${c.description} Yalnızca ilk ${scanLimit} ürün tarandı.` : c.description;
            const act =
              c.action === "retry" ? () => fetchPage(1, "reset")
              : c.action === "clear" ? () => { setSearch(""); setFilter("all"); }
              : c.action === "import" ? () => router.push("/channel-import" as any)
              : c.action === "new" ? () => router.push("/products/new")
              : undefined;
            return (
              <EmptyState
                icon={<PackageIcon size={30} color={error ? colors.error : colors.primary} />}
                title={kind === "filtered" && filtered && !debounced ? (filter === "out" ? "Stoğu biten ürün yok" : "Düşük stoklu ürün yok") : c.title}
                description={desc}
                actionLabel={c.actionLabel}
                onAction={act}
              />
            );
          })()}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                color={colors.primary}
                style={{ marginVertical: spacing.lg }}
              />
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stockActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginHorizontal: spacing.lg, marginBottom: spacing.xs },
  pushWarn: { marginBottom: spacing.sm },
  actionRow: { flexDirection: "row", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm },
  wrap: { flex: 1 },
  scanWrap: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    borderRadius: radius.md,
  },
  scanBtn: { minHeight: 48, borderRadius: radius.md },
  resultHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xxs,
    paddingHorizontal: spacing.xxs,
    paddingBottom: spacing.xs,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.huge,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    minHeight: 76,
  },
  accent: {
    position: "absolute",
    left: 0,
    top: 14,
    bottom: 14,
    width: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImg: { width: "100%", height: "100%" },
  trailing: { alignItems: "flex-end", gap: 6, maxWidth: "42%", flexShrink: 0 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
