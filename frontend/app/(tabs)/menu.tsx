import React, { useCallback, useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { getTrialStatus, request } from "../../src/api";
import { dealersMenuVisible, pendingBadge } from "../../src/dealer";
import { hepsiJetVisible } from "../../src/hepsijet-ui";
import { badgeText, capsPath as mqCapsPath, countsPath as mqCountsPath, questionsMenu } from "../../src/marketplace-questions";
import { useNotifications } from "../../src/notifications/store";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { ObiMarkIcon, ScanLineIcon, BellIcon, ChartIcon, DownloadIcon, FileTextIcon, UserIcon, LogoutIcon, MailIcon, PackageIcon, PhoneIcon, ReceiptIcon, RefreshIcon, SearchIcon, SettingsIcon, SparkleIcon, TruckIcon, WalletIcon } from "../../src/components/Icons";
import { EmptyState } from "../../src/components/EmptyState";
import { SearchField } from "../../src/ui/SearchField";
import { loadCache, saveCache } from "../../src/offlineCache";
import { favorites, groupMenu, pushRecent, RECENT_KEY, searchMenu, type MenuEntry } from "../../src/menu-items";
import { listPath as reviewsPath, pendingCount as reviewsPendingCount } from "../../src/web-reviews";
import { canAccess, canManage, canSeeReceipts, canSeeReviews, canSell } from "../../src/auth/permissions";
import { TabHeader } from "../../src/ui/Header";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";

const OBI_FACE = require("../../assets/obihub/obi-3b-yuz.png");

export default function MenuScreen() {
  const { user, logout, token } = useAuth();
  // Web kenar menüsüyle aynı (useNavVisibility.js): destek modülü super admin tarafından kapatıldıysa menüde görünmez.
  // Liste okunamazsa görünür kalır.
  const [supportEnabled, setSupportEnabled] = useState(true);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    request<any>("/integration-providers", { method: "GET" }, token)
      .then((res) => {
        const rows: any[] = Array.isArray(res?.items) ? res.items : [];
        if (alive) setSupportEnabled(rows.some((x) => String(x?.key || "").toLowerCase() === "support_center"));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);
  // HepsiJet yalnız kurulu firmada görünür (GET /hepsijet/config → configured); Menü'ye her dönüşte yeniden okunur,
  // okunamazsa gizli. HepsiJet entegrasyon listesinde yer almaz.
  const [hepsijet, setHepsijet] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let alive = true;
      request<any>("/hepsijet/config", { method: "GET" }, token)
        .then((cfg) => alive && setHepsijet(hepsiJetVisible(cfg)))
        .catch(() => alive && setHepsijet(false));
      return () => {
        alive = false;
      };
    }, [token])
  );
  // Web Bayileri (kullanıcı kararı 28 Kas): yalnız B2B özelliği olan firmada (src/dealer dealersMenuVisible); okunamazsa gizli.
  // Bekleyen başvuru sayısı rozet. Okuma yetkisi customers.* ya da settings.* (sunucu K19 ile aynı).
  const [dealers, setDealers] = useState<{ visible: boolean; pending: number }>({ visible: false, pending: 0 });
  const canDealers = canAccess(user, "customers") || canAccess(user, "settings");
  useFocusEffect(
    useCallback(() => {
      if (!token || !canDealers) return setDealers({ visible: false, pending: 0 });
      let alive = true;
      Promise.all([
        request<any>("/settings/website/dealers/summary", { method: "GET" }, token).catch(() => null),
        getTrialStatus(token).catch(() => null),
      ]).then(([summary, trial]) => {
        if (alive) setDealers({ visible: dealersMenuVisible(summary, (trial as any)?.plan_features), pending: pendingBadge(summary) });
      });
      return () => {
        alive = false;
      };
    }, [token, canDealers])
  );
  // Müşteri Soruları (kullanıcı kararı 28 Kas): Satışlar yetkisi (web SALES_POS) ve soru destekleyen bağlı pazaryeri
  // kanalı olan firmada; rozet = cevap bekleyen + onay bekleyen (24 saatten az kalan varsa kırmızı). Okunamazsa gizli.
  const [questions, setQuestions] = useState({ visible: false, count: 0, urgent: false });
  const canQuestions = canAccess(user, "orders");
  useFocusEffect(
    useCallback(() => {
      if (!token || !canQuestions) return setQuestions({ visible: false, count: 0, urgent: false });
      let alive = true;
      request<any>(mqCapsPath, { method: "GET" }, token)
        .then(async (caps) => {
          const base = questionsMenu(caps, null);
          if (!base.visible) return alive && setQuestions(base);
          const list = await request<any>(mqCountsPath, { method: "GET" }, token).catch(() => null);
          if (alive) setQuestions(questionsMenu(caps, list?.summary));
        })
        .catch(() => alive && setQuestions({ visible: false, count: 0, urgent: false }));
      return () => {
        alive = false;
      };
    }, [token, canQuestions])
  );
  // T-0228: onay bekleyen ürün yorumu rozeti; okunamazsa rozetsiz.
  const [reviewsPending, setReviewsPending] = useState(0);
  const canReviews = canSeeReviews(user);
  useFocusEffect(
    useCallback(() => {
      if (!token || !canReviews) return setReviewsPending(0);
      let alive = true;
      request<any>(reviewsPath("pending", 1), { method: "GET" }, token)
        .then((d) => alive && setReviewsPending(reviewsPendingCount(d)))
        .catch(() => alive && setReviewsPending(0));
      return () => {
        alive = false;
      };
    }, [token, canReviews])
  );
  const { colors, studio } = useTheme();
  const { unread } = useNotifications();
  const { confirm } = useFeedback();

  const canProducts = canAccess(user, "catalog") || canAccess(user, "inventory");
  const canReports = canAccess(user, "reports");
  const billing = canAccess(user, "billing");

  // T-0142 madde 7: üstte arama (tüm öğeler), "Sık kullanılanlar" (son açılan 4, cihazda), 4 grup. Görünürlük kuralları aynen korunur.
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    loadCache<string[]>(RECENT_KEY).then((r) => setRecent(Array.isArray(r) ? r : [])).catch(() => {});
  }, []);

  const pill = (count: number, urgent: boolean, testID: string) =>
    count > 0 ? (
      <View testID={testID} style={[styles.countPill, { backgroundColor: urgent ? colors.destructive : colors.primary }]}>
        <Text style={[type.caption, { color: urgent ? colors.onSolid : colors.onPrimary, fontWeight: "700" }]}>{count > 99 ? "99+" : String(count)}</Text>
      </View>
    ) : undefined;
  const ic = (Icon: typeof WalletIcon) => <IconTile><Icon size={18} color={colors.primary} /></IconTile>;

  type Item = MenuEntry & { leading: React.ReactNode; route: Href; trailing?: React.ReactNode; show: boolean };
  const all: Item[] = [
    // Ticaret
    { key: "pos", group: "trade", title: "Hızlı satış", subtitle: "Barkod okut, sepete ekle, tahsil et", leading: ic(WalletIcon), route: "/pos", show: canSell(user) },
    { key: "pos-receipts", group: "trade", title: "Satış Fişleri", subtitle: "Mağaza satışları, fiş detayı ve fatura bağlantısı", leading: ic(ReceiptIcon), route: "/pos-receipts" as Href, show: canSeeReceipts(user) },
    { key: "web-store", group: "trade", title: "Web Mağaza", subtitle: "Yayın, sepet rezervasyonu ve ödemeler", leading: ic(SparkleIcon), route: "/website" as Href, show: canAccess(user, "settings") },
    { key: "reviews", group: "trade", title: "Ürün yorumları", subtitle: "Onay, ret ve mağaza yanıtı", leading: ic(SparkleIcon), route: "/web-reviews" as Href, show: canReviews, trailing: pill(reviewsPending, false, "menu-reviews-badge") },
    { key: "returns", group: "trade", title: "İade talepleri", subtitle: "Pazaryeri iadeleri: onay, ret, stok önerisi", leading: ic(RefreshIcon), route: "/marketplace-returns" as Href, show: canAccess(user, "orders") },
    { key: "questions", group: "trade", title: "Müşteri Soruları", subtitle: "Pazaryeri soruları; cevabınız pazaryerine gider", leading: ic(MailIcon), route: "/marketplace-questions" as Href, show: canQuestions && questions.visible, trailing: questions.count > 0 ? <View testID="menu-questions-badge" style={[styles.countPill, { backgroundColor: questions.urgent ? colors.destructive : colors.primary }]}><Text style={[type.caption, { color: questions.urgent ? colors.onSolid : colors.onPrimary, fontWeight: "700" }]}>{badgeText(questions.count)}</Text></View> : undefined },
    { key: "dealers", group: "trade", title: "Web Bayileri", subtitle: "Bayi başvuruları, davetler ve bayi kartları", leading: ic(UserIcon), route: "/dealers" as Href, show: dealers.visible, trailing: pill(dealers.pending, false, "menu-dealers-badge") },
    { key: "reports", group: "trade", title: "Sipariş Raporu", subtitle: "Ciro, kanal ve ürün performansı", leading: ic(ChartIcon), route: "/reports", show: canReports },
    // Ürün ve lojistik
    { key: "products", group: "product", title: "Ürünler", subtitle: "Arama, barkod, stok ve fiyat", leading: ic(PackageIcon), route: "/products", show: canProducts },
    { key: "channel-import", group: "product", title: "Ürünleri kanaldan çek", subtitle: "Pazaryeri ve mağaza ürünlerini önizle, eşleştir, aktar", leading: ic(DownloadIcon), route: "/channel-import" as Href, show: canManage(user, "catalog") },
    { key: "dispatch", group: "product", title: "İrsaliyeler", subtitle: "Giden ve gelen irsaliyeler, e-İrsaliye", leading: ic(FileTextIcon), route: "/dispatch" as Href, show: canAccess(user, "inventory") },
    { key: "hepsijet", group: "product", title: "HepsiJet", subtitle: "Manuel gönderi, etiket ve alıcılar", leading: ic(TruckIcon), route: "/hepsijet", show: hepsijet },
    { key: "jobs", group: "product", title: "Senkron işleri", subtitle: "Ürün eşitleme sonuçları", leading: ic(RefreshIcon), route: "/jobs", show: canAccess(user, "catalog") },
    // Finans ve belgeler (Finans sekmesindeki aynı ekranlar; aramada bulunsun diye burada da)
    { key: "local-invoices", group: "finance", title: "Satış faturaları", subtitle: "ObiHub'da oluşturulan faturalar", leading: ic(ReceiptIcon), route: "/local-invoices", show: billing },
    { key: "customers", group: "finance", title: "Cariler", subtitle: "Bakiye, ekstre ve tahsilat", leading: ic(UserIcon), route: "/customers", show: canAccess(user, "customers") },
    { key: "cash", group: "finance", title: "Kasa ve bankalar", subtitle: "Hesap bakiyeleri ve hareketler", leading: ic(WalletIcon), route: "/cash", show: billing || canReports },
    { key: "finance-reports", group: "finance", title: "Finans raporları", subtitle: "Satışlar, giderler, KDV, kasa/banka, nakit akışı", leading: ic(ChartIcon), route: "/finance-reports" as Href, show: canReports },
    // İletişim ve sistem
    { key: "sms", group: "system", title: "SMS", subtitle: "Netgsm, sipariş SMS'leri ve toplu SMS", leading: ic(PhoneIcon), route: "/sms" as Href, show: canAccess(user, "settings") },
    { key: "notifications", group: "system", title: "Bildirimler", subtitle: unread > 0 ? `${unread} okunmamış` : "Okunmamış bildirim yok", leading: ic(BellIcon), route: "/notifications", show: true },
    // Kullanıcı kararı 29 Kas: "Obi'ye Sor" Panel kartı + Menü girişi; destek modülü kapalıysa gizli.
    { key: "obi", group: "system", title: "Obi'ye Sor", subtitle: "Takıldığınız yerde adım adım yardım", leading: <IconTile><Image source={OBI_FACE} style={{ width: 32, height: 22 }} accessibilityIgnoresInvertColors /></IconTile>, route: "/obi/new" as Href, show: supportEnabled },
    { key: "support", group: "system", title: "Destek Taleplerim", subtitle: "Talepleriniz ve yanıtlar", leading: ic(MailIcon), route: "/support", show: supportEnabled },
    { key: "settings", group: "system", title: "Ayarlar", subtitle: "Profil ve görünüm", leading: ic(SettingsIcon), route: "/settings", show: true },
  ];
  const visible = all.filter((i) => i.show);

  const open = (item: Item) => {
    const next = pushRecent(recent, item.key);
    setRecent(next);
    saveCache(RECENT_KEY, next).catch(() => {});
    router.push(item.route);
  };
  const row = (item: Item, i: number, prefix = "menu") => (
    <ListRow
      key={item.key}
      testID={`${prefix}-${item.key}`}
      divider={i > 0}
      leading={item.leading}
      title={item.title}
      subtitle={item.subtitle}
      trailing={item.trailing}
      chevron
      onPress={() => open(item)}
    />
  );

  const q = query.trim();
  const results = q ? searchMenu(visible, q) : [];
  const fav = favorites(recent, visible);

  const onLogout = async () => {
    const ok = await confirm({
      title: "Çıkış yapılsın mı?",
      message: "Hesabınıza tekrar giriş yapmanız gerekir.",
      confirmLabel: "Çıkış yap",
      destructive: true,
    });
    if (ok) await logout();
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="menu-screen">
      <TabHeader title="Menü" />
      <SearchField testID="menu-search" value={query} onChangeText={setQuery} placeholder="Menüde ara" />
      {/* T-0144 Design Lab: aramanın altında iki kısayol (Hızlı satış yetkisi yoksa yalnız Obi). */}
      {!q ? (
        <ButtonGroup style={styles.tools}>
          {canSell(user) ? <Button testID="menu-quick-sale" size="sm" variant="secondary" label="Hızlı satış" icon={<ScanLineIcon size={18} color={colors.textPrimary} />} onPress={() => router.push("/pos")} /> : null}
          <Button testID="menu-obi" size="sm" variant="secondary" label="Obi'ye sor" icon={<ObiMarkIcon size={18} colors={studio.obiText} />} onPress={() => router.push("/obi/new" as any)} />
        </ButtonGroup>
      ) : null}
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {q ? (
          results.length > 0 ? (
            <>
              <SectionTitle title={`${results.length} sonuç`} />
              <LineGroup style={styles.block}>{results.map((it, i) => row(it, i))}</LineGroup>
            </>
          ) : (
            <EmptyState
              icon={<SearchIcon size={30} color={colors.primary} />}
              title="Sonuç yok"
              description={`"${q}" ile eşleşen menü öğesi bulunamadı.`}
              actionLabel="Aramayı temizle"
              onAction={() => setQuery("")}
            />
          )
        ) : (
          <>
            {fav.length > 0 ? (
              <>
                <SectionTitle title="Sık kullanılanlar" />
                <LineGroup style={styles.block}>{fav.map((it, i) => row(it, i, "menu-fav"))}</LineGroup>
              </>
            ) : null}
            {groupMenu(visible).map((g) => (
              <React.Fragment key={g.key}>
                <SectionTitle title={g.title} />
                <LineGroup style={styles.block}>{g.items.map((it, i) => row(it, i))}</LineGroup>
              </React.Fragment>
            ))}
          </>
        )}

        <LineGroup style={[styles.block, { marginTop: spacing.xl }]}>
          <ListRow
            testID="menu-logout"
            leading={<IconTile tone="error"><LogoutIcon size={18} color={colors.error} /></IconTile>}
            title="Çıkış yap"
            destructive
            onPress={onLogout}
          />
        </LineGroup>

        <Text style={[type.caption, { color: colors.textTertiary, textAlign: "center", marginTop: spacing.xl, paddingHorizontal: spacing.xl }]}>
          Entegrasyon kurulumu web panelinden yapılır.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  tools: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  countPill: { minWidth: 22, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
