import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { FadeInDown } from "react-native-reanimated";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getAccountsList, getFxRates, type AccountsList } from "../../src/api-finans";
import { approxTryTotal, type Rates } from "../../src/fx";
import { accountSections, archivedNote, currencyTotals, tabCounts, type AccountStatus } from "../../src/kasa-ui";
import { mirrorBadge } from "../../src/mirror";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatMoney } from "../../src/utils";
import { BagIcon, HomeIcon, PlusIcon, ReceiptIcon, RefreshIcon, TagIcon, WalletIcon } from "../../src/components/Icons";
import { CashWarnings } from "../../src/components/CashWarnings";
import { EmptyState } from "../../src/components/EmptyState";
import { SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { StackHeader } from "../../src/ui/Header";
import { BigAmount, GUTTER } from "../../src/ui/Studio";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import type { CashAccount } from "../../src/types";

const ACCOUNT_TYPES: Record<string, string> = {
  cash: "Nakit kasa",
  bank: "Banka",
  pos: "POS",
  credit_card: "Kredi kartı",
  marketplace: "Pazaryeri",
  other: "Diğer",
};

// Hesap türüne göre simge: nakit ve banka yeşil, kart ve diğerleri mavi tonda.
function AccountTile({ accountType }: { accountType?: string }) {
  const { colors } = useTheme();
  const kind = String(accountType || "");
  const money = kind === "cash" || kind === "bank";
  const color = money ? colors.primary : colors.info;
  const Icon = kind === "bank" ? HomeIcon : kind === "pos" ? ReceiptIcon : kind === "credit_card" ? TagIcon : kind === "marketplace" ? BagIcon : WalletIcon;
  return (
    <IconTile>
      <Icon size={18} color={color} />
    </IconTile>
  );
}

// Yükleme sırasında içerikle aynı biçimde duran yer tutucu.
function LoadingSkeleton() {
  const { colors } = useTheme();
  const bar = (width: number | `${number}%`, height: number) => (
    <View style={{ width, height, borderRadius: radius.xs, backgroundColor: colors.border }} />
  );
  return (
    <View accessibilityLabel="Yükleniyor" style={{ paddingTop: spacing.xs }}>
      <View style={styles.skeletonHero}>
        {bar(120, 12)}
        <View style={{ marginTop: spacing.sm }}>{bar("70%", 40)}</View>
        <View style={{ marginTop: spacing.lg }}>{bar("45%", 12)}</View>
      </View>
      <View style={[styles.skeletonList, { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.skeletonRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border }]}>
            <View style={[styles.skeletonIcon, { backgroundColor: colors.border }]} />
            <View style={{ flex: 1, gap: 6 }}>
              {bar("55%", 12)}
              {bar("35%", 10)}
            </View>
            {bar(64, 12)}
          </View>
        ))}
      </View>
    </View>
  );
}

