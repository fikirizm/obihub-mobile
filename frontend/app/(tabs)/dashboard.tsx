// Panel (T-0144 Design Lab "Studio"): dönem + metrik seçici, büyük tutar + gizle, önceki dönemle kıyas, 7 gün eğrisi,
// Hızlı satış / Tahsilat / + düğmeleri, "İş akışı" sekmeleri (Öncelikler · Satış kanalları · Son siparişler), Obi satırı.
// Rakamlar sunucudan (web paneliyle aynı uçlar); saf hesaplar src/studio-home.ts. Öncelikler T-0142 "Dikkat isteyenler" kuralıyla.
import { todoCard } from "../../src/order-status";
import { alertText, stockAlertParams } from "../../src/low-stock";
import { attentionItems, type AttentionItem } from "../../src/dashboard-attention";
import { listPath as reviewsPath, pendingCount as reviewsPendingCount } from "../../src/web-reviews";
import { channelsFor, curve7, curvePath, focusFigure, obiLine, periodFigures, PERIODS, sparkVisible, type ChannelRow, type PeriodIndex } from "../../src/studio-home";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular } from "../../src/theme/tokens";
import { getDashboardOverview, getDashboardStats, getFinanceOverview, getOrdersPage, getRecentOrders, getSalesChart, getSmartAlerts, type DashboardOverview, request } from "../../src/api";
import { canAccess, canManage, canSell, canSeeReviews } from "../../src/auth/permissions";
import { formatTry } from "../../src/utils";
import * as Storage from "../../src/storage";
import {
  AlertIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardListIcon,
  EyeIcon,
  EyeOffIcon,
  HandCoinsIcon,
  PackageIcon,
  PlusIcon,
  ReceiptIcon,
  ScanLineIcon,
  TruckIcon,
  WalletIcon,
  UserIcon, SparkleIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { NetworkErrorBanner } from "../../src/components/NetworkErrorBanner";
import { OrderRow } from "../../src/components/OrderRow";
import { PlatformLogo } from "../../src/components/PlatformLogo";
import { DashboardSkeleton } from "../../src/components/Skeleton";
import { loadCache, saveCache } from "../../src/offlineCache";
import { useFocusLoad } from "../../src/hooks/useFocusLoad";
import { TabHeader } from "../../src/ui/Header";
import { Button } from "../../src/ui/Button";
import { BigAmount, GUTTER, LineIcon, LineRow, LogoFrame, ObiLine, UnderlineTabs } from "../../src/ui/Studio";
import { Sheet } from "../../src/ui/Sheet";
import type { DashboardStats, Order, SalesChartPoint, SmartAlert, User } from "../../src/types";

type DashData = {
  stats: DashboardStats | null;
  // Bugün dahil son 60 günün günlük satışı (eskiden yeniye); alınamadıysa null.
  daily: SalesChartPoint[] | null;
  overview: DashboardOverview | null;
  alerts: SmartAlert[];
  recent: Order[];
  overdueReceivable: number;
  overduePayable: number;
  pendingReviews?: number;
};

const EMPTY: DashData = { stats: null, daily: null, overview: null, alerts: [], recent: [], overdueReceivable: 0, overduePayable: 0 };
const CACHE_KEY = "dashboard_v6";
const HIDE_KEY = "dash_hide_amounts_v1";
const WORK_TABS = [
  { key: "priority", label: "Öncelikler", testID: "dash-tab-priority" },
  { key: "channels", label: "Satış kanalları", testID: "dash-tab-channels" },
  { key: "recent", label: "Son siparişler", testID: "dash-tab-recent" },
];

// Günlük satış web paneliyle aynı uçtan (/dashboard/sales-chart): İstanbul günü, sipariş tarihi, iptal/silinen hariç.
async function getDailySales(token: string): Promise<SalesChartPoint[]> {
  const rows = await getSalesChart(token, 60);
  if (rows.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(String(d?.date || "")))) throw new Error("Dönem verisi günlük değil.");
  return rows.map((d) => ({ date: String(d.date), total: Number(d.total || 0), count: Number(d.count || 0) }));
}

