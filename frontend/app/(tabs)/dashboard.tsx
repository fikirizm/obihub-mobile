import { todoCard } from "../../src/order-status";
import { alertText, stockAlertParams } from "../../src/low-stock";
import { greeting } from "../../src/greeting";
import { attentionItems, chartCompact, compactLine, type AttentionItem } from "../../src/dashboard-attention";
import { channelParts } from "../../src/dashboard-channels";
import React, { useCallback, useMemo, useState } from "react";
import { InlineEmpty } from "../../src/components/InlineEmpty";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FadeInDown } from "react-native-reanimated";
import { useAuth } from "../../src/auth/AuthProvider";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { getDashboardStats, getFinanceOverview, getOrdersPage, getRecentOrders, getSalesChart, getSmartAlerts } from "../../src/api";
import { canAccess, canManage, canSeeReceipts, canSell } from "../../src/auth/permissions";
import { QuickSaleCard } from "../../src/components/QuickSaleCard";
import { compactTry } from "../../src/money-format";
import { formatTry } from "../../src/utils";
import { AnimatedNumber, Sparkline } from "../../src/components/Charts";
import { AlertIcon, ChartIcon, InboxIcon, PackageIcon, TruckIcon, UserIcon, WalletIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { NetworkErrorBanner } from "../../src/components/NetworkErrorBanner";
import { OrderRow } from "../../src/components/OrderRow";
import { DashboardSkeleton } from "../../src/components/Skeleton";
import { loadCache, saveCache } from "../../src/offlineCache";
import { useFocusLoad } from "../../src/hooks/useFocusLoad";
import { TabHeader } from "../../src/ui/Header";
import { HeroCard, ON_HERO } from "../../src/ui/HeroCard";
import { Button } from "../../src/ui/Button";
import { Card, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import { ObiCard } from "../../src/components/ObiCard";
import type { DashboardStats, Order, SalesChartPoint, SmartAlert, User } from "../../src/types";

type Range = "7" | "30";
type DashData = {
  stats: DashboardStats | null;
  today: { revenue: number; orders: number } | null;
  // Bugün dahil son 30 günün günlük satışı (eskiden yeniye); alınamadıysa null.
  daily: SalesChartPoint[] | null;
  alerts: SmartAlert[];
  recent: Order[];
  overdueReceivable: number;
  overduePayable: number;
};

const EMPTY: DashData = { stats: null, today: null, daily: null, alerts: [], recent: [], overdueReceivable: 0, overduePayable: 0 };
const CACHE_KEY = "dashboard_v5";


const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Günlük satış web paneliyle aynı uçtan (/dashboard/sales-chart): Europe/Istanbul günü, sipariş tarihi, iptal/silinen
// hariç, bugün dahil son 30 gün (en eski → bugün). "Bugün" rakamı da aynı tanımla /dashboard/stats'tan gelir.
async function getDailySales(token: string): Promise<SalesChartPoint[]> {
  const rows = await getSalesChart(token, 30);
  if (rows.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(String(d?.date || "")))) throw new Error("Dönem verisi günlük değil.");
  return rows.map((d) => ({ date: String(d.date), total: Number(d.total || 0), count: Number(d.count || 0) }));
}

// Sunucudaki uyarı hedeflerinden mobilde karşılığı olanlar.
function alertTarget(alert: SmartAlert, user: User | null): (() => void) | undefined {
  const path = alert.action_path;
  if (path === "/siparisler") {
    // Bekleyen uyarısı yalnızca 3 günü aşan bekleyenleri sayar; hacim düşüşü uyarısı tüm siparişlerle ilgilidir.
    // "3 gündür kargolanmadı" (stale_orders) listesi açık + kargolanmamış kümedir (order-status OPEN_UNSHIPPED_STATUSES).
    const params = alert.type === "stale_unshipped" || alert.type === "stale_orders" ? { filter: "all", stale: "1", open: "" } : { filter: "all", stale: "", open: "" };
    return () => router.push({ pathname: "/(tabs)/orders", params: { ...params, t: String(Date.now()) } });
  }
  const stock = stockAlertParams(path);
  if (stock && (canAccess(user, "catalog") || canAccess(user, "inventory"))) return () => router.push({ pathname: "/products", params: stock });
  if (path === "/entegrasyon-isleri" && canAccess(user, "catalog")) return () => router.push("/jobs");
  return undefined;
}

export default function DashboardScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const billing = canAccess(user, "billing");
  const [data, setData] = useState<DashData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState<Range>("7");

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) {
        const cached = await loadCache<DashData>(CACHE_KEY);
        if (cached?.stats) {
          setData(cached);
          setOffline(true);
          setLoading(false);
        }
      }
      try {
        // Rakamlar sunucuda hesaplanır; web paneliyle aynı uçlar kullanılır.
        const [stats, daily, alerts, recent, overdue] = await Promise.all([
          getDashboardStats(token),
          getDailySales(token).catch(() => null),
          getSmartAlerts(token).catch(() => []),
          // Web panosuyla aynı uç; okunamazsa sipariş listesinin ilk sayfası.
          getRecentOrders(token, 5).catch(() => getOrdersPage(token, { page: 1, perPage: 5 }).then((r) => r.items)).catch(() => []),
          billing
            ? getFinanceOverview(token).then((f) => ({ r: f.overdue_receivable, p: f.overdue_payable })).catch(() => ({ r: 0, p: 0 }))
            : Promise.resolve({ r: 0, p: 0 }),
        ]);
        const next: DashData = { stats, today: null, daily, alerts, recent, overdueReceivable: overdue.r, overduePayable: overdue.p };
        setData(next);
        setOffline(false);
        setFailed(false);
        await saveCache(CACHE_KEY, next);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, billing]
  );

  useFocusLoad(load, { hasData: Boolean(data.stats) });

  // Bugün: web paneliyle aynı sunucu değeri (İstanbul günü, sipariş tarihi, iptal/silinen hariç).
  const todayRevenue = Number(data.stats?.revenue_today ?? 0);
  const todayOrders = Number(data.stats?.orders_today ?? 0);
  const channelLine = channelParts(data.stats?.today_channels).map((p) => `${p.label}\u00a0${formatTry(p.revenue)}`).join(" · ");
  // Bugün dahil son 7 ya da 30 gün. Dönem toplamı Raporlar ekranıyla aynı sunucu verisinden gelir.
  const periodReady = Array.isArray(data.daily);
  const points = useMemo(() => (data.daily || []).slice(-Number(range)), [data.daily, range]);
  const [chartWidth, setChartWidth] = useState(0);
  const periodRevenue = useMemo(() => points.reduce((s, p) => s + Number(p.total || 0), 0), [points]);
  const periodOrders = useMemo(() => points.reduce((s, p) => s + Number(p.count || 0), 0), [points]);
  // Grafiğin son noktası üstteki "Bugün" rakamıyla aynı değeri gösterir.
  const chartValues = useMemo(() => {
    const today = points.length > 0 ? points[points.length - 1].date : dayKey(new Date());
    return points.map((p) => (p.date === today ? Math.max(Number(p.total || 0), todayRevenue) : Number(p.total || 0)));
  }, [points, todayRevenue]);
  // T-0142 madde 1: dönemde satış yoksa grafik tek satıra iner.
  const compact = chartCompact(points, periodReady);
  const todayLabel = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const stats = data.stats;
  // T-0142 madde 1: Dikkat isteyenler ciro grafiğinin üstünde (gecikmiş alacak/borç · kritik stok · bekleyen sipariş · diğer).
  const todo = todoCard(stats);
  const attention = attentionItems({ overdueReceivable: data.overdueReceivable, overduePayable: data.overduePayable || 0, alerts: data.alerts, pendingOrders: todo });
  const todoInAttention = attention.some((a) => a.key === "orders-pending");
  const attentionRow = (a: AttentionItem, i: number) => {
    const tone = a.severity === "error" ? "error" : "warning";
    const leading = (
      <IconTile tone={tone}>
        <AlertIcon size={18} color={tone === "error" ? colors.error : colors.warning} />
      </IconTile>
    );
    if (a.group === "money")
      return (
        <ListRow
          key={a.key}
          testID={a.key === "receivable" ? "todo-overdue" : "todo-overdue-payable"}
          divider={i > 0}
          leading={leading}
          title={a.title || ""}
          subtitle={`${formatTry(a.amount || 0)} ${a.key === "receivable" ? "tahsil edilmeyi" : "ödenmeyi"} bekliyor`}
          chevron
          // Tutar Finans özetinden gelir; aynı rakam o ekranda görünür.
          onPress={() => router.push("/(tabs)/finance")}
        />
      );
    if (a.pending)
      return (
        <ListRow
          key={a.key}
          testID={`todo-${todo.key}`}
          divider={i > 0}
          leading={leading}
          title={`${a.pending.value} sipariş · ${a.pending.label}`}
          subtitle={a.pending.hint}
          chevron
          accessibilityLabel={`${a.pending.label} siparişler, ${a.pending.value}`}
          onPress={() => router.push({ pathname: "/(tabs)/orders", params: { ...(a.pending!.params || {}), t: String(Date.now()) } })}
        />
      );
    const go = a.alert ? alertTarget(a.alert as SmartAlert, user) : undefined;
    return (
      <ListRow key={a.key} testID={`alert-${a.alert?.type}`} divider={i > 0} leading={leading} {...alertText(a.alert!)} chevron={Boolean(go)} onPress={go} />
    );
  };

  // Rolün erişebildiği kısayollar.
  const shortcuts = [
    (canAccess(user, "catalog") || canAccess(user, "inventory")) && {
      key: "products", title: "Ürünler", desc: "Stok ve fiyat", Icon: PackageIcon, go: () => router.push("/products"),
    },
    canAccess(user, "reports") && {
      key: "reports", title: "Sipariş Raporu", desc: "Ciro, kanal ve ürün", Icon: ChartIcon, go: () => router.push("/reports"),
    },
    canAccess(user, "customers") && {
      key: "customers", title: "Cariler", desc: "Bakiye ve tahsilat", Icon: UserIcon, go: () => router.push("/customers"),
    },
    billing && {
      key: "cash", title: "Kasa ve banka", desc: "Bakiye ve hareketler", Icon: WalletIcon, go: () => router.push("/cash"),
    },
  ].filter(Boolean) as { key: string; title: string; desc: string; Icon: typeof PackageIcon; go: () => void }[];

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="dashboard-screen">
      <TabHeader title={greeting(new Date().getHours(), user?.full_name)} eyebrow={todayLabel} company={user?.company_name} />
      <NetworkErrorBanner visible={offline && failed} offline />
      {loading ? (
        <ScrollView contentContainerStyle={{ paddingTop: spacing.sm }}>
          <DashboardSkeleton />
        </ScrollView>
      ) : !stats ? (
        <View style={styles.errorWrap}>
          <Text style={[type.headline, { color: colors.textPrimary, textAlign: "center" }]}>Panel yüklenemedi</Text>
          <Text style={[type.body, { color: colors.textSecondary, textAlign: "center", marginTop: spacing.xs }]}>
            İnternet bağlantınızı kontrol edip tekrar deneyin.
          </Text>
          <Button label="Tekrar dene" onPress={() => { setLoading(true); load(true); }} style={{ marginTop: spacing.lg, alignSelf: "stretch" }} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={colors.primary} />}
        >
          <SafeAnimatedView entering={FadeInDown.duration(380)}>
            <ObiCard />
          </SafeAnimatedView>
          {attention.length > 0 ? (
            <SafeAnimatedView entering={FadeInDown.duration(400)}>
              <SectionTitle title="Dikkat isteyenler" />
              <View testID="dash-attention">
                <Card style={styles.block}>{attention.map(attentionRow)}</Card>
              </View>
            </SafeAnimatedView>
          ) : null}
          {/* Ciro kartı: bugün, dönem cirosu ve günlük grafik */}
          <SafeAnimatedView entering={FadeInDown.duration(420)}>
          <HeroCard style={{ marginTop: spacing.md }}>
            <View style={styles.heroTop}>
              <View style={styles.liveChip}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>Bugün</Text>
              </View>
              <View style={styles.rangeToggle} accessibilityRole="tablist">
                {(["7", "30"] as Range[]).map((r) => (
                  <PressableScale
                    key={r}
                    testID={`segment-${r}`}
                    onPress={() => setRange(r)}
                    accessibilityRole="tab"
                    accessibilityLabel={`Son ${r} gün`}
                    accessibilityState={{ selected: range === r }}
                    // 30 pt yüksek düğme: 8 pt pay ile dokunma alanı 46 pt.
                    hitSlop={8}
                    style={[styles.rangeBtn, range === r && styles.rangeBtnActive]}
                  >
                    <Text style={[styles.rangeText, range === r && styles.rangeTextActive]}>{r} gün</Text>
                  </PressableScale>
                ))}
              </View>
            </View>

            {/* P6.3: bugünkü ciro Sipariş Raporu'na geçer (web: /siparisler/performans, rapor izni). */}
            <PressableScale
              testID="dash-today-report"
              disabled={!canAccess(user, "reports")}
              onPress={() => router.push("/reports")}
              accessibilityRole={canAccess(user, "reports") ? "button" : undefined}
              accessibilityLabel={`Bugün ${formatTry(todayRevenue)} ciro, ${todayOrders} satış${channelLine ? `. ${channelLine}` : ""}${canAccess(user, "reports") ? ". Sipariş Raporu'nu aç" : ""}`}
            >
              <AnimatedNumber testID="dash-today-revenue" value={todayRevenue} format={(n) => formatTry(n)} style={[styles.heroValue, tabular]} />
              <View style={styles.todayRow}>
                <Text testID="dash-today-orders" style={styles.heroSub}>{todayOrders} satış</Text>
                {canAccess(user, "reports") ? <Text style={styles.reportLink}>Sipariş Raporu ›</Text> : null}
              </View>
              {channelLine ? <Text testID="dash-today-channels" style={styles.heroSub}>{channelLine}</Text> : null}
            </PressableScale>

            {compact ? (
              <View testID="dash-chart-compact" style={styles.compactRow} accessible accessibilityLabel={compactLine(range)}>
                <View style={[styles.liveDot, { backgroundColor: ON_HERO.soft }]} />
                <Text style={styles.heroSub}>{compactLine(range)}</Text>
              </View>
            ) : (
              <>
            <View
              style={styles.chartWrap}
              onLayout={(e) => setChartWidth(Math.floor(e.nativeEvent.layout.width))}
              accessible
              accessibilityLabel={`Son ${range} günün günlük ciro grafiği`}
            >
              {chartWidth > 0 ? (
                <Sparkline
                  data={chartValues.length > 1 ? chartValues : [0, 0]}
                  width={chartWidth}
                  height={64}
                  color={colors.accentGlow}
                  lineColor={ON_HERO.text}
                  labelColor={ON_HERO.soft}
                  fillOpacity={0.35}
                  showAxis
                  axisFormatter={(n) => compactTry(n)}
                />
              ) : null}
            </View>

            <View style={styles.heroFoot}>
              <View style={[styles.heroCell, { flex: 1.5 }]}>
                <Text style={styles.heroCellLabel}>Son {range} gün</Text>
                <Text testID="dash-period-revenue" style={[styles.heroCellValue, tabular]} numberOfLines={1} adjustsFontSizeToFit>
                  {periodReady ? formatTry(periodRevenue) : "—"}
                </Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroCell}>
                <Text style={styles.heroCellLabel}>Satış</Text>
                <Text testID="dash-period-orders" style={[styles.heroCellValue, tabular]}>{periodReady ? periodOrders : "—"}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroCell}>
                <Text style={styles.heroCellLabel}>Ort. sepet</Text>
                <Text style={[styles.heroCellValue, tabular]} numberOfLines={1} adjustsFontSizeToFit>
                  {periodReady ? formatTry(periodOrders > 0 ? periodRevenue / periodOrders : 0) : "—"}
                </Text>
              </View>
            </View>
              </>
            )}
          </HeroCard>
          </SafeAnimatedView>
          {canSell(user) ? (
            <SafeAnimatedView entering={FadeInDown.duration(380)}>
              <QuickSaleCard />
            </SafeAnimatedView>
          ) : null}

          {/* Bekleyen ve kargodaki siparişler */}
          <SafeAnimatedView entering={FadeInDown.delay(80).duration(420)}>
            <SectionTitle title="Siparişler" />
            <Card style={styles.block}>
              {[
                ...(todoInAttention ? [] : [{ ...todo, Icon: PackageIcon }]),
                { key: "shipped", label: "Kargoda", hint: "Teslimat bekleniyor", value: stats.shipped_orders, params: { filter: "shipped", open: "", stale: "" }, Icon: TruckIcon },
              ].map((k, i) => (
                <ListRow
                  key={k.key}
                  testID={`todo-${k.key}`}
                  divider={i > 0}
                  leading={<IconTile><k.Icon size={18} color={colors.primary} /></IconTile>}
                  title={k.label}
                  subtitle={k.hint}
                  trailing={<Text style={[type.rowTitle, tabular, { color: colors.textSecondary }]}>{k.value}</Text>}
                  chevron
                  accessibilityLabel={`${k.label} siparişler, ${k.value}`}
                  onPress={() => router.push({ pathname: "/(tabs)/orders", params: { ...k.params, t: String(Date.now()) } })}
                />
              ))}
            </Card>
          </SafeAnimatedView>

          {/* Hızlı işlemler */}
          {shortcuts.length > 0 ? (
            <SafeAnimatedView entering={FadeInDown.delay(200).duration(420)}>
              <SectionTitle title="Hızlı işlemler" />
              <Card style={styles.block}>
                {shortcuts.map((sc, i) => (
                  <ListRow
                    key={sc.key}
                    testID={`shortcut-${sc.key}`}
                    divider={i > 0}
                    leading={<IconTile><sc.Icon size={18} color={colors.primary} /></IconTile>}
                    title={sc.title}
                    subtitle={sc.desc}
                    chevron
                    onPress={sc.go}
                  />
                ))}
              </Card>
            </SafeAnimatedView>
          ) : null}

          {/* Son siparişler */}
          <SafeAnimatedView entering={FadeInDown.delay(260).duration(420)}>
            <SectionTitle
              title="Son siparişler"
              action={<Button label="Tümü" variant="ghost" size="sm" onPress={() => router.push("/(tabs)/orders")} testID="dash-all-orders" />}
            />
            <Card style={styles.block}>
              {data.recent.length === 0 ? (
                <InlineEmpty
                  icon={<InboxIcon size={22} color={colors.primary} />}
                  title="Henüz sipariş yok"
                  description="Mağazalarınız eşitlendiğinde son siparişler burada görünür."
                  actionLabel={canAccess(user, "integrations") ? "Mağazalara git" : undefined}
                  onAction={canAccess(user, "integrations") ? () => router.push("/(tabs)/integrations") : undefined}
                />
              ) : (
                data.recent.map((o, i) => <OrderRow key={o.id} order={o} divider={i > 0} />)
              )}
            </Card>
          </SafeAnimatedView>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  todayRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reportLink: { color: ON_HERO.soft, fontSize: 13, fontWeight: "600" },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  liveChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: ON_HERO.faint, borderRadius: 9999, paddingHorizontal: 12, height: 30 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ON_HERO.live },
  liveText: { color: ON_HERO.text, fontSize: 13, fontWeight: "600" },
  rangeToggle: { flexDirection: "row", backgroundColor: ON_HERO.faint, borderRadius: 10, padding: 3 },
  rangeBtn: { height: 30, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  rangeBtnActive: { backgroundColor: ON_HERO.text },
  rangeText: { color: ON_HERO.soft, fontSize: 13, fontWeight: "600" },
  rangeTextActive: { color: ON_HERO.ink },
  heroValue: { color: ON_HERO.text, fontSize: 40, lineHeight: 46, fontWeight: "800", letterSpacing: -1.2 },
  heroSub: { color: ON_HERO.soft, fontSize: 14, fontWeight: "500", marginTop: 2 },
  chartWrap: { marginTop: spacing.md, minHeight: 64 },
  compactRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: ON_HERO.faint },
  heroFoot: { flexDirection: "row", alignItems: "center", marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: ON_HERO.faint },
  heroCell: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  heroCellLabel: { color: ON_HERO.soft, fontSize: 12, fontWeight: "500" },
  heroCellValue: { color: ON_HERO.text, fontSize: 15, fontWeight: "700", marginTop: 2 },
  heroDivider: { width: 1, height: 28, backgroundColor: ON_HERO.faint },
  errorWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
});
