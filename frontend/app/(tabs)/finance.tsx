import { upcomingSubtitle, upcomingTarget } from "../../src/finance-upcoming";
import { CashWarnings } from "../../src/components/CashWarnings";
import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess, canManage } from "../../src/auth/permissions";
import { getFinanceOverview, request } from "../../src/api";
import { getAccountsList, getFxRates } from "../../src/api-finans";
import { currencyTotals } from "../../src/kasa-ui";
import { cashHeadline, tlDistribution } from "../../src/finance-cash";
import type { Rates } from "../../src/fx";
import { capsPath as mfCapsPath, financeMenuVisible } from "../../src/marketplace-finance";
import { getExpenseModuleEnabled, hasNonBizimhesapIncomingSource } from "../../src/api-gider";
import { todayIso } from "../../src/finance";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate, formatMoney, formatTry } from "../../src/utils";
import { AlertIcon, ArrowDownLeftIcon, ArrowRightIcon, ArrowUpRightIcon, ArrowsLeftRightIcon, ChartIcon, ChevronRightIcon, ClockIcon, DownloadIcon, EyeIcon, EyeOffIcon, FileTextIcon, HandCoinsIcon, InboxIcon, ReceiptIcon, TagIcon, UserIcon, WalletIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { BigAmount, GUTTER } from "../../src/ui/Studio";
import * as Storage from "../../src/storage";
import { EmptyState } from "../../src/components/EmptyState";
import { useFocusLoad } from "../../src/hooks/useFocusLoad";
import { TabHeader } from "../../src/ui/Header";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import { Skeleton } from "../../src/components/Skeleton";
import { InlineEmpty } from "../../src/components/InlineEmpty";
import { AgingCard } from "../../src/components/AgingCard";
import { CountersCard } from "../../src/components/finance/CountersCard";
import type { FinanceOverview, CashAccount } from "../../src/types";

export default function FinanceScreen() {
  const { token, user, parasutConnected, accountingProvider } = useAuth();
  const { colors } = useTheme();
  const pageW = Math.min(useWindowDimensions().width, 560);
  // Tutar gizleme Panel'le ortak (cihazda).
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    Storage.getItemAsync("dash_hide_amounts_v1").then((v) => setHidden(v === "1")).catch(() => {});
  }, []);
  const toggleHidden = () => {
    const next = !hidden;
    setHidden(next);
    Storage.setItemAsync("dash_hide_amounts_v1", next ? "1" : "0").catch(() => {});
  };
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const billing = canAccess(user, "billing");
  const customers = canAccess(user, "customers");
  // Web authz.js: /panel/finans fatura izni YA DA rapor görme izniyle açılır. Rapor izni yalnız okuma ekranlarını
  // (özet, kasa ve bankalar) açar; fatura/gider ekranları web'deki gibi fatura izni ister, yazma düğmeleri manage ister.
  const financeRead = billing || canAccess(user, "reports");
  // Web Sidebar.js: expense_module_enabled === false ise Gider Faturaları gizli (ayar okunamazsa görünür).
  const [expenseModuleOn, setExpenseModuleOn] = useState(true);
  // Web Sidebar.js: BizimHesap firmasında gelen faturalar yalnız BenimPOS/Turkcell bağlıysa görünür (bilinene dek gizli).
  const [altIncomingSource, setAltIncomingSource] = useState(false);
  const bizimhesap = accountingProvider === "bizimhesap";
  // Pazaryeri hakedişleri (kullanıcı kararı 28 Kas): web ile aynı yetki (billing.* ya da reports.view) ve yalnız bağlı
  // pazaryeri entegrasyonu olan firmada; okunamazsa gizli.
  const [mfVisible, setMfVisible] = useState(false);

  // Kasa uyarıları: okunamazsa gösterilmez (özet yine açılır).
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  // T-0142 madde 3: nakit başlığı Kasa ve bankalar ekranıyla aynı kaynaktan (hesap listesi toplamları + TCMB kuru).
  const [cashTotals, setCashTotals] = useState<{ currency: string; amount: number }[] | null>(null);
  const [fx, setFx] = useState<{ rates: Rates; date: string | null }>({ rates: null, date: null });

  const load = useCallback(async () => {
    if (!token || !financeRead) return;
    getAccountsList(token, "active")
      .then((l) => {
        setCashAccounts(l.items);
        setCashTotals(currencyTotals(l));
      })
      .catch(() => {
        setCashAccounts([]);
        setCashTotals(null);
      });
    getFxRates(token)
      .then((r) => setFx({ rates: r?.rates || null, date: r?.rate_date || r?.date || null }))
      .catch(() => setFx({ rates: null, date: null }));
    request<any>(mfCapsPath, { method: "GET" }, token)
      .then((r) => setMfVisible(financeMenuVisible(r)))
      .catch(() => setMfVisible(false));
    if (billing) {
      getExpenseModuleEnabled(token).then(setExpenseModuleOn);
      if (bizimhesap) hasNonBizimhesapIncomingSource(token).then(setAltIncomingSource).catch(() => setAltIncomingSource(false));
    }
    try {
      setData(await getFinanceOverview(token));
      setFailed(false);
    } catch {
      // Özet alınamazsa bağlantılar yine kullanılabilir.
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, [token, financeRead, billing, bizimhesap]);

  useFocusLoad(load, { hasData: Boolean(data), staleMs: 60 * 1000 });

  if (!financeRead && !customers) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="finance-screen">
        <TabHeader title="Finans" eyebrow="Nakit, alacak ve borç" />
        <EmptyState
          icon={<WalletIcon size={30} color={colors.textTertiary} />}
          title="Finans ekranlarına yetkiniz yok"
          description="Bu bölüm hesap sahibi ve muhasebe rolündeki kullanıcılara açıktır."
        />
      </View>
    );
  }

  const incomingVisible = !bizimhesap || altIncomingSource;
  const dist = tlDistribution(cashAccounts);
  // Hızlı işlemler (Design Lab): Tahsilat · Gider · Virman · Raporlar — rolün yapabildikleri.
  const quick = [
    customers && { key: "collect", label: "Tahsilat", Icon: HandCoinsIcon, go: () => router.push("/customers") },
    billing && canManage(user, "billing") && expenseModuleOn && { key: "expense", label: "Gider", Icon: ArrowUpRightIcon, go: () => router.push("/expenses/new") },
    canManage(user, "billing") && { key: "transfer", label: "Virman", Icon: ArrowsLeftRightIcon, go: () => router.push("/cash/transfer") },
    financeRead && { key: "reports", label: "Raporlar", Icon: ChartIcon, go: () => router.push("/income-expense") },
  ].filter(Boolean) as { key: string; label: string; Icon: typeof ChartIcon; go: () => void }[];
  const cash = cashHeadline(cashTotals, data?.cash_balance || 0, fx.rates, fx.date);
  const invoiceSource = parasutConnected ? "Paraşüt" : accountingProvider === "bizimhesap" ? "BizimHesap" : null;
  const upcoming = (data?.upcoming || []).slice(0, 5);
  // Sunucunun "bugün"ü UTC'dir; gece yarısından sonra geride kalabildiği için cihazın günü ilerideyse o kullanılır.
  const localToday = todayIso();
  const today = data?.today && data.today > localToday ? data.today : localToday;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="finance-screen">
      <TabHeader title="Finans" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
      >
        {financeRead && !data ? (
          failed ? (
            <LineGroup style={[styles.block, { marginTop: spacing.xs }]}>
              <InlineEmpty
                icon={<AlertIcon size={22} color={colors.error} />}
                title="Finans özeti yüklenemedi"
                description="Bağlantınızı kontrol edip yeniden deneyin."
                actionLabel="Tekrar dene"
                onAction={() => load()}
              />
            </LineGroup>
          ) : (
            <View accessible accessibilityRole="progressbar" accessibilityLabel="Finans özeti yükleniyor" style={{ gap: spacing.sm }}>
              <View style={{ marginHorizontal: spacing.lg, marginTop: spacing.xs }}>
                <Skeleton height={168} borderRadius={28} />
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginHorizontal: spacing.lg }}>
                <Skeleton height={72} borderRadius={20} style={{ flex: 1 }} />
                <Skeleton height={72} borderRadius={20} style={{ flex: 1 }} />
              </View>
            </View>
          )
        ) : null}
        {financeRead && data ? (
          <>
            {/* T-0144 Design Lab: nakit başlığı (TL büyük, kuruş küçük), döviz satırı, bu ay giren/çıkan, hızlı işlemler. */}
            <View style={styles.cashBlock}>
              <Text testID="finance-cash-label" style={[styles.label, { color: colors.textSecondary }]}>{cash.label}</Text>
              <View style={styles.cashRow}>
                <View testID="finance-cash-balance" style={{ flexShrink: 1 }}>
                  <BigAmount value={cash.tryAmount} hidden={hidden} size={46} maxWidth={pageW - 2 * GUTTER - 44} />
                </View>
                <PressableScale testID="finance-hide" onPress={toggleHidden} accessibilityRole="button" accessibilityLabel={hidden ? "Tutarları göster" : "Tutarları gizle"} style={styles.eye}>
                  {hidden ? <EyeOffIcon size={18} color={colors.textSecondary} /> : <EyeIcon size={18} color={colors.textSecondary} />}
                </PressableScale>
              </View>
              {cash.foreign.length > 0 ? (
                <PressableScale testID="finance-cash-foreign" onPress={() => router.push("/cash")} accessibilityRole="button" accessibilityLabel={`Döviz hesapları, toplama katılmaz: ${cash.foreign.map((x) => formatMoney(x.amount, x.currency)).join(", ")}`} style={styles.fxRow}>
                  <Text style={[tabular, styles.fxValue, { color: colors.textPrimary }]} numberOfLines={1}>
                    {hidden ? "••••" : cash.foreign.map((x) => formatMoney(x.amount, x.currency)).join("  /  ")}
                  </Text>
                  <ChevronRightIcon size={14} color={colors.textTertiary} />
                </PressableScale>
              ) : null}
              {cash.foreign.length > 0 ? (
                <Text testID={cash.approx ? "finance-cash-approx" : undefined} style={[tabular, styles.fxNote, { color: colors.textSecondary }]} numberOfLines={2}>
                  {cash.approx ? `Döviz toplama katılmaz · ≈ ${hidden ? "••••" : formatTry(cash.approx.amount)} toplam TL (yaklaşık) · ${cash.approx.note}` : cash.missingRateNote || "Döviz hesapları toplama katılmaz."}
                </Text>
              ) : null}
            </View>
            <View style={[styles.flow, { borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <View style={styles.flowHead}>
                  <ArrowDownLeftIcon size={14} color={colors.primary} />
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Bu ay giren</Text>
                </View>
                <Text style={[tabular, styles.flowValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{hidden ? "••••" : formatTry(data.month_cash_in)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.flowHead}>
                  <ArrowUpRightIcon size={14} color={colors.textSecondary} />
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Bu ay çıkan</Text>
                </View>
                <Text style={[tabular, styles.flowValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{hidden ? "••••" : formatTry(data.month_cash_out)}</Text>
              </View>
            </View>
            {quick.length ? (
              <View style={[styles.quick, { borderColor: colors.border }]} testID="finance-quick">
                {quick.map((q, i) => (
                  <PressableScale key={q.key} testID={`finance-quick-${q.key}`} onPress={q.go} accessibilityRole="button" accessibilityLabel={q.label} style={[styles.quickBtn, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth * 2, borderLeftColor: colors.border }]}>
                    <q.Icon size={21} color={colors.textPrimary} />
                    <Text style={[styles.quickText, { color: colors.textPrimary }]} numberOfLines={1}>{q.label}</Text>
                  </PressableScale>
                ))}
              </View>
            ) : null}
            <CashWarnings accounts={cashAccounts} />
            <LineGroup style={[styles.block, { marginTop: spacing.xs }]}>
              {data.overdue_receivable > 0 ? (
                <ListRow testID="finance-overdue-receivable" leading={<IconTile tone="error"><ClockIcon size={20} /></IconTile>} title="Vadesi geçen alacak" subtitle="Tahsil edilmeyi bekliyor" trailing={<Text style={[styles.rowValue, tabular, { color: colors.copper }]}>{hidden ? "••••" : formatTry(data.overdue_receivable)}</Text>} chevron={customers} onPress={customers ? () => router.push("/customers") : undefined} />
              ) : null}
              {data.overdue_payable > 0 ? (
                <ListRow divider={data.overdue_receivable > 0} testID="finance-overdue-payable" leading={<IconTile tone="error"><ClockIcon size={20} /></IconTile>} title="Vadesi geçen borç" subtitle="Ödenmeyi bekliyor" trailing={<Text style={[styles.rowValue, tabular, { color: colors.copper }]}>{hidden ? "••••" : formatTry(data.overdue_payable)}</Text>} chevron={customers} onPress={customers ? () => router.push("/customers") : undefined} />
              ) : null}
              <ListRow divider={data.overdue_receivable > 0 || data.overdue_payable > 0} testID="finance-receivable" leading={<IconTile><FileTextIcon size={20} /></IconTile>} title={data.multiCurrency ? "Açık alacak (TL)" : "Açık alacak"} subtitle="Carilerden alacaklar" trailing={<Text style={[styles.rowValue, tabular, { color: colors.textPrimary }]}>{hidden ? "••••" : formatTry(data.receivable)}</Text>} chevron={customers} onPress={customers ? () => router.push("/customers") : undefined} />
              <ListRow divider testID="finance-payable" leading={<IconTile><FileTextIcon size={20} /></IconTile>} title={data.multiCurrency ? "Açık borç (TL)" : "Açık borç"} subtitle="Tedarikçilere borçlar" trailing={<Text style={[styles.rowValue, tabular, { color: colors.textPrimary }]}>{hidden ? "••••" : formatTry(data.payable)}</Text>} chevron={customers} onPress={customers ? () => router.push("/customers") : undefined} />
            </LineGroup>
            {dist.rows.length > 0 ? (
              <>
                <SectionTitle title="TL dağılımı" action={<PressableScale testID="finance-dist-accounts" onPress={() => router.push("/cash")} accessibilityRole="button" style={styles.link}><Text style={[styles.linkText, { color: colors.primary }]}>Hesaplar</Text><ArrowRightIcon size={14} color={colors.primary} /></PressableScale>} />
                <View style={styles.block} testID="finance-dist">
                  <View style={styles.bar} accessible accessibilityLabel={`TL dağılımı: ${dist.rows.map((r) => `${r.name} yüzde ${Math.round(r.share * 100)}`).join(", ")}`}>
                    {dist.rows.map((r) => (
                      <View key={r.id} style={{ flex: Math.max(r.share, 0.015), backgroundColor: colors.primary, opacity: r.tone, borderRadius: 3 }} />
                    ))}
                  </View>
                  {dist.rows.slice(0, 6).map((r, i, all) => (
                    <View key={r.id} style={[styles.distRow, i < all.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }]}>
                      <View style={[styles.swatch, { backgroundColor: colors.primary, opacity: r.tone }]} />
                      <Text style={[styles.distName, { color: colors.textPrimary }]} numberOfLines={1}>{r.name}</Text>
                      <Text style={[tabular, styles.rowValue, { color: colors.textPrimary }]}>{hidden ? "••••" : formatTry(r.amount)}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
            {data.multiCurrency ? (
              <Text style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.xs }]}>
                Alacak ve borç toplamları yalnızca TL tutarları gösterir; dövizli kayıtlar web panelinde ayrı listelenir.
              </Text>
            ) : null}
            {upcoming.length > 0 ? (
              <>
                <SectionTitle title="Yaklaşan vadeler" />
                <LineGroup style={styles.block}>
                  {upcoming.map((u, i) => {
                    const overdue = Boolean(u.date && u.date.slice(0, 10) < today);
                    const target = canAccess(user, "customers") ? upcomingTarget(u) : null;
                    return (
                      <ListRow
                        key={`${u.reference || u.title}-${i}`}
                        onPress={target ? () => router.push(target as any) : undefined}
                        chevron={Boolean(target)}
                        divider={i > 0}
                        title={u.title || (u.kind === "receivable" ? "Alacak" : "Borç")}
                        subtitle={upcomingSubtitle(u, u.date ? formatDate(u.date) : "", overdue)}
                        trailing={
                          <Text style={[type.bodyStrong, tabular, { color: overdue ? colors.error : colors.textPrimary }]}>
                            {formatMoney(u.amount, u.currency)}
                          </Text>
                        }
                      />
                    );
                  })}
                </LineGroup>
              </>
            ) : null}
          </>
        ) : null}

        {/* P6.3: bekleyen işler sayaçları (tekrarlayan planlar, gönderilmemiş faturalar); 403'te kart görünmez. */}
        {financeRead ? <CountersCard token={token} refreshKey={refreshing ? 1 : 0} style={styles.block} /> : null}

        {/* Dalga 2: alacak / borç yaşlandırma (rapor izni yoksa kart görünmez). */}
        {financeRead ? <AgingCard token={token} refreshKey={refreshing ? 1 : 0} /> : null}

        <SectionTitle title="İşlemler" />
        <LineGroup style={styles.block}>
          {billing ? (
            <ListRow
              testID="finance-local-invoices"
              leading={<IconTile><ReceiptIcon size={18} color={colors.primary} /></IconTile>}
              title="Satış faturaları"
              subtitle="ObiHub'da oluşturulan faturalar"
              chevron
              onPress={() => router.push("/local-invoices")}
            />
          ) : null}
          {billing && invoiceSource ? (
            <ListRow
              testID="finance-accounting-invoices"
              divider
              leading={<IconTile><FileTextIcon size={18} color={colors.primary} /></IconTile>}
              title={`${invoiceSource} faturaları`}
              subtitle="Muhasebe programındaki satış faturaları"
              chevron
              onPress={() => router.push("/invoices")}
            />
          ) : null}
          {billing ? (
            <ListRow
              testID="finance-offers"
              divider
              leading={<IconTile><TagIcon size={18} color={colors.amber} /></IconTile>}
              title="Teklifler"
              subtitle="Teklif hazırla, faturaya çevir"
              chevron
              onPress={() => router.push("/offers")}
            />
          ) : null}
          {customers ? (
            <ListRow
              testID="finance-customers"
              divider={billing}
              leading={<IconTile><UserIcon size={18} color={colors.primary} /></IconTile>}
              title="Cariler"
              subtitle="Bakiye, ekstre ve tahsilat"
              chevron
              onPress={() => router.push("/customers")}
            />
          ) : null}
          {financeRead ? (
            <ListRow
              testID="finance-cash"
              divider={billing || customers}
              leading={<IconTile><WalletIcon size={18} color={colors.info} /></IconTile>}
              title="Kasa ve bankalar"
              subtitle="Hesap bakiyeleri ve hareketler"
              chevron
              onPress={() => router.push("/cash")}
            />
          ) : null}
          {billing ? (
            <ListRow
              testID="finance-recurring"
              divider
              leading={<IconTile><ReceiptIcon size={18} color={colors.info} /></IconTile>}
              title="Tekrarlayan belgeler"
              subtitle="Kira, banka ve diğer giderler"
              chevron
              onPress={() => router.push("/recurring" as any)}
            />
          ) : null}
          {financeRead ? (
            <ListRow
              testID="finance-cheques"
              divider
              leading={<IconTile><ReceiptIcon size={18} color={colors.info} /></IconTile>}
              title="Çekler"
              subtitle="Portföy, vadeler, tahsil ve ciro"
              chevron
              onPress={() => router.push("/cheques" as any)}
            />
          ) : null}
          {financeRead ? (
            <ListRow
              testID="finance-income-expense"
              divider
              leading={<IconTile><ChartIcon size={18} color={colors.success} /></IconTile>}
              title="Gelir-gider özeti"
              subtitle="Dönem sonucu, kaynaklar ve gider kategorileri"
              chevron
              onPress={() => router.push("/income-expense")}
            />
          ) : null}
          {financeRead && mfVisible ? (
            <ListRow
              testID="finance-marketplace"
              divider
              leading={<IconTile><TagIcon size={18} color={colors.amber} /></IconTile>}
              title="Pazaryeri hakedişleri"
              subtitle="Komisyon, kesintiler, net hakediş ve mutabakat"
              chevron
              onPress={() => router.push("/marketplace-finance" as any)}
            />
          ) : null}
        </LineGroup>

        {billing ? (
          <>
            <SectionTitle title="Giderler" />
            <LineGroup style={styles.block}>
              {incomingVisible ? (
                <ListRow
                  testID="finance-incoming"
                  leading={<IconTile><InboxIcon size={18} color={colors.amber} /></IconTile>}
                  title="Gelen e-faturalar"
                  subtitle="Tedarikçilerden gelen faturalar"
                  chevron
                  onPress={() => router.push("/incoming")}
                />
              ) : null}
              {expenseModuleOn ? (
                <ListRow
                  testID="finance-expenses"
                  divider={incomingVisible}
                  leading={<IconTile><DownloadIcon size={18} color={colors.error} /></IconTile>}
                  title="Gider faturaları"
                  subtitle="Alış ve gider kayıtları, açık borçlar"
                  chevron
                  onPress={() => router.push("/expenses")}
                />
              ) : null}
              <ListRow
                testID="finance-employees"
                divider={incomingVisible || expenseModuleOn}
                leading={<IconTile><UserIcon size={18} color={colors.primary} /></IconTile>}
                title="Çalışanlar"
                subtitle="Avans, maaş, prim ve cebinden ödemeler"
                chevron
                onPress={() => router.push("/employees" as any)}
              />
            </LineGroup>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  cashBlock: { paddingHorizontal: GUTTER, marginTop: 2 },
  label: { fontSize: 12.5, fontWeight: "500" },
  cashRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  fxRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, alignSelf: "flex-start" },
  fxValue: { fontSize: 15, fontWeight: "600" },
  fxNote: { fontSize: 12, marginTop: 2 },
  flow: { flexDirection: "row", gap: spacing.md, marginHorizontal: GUTTER, marginTop: spacing.md, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  flowHead: { flexDirection: "row", alignItems: "center", gap: 4 },
  flowValue: { fontSize: 17, fontWeight: "700", marginTop: 4, letterSpacing: -0.4 },
  quick: { flexDirection: "row", marginHorizontal: GUTTER, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  quickBtn: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, minHeight: 60 },
  quickText: { fontSize: 12.5, fontWeight: "600" },
  rowValue: { fontSize: 14, fontWeight: "700" },
  link: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  linkText: { fontSize: 13, fontWeight: "700" },
  bar: { flexDirection: "row", gap: 2, height: 8, marginTop: 8, marginBottom: 6 },
  distRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  distName: { flex: 1, fontSize: 14, fontWeight: "600" },
});