// Sunucudaki uyarı hedeflerinden mobilde karşılığı olanlar.
function alertTarget(alert: SmartAlert, user: User | null): (() => void) | undefined {
  const path = alert.action_path;
  if (path === "/siparisler") {
    // "3 gündür kargolanmadı" (stale_orders) listesi açık + kargolanmamış kümedir (order-status OPEN_UNSHIPPED_STATUSES).
    const params = alert.type === "stale_unshipped" || alert.type === "stale_orders" ? { filter: "all", stale: "1", open: "" } : { filter: "all", stale: "", open: "" };
    return () => router.push({ pathname: "/(tabs)/orders", params: { ...params, t: String(Date.now()) } });
  }
  const stock = stockAlertParams(path);
  if (stock && (canAccess(user, "catalog") || canAccess(user, "inventory"))) return () => router.push({ pathname: "/products", params: stock });
  // T-0229 / T-0171: "stok turu tamamlanamadı" uyarısı (Bağlantıyı kontrol et).
  if (path === "/ayarlar/muhasebe" && canAccess(user, "integrations")) return () => router.push("/(tabs)/integrations");
  if (path === "/entegrasyon-isleri" && canAccess(user, "catalog")) return () => router.push("/jobs");
  return undefined;
}

const shortDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat("tr-TR", { weekday: "short", day: "numeric", month: "short" }).format(d);
};

