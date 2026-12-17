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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess, canManage, canSell } from "../../src/auth/permissions";
import { getCatalog, request } from "../../src/api";
import { consumeCatalogDirty, recallProduct, rememberCatalog, rememberIfMissing } from "../../src/catalogCache";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatTry } from "../../src/utils";
import { CheckIcon, PackageIcon, Path, SearchIcon, Svg, PlusIcon, WalletIcon, ChevronRightIcon } from "../../src/components/Icons";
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
import { UnderlineTabs, MerchThumb } from "../../src/ui/Studio";
import { StackHeader } from "../../src/ui/Header";
import { SearchField } from "../../src/ui/SearchField";
import { lowStockIds } from "../../src/low-stock";
import { stockTools } from "../../src/product-screen";
import { emptyCopy, emptyKind } from "../../src/empty-kind";
import { useFeedback } from "../../src/ui/Feedback";
import type { CatalogProduct, ChannelRef } from "../../src/types";
import { GroupedActions, GroupedCatalog } from "../../src/components/GroupedCatalog";
import { archivedRow } from "../../src/product-delete";
import { useProductDelete } from "../../src/useProductDelete";

const PER_PAGE = 30;
// Web ile aynı: arşiv görünümü ilk 500 kaydı gösterir.
const ARCHIVED_LIMIT = 500;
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
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <Skeleton width={46} height={50} borderRadius={9} />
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
  const { token, user, accountingProgram, accountingLoaded } = useAuth();
  // Ürün kartı oluşturmak katalog yönetme izni ister.
  const canCreate = canManage(user, "catalog");
  // D1: hızlı satış girişi (PM kararı) fatura/kasa yönetme yetkisinde.
  const canPos = canSell(user);
  const tools = stockTools({ read: canAccess(user, "inventory"), manage: canManage(user, "inventory") });
  const { choose, toast } = useFeedback();
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 350);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channels, setChannels] = useState<ChannelRef[]>([]);
  // Panel uyarısından gelindiğinde ilgili süzgeç açık gelir. "out" = web "Stok bitti" (sunucuda stock_state=zero).
  // T-0139: "grouped" = ana ürün altında varyantlar (GET /product-groups/catalog; GroupedCatalog kendi listesini okur).
  const [filter, setFilter] = useState<"all" | "low" | "out" | "grouped" | "archived">(
    params.filter === "low" || params.filter === "out" || params.filter === "grouped" ? params.filter : "all",
  );
  const grouped = filter === "grouped";
  const filtered = filter === "low" || filter === "out";
  const archivedView = filter === "archived";
  // T-0239: çoklu seçimle silme (web toplu çubuğu). null = seçim kapalı.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const { remove, deleting } = useProductDelete(token);
  const [groupKey, setGroupKey] = useState(0);
  useEffect(() => setSelected(null), [filter, debounced]);
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev || []);
      if (!next.delete(id)) next.add(id);
      return next;
    });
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
        if (archivedView) {
          const qs = new URLSearchParams({ archived: "only", limit: String(ARCHIVED_LIMIT) });
          if (debounced) qs.set("search", debounced);
          const rows = await request<any[]>(`/products?${qs.toString()}`, { method: "GET" }, token);
          if (id !== requestId.current) return;
          const list = (Array.isArray(rows) ? rows : []).map(archivedRow);
          setProducts(list);
          setTotal(list.length);
          setHasMore(false);
          setPage(1);
          setScanLimit(null);
          setError(null);
          return;
        }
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
            Math.ceil(first.rawTotal / SCAN_PER_PAGE),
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
          setHasMore(false);
          setPage(1);
          setScanLimit(
            first.rawTotal > pages * SCAN_PER_PAGE ? pages * SCAN_PER_PAGE : null,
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
        setHasMore(res.hasMore);
        setPage(res.page);
        setScanLimit(null);
        setError(null);
      } catch (e: any) {
        if (id !== requestId.current) return;
        setError(e?.message || "Ürünler yüklenemedi.");
        // Eksik taramayla yanlış sayı gösterilmez; hata durumu "Tekrar dene" ile görünür.
        if (filtered || archivedView) {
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
    [token, debounced, filter, filtered, archivedView, grouped, readLowIds],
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
        setGroupKey((k) => k + 1);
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

  const removeSelected = async () => {
    const ids = Array.from(selected || []);
    const only = ids.length === 1 ? products.find((p) => p.id === ids[0]) : null;
    const result = await remove(ids, {
      name: only?.name,
      mayBeLocked: !accountingLoaded || accountingProgram === "parasut",
      archived: archivedView,
    });
    if (!result?.changed) return;
    consumeCatalogDirty();
    // Parça hatasında işlenmeyen ürünler seçili kalır (yeniden denenebilir).
    setSelected(result.remaining.length ? new Set(result.remaining) : null);
    fetchPage(1, "refresh");
  };

  const unarchive = async (id: string) => {
    if (!token) return;
    try {
      await request(`/products/${id}/unarchive`, { method: "POST", body: "{}" }, token);
      toast("Ürün arşivden çıkarıldı", "success");
      fetchPage(1, "refresh");
    } catch (e: any) {
      toast(e?.message || "Arşivden çıkarılamadı.", "error");
    }
  };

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
            : archivedView
              ? `${total} arşivli ürün`
              : grouped
              ? "Ana ürün ve varyantlar"
              : filtered
                ? `${total} ${filter === "out" ? "stoğu biten" : "düşük stoklu"} ürün`
                : `${total} ürün`
        }
      />
      <SearchField
        testID="products-search"
        value={search}
        onChangeText={setSearch}
        placeholder="Ürün adı, SKU veya barkod"
      />
      {/* T-0144 Design Lab: Yeni ürün (ana) · Barkod okut · Stok araçları (sayım, depolar, transfer — T-0142 tek menü). */}
      {canCreate || Platform.OS !== "web" || tools.length > 0 || canPos ? (
        <SafeAnimatedView entering={FadeInDown.delay(60).duration(380)} style={styles.actionRow}>
          {canCreate ? (
            <View style={{ flex: 1 }}>
              <Button testID="products-new" size="sm" label="Yeni ürün" onPress={() => router.push("/products/new")} style={styles.scanBtn} />
            </View>
          ) : null}
          {Platform.OS !== "web" ? (
            <View style={{ flex: 1 }}>
              <Button testID="products-scan" size="sm" variant="secondary" label="Barkod" icon={<BarcodeIcon size={16} color={colors.textPrimary} />} onPress={() => router.push("/products/scan")} style={styles.scanBtn} />
            </View>
          ) : null}
          {tools.length > 0 ? (
            <View style={{ flex: 1 }}>
              <Button
                testID="products-stock-tools"
                size="sm"
                variant="secondary"
                label="Stok araçları"
                onPress={async () => {
                  const key = await choose({ title: "Stok araçları", options: tools.map((x) => ({ value: x.key, label: x.label })) });
                  const tool = tools.find((x) => x.key === key);
                  if (tool) router.push(tool.route as any);
                }}
                style={styles.scanBtn}
              />
            </View>
          ) : null}
          {canPos && !canCreate ? (
            <View style={{ flex: 1 }}>
              <Button testID="products-pos" size="sm" variant="secondary" label="Satış yap" onPress={() => router.push("/pos")} style={styles.scanBtn} />
            </View>
          ) : null}
        </SafeAnimatedView>
      ) : null}
      <UnderlineTabs
        testID="products-filters"
        style={{ marginTop: spacing.sm }}
        value={grouped ? "grouped" : filter}
        onChange={(k) => setFilter(k as any)}
        items={[
          { key: "all", label: "Tümü", count: !loading && filter === "all" && !grouped ? total : undefined, testID: "products-filter-all" },
          { key: "low", label: "Kritik", count: !loading && filter === "low" ? total : undefined, testID: "products-filter-low" },
          { key: "out", label: "Tükendi", count: !loading && filter === "out" ? total : undefined, testID: "products-filter-out" },
          { key: "grouped", label: "Gruplu", testID: "products-filter-grouped" },
          { key: "archived", label: "Arşiv", count: !loading && archivedView ? total : undefined, testID: "products-filter-archived" },
        ]}
      />
      {grouped && token ? (
        <GroupedCatalog key={groupKey} token={token} search={debounced} canManage={canCreate} header={canCreate ? <GroupedActions /> : undefined} />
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
              {canCreate && !selected && products.length > 0 ? (
                <PressableScale testID="products-select" onPress={() => setSelected(new Set())} accessibilityRole="button" style={styles.selectLink}>
                  <Text style={[type.caption, { color: colors.primary, fontWeight: "700" }]}>Seç</Text>
                </PressableScale>
              ) : null}
              {archivedView && total >= ARCHIVED_LIMIT ? (
                <Text testID="archived-truncated" style={[type.caption, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                  İlk {ARCHIVED_LIMIT} arşivli ürün gösteriliyor; daha fazlası için arama yapın.
                </Text>
              ) : null}
              {/* Mağaza düzeyinde duran stok gönderimi (ör. Amazon Listings yetkisi yok). */}
              <StockPushWarnings channels={channels} style={styles.pushWarn} />
              {/* Muhasebe farkları yalnız tüm ürünler görünümünde; açık fark yoksa hiç görünmez. */}
              {!filtered && !archivedView && !debounced ? (
                <AccountingDifferences
                  onChanged={() => fetchPage(1, "refresh")}
                />
              ) : null}
              {/* Web "Stok" sayfası: toplamlar ve son hareketler, yalnız tüm ürünler görünümünde. */}
              {!filtered && !archivedView && !debounced ? <StockOverview onFilter={setFilter} /> : null}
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
          extraData={[lowIds, selected]}
          renderItem={({ item, index }) => {
            const out = item.stock <= 0;
            const low = !out && !archivedView && lowIds.has(item.id);
            const stockText = out ? (item.stock < 0 ? `Eksi stok · ${item.stock}` : "Tükendi") : low ? `Kritik · ${item.stock} satılabilir` : `${item.stock} satılabilir`;
            const row = (
              <PressableScale
                testID={`product-${item.id}`}
                onPress={() => {
                  if (selected) return toggle(item.id);
                  // Arşiv satırı önbellekte yoktur; ayrıntı temel alanlarla açılır.
                  rememberIfMissing(item);
                  router.push({ pathname: "/products/[id]", params: { id: item.id } });
                }}
                accessibilityRole={selected ? "checkbox" : "button"}
                accessibilityState={selected ? { checked: selected.has(item.id) } : undefined}
                accessibilityLabel={`${item.name}, stok ${item.stock}, fiyat ${formatTry(item.price)}`}
                style={[styles.row, { borderBottomColor: colors.border }]}
              >
                {/* T-0144: küçük görsel; yoksa nötr yer tutucu (çizim değil). */}
                {selected ? (
                  <View testID={`select-${item.id}`} style={[styles.check, { borderColor: selected.has(item.id) ? colors.primary : colors.border }]}>
                    {selected.has(item.id) ? <CheckIcon size={16} color={colors.primary} /> : null}
                  </View>
                ) : null}
                <MerchThumb uri={item.image_url && /^https?:\/\//i.test(item.image_url) ? item.image_url : null} size={46} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={[type.caption, tabular, { color: colors.textSecondary, marginTop: 3 }]} numberOfLines={1}>
                    {item.sku || item.barcode ? `${item.sku || item.barcode} · ` : ""}
                    <Text style={{ color: out ? colors.error : low ? colors.amber : colors.textSecondary, fontWeight: out || low ? "700" : "500" }}>{stockText}</Text>
                  </Text>
                </View>
                <View style={styles.trailing}>
                  <Text style={[styles.price, tabular, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {formatTry(item.price)}
                  </Text>
                </View>
                {selected ? null : <ChevronRightIcon size={14} color={colors.textTertiary} />}
              </PressableScale>
            );
            const content =
              archivedView && canCreate && !selected ? (
                <View>
                  {row}
                  <PressableScale testID={`unarchive-${item.id}`} onPress={() => unarchive(item.id)} accessibilityRole="button" accessibilityLabel={`${item.name} arşivden çıkar`} style={styles.unarchive}>
                    <Text style={[type.caption, { color: colors.primary, fontWeight: "700" }]}>Arşivden çıkar</Text>
                  </PressableScale>
                </View>
              ) : (
                row
              );
            // İlk ekrandaki satırlar sırayla kayarak gelir; sonradan yüklenenler beklemeden görünür.
            return index < 10 ? (
              <SafeAnimatedView
                entering={FadeInDown.delay(index * 35).duration(320)}
              >
                {content}
              </SafeAnimatedView>
            ) : (
              content
            );
          }}
          ListEmptyComponent={(() => {
            // T-0142 madde 6: hata / süzgeç-arama sonucu boş (Filtreleri temizle) / gerçekten ürün yok ayrımı.
            if (archivedView && !error && !debounced)
              return <EmptyState icon={<PackageIcon size={30} color={colors.primary} />} title="Arşivde ürün yok" description="Arşivlenen ürünler burada görünür." />;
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
      {selected && !grouped ? (
        <View testID="products-select-bar" style={[styles.selectBar, { borderTopColor: colors.border, backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <View style={styles.selectHead}>
            <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>{selected.size} ürün seçildi</Text>
            <PressableScale testID="products-select-all" onPress={() => setSelected(new Set(products.map((p) => p.id)))} accessibilityRole="button" style={styles.selectLink}>
              <Text style={[type.caption, { color: colors.primary, fontWeight: "700" }]}>Yüklenenlerin tümü ({products.length})</Text>
            </PressableScale>
            <PressableScale testID="products-select-cancel" onPress={() => setSelected(null)} accessibilityRole="button" style={styles.selectLink}>
              <Text style={[type.caption, { color: colors.textSecondary, fontWeight: "700" }]}>Vazgeç</Text>
            </PressableScale>
          </View>
          <Text accessibilityRole="header" style={[type.caption, { color: colors.textSecondary, fontWeight: "700" }]}>Riskli işlemler</Text>
          <Button testID="products-delete-selected" variant="destructive" label="Sil" busy={deleting} disabled={selected.size === 0} onPress={removeSelected} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  selectLink: { alignSelf: "flex-end", minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.xs },
  selectBar: { borderTopWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.xs },
  selectHead: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  unarchive: { alignSelf: "flex-end", minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.xs },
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
    paddingTop: spacing.xxs,
    paddingBottom: spacing.huge,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    paddingVertical: 11,
    minHeight: 74,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  name: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  price: { fontSize: 14, fontWeight: "700" },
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
