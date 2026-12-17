import { OPEN_UNSHIPPED_STATUSES, openListTitle } from "../../src/order-status";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Linking, Platform, RefreshControl, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { getIntegrations, getOrdersPage, getOrderStats, type OrderStats } from "../../src/api";
import { groupCount, ORDER_GROUPS, orderQuery, orderReportLink, visibleGroups, type OrderGroupKey } from "../../src/order-filters";
import { bulkDeleteOrders, canCreateHepsiJetShipment, takeOrdersChanged } from "../../src/api-siparis";
import { createHepsiJetShipment } from "../../src/api";
import { canAccess, canManage } from "../../src/auth/permissions";
import { Button } from "../../src/ui/Button";
import { isStoreIntegration, providerLabel } from "../../src/utils";
import { AlertIcon, ChartIcon, InboxIcon, PlugIcon, PrinterIcon, SlidersIcon, TrashIcon } from "../../src/components/Icons";
import { emptyCopy, emptyKind, WEB_INTEGRATIONS_URL } from "../../src/empty-kind";
import { isConnectionProblem } from "../../src/integration-sync";
import { PressableScale } from "../../src/components/KPICard";
import { printOrderLabel } from "../../src/labels";
import { labelSettingUnread, labelUnreadNotice, orderLabelChoice } from "../../src/label-options";
import { useFeedback } from "../../src/ui/Feedback";
import { EmptyState } from "../../src/components/EmptyState";
import { OrderRow, orderProvider } from "../../src/components/OrderRow";
import { groupByStep, nextStepKey } from "../../src/order-steps";
import { orderFlow } from "../../src/order-flow";
import { Skeleton } from "../../src/components/Skeleton";
import { useDebounce } from "../../src/hooks/useDebounce";
import { TabHeader } from "../../src/ui/Header";
import { LineRow, UnderlineTabs } from "../../src/ui/Studio";
import { Sheet } from "../../src/ui/Sheet";
import { PlatformLogo } from "../../src/components/PlatformLogo";
import { SearchField } from "../../src/ui/SearchField";
import type { Integration, Order } from "../../src/types";

// Durum grupları ortak modülde (src/order-filters.ts): süzgeç sunucuda, sayılar /orders/stats'tan (mağaza seçiliyse o mağaza).
type FilterKey = OrderGroupKey;
const FILTERS = ORDER_GROUPS;

const PER_PAGE = 30;
// Panel'deki "3 gündür bekliyor" uyarısı sunucuda bu eşikle sayılır: durumu "pending", kaydı 3 günden eski.
const STALE_MS = 3 * 24 * 3600 * 1000;

