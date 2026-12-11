import { upcomingSubtitle, upcomingTarget } from "../../src/finance-upcoming";
import { CashWarnings } from "../../src/components/CashWarnings";
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess } from "../../src/auth/permissions";
import { getFinanceOverview, request } from "../../src/api";
import { getAccountsList, getFxRates } from "../../src/api-finans";
import { currencyTotals } from "../../src/kasa-ui";
import { cashHeadline } from "../../src/finance-cash";
import type { Rates } from "../../src/fx";
import { capsPath as mfCapsPath, financeMenuVisible } from "../../src/marketplace-finance";
import { getExpenseModuleEnabled, hasNonBizimhesapIncomingSource } from "../../src/api-gider";
import { todayIso } from "../../src/finance";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate, formatMoney, formatTry } from "../../src/utils";
import { AlertIcon, ChartIcon, DownloadIcon, FileTextIcon, InboxIcon, ReceiptIcon, TagIcon, UserIcon, WalletIcon } from "../../src/components/Icons";
import { EmptyState } from "../../src/components/EmptyState";
import { useFocusLoad } from "../../src/hooks/useFocusLoad";
import { TabHeader } from "../../src/ui/Header";
import { Card, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import { StatCard } from "../../src/ui/RowCard";
import { Skeleton } from "../../src/components/Skeleton";
import { InlineEmpty } from "../../src/components/InlineEmpty";
import { HeroCard, ON_HERO } from "../../src/ui/HeroCard";
import { AgingCard } from "../../src/components/AgingCard";
import { CountersCard } from "../../src/components/finance/CountersCard";
import type { FinanceOverview, CashAccount } from "../../src/types";

export default function FinanceScreen() {
  const { token, user, parasutConnected, accountingProvider } = useAuth();
  const { colors } = useTheme();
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
  const cash = cashHeadline(cashTotals, data?.cash_balance || 0, fx.rates, fx.date);
  const invoiceSource = parasutConnected ? "Paraşüt" : accountingProvider === "bizimhesap" ? "BizimHesap" : null;
  const upcoming = (data?.upcoming || []).slice(0, 5);
  // Sunucunun "bugün"ü UTC'dir; gece yarısından sonra geride kalabildiği için cihazın günü ilerideyse o kullanılır.
  const localToday = todayIso();
  const today = data?.today && data.today > localToday ? data.today : localToday;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="finance-screen">
      <TabHeader title="Finans" eyebrow="Nakit, alacak ve borç" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
      >
        {financeRead && !data ? (
          failed ? (
            <Card style={[styles.block, { marginTop: spacing.xs }]}>
              <InlineEmpty
                icon={<AlertIcon size={22} color={colors.error} />}
                title="Finans özeti yüklenemedi"
                description="Bağlantınızı kontrol edip yeniden deneyin."
                actionLabel="Tekrar dene"
                onAction={() => load()}
              />
            </Card>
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
            <HeroCard style={{ marginTop: spacing.xs }}>
              <Text testID="finance-cash-label" style={{ color: ON_HERO.soft, fontSize: 13, fontWeight: "600" }}>{cash.label}</Text>
              <Text
                testID="finance-cash-balance"
                style={[tabular, { color: ON_HERO.text, fontSize: 36, lineHeight: 42, fontWeight: "800", letterSpacing: -1, marginTop: 2 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatTry(cash.tryAmount)}
              </Text>
              {cash.foreign.length > 0 ? (
                <View testID="finance-cash-foreign" style={styles.fxBlock}>
                  <Text style={styles.fxLabel}>Döviz hesapları (toplama katılmaz)</Text>
                  <Text style={[tabular, styles.fxValue]} numberOfLines={2}>
                    {cash.foreign.map((x) => formatMoney(x.amount, x.currency)).join(" · ")}
                  </Text>
                  {cash.approx ? (
                    <Text testID="finance-cash-approx" style={[tabular, styles.fxNote]} numberOfLines={2}>
                      {`≈ ${formatTry(cash.approx.amount)} toplam TL (yaklaşık) · ${cash.approx.note}`}
                    </Text>
                  ) : cash.missingRateNote ? (
                    <Text style={styles.fxNote}>{cash.missingRateNote}</Text>
                  ) : null}
                </View>
              ) : null}
              <View style={styles.heroFoot}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: ON_HERO.soft, fontSize: 12, fontWeight: "500" }}>Bu ay giren</Text>
                  <Text style={[tabular, { color: ON_HERO.live, fontSize: 16, fontWeight: "700", marginTop: 2 }]}>+{formatTry(data.month_cash_in)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: ON_HERO.soft, fontSize: 12, fontWeight: "500" }}>Bu ay çıkan</Text>
                  <Text style={[tabular, { color: ON_HERO.text, fontSize: 16, fontWeight: "700", marginTop: 2 }]}>-{formatTry(data.month_cash_out)}</Text>
                </View>
              </View>
            </HeroCard>
            <CashWarnings accounts={cashAccounts} />
            <View style={styles.stats}>
              <StatCard label={data.multiCurrency ? "Alacak (TL)" : "Alacak"} value={formatTry(data.receivable)} tone="success" />
              <StatCard label={data.multiCurrency ? "Borç (TL)" : "Borç"} value={formatTry(data.payable)} />
            </View>
            {data.overdue_receivable > 0 || data.overdue_payable > 0 ? (
              <View style={styles.stats}>
                <StatCard label="Vadesi geçen alacak" value={formatTry(data.overdue_receivable)} tone={data.overdue_receivable > 0 ? "error" : undefined} />
                <StatCard label="Vadesi geçen borç" value={formatTry(data.overdue_payable)} tone={data.overdue_payable > 0 ? "error" : undefined} />
              </View>
            ) : null}
            {data.multiCurrency ? (
              <Text style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.xs }]}>
                Alacak ve borç toplamları yalnızca TL tutarları gösterir; dövizli kayıtlar web panelinde ayrı listelenir.
              </Text>
            ) : null}
            {upcoming.length > 0 ? (
              <>
                <SectionTitle title="Yaklaşan vadeler" />
                <Card style={styles.block}>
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
                </Card>
              </>
            ) : null}
          </>
        ) : null}

        {/* P6.3: bekleyen işler sayaçları (tekrarlayan planlar, gönderilmemiş faturalar); 403'te kart görünmez. */}
        {financeRead ? <CountersCard token={token} refreshKey={refreshing ? 1 : 0} style={styles.block} /> : null}

        {/* Dalga 2: alacak / borç yaşlandırma (rapor izni yoksa kart görünmez). */}
        {financeRead ? <AgingCard token={token} refreshKey={refreshing ? 1 : 0} /> : null}

        <SectionTitle title="İşlemler" />
        <Card style={styles.block}>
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
        </Card>

        {billing ? (
          <>
            <SectionTitle title="Giderler" />
            <Card style={styles.block}>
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
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  stats: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  heroFoot: { flexDirection: "row", marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: ON_HERO.faint },
  fxBlock: { marginTop: spacing.sm, gap: 2 },
  fxLabel: { color: ON_HERO.soft, fontSize: 12, fontWeight: "500" },
  fxValue: { color: ON_HERO.text, fontSize: 16, fontWeight: "700" },
  fxNote: { color: ON_HERO.soft, fontSize: 12, marginTop: 2 },
});