export default function DashboardScreen() {
  const { token, user } = useAuth();
  const { colors, studio } = useTheme();
  const sparkId = `spark-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { width: screenW } = useWindowDimensions();
  // Design Lab ölçüsü: tutar clamp(42, 12.2vw, 59); eğri clamp(76, 24vw, 110). Tutar kalan genişliğe sığdırılır.
  const pageW = Math.min(screenW, 560);
  const figSize = Math.max(42, Math.min(59, Math.round(pageW * 0.122)));
  const sparkW = Math.max(76, Math.min(110, Math.round(pageW * 0.24)));
  const billing = canAccess(user, "billing");
  const [data, setData] = useState<DashData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<PeriodIndex>(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [work, setWork] = useState("priority");
  const [sheet, setSheet] = useState<"" | "period" | "channels" | "week" | "more">("");

  useEffect(() => {
    Storage.getItemAsync(HIDE_KEY).then((v) => setHidden(v === "1")).catch(() => {});
  }, []);
  const toggleHidden = () => {
    const next = !hidden;
    setHidden(next);
    Storage.setItemAsync(HIDE_KEY, next ? "1" : "0").catch(() => {});
  };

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
        const [stats, daily, overview, alerts, recent, overdue, pendingReviews] = await Promise.all([
          getDashboardStats(token),
          getDailySales(token).catch(() => null),
          getDashboardOverview(token).catch(() => null),
          getSmartAlerts(token).catch(() => []),
          getRecentOrders(token, 8).catch(() => getOrdersPage(token, { page: 1, perPage: 8 }).then((r) => r.items)).catch(() => []),
          billing
            ? getFinanceOverview(token).then((f) => ({ r: f.overdue_receivable, p: f.overdue_payable })).catch(() => ({ r: 0, p: 0 }))
            : Promise.resolve({ r: 0, p: 0 }),
          canSeeReviews(user)
            ? request<any>(reviewsPath("pending", 1), { method: "GET" }, token).then(reviewsPendingCount).catch(() => 0)
            : Promise.resolve(0),
        ]);
        const next: DashData = { stats, daily, overview, alerts, recent, overdueReceivable: overdue.r, overduePayable: overdue.p, pendingReviews };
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
    [token, billing, user]
  );

  useFocusLoad(load, { hasData: Boolean(data.stats) });

  const stats = data.stats;
  const todayRevenue = Number(stats?.revenue_today ?? 0);
  const todayOrders = Number(stats?.orders_today ?? 0);
  const sameTime = data.overview?.yesterday_same_time;
  const fig = periodFigures(data.daily, period, { todayRevenue, todayOrders, sameTime });
  const rows = channelsFor(period, { today: stats?.today_channels, week: data.overview?.channel_breakdown, byPeriod: data.overview?.channels_by_period });
  const focused = focusFigure(rows, focus);
  const shown = focused ? focused.revenue : fig.total;
  const week = useMemo(() => curve7(data.daily, period, todayRevenue), [data.daily, period, todayRevenue]);
  const canReports = canAccess(user, "reports");
  const sell = canSell(user);
  const collect = canAccess(user, "customers");
  const money = (n: number) => (hidden ? "••••" : formatTry(n));

  // Öncelikler: gecikmiş alacak/borç · kritik stok · bekleyen sipariş · diğer (T-0142 kuralı).
  const todo = todoCard(stats);
  const attention = attentionItems({ overdueReceivable: data.overdueReceivable, overduePayable: data.overduePayable || 0, alerts: data.alerts, pendingOrders: todo, pendingReviews: data.pendingReviews });
  const priorityRow = (a: AttentionItem, i: number, all: AttentionItem[]) => {
    const last = i === all.length - 1;
    const tone = a.severity === "error" ? "bad" : undefined;
    if (a.group === "money")
      return (
        <LineRow
          key={a.key}
          testID={a.key === "receivable" ? "todo-overdue" : "todo-overdue-payable"}
          last={last}
          leading={<LineIcon tone={tone}><ReceiptIcon /></LineIcon>}
          title={a.title || ""}
          subtitle={a.key === "receivable" ? "Tahsil edilmeyi bekliyor" : "Ödenmeyi bekliyor"}
          value={money(a.amount || 0)}
          chevron
          // Tutar Finans özetinden gelir; aynı rakam o ekranda görünür.
          onPress={() => router.push("/(tabs)/finance")}
        />
      );
    if (a.pending)
      return (
        <LineRow
          key={a.key}
          testID={`todo-${todo.key}`}
          last={last}
          leading={<LineIcon><TruckIcon /></LineIcon>}
          title={a.pending.label || "Bekleyen siparişler"}
          subtitle={a.pending.hint}
          value={`${a.pending.value} sipariş`}
          chevron
          accessibilityLabel={`${a.pending.label} siparişler, ${a.pending.value}`}
          onPress={() => router.push({ pathname: "/(tabs)/orders", params: { ...(a.pending!.params || {}), t: String(Date.now()) } })}
        />
      );
    if (a.group === "reviews")
      return (
        <LineRow
          key={a.key}
          testID="todo-reviews"
          last={last}
          leading={<LineIcon><SparkleIcon /></LineIcon>}
          title={a.title || ""}
          subtitle="Web mağazasında onayınızı bekliyor"
          value={`${a.count} yorum`}
          chevron
          onPress={() => router.push("/web-reviews" as any)}
        />
      );
    const go = a.alert ? alertTarget(a.alert as SmartAlert, user) : undefined;
    const txt = alertText(a.alert!);
    return (
      <LineRow
        key={a.key}
        testID={`alert-${a.alert?.type}`}
        last={last}
        leading={<LineIcon tone={tone}>{a.group === "stock" ? <PackageIcon /> : <AlertIcon />}</LineIcon>}
        title={txt.title}
        subtitle={txt.subtitle}
        titleLines={2}
        chevron={Boolean(go)}
        onPress={go}
      />
    );
  };

  const channelLeading = (r: ChannelRow) =>
    r.provider === "pos" || r.provider === "invoice" ? (
      <LogoFrame>
        <LineIcon>{r.provider === "pos" ? <ScanLineIcon size={20} /> : <ReceiptIcon size={20} />}</LineIcon>
      </LogoFrame>
    ) : (
      <PlatformLogo provider={r.provider} framed />
    );

  // "+" altındaki işlemler: rolün erişebildikleri (eski "Hızlı işlemler" kısayolları dahil).
  const more = [
    canManage(user, "billing") && { key: "invoice", title: "Fatura oluştur", Icon: ReceiptIcon, go: () => router.push("/local-invoices/new") },
    canManage(user, "billing") && { key: "expense", title: "Gider ekle", Icon: ArrowUpRightIcon, go: () => router.push("/expenses/new") },
    (canAccess(user, "catalog") || canAccess(user, "inventory")) && { key: "products", title: "Ürünler", Icon: PackageIcon, go: () => router.push("/products") },
    canReports && { key: "reports", title: "Sipariş Raporu", Icon: ClipboardListIcon, go: () => router.push("/reports") },
    canAccess(user, "customers") && { key: "customers", title: "Cariler", Icon: UserIcon, go: () => router.push("/customers") },
    billing && { key: "cash", title: "Kasa ve banka", Icon: WalletIcon, go: () => router.push("/cash") },
  ].filter(Boolean) as { key: string; title: string; Icon: typeof ReceiptIcon; go: () => void }[];

  const todayLabel = new Intl.DateTimeFormat("tr-TR", { weekday: "short", day: "numeric", month: "long" }).format(new Date());
  const changeUp = fig.pct != null && fig.pct >= 0;
  const spark = curvePath(week.map((w) => w.value), sparkW, 40);
  const lastPt = spark.points[spark.points.length - 1];

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="dashboard-screen">
      <TabHeader title="" />
      <NetworkErrorBanner visible={offline && failed} offline />
      {loading ? (
        <ScrollView contentContainerStyle={{ paddingTop: spacing.sm }}>
          <DashboardSkeleton />
        </ScrollView>
      ) : !stats ? (
        <View style={styles.errorWrap}>
          <Text style={[styles.h2, { color: colors.textPrimary, textAlign: "center" }]}>Panel yüklenemedi</Text>
          <Text style={[styles.dim, { color: colors.textSecondary, textAlign: "center", marginTop: spacing.xs }]}>İnternet bağlantınızı kontrol edip tekrar deneyin.</Text>
          <Button label="Tekrar dene" onPress={() => { setLoading(true); load(true); }} style={{ marginTop: spacing.lg, alignSelf: "stretch" }} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={colors.primary} />}
        >
          {/* Dönem ve metrik seçici */}
          <View style={styles.folio}>
            <View style={styles.caption}>
              <PressableScale testID="dash-period" onPress={() => setSheet("period")} accessibilityRole="button" accessibilityLabel={`Dönem: ${PERIODS[period]}. Değiştir`} style={styles.capBtn}>
                <Text style={[styles.capText, { color: colors.textPrimary }]}>{PERIODS[period]}</Text>
                <ChevronDownIcon size={15} color={colors.textSecondary} />
              </PressableScale>
              <View style={[styles.capSep, { backgroundColor: colors.textSecondary }]} />
              <PressableScale testID="dash-metric" onPress={() => setSheet("channels")} accessibilityRole="button" accessibilityLabel={`Metrik: ${focused ? focused.name : "Toplam satış"}. Değiştir`} style={[styles.capBtn, { flexShrink: 1 }]}>
                <Text style={[styles.capText, { color: colors.textPrimary, flexShrink: 1 }]} numberOfLines={1}>
                  {focused ? focused.name : "Toplam satış"}
                </Text>
                <ChevronDownIcon size={15} color={colors.textSecondary} />
              </PressableScale>
            </View>

            <View style={styles.metric}>
              <PressableScale testID="dash-figure" onPress={() => setSheet("channels")} accessibilityRole="button" accessibilityHint="Kanal dağılımını açar" style={{ flexShrink: 1 }}>
                <BigAmount testID="dash-today-revenue" value={fig.ready ? shown : 0} hidden={hidden} size={figSize} maxWidth={pageW - 2 * GUTTER - 40 - (hidden ? 0 : sparkW + 4)} />
              </PressableScale>
              <PressableScale testID="dash-hide" onPress={toggleHidden} accessibilityRole="button" accessibilityLabel={hidden ? "Tutarları göster" : "Tutarları gizle"} accessibilityState={{ selected: hidden }} style={styles.eye}>
                {hidden ? <EyeOffIcon size={18} color={colors.textSecondary} /> : <EyeIcon size={18} color={colors.textSecondary} />}
              </PressableScale>
              {!hidden && lastPt && sparkVisible(week.map((w) => w.value)) ? (
                <PressableScale testID="dash-spark" onPress={() => setSheet("week")} accessibilityRole="button" accessibilityLabel="Yedi günlük satışları incele" style={styles.spark}>
                  <Svg width={sparkW} height={40} viewBox={`0 0 ${sparkW} 40`}>
                    <Defs>
                      <LinearGradient id={sparkId} x1="0" y1="0" x2="1" y2="0">
                        <Stop offset="0" stopColor={studio.spark[0]} />
                        <Stop offset="1" stopColor={studio.spark[1]} />
                      </LinearGradient>
                    </Defs>
                    <Path d={spark.d} stroke={`url(#${sparkId})`} strokeWidth={2.4} fill="none" strokeLinecap="round" />
                    <Circle cx={lastPt[0]} cy={lastPt[1]} r={3.2} fill={colors.primary} />
                  </Svg>
                  <Text style={[styles.sparkLabel, { color: colors.textSecondary }]}>7 gün</Text>
                </PressableScale>
              ) : null}
            </View>

            {/* Önceki dönemle kıyas: Bugün'de yalnız sunucu "aynı saate kadar" veriyorsa yüzde. */}
            <View style={styles.contrast} testID="dash-contrast">
              {hidden ? (
                <Text style={[styles.dim, { color: colors.textSecondary }]}>Tutarlar gizli</Text>
              ) : focused ? (
                <Text style={[styles.dim, { color: colors.textSecondary }]}>
                  {`${fig.total > 0 ? `Toplamın %${Math.round((100 * focused.revenue) / fig.total)} kadarı` : "Toplam satış yok"} · ${focused.orders} satış`}
                </Text>
              ) : fig.prev != null && fig.prev > 0 ? (
                <>
                  {fig.pct != null ? (
                    <View style={styles.pct} testID="dash-change">
                      {changeUp ? <ArrowUpRightIcon size={16} color={colors.primary} strokeWidth={2.6} /> : <ArrowDownRightIcon size={16} color={colors.copper} strokeWidth={2.4} />}
                      <Text style={[styles.pctText, tabular, { color: changeUp ? colors.primary : colors.copper }]}>{`%${Math.abs(fig.pct).toFixed(1).replace(".", ",")}`}</Text>
                    </View>
                  ) : null}
                  <Text testID="dash-today-orders" style={[styles.dim, tabular, { color: colors.textSecondary, flexShrink: 1 }]} numberOfLines={2}>
                    {`${fig.count} satış · ${fig.prevLabel} ${formatTry(fig.prev)}`}
                  </Text>
                </>
              ) : (
                <Text testID="dash-today-orders" style={[styles.dim, { color: colors.textSecondary }]}>
                  {fig.ready ? `${fig.count} satış · önceki dönemde satış yok` : "Dönem verisi alınamadı"}
                </Text>
              )}
            </View>

            {/* Komutlar: Hızlı satış (ana) · Tahsilat · + */}
            <View style={styles.commands}>
              {sell ? (
                <View style={{ flex: 1 }}>
                  <Button testID="quick-sale-card" size="sm" style={styles.cmd} label="Hızlı satış" accessibilityLabel="Hızlı satış: barkod okut, sepete ekle, tahsil et" icon={<ScanLineIcon size={19} color={colors.onPrimary} />} onPress={() => router.push("/pos")} />
                </View>
              ) : null}
              {collect ? (
                <View style={{ flex: 1 }}>
                  <Button testID="dash-collect" size="sm" style={styles.cmd} variant="secondary" label="Tahsilat" accessibilityLabel="Tahsilat: cari seçip tahsilat al" icon={<HandCoinsIcon size={19} color={colors.textPrimary} />} onPress={() => router.push("/customers")} />
                </View>
              ) : null}
              {more.length ? (
                <PressableScale testID="dash-more" onPress={() => setSheet("more")} accessibilityRole="button" accessibilityLabel="Diğer işlemler" style={[styles.plus, { borderColor: colors.border }]}>
                  <PlusIcon size={21} color={colors.textPrimary} />
                </PressableScale>
              ) : null}
            </View>
          </View>

          {/* İş akışı */}
          <View style={styles.dateLine}>
            <Text accessibilityRole="header" style={[styles.h2, { color: colors.textPrimary }]}>İş akışı</Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>{todayLabel}</Text>
          </View>
          <UnderlineTabs testID="dash-work-tabs" items={WORK_TABS} value={work} onChange={setWork} />
          <View style={{ paddingHorizontal: GUTTER }}>
            {work === "priority" ? (
              attention.length ? (
                <View testID="dash-attention">{attention.map(priorityRow)}</View>
              ) : (
                <LineRow testID="dash-attention-empty" leading={<LineIcon tone="brand"><CheckIcon /></LineIcon>} title="Bekleyen iş yok" subtitle="Gecikmiş tahsilat, kritik stok ya da bekleyen sipariş görünmüyor." />
              )
            ) : null}

            {work === "channels" ? (
              <View testID="dash-channels">
                <Text style={[styles.meta, { color: colors.textSecondary, marginTop: 12 }]}>{`${PERIODS[period]} · ${fig.ready ? money(fig.total) : "—"}`}</Text>
                {rows && rows.length ? (
                  rows.map((r) => (
                    <LineRow
                      key={r.key}
                      testID={`dash-channel-${r.provider}`}
                      leading={channelLeading(r)}
                      title={r.name}
                      subtitle={`${r.orders} ${r.provider === "pos" ? "fiş" : "sipariş"}`}
                      value={money(r.revenue)}
                      chevron={canReports}
                      onPress={canReports ? () => router.push("/reports") : undefined}
                    />
                  ))
                ) : (
                  <LineRow
                    testID="dash-channels-none"
                    leading={<LineIcon><ClipboardListIcon /></LineIcon>}
                    title={rows ? "Bu dönemde satış yok" : "Bu dönem için kanal kırılımı yok"}
                    subtitle={rows ? undefined : "Kanal dağılımı Bugün ve Son 7 gün için gösterilir."}
                  />
                )}
                {canReports ? (
                  <LineRow testID="dash-today-report" leading={<LineIcon><ClipboardListIcon /></LineIcon>} title="Sipariş Raporu" subtitle="Ciro, kanal ve ürün" chevron onPress={() => router.push("/reports")} />
                ) : null}
              </View>
            ) : null}

            {work === "recent" ? (
              <View testID="dash-recent">
                {hidden ? (
                  <LineRow title="Satış tutarları gizli" subtitle="Göz simgesine dokunarak tutarları gösterebilirsiniz." />
                ) : data.recent.length ? (
                  <>
                    {data.recent.map((o) => <OrderRow key={o.id} order={o} />)}
                    <LineRow testID="dash-all-orders" title="Tüm siparişler" chevron onPress={() => router.push("/(tabs)/orders")} />
                  </>
                ) : (
                  <LineRow
                    leading={<LineIcon><TruckIcon /></LineIcon>}
                    title="Henüz sipariş yok"
                    subtitle="Mağazalarınız eşitlendiğinde son siparişler burada görünür."
                    chevron={canAccess(user, "integrations")}
                    onPress={canAccess(user, "integrations") ? () => router.push("/(tabs)/integrations") : undefined}
                  />
                )}
              </View>
            ) : null}

            <ObiLine testID="dash-obi" line={obiLine({ period, rows, total: fig.total, focus, hidden })} onPress={() => router.push("/obi/new" as any)} />
          </View>
        </ScrollView>
      )}

      <Sheet visible={sheet === "period"} title="Dönem" onClose={() => setSheet("")} testID="dash-period-sheet">
        {PERIODS.map((label, i) => {
          const f = periodFigures(data.daily, i as PeriodIndex, { todayRevenue, todayOrders, sameTime });
          return (
            <LineRow
              key={label}
              testID={`dash-period-${i}`}
              last={i === PERIODS.length - 1}
              title={label}
              value={f.ready ? money(f.total) : "—"}
              valueTone="dim"
              leading={period === i ? <LineIcon tone="brand"><CheckIcon size={18} /></LineIcon> : <View style={{ width: 18 }} />}
              onPress={() => {
                setPeriod(i as PeriodIndex);
                setFocus(null);
                setSheet("");
              }}
            />
          );
        })}
      </Sheet>

      <Sheet visible={sheet === "channels"} title="Satış kanalları" sub={`${PERIODS[period]} · kanal seçerek ana ekranda incele`} onClose={() => setSheet("")} testID="dash-channel-sheet">
        <LineRow
          testID="dash-focus-all"
          title="Tüm kanallar"
          value={fig.ready ? money(fig.total) : "—"}
          leading={!focus ? <LineIcon tone="brand"><CheckIcon size={18} /></LineIcon> : <View style={{ width: 18 }} />}
          last={!rows || !rows.length}
          onPress={() => {
            setFocus(null);
            setSheet("");
          }}
        />
        {rows && rows.length ? (
          rows.map((r, i) => (
            <LineRow
              key={r.key}
              testID={`dash-focus-${r.provider}`}
              last={i === rows.length - 1}
              leading={channelLeading(r)}
              title={r.name}
              subtitle={focus === r.key ? "Seçili" : `${r.orders} ${r.provider === "pos" ? "fiş" : "sipariş"}`}
              value={money(r.revenue)}
              onPress={() => {
                setFocus(r.key);
                setSheet("");
              }}
            />
          ))
        ) : (
          <Text style={[styles.dim, { color: colors.textSecondary, paddingVertical: 14 }]}>Bu dönem için kanal kırılımı yok.</Text>
        )}
      </Sheet>

      <Sheet visible={sheet === "week"} title="7 günlük satış" sub={`Tüm kanallar · ${formatTry(week.reduce((s, w) => s + w.value, 0))}`} onClose={() => setSheet("")} testID="dash-week-sheet">
        {week
          .slice()
          .reverse()
          .map((w, i, a) => (
            <LineRow key={w.date} title={shortDay(w.date)} value={formatTry(w.value)} last={i === a.length - 1} />
          ))}
      </Sheet>

      <Sheet visible={sheet === "more"} title="Hızlı işlemler" onClose={() => setSheet("")} testID="dash-more-sheet">
        {more.map((m, i) => (
          <LineRow
            key={m.key}
            testID={`shortcut-${m.key}`}
            last={i === more.length - 1}
            leading={<LineIcon><m.Icon /></LineIcon>}
            title={m.title}
            chevron
            onPress={() => {
              setSheet("");
              m.go();
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  folio: { paddingHorizontal: GUTTER, paddingBottom: 8 },
  caption: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  capBtn: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40 },
  capText: { fontSize: 14, fontWeight: "600", letterSpacing: -0.3 },
  capSep: { width: 1, height: 13, opacity: 0.36 },
  metric: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  eye: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  spark: { marginLeft: "auto", alignItems: "center", gap: 2, paddingLeft: 4, minHeight: 44, justifyContent: "center" },
  sparkLabel: { fontSize: 11, fontWeight: "500" },
  contrast: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 9, marginTop: 8, marginBottom: 22, minHeight: 20 },
  pct: { flexDirection: "row", alignItems: "center", gap: 2 },
  pctText: { fontSize: 13, fontWeight: "700" },
  dim: { fontSize: 13, fontWeight: "500" },
  commands: { flexDirection: "row", gap: 9, alignItems: "stretch" },
  cmd: { minHeight: 48, paddingHorizontal: 8 },
  plus: { width: 48, minHeight: 48, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  dateLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: GUTTER, marginTop: 24, marginBottom: 2 },
  h2: { fontSize: 18, fontWeight: "700", letterSpacing: -0.5 },
  meta: { fontSize: 12.5, fontWeight: "500" },
  errorWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
});