export default function CashScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const mayWrite = canManage(user, "billing");
  const [status, setStatus] = useState<AccountStatus>("active");
  const [rates, setRates] = useState<Rates>(null);
  const [list, setList] = useState<AccountsList>({ items: [] });
  const accounts: CashAccount[] = list.items;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setList(await getAccountsList(token, status));
      getFxRates(token).then((r) => setRates(r?.rates || null)).catch(() => setRates(null));
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Hesaplar yüklenemedi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, status]);

  // Yeni hesap ya da virman ekranından dönüldüğünde bakiyeler tazelenir.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // D-15: toplamlar para birimi başına (TRY büyük, diğerleri altta); arşiv sekmesinde toplam kartı yok.
  const totals = currencyTotals(list);
  const tryTotal = totals.find((x) => x.currency === "TRY")?.amount ?? 0;
  const foreign = totals.filter((x) => x.currency !== "TRY");
  // Dalga 3: güncel TCMB alış kuruyla YAKLAŞIK TL toplamı (bir dövizin kuru yoksa gösterilmez).
  const approx = approxTryTotal(totals, rates);
  const counts = tabCounts(list);
  const archNote = status === "active" ? archivedNote(list, formatMoney) : null;
  const sections = accountSections(list);
  const writable = accounts.filter((a) => a.read_only !== true && a.actions?.transfer !== false);
  const switchTab = (next: AccountStatus) => {
    if (next === status) return;
    setLoading(true);
    setStatus(next);
  };
  const tabs = (
    <ChipRow>
      <Chip testID="cash-tab-active" label={`Aktif${counts.active ? ` · ${counts.active}` : ""}`} selected={status === "active"} onPress={() => switchTab("active")} />
      <Chip testID="cash-tab-archived" label={`Arşiv${counts.archived ? ` · ${counts.archived}` : ""}`} selected={status === "archived"} onPress={() => switchTab("archived")} />
    </ChipRow>
  );

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="cash-screen">
      <StackHeader title="Kasa ve bankalar" subtitle={loading ? undefined : `${accounts.length} hesap`} />
      {loading ? (
        <LoadingSkeleton />
      ) : accounts.length === 0 && status === "archived" ? (
        <View style={{ flex: 1 }}>
          {tabs}
          <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Arşivde hesap yok" description="Arşivlediğiniz hesaplar burada görünür; hareketleri korunur." />
        </View>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<WalletIcon size={30} color={colors.textTertiary} />}
          title={error ? "Yüklenemedi" : "Hesap yok"}
          description={error || (mayWrite ? "İlk kasa ya da banka hesabınızı ekleyin." : "Henüz kasa ya da banka hesabı eklenmemiş.")}
          actionLabel={error ? "Tekrar dene" : mayWrite ? "Yeni hesap ekle" : undefined}
          onAction={error ? load : mayWrite ? () => router.push("/cash/new") : undefined}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.huge, paddingTop: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
        >
          {counts.archived > 0 || status === "archived" ? tabs : null}
          {status === "active" && totals.length > 0 ? (
            <SafeAnimatedView entering={FadeInDown.duration(380)}>
              {/* T-0145 Design Lab: koyu kutu yerine düz başlık — etiket, büyük tutar (kuruş küçük), altta ince çizgili hesap/döviz satırı. */}
              <View
                style={styles.head}
                accessible
                accessibilityLabel={`Net bakiye: ${totals.map((x) => formatMoney(x.amount, x.currency)).join(", ")}`}
              >
                <Text style={[styles.headLabel, { color: colors.textSecondary }]}>Net bakiye (TL)</Text>
                <View testID="cash-total-balance">
                  <BigAmount value={tryTotal} size={40} />
                </View>
                {/* PM T-0145: hesap sayısı başlıkta; burada yalnız döviz hesapları (Finans ekranındaki dille), yoksa satır yok. */}
                {foreign.length > 0 ? (
                  <View style={[styles.headFoot, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
                    <Text style={[styles.headFootText, { color: colors.textSecondary }]}>Döviz hesapları</Text>
                    <Text testID="cash-foreign-totals" style={[styles.headFootValue, tabular, { color: colors.textPrimary }]} numberOfLines={2}>
                      {foreign.map((x) => formatMoney(x.amount, x.currency)).join("  /  ")}
                    </Text>
                  </View>
                ) : null}
              </View>
            </SafeAnimatedView>
          ) : null}

          {status === "active" ? <CashWarnings accounts={accounts} /> : null}
          {status === "active" && approx ? (
            <Text testID="cash-approx-try" style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.sm }]}>
              {`Tümü yaklaşık ${formatMoney(approx.amount, "TRY")} (${approx.currencies.join(", ")} güncel kurla)`}
            </Text>
          ) : null}
          {archNote ? (
            <Text testID="cash-archived-note" style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.sm }]}>{archNote}</Text>
          ) : null}
          {mayWrite && status === "active" ? (
            <SafeAnimatedView entering={FadeInDown.delay(40).duration(380)}>
              <ButtonGroup style={styles.actions}>
                <Button
                  testID="cash-transfer"
                  label="Virman"
                  icon={<RefreshIcon size={16} color={colors.onPrimary} />}
                  disabled={writable.length < 2}
                  onPress={() => router.push("/cash/transfer")}
                />
                <Button
                  testID="cash-new-account"
                  label="Yeni hesap"
                  variant="secondary"
                  icon={<PlusIcon size={16} color={colors.textPrimary} />}
                  onPress={() => router.push("/cash/new")}
                />
              </ButtonGroup>
            </SafeAnimatedView>
          ) : null}

          <SafeAnimatedView entering={FadeInDown.delay(70).duration(380)}>
            {sections.map((sec) => (
            <View key={sec.key}>
            <SectionTitle title={sec.title} />
            <LineGroup style={styles.block}>
              {sec.items.map((a, i) => (
                <ListRow
                  key={a.id}
                  testID={`cash-account-${a.id}`}
                  divider={i > 0}
                  leading={<AccountTile accountType={a.account_type} />}
                  title={a.name}
                  subtitle={[ACCOUNT_TYPES[String(a.account_type)] || a.account_type, a.bank_name, a.iban ? `IBAN …${String(a.iban).replace(/\s/g, "").slice(-4)}` : null, mirrorBadge(a) ? "Paraşüt" : null, a.archived ? "Arşivde" : null].filter(Boolean).join(" · ")}
                  trailing={
                    <Text
                      style={[type.bodyStrong, tabular, styles.amount, { color: Number(a.balance) < 0 ? colors.copper : colors.textPrimary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatMoney(a.balance, a.currency)}
                    </Text>
                  }
                  chevron
                  onPress={() => router.push({ pathname: "/cash/[id]", params: { id: a.id } })}
                />
              ))}
            </LineGroup>
            </View>
            ))}
            {mayWrite && status === "active" && writable.length < 2 ? (
              <Text style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.sm }]}>
                Virman için en az iki hesap gerekir.
              </Text>
            ) : null}
          </SafeAnimatedView>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  actions: { flexDirection: "row", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.md },
  amount: { maxWidth: 150, textAlign: "right" },
  head: { marginHorizontal: GUTTER, marginTop: 4 },
  headLabel: { fontSize: 13, fontWeight: "600", marginBottom: 2 },
  headFoot: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  headFootText: { fontSize: 12.5, fontWeight: "500" },
  headFootValue: { flex: 1, fontSize: 14, fontWeight: "700", textAlign: "right" },
  skeletonHero: { marginHorizontal: GUTTER, paddingVertical: spacing.sm },
  skeletonList: { marginHorizontal: GUTTER, marginTop: spacing.xl },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 60 },
  skeletonIcon: { width: 36, height: 36, borderRadius: 10 },
});