// Yüklenirken gerçek listeyle aynı biçim: tek yuvarlak kart, içinde iki satırlı sipariş satırları.
function OrdersSkeleton() {
  const { colors } = useTheme();
  return (
    <View
      style={styles.skeletonCard}
      accessibilityLabel="Siparişler yükleniyor"
    >
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <View
          key={i}
          style={[styles.skeletonRow, { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }]}
        >
          <Skeleton width={40} height={40} borderRadius={10} />
          <View style={{ flex: 1, gap: 9 }}>
            <View style={styles.skeletonLine}>
              <Skeleton width={i % 2 ? "48%" : "58%"} height={14} />
              <Skeleton width={72} height={14} />
            </View>
            <View style={styles.skeletonLine}>
              <Skeleton width={i % 2 ? "44%" : "36%"} height={11} />
              <Skeleton width={78} height={20} borderRadius={10} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

// Sipariş satırını sola kaydırınca "Etiket" eylemi açılır (yalnızca cihazda).
function SwipeableOrder({ order, divider, onPrint, busy, flagInvoice, unreadType }: { order: Order; divider: boolean; flagInvoice: boolean; onPrint: (o: Order) => void; busy: boolean; unreadType?: string }) {
  const { colors } = useTheme();
  const ref = useRef<SwipeableMethods>(null);
  if (Platform.OS === "web") return <OrderRow order={order} divider={divider} flagInvoice={flagInvoice} />;
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={36}
      overshootRight={false}
      renderRightActions={() => (
        <PressableScale
          testID={`order-print-${order.id}`}
          accessibilityRole="button"
          accessibilityLabel={unreadType ? `Etiketi yazdır: ${unreadType}` : "Etiketi yazdır"}
          disabled={busy}
          onPress={() => {
            ref.current?.close();
            onPrint(order);
          }}
          style={[styles.swipeAction, { backgroundColor: colors.primary }]}
        >
          {busy ? <ActivityIndicator color={colors.onPrimary} /> : <PrinterIcon size={20} color={colors.onPrimary} />}
          <Text numberOfLines={3} style={[styles.swipeText, { color: colors.onPrimary, textAlign: "center" }]}>{unreadType || "Etiket"}</Text>
        </PressableScale>
      )}
    >
      <View style={{ backgroundColor: colors.background }}>
        <OrderRow order={order} divider={divider} flagInvoice={flagInvoice} />
      </View>
    </ReanimatedSwipeable>
  );
}

export default function OrdersScreen() {
  const params = useLocalSearchParams<{ filter?: string; stale?: string; open?: string; t?: string }>();
  const { token, user } = useAuth();
  const reportLink = orderReportLink(canAccess(user, "reports"));
  const { colors } = useTheme();
  const [filter, setFilter] = useState<FilterKey>("all");
  // Panel uyarısından gelindiğinde yalnızca 3 günden eski bekleyen siparişler, en eskiden yeniye listelenir.
  const [staleOnly, setStaleOnly] = useState(false);
  // Panel "Kargolanacak" kartından: tüm açık ve kargolanmamış siparişler (ödeme bekleyen + gönderime hazır).
  const [openOnly, setOpenOnly] = useState(false);
  const special = staleOnly || openOnly;
  const [integrationId, setIntegrationId] = useState<string>("");
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  // T-0142 madde 6: boş liste ayrımı için mağaza listesi okundu mu (okunamazsa "bağlı değil" denmez).
  const [storesKnown, setStoresKnown] = useState(false);
  // Yüklenirken değil, yalnız istek düşünce: kaydırma düğmesi türü söyler.
  const [storesFailed, setStoresFailed] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 350);
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const { toast, confirm } = useFeedback();
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [purging, setPurging] = useState(false);
  // A6: toplu HepsiJet gönderisi — seçim kipi (yalnız gönderisi açılabilen siparişler seçilebilir).
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");
  const [storeSheet, setStoreSheet] = useState(false);
  const storeName = (id: string) => {
    const i = integrations.find((x) => x.id === id);
    return i ? i.name || providerLabel(String(i.provider || "")) : "";
  };

  const unreadLabelType = (order: Order) => {
    const choice = orderLabelChoice(orderProvider(order) || String(order.channel || ""), (order as any).cargo_provider);
    return labelSettingUnread(storesFailed, integrations, order.integration_id, choice) ? choice.main.label : undefined;
  };

  const printLabel = useCallback(
    async (order: Order) => {
      if (!token) return;
      if (printingId) {
        toast("Bir etiket hazırlanıyor, lütfen bekleyin.");
        return;
      }
      setPrintingId(order.id);
      toast("Etiket hazırlanıyor…");
      try {
        // Mağaza ayarındaki etiket türü (her basışta taze okunur; okunamazsa eldeki liste); n11/Idefix ön koşulu satırdan.
        let readFailed = false;
        const stores = await getIntegrations(token).catch(() => ((readFailed = true), integrations));
        const stored = stores.find((i) => i.id === order.integration_id)?.label_template;
        const provider = orderProvider(order);
        const choice = orderLabelChoice(provider || String(order.channel || ""), (order as any).cargo_provider, stored);
        const { main } = choice;
        if (labelSettingUnread(readFailed, stores, order.integration_id, choice)) toast(labelUnreadNotice(main), "info");
        const { printed, notice } = await printOrderLabel(token, order.id, provider, { order, template: main.template });
        if (notice) toast(notice);
        if (printed) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } catch (e: any) {
        toast(e?.message || "Etiket alınamadı.", "error");
      } finally {
        setPrintingId(null);
      }
    },
    [token, printingId, toast, integrations]
  );

  // Panel'deki kısayollar süzgeçle gelir (ör. bekleyen siparişler).
  useEffect(() => {
    const f = String(params.filter || "");
    if (FILTERS.some((x) => x.key === f)) setFilter(f as FilterKey);
    if (params.t) {
      setStaleOnly(params.stale === "1");
      setOpenOnly(params.open === "1" && params.stale !== "1");
    }
    // `t` her gelişte değişir; aynı süzgeçle ikinci kez gelindiğinde de uygulanır.
  }, [params.filter, params.stale, params.open, params.t]);

  useEffect(() => {
    if (!token) return;
    getIntegrations(token)
      // Kargo ve muhasebe bağlantıları sipariş döndürmez; mağaza çiplerinde yer almaz.
      .then((list) => {
        setIntegrations((Array.isArray(list) ? list : []).filter(isStoreIntegration));
        setStoresKnown(Array.isArray(list));
      })
      .catch(() => (setStoresKnown(false), setStoresFailed(true)));
  }, [token]);

  const fetchPage = useCallback(
    async (nextPage: number, mode: "reset" | "more" | "refresh") => {
      if (!token) return;
      const id = ++requestId.current;
      if (mode === "reset") setLoading(true);
      if (mode === "more") setLoadingMore(true);
      try {
        const res = await getOrdersPage(token, {
          page: nextPage,
          perPage: PER_PAGE,
          search: debouncedSearch || undefined,
          // Açık / 3 günlük görünüm açık + kargolanmamış iç durumları ister (order-status.ts); diğerlerinde sunucu grubu (status_group).
          statuses: special ? OPEN_UNSHIPPED_STATUSES : undefined,
          statusGroup: special ? undefined : orderQuery({ group: filter }).statusGroup,
          integrationId: integrationId || undefined,
          sortBy: staleOnly ? "created_at" : undefined,
        });
        if (id !== requestId.current) return; // Daha yeni bir istek var.
        if (staleOnly) {
          // Liste en eskiden yeniye gelir; eşiği aşmayan ilk kayıtta eski siparişler bitmiştir.
          const cutoff = Date.now() - STALE_MS;
          const stale = res.items.filter((o) => {
            const ts = o.created_at ? Date.parse(String(o.created_at)) : NaN;
            return !Number.isNaN(ts) && ts <= cutoff;
          });
          const more = stale.length === res.items.length && nextPage < res.totalPages;
          setOrders((prev) => {
            if (mode !== "more") return stale;
            const known = new Set(prev.map((o) => o.id));
            return [...prev, ...stale.filter((o) => !known.has(o.id))];
          });
          // Bu kipte kesin toplam yalnızca son sayfa yüklenince bilinir; başlık o zamana dek "30+" yazar.
          setTotal((prev) => (mode === "more" ? prev + stale.length : stale.length));
          setPage(nextPage);
          setHasMore(more);
          setError(null);
          return;
        }
        setOrders((prev) => {
          if (mode !== "more") return res.items;
          const known = new Set(prev.map((o) => o.id));
          return [...prev, ...res.items.filter((o) => !known.has(o.id))];
        });
        setTotal(res.total);
        setPage(nextPage);
        setHasMore(nextPage < res.totalPages);
        setError(null);
      } catch (e: any) {
        if (id !== requestId.current) return;
        setError(e?.message || "Siparişler yüklenemedi.");
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [token, filter, staleOnly, openOnly, debouncedSearch, integrationId]
  );

  useEffect(() => {
    fetchPage(1, "reset");
  }, [fetchPage]);

  // Süzgeç çiplerindeki sayılar: tüm siparişler üzerinden (yüklenen sayfa değil); mağaza seçiliyse yalnız o mağaza.
  const [stats, setStats] = useState<OrderStats | null>(null);
  const loadStats = useCallback(() => {
    if (!token) return;
    getOrderStats(token, integrationId || undefined)
      .then(setStats)
      .catch(() => setStats(null));
  }, [token, integrationId]);
  useEffect(() => {
    loadStats();
  }, [loadStats]);
  // Havale onayından dönüşte satır ve sekme sayıları eski kalmasın.
  useFocusEffect(
    useCallback(() => {
      if (!takeOrdersChanged()) return;
      loadStats();
      fetchPage(1, "refresh");
    }, [loadStats, fetchPage])
  );

  // Web "Silinmişleri sil": yalnız "deleted" durumundaki siparişler kalıcı silinir; sunucu bir sonraki senkronda
  // yeniden içeri almaz (mezar kaydı). Ekranda yüklü olanlar silinir; liste sonra yeniden okunur.
  const deletedIds = filter === "deleted" && !special ? orders.filter((o) => o.status === "deleted").map((o) => o.id) : [];
  const canPurge = deletedIds.length > 0 && canManage(user, "orders");
  const purgeDeleted = async () => {
    if (!token || purging || deletedIds.length === 0) return;
    const ok = await confirm({
      title: `${deletedIds.length} silinmiş sipariş kalıcı olarak kaldırılsın mı?`,
      message: "Bu siparişler ObiHub'dan tamamen silinir ve mağaza senkronunda yeniden gelmez. Geri alınamaz.",
      confirmLabel: "Kalıcı olarak sil",
      destructive: true,
    });
    if (!ok) return;
    setPurging(true);
    try {
      const r = await bulkDeleteOrders(token, deletedIds);
      toast(`${r?.deleted_count ?? deletedIds.length} sipariş silindi.`, "success");
      await fetchPage(1, "refresh");
    } catch (e: any) {
      toast(e?.message || "Toplu silme başarısız.", "error");
    } finally {
      setPurging(false);
    }
  };

  const canBulk = canManage(user, "orders");
  // "Kargolanacak" (açık siparişler) ve "Gönderime hazır" görünümünde liste sıradaki adıma göre, akış sırasıyla gruplanır.
  const grouped = !staleOnly && (openOnly || filter === "ready_to_ship");
  const groups = grouped ? groupByStep(orders, (o) => nextStepKey(orderFlow(o as any, orderProvider(o), integrations))) : null;
  const rows = groups ? groups.flatMap((g) => g.items) : orders;
  // Her grubun ilk satırına başlık, son satırına alt köşe; sayı yalnız tüm sayfalar yüklenince yazılır.
  const heads = new Map((groups || []).map((g) => [g.items[0].id, g]));
  const tails = new Set((groups || []).map((g) => g.items[g.items.length - 1].id));
  const eligibleCount = orders.filter((o) => canCreateHepsiJetShipment(o as any, orderProvider(o))).length;
  const runBulk = async () => {
    if (!token || bulkBusy || selected.size === 0) return;
    const ids = orders.filter((o) => selected.has(o.id)).map((o) => o.id);
    const ok = await confirm({
      title: `${ids.length} siparişe HepsiJet gönderisi açılsın mı?`,
      message: "Her sipariş için HepsiJet'te gönderi açılır ve barkod üretilir. İşlem sırayla yapılır.",
      confirmLabel: "Gönderileri oluştur",
    });
    if (!ok) return;
    setBulkBusy(true);
    let done = 0;
    let inProgress = 0;
    const failed: string[] = [];
    for (const id of ids) {
      setBulkProgress(`${done + inProgress + failed.length + 1}/${ids.length}`);
      try {
        const r: any = await createHepsiJetShipment(token, id);
        if (r?.success) done += 1;
        else if (r?.in_progress) inProgress += 1;
        else failed.push(r?.message || "Gönderi oluşturulamadı");
      } catch (e: any) {
        failed.push(e?.message || "Gönderi oluşturulamadı");
      }
    }
    setBulkBusy(false);
    setBulkProgress("");
    setSelected(new Set());
    setSelectMode(false);
    const parts = [`${done} gönderi oluşturuldu`, inProgress ? `${inProgress} zaten sürüyor` : null, failed.length ? `${failed.length} başarısız (${failed[0]})` : null].filter(Boolean);
    toast(parts.join(" · ") + ".", failed.length ? "error" : "success");
    fetchPage(1, "refresh");
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="orders-screen">
      <TabHeader
        title="Siparişler"
        subtitle={loading ? undefined : `${total}${staleOnly && hasMore ? "+" : ""} sipariş`}
        action={
          reportLink ? (
            <PressableScale
              testID="orders-report-btn"
              onPress={() => router.push(reportLink.route)}
              accessibilityRole="button"
              accessibilityLabel={reportLink.a11y}
              hitSlop={6}
              style={[styles.reportBtn, { borderColor: colors.border }]}
            >
              <ChartIcon size={16} color={colors.textPrimary} />
              <Text style={[type.caption, styles.reportText, { color: colors.textPrimary }]} numberOfLines={1}>
                {reportLink.label}
              </Text>
            </PressableScale>
          ) : undefined
        }
      />
      {/* T-0144 PM: mağaza seçimi aramanın yanındaki süzgeç düğmesinde (Design Lab rota 5). */}
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <SearchField testID="orders-search" inset={false} value={search} onChangeText={setSearch} placeholder="Müşteri veya sipariş no ara" />
        </View>
        {integrations.length > 1 ? (
          <PressableScale
            testID="orders-store-filter"
            onPress={() => setStoreSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={integrationId ? `Mağaza süzgeci: ${storeName(integrationId)}` : "Mağaza süzgeci: tüm mağazalar"}
            style={[styles.filterBtn, { borderColor: integrationId ? colors.primary : colors.border, backgroundColor: colors.surface }]}
          >
            <SlidersIcon size={20} color={integrationId ? colors.primary : colors.textSecondary} />
            {integrationId ? <View style={[styles.filterDot, { backgroundColor: colors.primary, borderColor: colors.surface }]} /> : null}
          </PressableScale>
        ) : null}
      </View>
      {integrationId ? (
        <Text testID="orders-store-active" style={[type.caption, styles.storeActive, { color: colors.textSecondary }]} numberOfLines={1}>
          {`Mağaza: ${storeName(integrationId)}`}
        </Text>
      ) : null}
      {/* Toplu HepsiJet gönderisi yalnız gönderime hazır görünümünde (ve Kargolanacak listesinde). */}
      {canBulk && (filter === "ready_to_ship" || openOnly) && (selectMode || eligibleCount > 0) ? (
        <View style={styles.bulkToggle}>
          <Text style={[type.caption, { color: colors.textSecondary, flex: 1 }]} numberOfLines={1}>
            {selectMode ? "Gönderi açılacak siparişleri seçin" : `${eligibleCount} siparişe toplu HepsiJet gönderisi açılabilir`}
          </Text>
          <Button
            testID="orders-bulk-toggle"
            size="sm"
            variant={selectMode ? "secondary" : "ghost"}
            label={selectMode ? "Vazgeç" : "Toplu gönderi"}
            disabled={bulkBusy}
            onPress={() => {
              setSelectMode((v) => !v);
              setSelected(new Set());
            }}
          />
        </View>
      ) : null}
      {/* T-0144: durum grupları eşit aralıklı alt çizgili sekmeler + sayaç (4+ sekmede yatay kaydırılır). */}
      <UnderlineTabs
        testID="orders-filters"
        style={{ marginTop: spacing.sm }}
        value={special ? "__special" : filter}
        onChange={(k) => {
          if (k === "__special") return;
          setStaleOnly(false);
          setOpenOnly(false);
          setFilter(k as FilterKey);
        }}
        items={[
          ...(special ? [{ key: "__special", label: openListTitle(openOnly, staleOnly), testID: staleOnly ? "orders-filter-stale" : "orders-filter-open" }] : []),
          ...visibleGroups(stats, filter).map((f) => ({ key: f.key, label: f.label, count: groupCount(stats, f.key), testID: `orders-filter-${f.key}` })),
        ]}
      />

      {loading ? (
        <View style={styles.list}>
          <OrdersSkeleton />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          initialNumToRender={12}
          windowSize={7}
          keyboardDismissMode="on-drag"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasMore && !loadingMore && !loading) fetchPage(page + 1, "more");
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadStats(); fetchPage(1, "refresh"); }} tintColor={colors.primary} />}
          ListHeaderComponent={
            canPurge ? (
              <View style={[styles.purgeCard, { backgroundColor: colors.surface }]} testID="orders-purge-card">
                <Text style={[type.footnote, { color: colors.textSecondary, flex: 1 }]}>
                  Mağazada silinen siparişler. Kalıcı olarak kaldırabilirsiniz.
                </Text>
                <Button
                  testID="orders-purge-btn"
                  size="sm"
                  variant="destructive"
                  label={`${deletedIds.length} siparişi sil`}
                  icon={<TrashIcon size={14} color={colors.error} />}
                  busy={purging}
                  onPress={purgeDeleted}
                />
              </View>
            ) : null
          }
          renderItem={({ item, index }) => {
            const head = heads.get(item.id);
            const first = grouped ? Boolean(head) : index === 0;
            const last = grouped ? tails.has(item.id) : index === rows.length - 1;
            return (
            <>
              {head ? (
                <View testID={`order-group-${head.key}`} style={styles.groupHead} accessibilityRole="header">
                  <Text style={[type.footnote, styles.groupTitle, { color: colors.textSecondary }]}>{head.title}</Text>
                  {!hasMore ? <Text style={[type.footnote, tabular, { color: colors.textSecondary }]}>{head.items.length}</Text> : null}
                </View>
              ) : null}
            <View>
              {selectMode ? (
                (() => {
                  const ok = canCreateHepsiJetShipment(item as any, orderProvider(item));
                  const sel = selected.has(item.id);
                  return (
                    <PressableScale
                      testID={`order-select-${item.id}`}
                      disabled={!ok || bulkBusy}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        });
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: sel, disabled: !ok }}
                      style={[styles.selectRow, { opacity: ok ? 1 : 0.4 }]}
                    >
                      <View style={[styles.check, { borderColor: sel ? colors.primary : colors.textTertiary, backgroundColor: sel ? colors.primary : "transparent" }]}>
                        {sel ? <Text style={[styles.checkMark, { color: colors.onPrimary }]}>✓</Text> : null}
                      </View>
                      <View style={{ flex: 1 }} pointerEvents="none">
                        <OrderRow order={item} divider={false} flagInvoice={grouped} />
                      </View>
                    </PressableScale>
                  );
                })()
              ) : (
                <SwipeableOrder order={item} divider={!first} flagInvoice={grouped} onPrint={printLabel} busy={printingId === item.id} unreadType={unreadLabelType(item)} />
              )}
            </View>
            </>
            );
          }}
          ListEmptyComponent={(() => {
            const kind = emptyKind({
              error,
              sourceCount: storesKnown ? integrations.length : null,
              filtersActive: Boolean(debouncedSearch) || filter !== "all" || special || Boolean(integrationId),
              syncFailed: integrations.filter(isConnectionProblem).length,
            });
            const c = emptyCopy("orders", kind, { error: error || undefined, syncFailed: integrations.filter(isConnectionProblem).length });
            const canStores = canAccess(user, "integrations");
            const act =
              c.action === "retry" ? () => fetchPage(1, "reset")
              : c.action === "clear" ? () => { setSearch(""); setFilter("all"); setStaleOnly(false); setOpenOnly(false); setIntegrationId(""); }
              : c.action === "web" ? () => Linking.openURL(WEB_INTEGRATIONS_URL).catch(() => {})
              : c.action === "stores" && canStores ? () => router.push("/(tabs)/integrations")
              : undefined;
            const Icon = kind === "error" || kind === "sync_error" ? AlertIcon : kind === "no_source" ? PlugIcon : InboxIcon;
            return (
              <EmptyState
                icon={<Icon size={30} color={kind === "error" ? colors.error : kind === "sync_error" ? colors.warning : colors.primary} />}
                title={c.title}
                description={c.description}
                actionLabel={act ? c.actionLabel : undefined}
                onAction={act}
              />
            );
          })()}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
            ) : orders.length > 0 && !hasMore ? (
              <Text style={[type.caption, { color: colors.textTertiary, textAlign: "center", marginVertical: spacing.lg }]}>Listenin sonu</Text>
            ) : null
          }
        />
      )}
      <Sheet visible={storeSheet} title="Mağaza" onClose={() => setStoreSheet(false)} testID="orders-store-sheet">
        {[{ id: "", name: "Tüm mağazalar" } as Integration, ...integrations].map((i, idx, all) => (
          <LineRow
            key={i.id || "all"}
            testID={`orders-store-${i.id || "all"}`}
            last={idx === all.length - 1}
            leading={i.id ? <PlatformLogo provider={String(i.provider || "")} framed /> : <View style={{ width: 40 }} />}
            title={i.id ? i.name || providerLabel(String(i.provider || "")) : "Tüm mağazalar"}
            value={integrationId === (i.id || "") ? "Seçili" : undefined}
            valueTone="brand"
            onPress={() => {
              setIntegrationId(i.id || "");
              setStoreSheet(false);
            }}
          />
        ))}
      </Sheet>
      {selectMode && selected.size > 0 ? (
        <View style={[styles.bulkBar, { backgroundColor: colors.surface, borderTopColor: colors.borderSubtle }]}>
          <Button
            testID="orders-bulk-run"
            label={bulkBusy ? `Oluşturuluyor ${bulkProgress}` : `${selected.size} siparişe gönderi oluştur`}
            busy={false}
            disabled={bulkBusy}
            onPress={runBulk}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reportBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: spacing.md, borderRadius: 11, borderWidth: 1 },
  reportText: { fontWeight: "700" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg },
  filterBtn: { width: 47, height: 47, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  filterDot: { position: "absolute", top: 9, right: 9, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  storeActive: { marginHorizontal: spacing.lg, marginTop: 6 },
  bulkToggle: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.xs },
  bulkBar: { padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  selectRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  checkMark: { fontSize: 13, fontWeight: "800" },
  wrap: { flex: 1 },
  purgeCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.group, marginBottom: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingTop: 2, paddingBottom: spacing.xxl },
  // Kaydırma eylemi satırın tam yüksekliğini kaplar (satır iki satıra çıksa da).
  swipeAction: { width: 88, alignSelf: "stretch", minHeight: 68, alignItems: "center", justifyContent: "center", gap: 4 },
  skeletonCard: {},
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 12, minHeight: 66 },
  skeletonLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  swipeText: { fontSize: 13, fontWeight: "600" },
  first: { borderTopLeftRadius: radius.group, borderTopRightRadius: radius.group, overflow: "hidden" },
  last: { borderBottomLeftRadius: radius.group, borderBottomRightRadius: radius.group, overflow: "hidden" },
  groupHead: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.lg, marginBottom: 2 },
  groupTitle: { fontWeight: "600" },
});
