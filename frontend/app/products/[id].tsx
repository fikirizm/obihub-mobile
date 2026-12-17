import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FadeInDown } from "react-native-reanimated";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess, canManage } from "../../src/auth/permissions";
import { isUncertainWrite } from "../../src/api-finans";
import { channelDetails } from "../../src/channel-import";
import { channelLinkFor, channelPushBadge, getProductLinks, updateProductPricing, type ChannelPush, type ProductLinks, type PushBadge } from "../../src/api-urun-stok";
import { WebStoreProductCard } from "../../src/components/WebStoreProductCard";
import { ProductSeoCard } from "../../src/components/ProductSeoCard";
import { StockPushWarnings } from "../../src/components/StockPushWarnings";
import { AMAZON_PRICE_NOTE, channelPriceEditable, isFbaStock, linkMissingBadge, linkRetryUnavailable, linkRetryView, pushForPrice, pushForStock, stockPushBadge } from "../../src/amazon-stock-push";
import { discountView, priceEditPlan, resolveDiscount, type Discount } from "../../src/product-discount";
import { getCatalog, retryChannelLink, setChannelPrice, setChannelStock, setProductPrice, setProductStock, SYNC_NONE } from "../../src/api";
import { Button } from "../../src/ui/Button";
import { markCatalogDirty, recallChannels, recallProduct, rememberCatalog } from "../../src/catalogCache";
import { request } from "../../src/api";
import { criticalText } from "../../src/low-stock";
import { listPath } from "../../src/warehouses";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatTry } from "../../src/utils";
import { ArrowRightIcon, LinkIcon, PackageIcon, ReceiptIcon, SlidersIcon, TagIcon, ZapIcon } from "../../src/components/Icons";
import { EmptyState } from "../../src/components/EmptyState";
import { PressableScale } from "../../src/components/KPICard";
import { PlatformLogo } from "../../src/components/PlatformLogo";
import { SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { StockMovements } from "../../src/components/StockMovements";
import { ProductMedia, ProductSalesStatus } from "../../src/components/ProductMedia";
import { ProductInsightsCard } from "../../src/components/ProductInsightsCard";
import { ProductNutritionCard } from "../../src/components/ProductNutritionCard";
import { heroImageUrl, heroLeading, stockTools, stockTriple } from "../../src/product-screen";
import { BigAmount, MerchThumb, Notice } from "../../src/ui/Studio";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import type { CatalogProduct, ChannelRef } from "../../src/types";
import { VariantSection } from "../../src/components/VariantSection";
import { consumeVariantChanged } from "../../src/api-varyant";
import { useProductDelete } from "../../src/useProductDelete";

// Koyu gradyan üzerinde okunabilen uyarı kırmızısı (koyu tema paletinden).

// Yenilemede ürün aranırken okunacak en çok sayfa (sayfa başına 100 ürün).
const RELOAD_MAX_PAGES = 5;
type StockMode = "in" | "out" | "adjustment";
const UNSENT_NOTE = "Pazaryerine gönderilmedi";
// Trendyol sonucu sunucuda bekleniyor (yanıt "pending" ya da kesin); Hepsiburada ve n11 isteği kuyruğa alır.
const ASYNC_STOCK_CHANNELS = new Set(["hepsiburada", "n11"]);
const CHANNEL_KEPT_NOTE = "Kanala özel fiyat korundu";

// `status: "pending"`: pazaryeri (Trendyol) isteği kuyruğa aldı, sonuç kesinleşmedi; sunucu değeri henüz kaydetmedi.
type SyncOutcome = { message?: string; status?: string; synced_providers?: string[]; skipped_providers?: Record<string, string> };

function samePrice(a: number, b: number) {
  return Math.abs(a - b) < 0.005;
}

// Özet kartındaki rakam hücresi. Düzenlenebiliyorsa hücrenin kendisi dokunulabilir olur.

// Kanal satırı: solda pazaryeri logosu, sağda değer; eşleşme yoksa soluk, ana stoktan farklıysa uyarı notu.
function ChannelRow({
  channel,
  value,
  matched,
  note,
  push,
  divider,
  busy,
  editable,
  onPress,
  testID,
  extra,
}: {
  channel: ChannelRef;
  value: string;
  matched: boolean;
  note?: string;
  // Son kanal gönderiminin sonucu (channel_push).
  push?: PushBadge | null;
  divider: boolean;
  busy: boolean;
  editable: boolean;
  onPress?: () => void;
  testID: string;
  // Satır altı eylem (ör. Woo bağ "Yeniden dene").
  extra?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={[styles.row, divider && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border }]}>
      <View style={!matched && styles.dim}>
        <PlatformLogo provider={channel.platform} size="sm" />
      </View>
      <View style={styles.rowBody}>
        <Text style={[type.bodyStrong, { color: matched ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1}>
          {channel.name}
        </Text>
        {!matched ? (
          <Text style={[type.caption, { color: colors.textTertiary, marginTop: 2 }]} numberOfLines={1}>
            Eşleştirilmemiş
          </Text>
        ) : note ? (
          <View style={styles.notePill}>
            <View style={[styles.noteDot, { backgroundColor: colors.amber }]} />
            <Text style={[type.caption, { color: colors.amber }]} numberOfLines={1}>
              {note}
            </Text>
          </View>
        ) : null}
        {matched && push ? (
          <View
            testID={`${testID}-push`}
            style={styles.notePill}
          >
            <View
              style={[
                styles.noteDot,
                { backgroundColor: push.tone === "good" ? colors.success : push.tone === "bad" ? colors.error : colors.textTertiary },
              ]}
            />
            <Text
              style={[type.caption, { color: push.tone === "good" ? colors.success : push.tone === "bad" ? colors.error : colors.textSecondary, flexShrink: 1 }]}
              numberOfLines={3}
            >
              {push.label}
            </Text>
          </View>
        ) : null}
        {extra}
      </View>
      <Text style={[type.bodyStrong, tabular, styles.rowValue, { color: matched ? colors.textPrimary : colors.textTertiary }]} numberOfLines={1}>
        {value}
      </Text>
      {busy ? (
        <ActivityIndicator size="small" color={colors.textTertiary} />
      ) : editable ? (
        <ArrowRightIcon size={16} color={colors.textTertiary} />
      ) : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{content}</View>;
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[channel.name, value, note, push?.label, "Düzenle"].filter(Boolean).join(", ")}
    >
      {content}
    </PressableScale>
  );
}

export default function ProductDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = String(params.id || "");
  const { token, user, accountingProgram, accountingLoaded, reloadAccounting } = useAuth();
  const { colors, studio } = useTheme();
  const { toast, promptNumber, promptEntry, confirm, choose } = useFeedback();
  const [product, setProduct] = useState<CatalogProduct | null>(() => recallProduct(id));
  const [channels, setChannels] = useState<ChannelRef[]>(() => recallChannels());
  const [refreshing, setRefreshing] = useState(false);
  // Kanal başına son gönderim sonucu; liste uçları taşımadığı için ürün ucundan ayrıca okunur.
  const [pushMap, setPushMap] = useState<Record<string, ChannelPush>>({});
  const [pushKey, setPushKey] = useState(0);
  // Ürün belgesindeki eşleşmeler (channel_links / channel_details / Paraşüt); "Eşleştirmeler" bölümü bunu gösterir.
  const [links, setLinks] = useState<ProductLinks | null>(null);
  useEffect(() => {
    if (!token || !id) return;
    let alive = true;
    getProductLinks(token, id)
      .then((l) => {
        if (!alive) return;
        setLinks(l);
        setPushMap(l.push as Record<string, ChannelPush>);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, id, pushKey]);
  // Depo eşiği varsa depo adları okunur; okunamazsa "Depo" yazılır.
  const [whNames, setWhNames] = useState<Record<string, string>>({});
  const needsWhNames = Object.keys(links?.criticalStock?.by_warehouse || {}).length > 0;
  useEffect(() => {
    if (!token || !needsWhNames) return;
    request<any>(listPath(true), { method: "GET" }, token)
      .then((r) => setWhNames(Object.fromEntries((r?.items || []).map((w: any) => [String(w.id), String(w.name)]))))
      .catch(() => {});
  }, [token, needsWhNames]);
  const pushRaw = (ch: ChannelRef) => pushMap[ch.id] || pushMap[ch.platform.toLowerCase()];
  // Fiyat satırı stok sonucunu göstermez; Amazon'a fiyat gönderilmez (bilgi rozeti).
  const pricePushOf = (ch: ChannelRef): PushBadge | null =>
    !channelPriceEditable(ch.platform) ? { label: AMAZON_PRICE_NOTE, tone: "wait" } : channelPushBadge(pushForPrice(pushRaw(ch)));
  // Stok satırı: ürün-stok listesindeki son STOK sonucu (yoksa ürün kartındaki "stock" türlü kayıt); Amazon durumları bilgi.
  const stockPushRaw = (ch: ChannelRef, row?: { push?: any } | null) => row?.push || pushForStock(pushRaw(ch) as any);
  const stockPushOf = (ch: ChannelRef, row?: { push?: any; linkState?: any } | null) =>
    linkMissingBadge(row?.linkState, stockPushRaw(ch, row)) || stockPushBadge(stockPushRaw(ch, row), channelPushBadge);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  // Woo bağ "Yeniden dene" ucu sunucuda yoksa (404 Not Found / 405) düğme bu ekranda gizlenir.
  const [linkRetryOff, setLinkRetryOff] = useState(false);
  const retryLink = async (ch: ChannelRef) => {
    if (!token || !product || busyKey) return;
    setBusyKey(`lr-${ch.id}`);
    try {
      const v = linkRetryView(await retryChannelLink(token, product.id, ch.id));
      toast(v.text, v.tone);
      if (v.cleared)
        setProduct((p) =>
          p
            ? {
                ...p,
                channelStocks: p.channelStocks.map((x) =>
                  x.integration_id === ch.id ? { ...x, linkState: null, push: { state: "ok", code: null, detail: "", at: new Date().toISOString() } } : x
                ),
              }
            : p
        );
    } catch (e: any) {
      if (linkRetryUnavailable(e)) setLinkRetryOff(true);
      else toast(e?.message || "Yeniden deneme başarısız.", "error");
    } finally {
      setBusyKey(null);
    }
  };
  // Bu ekranda ana değer değiştiği hâlde pazaryerine gönderilmemiş kanal satırları (kanal kimlikleri).
  const [unsent, setUnsent] = useState<{ stock: string[]; price: string[] }>({ stock: [], price: [] });
  // Toplu gönderimde kanala özel fiyatı olduğu için ana fiyat yerine kendi fiyatı gönderilen satırlar (kanal kimlikleri).
  const [keptChannel, setKeptChannel] = useState<string[]>([]);
  const canEdit = canManage(user, "inventory");
  // Ad / SKU / barkod ürün kartı bilgisidir: katalog yönetme izni ister.
  const canEditInfo = canManage(user, "catalog");
  // T-0239: silme ve arşiv (web ürün kartı).
  const { remove, deleting } = useProductDelete(token);
  const [archiving, setArchiving] = useState(false);
  // Değişince "Stok hareketleri" bölümü yeniden okunur.
  const [movementsKey, setMovementsKey] = useState(0);

  // Eşleştirme ekranından dönüldüğünde kanal satırları ve eşleşmeler sunucudan yeniden okunur.
  const backFromMatch = useRef(false);
  const reloadRef = useRef<((notify: boolean) => Promise<unknown>) | null>(null);
  const openMatch = (target: string) => {
    if (!product) return;
    backFromMatch.current = true;
    router.push({ pathname: "/products/match", params: { id: product.id, target } } as any);
  };

  // Bilgi düzenleme ekranından dönüldüğünde yeni ad ve kodlar önbellekten alınır.
  useFocusEffect(
    useCallback(() => {
      if (consumeVariantChanged()) setPushKey((k) => k + 1);
      if (backFromMatch.current) {
        backFromMatch.current = false;
        setPushKey((k) => k + 1);
        reloadRef.current?.(false);
      }
      const cached = recallProduct(id);
      if (!cached) return;
      setProduct((prev) =>
        prev && (prev.name !== cached.name || prev.sku !== cached.sku || prev.barcode !== cached.barcode)
          ? { ...prev, name: cached.name, sku: cached.sku, barcode: cached.barcode }
          : prev
      );
    }, [id])
  );

  // Ürünü sunucudan yeniden okur. Tek ürün ucu olmadığı için listede aranır: en ayırt edici kodla (barkod, SKU, ad)
  // ve ürün bulunana ya da sonuçlar bitene kadar sayfa sayfa. Okunamazsa `notify` ile kullanıcıya bildirilir.
  const reload = useCallback(
    async (notify: boolean): Promise<CatalogProduct | null> => {
      if (!token || !product) return null;
      let fresh: CatalogProduct | null = null;
      try {
        const search = product.barcode || product.sku || product.name;
        for (let page = 1; page <= RELOAD_MAX_PAGES && !fresh; page += 1) {
          const res = await getCatalog(token, { search, page, perPage: 100, includeArchived: true });
          rememberCatalog(res.products, res.channels);
          if (res.channels.length > 0) setChannels(res.channels);
          fresh = res.products.find((p) => p.id === product.id) || null;
          if (res.products.length === 0 || page * 100 >= res.total) break;
        }
      } catch {
        fresh = null;
      } finally {
        setRefreshing(false);
      }
      if (fresh) setProduct(fresh);
      else if (notify) toast("Güncel değerler okunamadı. Ekrandaki değerler eski olabilir.", "error");
      return fresh;
    },
    [token, product, toast]
  );

  // Değişikliği sunucuya yazar. Başarılıysa yazılan değer ekrana hemen uygulanır; ardından liste yeniden okunur.
  // Sonuç: başarılıysa sunucu yanıtı ve yeniden okunan ürün, değilse null.
  const run = async <R extends SyncOutcome>(
    key: string,
    action: () => Promise<R>,
    apply: (p: CatalogProduct) => CatalogProduct,
    done: string | ((res: R) => { message: string; kind: "success" | "error" })
  ): Promise<{ res: R; fresh: CatalogProduct | null } | null> => {
    setBusyKey(key);
    try {
      const res = await action();
      if (res?.status === "pending") {
        // Web gibi: değer ekrana uygulanmaz, sunucu sonucu kesinleşince kaydeder.
        toast(res.message || "Pazaryeri işlemi sürüyor; birkaç dakika içinde kesinleşir.", "info");
        await reload(false);
        return null;
      }
      setProduct((prev) => {
        if (!prev) return prev;
        const next = apply(prev);
        rememberCatalog([next], []);
        return next;
      });
      const skipped = Object.keys(res?.skipped_providers || {});
      if (skipped.length > 0) toast(`Kaydedildi, ancak şu kanallara gönderilemedi: ${skipped.join(", ")}`, "error");
      else if (typeof done === "string") toast(done, "success");
      else {
        const d = done(res);
        toast(d.message, d.kind);
      }
      const fresh = await reload(skipped.length === 0);
      return { res, fresh };
    } catch (e: any) {
      // Bağlantı koptuysa ya da sunucu hatasıysa istek işlenmiş olabilir (Ekle/Çıkart tekrarı stoğu iki kez değiştirir).
      toast(
        isUncertainWrite(e)
          ? "İşlemin uygulanıp uygulanmadığı bilinmiyor. Güncel değer yeniden okundu; tekrar etmeden önce kontrol edin."
          : e?.message || "Güncellenemedi.",
        "error"
      );
      // Sunucu yerel değeri yazıp kanal hatası döndürmüş olabilir; güncel durumu oku (hata iletisinin üstüne yazmadan).
      await reload(false);
      return null;
    } finally {
      setBusyKey(null);
      setMovementsKey((k) => k + 1);
      setPushKey((k) => k + 1);
    }
  };

  if (!product) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Ürün detayı" />
        <EmptyState icon={<PackageIcon size={30} color={colors.textTertiary} />} title="Ürün bulunamadı" description="Ürünü listeden yeniden açın." />
      </View>
    );
  }

  const removeProduct = async () => {
    const result = await remove([product.id], { name: product.name, locked: links?.parasutLocked ? [product.id] : [], archived: links?.archived });
    if (!result?.changed) return;
    if (!result.gone) {
      // Arşivlendi ya da atlandı: ekran kalır, durum sunucudan okunur (kayıt önbellekten düşmüştü).
      rememberCatalog([product], []);
      setPushKey((k) => k + 1);
    } else if (router.canGoBack()) router.back();
    else router.replace("/products");
  };

  const setArchived = async (on: boolean) => {
    if (!token) return;
    setArchiving(true);
    try {
      await request(`/products/${product.id}/${on ? "archive" : "unarchive"}`, { method: "POST", body: "{}" }, token);
      setLinks((l) => (l ? { ...l, archived: on } : l));
      markCatalogDirty();
      toast(on ? "Ürün arşivlendi" : "Ürün arşivden çıkarıldı", "success");
    } catch (e: any) {
      toast(e?.message || (on ? "Arşivlenemedi." : "Arşivden çıkarılamadı."), "error");
    } finally {
      setArchiving(false);
    }
  };

  const editBaseStock = async () => {
    if (!token) return;
    // Hedef muhasebe programı bilinmeden yazılmaz: sunucu boş hedefi "tüm kanallar" sayar.
    if (!accountingLoaded) {
      await reloadAccounting();
      toast("Muhasebe ayarı okunamadı. Bağlantıyı kontrol edip tekrar deneyin.", "error");
      return;
    }
    // Web ürün detayıyla aynı: Ekle / Çıkar / Sayım ve isteğe bağlı sebep (frontend/src/pages/ProductDetailPage.js).
    const entry = await promptEntry({
      title: "Stok güncelle",
      message: `${product.name}\nSatılabilir stok: ${product.stock} adet${accountingProgram ? "\nMuhasebe programına da yansıtılır; pazaryeri stokları ayrı güncellenir." : ""}`,
      initial: 0,
      suffix: "adet",
      noteLabel: "Sebep (isteğe bağlı)",
      methods: [
        { value: "in", label: "Ekle" },
        { value: "out", label: "Çıkart" },
        { value: "adjustment", label: "Eşitle" },
      ],
    });
    if (!entry) return;
    const mode = (entry.method || "in") as StockMode;
    const qty = Math.max(0, Math.round(entry.amount));
    if (mode !== "adjustment" && qty <= 0) {
      toast("Miktar sıfırdan büyük olmalı.", "error");
      return;
    }
    if (mode === "out" && qty > product.stock) {
      toast("Çıkarılan miktar mevcut stoktan büyük olamaz.", "error");
      return;
    }
    const next = mode === "in" ? product.stock + qty : mode === "out" ? product.stock - qty : qty;
    if (next === product.stock) return;
    // Kanala özel değeri olmayan satırlar ana stoğu yansıtır; bu değişiklik pazaryerine gitmediği için işaretlenir.
    const mirrored = product.channelStocks.filter((x) => x.stock === product.stock).map((x) => x.integration_id);
    const out = await run(
      "stock",
      () =>
        setProductStock(token, product.id, {
          mode,
          quantity: qty,
          reason: entry.note || undefined,
          syncTargets: [accountingProgram || SYNC_NONE],
        }),
      (p) => ({ ...p, stock: next }),
      mirrored.length > 0 ? "Stok güncellendi. Pazaryeri stokları değişmedi." : "Stok güncellendi"
    );
    if (out) setUnsent((u) => ({ ...u, stock: Array.from(new Set([...u.stock, ...mirrored])) }));
  };

  // Faz A M4: indirim (price = satış fiyatı, regular_price = normal fiyat). Kaydetme PATCH {price, regular_price} (web ile aynı).
  const disc = discountView({ price: product.price, regular_price: links?.regularPrice });
  const savePricing = async (body: { price?: number; regular_price?: number }, message: string) => {
    if (!token) return false;
    setBusyKey("price");
    try {
      await updateProductPricing(token, product.id, body);
      if (typeof body.price === "number") setProduct((prev) => (prev ? { ...prev, price: body.price! } : prev));
      toast(message, "success");
      setPushKey((k) => k + 1);
      await reload(false);
      return true;
    } catch (e: any) {
      toast(e?.message || "Fiyat kaydedilemedi.", "error");
      return false;
    } finally {
      setBusyKey(null);
    }
  };
  const editDiscount = async () => {
    const base = disc.regular || product.price;
    const entry = await promptEntry({
      title: disc.discounted ? "İndirimi düzenle" : "İndirim ekle",
      message: `Normal fiyat ${formatTry(base)}. Mağazada normal fiyat üstü çizili, indirimli fiyat satış fiyatı olarak görünür.`,
      initial: disc.discounted ? Number(disc.percent.replace("%", "").replace(",", ".")) || 0 : 0,
      decimal: true,
      methods: [
        { value: "percent", label: "Yüzde (%)" },
        { value: "sale", label: "İndirimli fiyat (₺)" },
      ],
      confirmLabel: "İndirimi kaydet",
    });
    if (!entry) return;
    const amount = String(entry.amount).replace(",", ".");
    const value: Discount = entry.method === "sale" ? { mode: "sale", percent: "", sale: amount } : { mode: "percent", percent: amount, sale: "" };
    let pricing;
    try {
      pricing = resolveDiscount(base.toFixed(2), value);
    } catch (e: any) {
      toast(e?.message || "İndirim geçersiz.", "error");
      return;
    }
    await savePricing({ price: pricing.price, regular_price: pricing.regular_price }, `İndirim kaydedildi: ${formatTry(pricing.price)} (normal ${formatTry(pricing.regular_price)}).`);
  };
  const removeDiscount = async () => {
    const ok = await confirm({ title: "İndirim kaldırılsın mı?", message: `Satış fiyatı normal fiyata (${formatTry(disc.regular)}) döner.`, confirmLabel: "İndirimi kaldır" });
    if (ok) await savePricing({ price: disc.regular, regular_price: disc.regular }, "İndirim kaldırıldı.");
  };

  const editBasePrice = async () => {
    if (!token) return;
    // Kapsam aynı sayfada seçilir (iOS'ta art arda iki sayfa açılamaz). Varsayılan web ile aynı: bağlı tüm kanallar.
    // İndirimli üründe hangi fiyatın değişeceği de aynı sayfada sorulur (indirim sessizce bozulmaz).
    const entry = await promptEntry({
      title: disc.discounted ? "Fiyat" : "Ana fiyat",
      message: disc.discounted ? `${product.name}\nİndirimli ${formatTry(disc.sale)} · Normal ${formatTry(disc.regular)}` : product.name,
      initial: product.price,
      decimal: true,
      suffix: "₺",
      methods: [
        { value: "all", label: "Bağlı tüm kanallara gönder" },
        { value: "base", label: accountingProgram ? "Yalnız muhasebe programına" : "Yalnızca ana fiyat" },
      ],
      ...(disc.discounted
        ? { accounts: [{ value: "sale", label: "İndirimli fiyatı değiştir" }, { value: "regular", label: "Normal fiyatı değiştir" }], accountsLabel: "Değişecek fiyat" }
        : {}),
    });
    if (!entry) return;
    const v = entry.amount;
    const plan = priceEditPlan({ price: product.price, regular_price: links?.regularPrice }, v, disc.discounted ? (entry.account === "regular" ? "regular" : "sale") : "single");
    if (plan.error) {
      toast(plan.error, "error");
      return;
    }
    if (plan.adjust === null && plan.patch) {
      // Normal fiyat: yalnız regular_price (satış fiyatı ve kanallar değişmez).
      await savePricing(plan.patch, `Normal fiyat ${formatTry(v)} oldu; indirimli fiyat değişmedi.`);
      return;
    }
    // Eski normal fiyat yeni fiyattan yüksekse eşitlenir; aksi hâlde mağaza istenmeden indirim gösterir.
    const syncRegular = async () => {
      if (plan.patch && token) await updateProductPricing(token, product.id, plan.patch).then(() => setPushKey((k) => k + 1)).catch(() => {});
    };
    const pushAll = entry.method !== "base";
    if (v === product.price && !pushAll) return;
    if (!pushAll) {
      // Kanala özel fiyatı olmayan satırlar ana fiyatı yansıtır; bu değişiklik pazaryerine gitmediği için işaretlenir.
      const mirrored = product.channelPrices.filter((x) => samePrice(x.price, product.price)).map((x) => x.integration_id);
      const out = await run(
        "price",
        () => setProductPrice(token, product.id, v, [accountingProgram || SYNC_NONE]),
        (p) => ({ ...p, price: v }),
        mirrored.length > 0 ? "Fiyat güncellendi. Pazaryeri fiyatları değişmedi." : "Fiyat güncellendi"
      );
      if (out) {
        await syncRegular();
        setUnsent((u) => ({ ...u, price: Array.from(new Set([...u.price, ...mirrored])) }));
      }
      return;
    }
    // Sunucu toplu gönderimde her kanala göndermez (ör. İdefix, Pazarama); yanıttaki `synced_providers` esas alınır.
    // Kanala özel fiyatı olan kanala sunucu ana fiyatı değil o kanalın kendi fiyatını gönderir (web ile aynı).
    const sentTo = (res: SyncOutcome) => {
      const synced = new Set((res.synced_providers || []).map((x) => String(x).toLowerCase()));
      return (ch: ChannelRef) => synced.has(ch.platform.toLowerCase());
    };
    const mirroredIds = product.channelPrices.filter((x) => samePrice(x.price, product.price)).map((x) => x.integration_id);
    const ownIds = product.channelPrices.filter((x) => !samePrice(x.price, product.price)).map((x) => x.integration_id);
    const missedOf = (res: SyncOutcome) => {
      const sent = sentTo(res);
      return channels.filter((ch) => mirroredIds.includes(ch.id) && !sent(ch));
    };
    const out = await run(
      "price",
      () => setProductPrice(token, product.id, v, null),
      (p) => ({ ...p, price: v }),
      (res) => {
        const missed = missedOf(res);
        return missed.length > 0
          ? { message: `Fiyat güncellendi, ancak şu kanallara gönderilmedi: ${missed.map((ch) => ch.name).join(", ")}`, kind: "error" }
          : {
              message: ownIds.length > 0 ? "Fiyat gönderildi. Kanala özel fiyatı olan kanallarda o fiyat korundu." : "Fiyat güncellendi ve kanallara gönderildi",
              kind: "success",
            };
      }
    );
    if (!out) return;
    await syncRegular();
    const sent = sentTo(out.res);
    const sentIds = channels.filter(sent).map((ch) => ch.id);
    const missedIds = missedOf(out.res).map((ch) => ch.id);
    setUnsent((u) => ({ ...u, price: Array.from(new Set([...u.price.filter((cid) => !sentIds.includes(cid)), ...missedIds])) }));
    setKeptChannel(ownIds.filter((cid) => sentIds.includes(cid)));
  };

  const editChannelStock = async (ch: ChannelRef, current: number) => {
    if (!token) return;
    const v = await promptNumber({ title: `${ch.name} stoğu`, message: product.name, initial: current, suffix: "adet" });
    if (v === null || v === current) return;
    const out = await run(
      `cs-${ch.id}`,
      () => setChannelStock(token, product.id, ch.id, v),
      (p) => ({ ...p, channelStocks: p.channelStocks.map((x) => (x.integration_id === ch.id ? { ...x, stock: v } : x)) }),
      // Hepsiburada ve n11 stok isteğini kuyruğa alır; sunucunun "başarılı" yanıtı pazaryerinin değeri işlediği
      // anlamına gelmez. Kullanıcıya "güncellendi" yerine "iletildi" denir.
      ASYNC_STOCK_CHANNELS.has(ch.platform.toLowerCase())
        ? `${ch.name} stoğu iletildi. Pazaryerinde görünmesi birkaç dakika sürebilir.`
        : `${ch.name} stoğu güncellendi`
    );
    if (out) setUnsent((u) => ({ ...u, stock: u.stock.filter((cid) => cid !== ch.id) }));
  };

  const editChannelPrice = async (ch: ChannelRef, current: number) => {
    if (!token) return;
    const v = await promptNumber({ title: `${ch.name} fiyatı`, message: product.name, initial: current, decimal: true, suffix: "₺" });
    if (v === null || v === current) return;
    const out = await run(
      `cp-${ch.id}`,
      () => setChannelPrice(token, product.id, ch.id, v),
      (p) => ({ ...p, channelPrices: p.channelPrices.map((x) => (x.integration_id === ch.id ? { ...x, price: v } : x)) }),
      `${ch.name} fiyatı güncellendi`
    );
    if (out) {
      setUnsent((u) => ({ ...u, price: u.price.filter((cid) => cid !== ch.id) }));
      setKeptChannel((prev) => prev.filter((cid) => cid !== ch.id));
    }
  };

  const heroImg = heroImageUrl(product.image_url, links?.imageUrl, links?.images);
  const hasImage = Boolean(heroImg);
  reloadRef.current = reload;
  // Eşleştirme hedefleri: her mağaza ve (Paraşüt bağlıysa) muhasebe ürünü. BizimHesap/BenimPOS eşleştirmesi web'de toplu yapılır.
  const matchTargets = [
    ...channels.map((ch) => {
      const l = channelLinkFor(links, ch);
      const matchedRow = product.channelStocks.some((x) => x.integration_id === ch.id) || product.channelPrices.some((x) => x.integration_id === ch.id);
      const linked = Boolean(l && !l.otherStore) || (!links && matchedRow);
      const state = l?.otherStore
        ? "Aynı pazaryerinin başka mağazasıyla eşleşik"
        : linked
          ? ["Eşleşik", l?.externalId ? `Kimlik ${l.externalId}` : null, l?.barcode ? `Barkod ${l.barcode}` : null].filter(Boolean).join(" · ")
          : "Eşleştirilmemiş";
      return { key: ch.id, name: ch.name, platform: ch.platform, linked, state, warn: Boolean(l?.otherStore) };
    }),
    ...(accountingProgram === "parasut"
      ? [
          {
            key: "parasut",
            name: "Paraşüt",
            platform: "parasut",
            linked: Boolean(links?.parasutProductId),
            state: links?.parasutProductId ? `Eşleşik · ${links.parasutProductName || `Kimlik ${links.parasutProductId}`}` : "Eşleştirilmemiş",
            warn: false,
          },
        ]
      : []),
  ];
  const outOfStock = product.stock <= 0;
  const lowStock = outOfStock || Boolean(links?.isLow);
  const reserved = Number(product.reserved || 0);
  const onHand = typeof product.onHand === "number" ? product.onHand : product.stock + reserved;
  // Stok araçları (tek satır): satılabilir stoğu düzenle + sayım/depolar/transferler (yetki web ile aynı).
  const stockToolOptions = [
    ...(canEdit ? [{ key: "edit", label: "Satılabilir stoğu düzenle", run: () => editBaseStock() }] : []),
    ...stockTools({ read: canAccess(user, "inventory"), manage: canManage(user, "inventory") }).map((t) => ({ key: t.key, label: t.label, run: () => router.push(t.route as any) })),
  ];
  // Özet kartının başlığı iki satırla sınırlıdır; uzun adlar ve kodlar kesilmeden, seçilebilir biçimde altında gösterilir.
  const longName = product.name.length > 40;
  const codes = [
    product.sku ? { label: "SKU", value: String(product.sku) } : null,
    product.barcode ? { label: "Barkod", value: String(product.barcode) } : null,
  ].filter((c): c is { label: string; value: string } => c !== null);
  const matchedStocks = channels.filter((ch) => product.channelStocks.some((x) => x.integration_id === ch.id)).length;
  const matchedPrices = channels.filter((ch) => product.channelPrices.some((x) => x.integration_id === ch.id)).length;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="product-detail-screen">
      <StackHeader title="Ürün detayı" />
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.xs, paddingBottom: spacing.huge }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setMovementsKey((k) => k + 1); setPushKey((k) => k + 1); reload(true); }} tintColor={colors.primary} />}
      >
        {/* T-0144 Design Lab: görsel · kod · ad · fiyat başlığı; toplam/ayrılan/satılabilir üçlüsü; tek "Stok araçları". */}
        <View testID="product-hero" style={styles.hero}>
          {heroLeading(hasImage) === "image" ? (
            <View style={[styles.heroImage, { backgroundColor: studio.merch }]}>
              <ExpoImage source={{ uri: heroImg as string }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            </View>
          ) : (
            <View style={styles.heroThumb}>
              <MerchThumb size={84} />
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.heroCode, tabular, { color: colors.textSecondary }]} numberOfLines={1} selectable>
              {codes.length ? codes.map((c) => c.value).join(" · ") : "Kod yok"}
            </Text>
            <Text testID="product-full-name" accessibilityRole="header" style={[styles.heroName, { color: colors.textPrimary }]} selectable>
              {product.name}
            </Text>
            <PressableScale
              testID="product-edit-price"
              disabled={!canEdit || Boolean(busyKey)}
              onPress={canEdit ? editBasePrice : undefined}
              accessibilityRole={canEdit ? "button" : undefined}
              accessibilityLabel={`${disc.discounted ? `İndirimli fiyat ${disc.percent}` : "Ana fiyat"} ${formatTry(product.price)}${canEdit ? ", düzenle" : ""}`}
              style={styles.priceRow}
            >
              <View testID="product-price">
                <BigAmount value={product.price} size={30} />
              </View>
              {busyKey === "price" ? <ActivityIndicator size="small" color={colors.textSecondary} /> : canEdit ? <TagIcon size={16} color={colors.textSecondary} /> : null}
            </PressableScale>
            {disc.discounted ? <Text style={[styles.heroCode, { color: colors.success }]}>{`İndirimli fiyat · ${disc.percent}`}</Text> : null}
          </View>
        </View>
        <View style={styles.block}>
          <View testID="product-stock-figures" style={[styles.triple, { borderColor: colors.border }]}>
            {stockTriple({ onHand, reserved, sellable: product.stock }).map((f) =>
              f.key === "sellable" ? (
                <PressableScale
                  key={f.key}
                  testID="product-edit-stock"
                  disabled={!canEdit || Boolean(busyKey)}
                  onPress={canEdit ? editBaseStock : undefined}
                  accessibilityRole={canEdit ? "button" : undefined}
                  accessibilityLabel={`${f.label} ${f.value}${canEdit ? ", düzenle" : ""}`}
                  style={styles.tripleCell}
                >
                  <Text style={[styles.tripleLabel, { color: colors.textSecondary }]} numberOfLines={2}>{f.label}</Text>
                  {busyKey === "stock" ? (
                    <ActivityIndicator size="small" color={colors.textSecondary} style={{ alignSelf: "flex-start", marginTop: 6 }} />
                  ) : (
                    <Text testID="product-stock" style={[styles.tripleValue, tabular, { color: f.bad || lowStock ? colors.error : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                      {f.value.toLocaleString("tr-TR")}
                    </Text>
                  )}
                </PressableScale>
              ) : (
                <View key={f.key} testID={`product-stock-figures-${f.key}`} style={styles.tripleCell} accessible accessibilityLabel={`${f.label} ${f.value}`}>
                  <Text style={[styles.tripleLabel, { color: colors.textSecondary }]} numberOfLines={2}>{f.label}</Text>
                  <Text style={[styles.tripleValue, tabular, { color: f.value < 0 ? colors.error : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                    {f.value.toLocaleString("tr-TR")}
                  </Text>
                </View>
              )
            )}
          </View>
          {reserved ? <Text style={[styles.heroNote, { color: colors.textSecondary }]}>Ayrılan: stoğu düşülmüş, henüz kargoya verilmemiş siparişler.</Text> : null}
          {links ? (
            <Text testID="product-critical-stock" style={[styles.heroNote, { color: lowStock ? colors.amber : colors.textSecondary }]}>
              {`${lowStock ? (outOfStock ? "Stok yok · " : "Stok azaldı · ") : ""}Kritik seviye: ${criticalText(links.criticalStock, whNames)}`}
            </Text>
          ) : null}
          <LineGroup>
            {stockToolOptions.length > 0 ? (
              <ListRow
                testID="product-stock-tools"
                leading={<IconTile><SlidersIcon size={20} /></IconTile>}
                title="Stok araçları"
                subtitle={stockToolOptions.map((o) => o.label).join(" · ")}
                chevron
                onPress={async () => {
                  const key = await choose({ title: "Stok araçları", options: stockToolOptions.map((o) => ({ value: o.key, label: o.label })) });
                  stockToolOptions.find((o) => o.key === key)?.run();
                }}
              />
            ) : null}
            {canEditInfo ? (
              <ListRow
                divider={stockToolOptions.length > 0}
                testID="product-edit-info"
                leading={<IconTile><TagIcon size={20} /></IconTile>}
                title="Ad, kod ve açıklama"
                subtitle="Ürün kartını düzenle"
                chevron
                onPress={() => router.push({ pathname: "/products/edit", params: { id: product.id } } as any)}
              />
            ) : null}
          </LineGroup>
        </View>

        {/* T-0139: ana ürün bağı ve varyant seçimi (bağsız kartta "Varyant olarak bağla"). */}
        {links && token ? (
          <VariantSection
            token={token}
            productId={product.id}
            productName={product.name}
            groupId={links.groupId}
            attributes={links.variantAttributes}
            manage={canEditInfo}
            onChanged={() => setPushKey((k) => k + 1)}
          />
        ) : null}

        {/* Faz A M4: normal / indirimli fiyat (mağazada normal fiyat üstü çizili görünür). */}
        {links ? (
          <SafeAnimatedView entering={FadeInDown.delay(50).duration(380)}>
            <SectionTitle title="Fiyat ve indirim" />
            <LineGroup style={styles.block}>
              <ListRow
                testID="product-regular-price"
                title="Normal fiyat"
                trailing={
                  <Text style={[type.callout, tabular, { color: disc.discounted ? colors.textTertiary : colors.textPrimary, fontWeight: "600", textDecorationLine: disc.discounted ? "line-through" : "none" }]}>
                    {formatTry(disc.regular)}
                  </Text>
                }
              />
              {disc.discounted ? (
                <ListRow
                  divider
                  testID="product-sale-price"
                  title="İndirimli fiyat"
                  subtitle={`${disc.percent} indirim`}
                  trailing={<Text style={[type.callout, tabular, { color: colors.success, fontWeight: "700" }]}>{formatTry(disc.sale)}</Text>}
                />
              ) : null}
              {canEdit ? (
                <ListRow
                  divider
                  testID="product-discount-edit"
                  title={disc.discounted ? "İndirimi düzenle" : "İndirim ekle"}
                  subtitle={disc.discounted ? undefined : "Yüzde ya da indirimli fiyatla"}
                  chevron
                  onPress={busyKey ? undefined : editDiscount}
                />
              ) : null}
              {canEdit && disc.discounted ? (
                <ListRow divider testID="product-discount-remove" title="İndirimi kaldır" onPress={busyKey ? undefined : removeDiscount} />
              ) : null}
            </LineGroup>
          </SafeAnimatedView>
        ) : null}

        {token ? (
          <SafeAnimatedView entering={FadeInDown.delay(55).duration(380)}>
            <WebStoreProductCard token={token} productId={product.id} canPush={canEditInfo} />
            <ProductSeoCard token={token} productId={product.id} />
          </SafeAnimatedView>
        ) : null}

        {token ? (
          <SafeAnimatedView entering={FadeInDown.delay(60).duration(380)}>
            <ProductMedia
              token={token}
              productId={product.id}
              links={links}
              canEdit={canEditInfo}
              onChanged={(imageUrl) => {
                setPushKey((k) => k + 1);
                setProduct((prev) => {
                  if (!prev) return prev;
                  const next = { ...prev, image_url: imageUrl || undefined };
                  rememberCatalog([next], []);
                  return next;
                });
              }}
            />
          </SafeAnimatedView>
        ) : null}

        {channels.length > 0 ? (
          <>
            <SafeAnimatedView entering={FadeInDown.delay(80).duration(380)}>
              <SectionTitle
                title="Kanal stokları"
                action={
                  <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>
                    {`${matchedStocks} / ${channels.length} eşleşti`}
                  </Text>
                }
              />
              <StockPushWarnings channels={channels} style={[styles.block, { marginBottom: spacing.sm }]} />
              <LineGroup style={styles.block}>
                {channels.map((ch, i) => {
                  const row = product.channelStocks.find((x) => x.integration_id === ch.id);
                  // FBA ürününde stok Amazon deposunda yönetilir: giriş kapalı.
                  const fba = Boolean(row) && isFbaStock(stockPushRaw(ch, row));
                  return (
                    <ChannelRow
                      key={ch.id}
                      testID={`channel-stock-${ch.id}`}
                      channel={ch}
                      divider={i > 0}
                      matched={Boolean(row)}
                      value={row ? (fba ? "FBA" : `${row.stock} adet`) : "-"}
                      note={!row || fba ? undefined : row.pending != null ? `İşlem sürüyor: ${row.pending} adet` : unsent.stock.includes(ch.id) ? UNSENT_NOTE : row.stock !== product.stock ? "Ana stoktan farklı" : undefined}
                      push={row ? stockPushOf(ch, row) : null}
                      busy={busyKey === `cs-${ch.id}`}
                      editable={canEdit && Boolean(row) && !fba}
                      onPress={canEdit && row && !fba && !busyKey ? () => editChannelStock(ch, row.stock) : !row && canEditInfo ? () => openMatch(ch.id) : undefined}
                      extra={
                        canEdit && !linkRetryOff && row?.linkState?.state === "not_found" ? (
                          <Button
                            testID={`channel-link-retry-${ch.id}`}
                            size="sm"
                            variant="secondary"
                            label="Yeniden dene"
                            busy={busyKey === `lr-${ch.id}`}
                            disabled={Boolean(busyKey)}
                            onPress={() => retryLink(ch)}
                            style={{ alignSelf: "flex-start", marginTop: 6 }}
                          />
                        ) : null
                      }
                    />
                  );
                })}
              </LineGroup>
            </SafeAnimatedView>

            <SafeAnimatedView entering={FadeInDown.delay(150).duration(380)}>
              <SectionTitle
                title="Kanal fiyatları"
                action={
                  <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>
                    {`${matchedPrices} / ${channels.length} eşleşti`}
                  </Text>
                }
              />
              <LineGroup style={styles.block}>
                {channels.map((ch, i) => {
                  const row = product.channelPrices.find((x) => x.integration_id === ch.id);
                  const priceOk = channelPriceEditable(ch.platform);
                  return (
                    <ChannelRow
                      key={ch.id}
                      testID={`channel-price-${ch.id}`}
                      channel={ch}
                      divider={i > 0}
                      matched={Boolean(row)}
                      value={row ? formatTry(row.price) : "-"}
                      note={!row ? undefined : row.pending != null ? `İşlem sürüyor: ${formatTry(row.pending)}` : unsent.price.includes(ch.id) ? UNSENT_NOTE : keptChannel.includes(ch.id) && !samePrice(row.price, product.price) ? CHANNEL_KEPT_NOTE : undefined}
                      push={row ? pricePushOf(ch) : null}
                      busy={busyKey === `cp-${ch.id}`}
                      editable={canEdit && Boolean(row) && priceOk}
                      onPress={canEdit && row && priceOk && !busyKey ? () => editChannelPrice(ch, row.price) : !row && canEditInfo ? () => openMatch(ch.id) : undefined}
                    />
                  );
                })}
              </LineGroup>
            </SafeAnimatedView>

            <SafeAnimatedView entering={FadeInDown.delay(190).duration(380)}>
              <SectionTitle title="Eşleştirmeler" />
              <LineGroup style={styles.block}>
                {matchTargets.map((t, i) => (
                  <PressableScale
                    key={t.key}
                    testID={`match-row-${t.key}`}
                    disabled={!canEditInfo}
                    onPress={canEditInfo ? () => openMatch(t.key) : undefined}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.name}, ${t.state}${canEditInfo ? ", eşleştirmeyi aç" : ""}`}
                    style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border }]}
                  >
                    <View style={!t.linked && styles.dim}>
                      {t.platform === "parasut" ? (
                        <IconTile>
                          <ReceiptIcon size={18} color={colors.primary} />
                        </IconTile>
                      ) : (
                        <PlatformLogo provider={t.platform} size="sm" />
                      )}
                    </View>
                    <View style={styles.rowBody}>
                      <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text style={[type.caption, { color: t.warn ? colors.amber : colors.textTertiary, marginTop: 2 }]} numberOfLines={1}>
                        {t.state}
                      </Text>
                    </View>
                    {canEditInfo ? (
                      <View style={styles.matchPill}>
                        <Text style={[type.caption, { color: t.linked ? colors.textSecondary : colors.primary, fontWeight: "600" }]}>
                          {t.linked ? "Değiştir" : "Eşleştir"}
                        </Text>
                      </View>
                    ) : null}
                  </PressableScale>
                ))}
              </LineGroup>
              {/* Faz C5: kanaldan çekilen ürünün kanal kimlikleri (channel_details.<kanal>.{barcode, channel_sku, model_code, variant}). */}
              {links && channelDetails(links.channelDetails).length ? (
                <View style={[styles.block, { marginTop: spacing.xs, gap: 2 }]} testID="product-channel-details">
                  {channelDetails(links.channelDetails).map((d) => (
                    <Text key={d.channel} style={[type.caption, { color: colors.textTertiary }]}>{`${d.channel}: ${d.text}`}</Text>
                  ))}
                </View>
              ) : null}
            </SafeAnimatedView>

            {token ? (
              <SafeAnimatedView entering={FadeInDown.delay(205).duration(380)}>
                <ProductSalesStatus token={token} productId={product.id} links={links} canEdit={canEditInfo} onChanged={() => setPushKey((k) => k + 1)} />
              </SafeAnimatedView>
            ) : null}

            <SafeAnimatedView entering={FadeInDown.delay(220).duration(380)} style={styles.note}>
              <IconTile>
                <ZapIcon size={18} color={colors.primary} />
              </IconTile>
              <Text style={[type.caption, styles.noteText, { color: colors.textSecondary }]}>
                Kanal değeri değiştiğinde ilgili pazaryerine hemen gönderilir. Kanala özel değer girilmemişse satır ana stoğu ve ana fiyatı gösterir; ana değerde yapılan değişiklik pazaryerine kendiliğinden gönderilmez.
              </Text>
            </SafeAnimatedView>
          </>
        ) : (
          <SafeAnimatedView entering={FadeInDown.delay(80).duration(380)}>
            <LineGroup padded style={[styles.block, styles.emptyCard]}>
              <IconTile>
                <LinkIcon size={18} color={colors.primary} />
              </IconTile>
              <Text style={[type.footnote, styles.noteText, { color: colors.textSecondary }]}>
                Kanal bilgisi henüz yüklenmedi. Yenilemek için ekranı aşağı çekin.
              </Text>
            </LineGroup>
          </SafeAnimatedView>
        )}

        {token && (product as any).kind !== "service" ? (
          <SafeAnimatedView entering={FadeInDown.delay(230).duration(380)}>
            <ProductNutritionCard token={token} productId={product.id} canEdit={canEditInfo} />
          </SafeAnimatedView>
        ) : null}

        {token ? (
          <SafeAnimatedView entering={FadeInDown.delay(240).duration(380)}>
            <ProductInsightsCard token={token} productId={product.id} refreshKey={movementsKey} />
          </SafeAnimatedView>
        ) : null}

        <SafeAnimatedView entering={FadeInDown.delay(260).duration(380)}>
          <StockMovements token={token} productId={product.id} refreshKey={movementsKey} />
          <Button
            testID="product-stock-history"
            variant="ghost"
            size="sm"
            label="Depo ve türe göre tüm geçmiş"
            onPress={() => router.push({ pathname: "/stock-history", params: { product_id: product.id, product_name: product.name || "" } } as any)}
          />
        </SafeAnimatedView>
        {/* T-0239: arşiv ve silme; geri dönüşü zor işlem "Riskli işlemler" altında (T-0142 kuralı). */}
        {canEditInfo && links ? (
          <View style={styles.manage} testID="product-manage">
            {links.archived ? <Notice testID="product-archived" text="Bu ürün arşivde: listede ve seçicilerde görünmez." /> : null}
            <Button
              testID={links.archived ? "product-unarchive" : "product-archive"}
              variant="secondary"
              label={links.archived ? "Arşivden çıkar" : "Arşivle"}
              busy={archiving}
              disabled={deleting}
              onPress={() => setArchived(!links.archived)}
            />
            <View style={[styles.risky, { borderTopColor: colors.border }]}>
              <Text accessibilityRole="header" style={[type.caption, { color: colors.textSecondary, fontWeight: "700" }]}>Riskli işlemler</Text>
              <Button testID="product-delete" variant="destructive" label={links.parasutLocked ? "Bağlantıyı kes ve sil" : "Sil"} busy={deleting} disabled={archiving} onPress={removeProduct} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  manage: { marginHorizontal: spacing.lg, marginTop: spacing.xl, gap: spacing.sm },
  risky: { gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  hero: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: spacing.lg, paddingTop: 4, paddingBottom: 18 },
  heroImage: { width: "30%", maxWidth: 120, aspectRatio: 0.92, borderRadius: 12, overflow: "hidden" },
  heroThumb: { width: "26%", maxWidth: 100, alignItems: "flex-start" },
  heroCode: { fontSize: 12.5, fontWeight: "500" },
  heroName: { fontSize: 19, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5, marginTop: 4 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, alignSelf: "flex-start", minHeight: 44 },
  triple: { flexDirection: "row", gap: 8, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  tripleCell: { flex: 1, justifyContent: "space-between", minWidth: 0 },
  tripleLabel: { fontSize: 12, fontWeight: "600" },
  tripleValue: { fontSize: 22, fontWeight: "700", marginTop: 6, letterSpacing: -0.5 },
  heroNote: { fontSize: 12, marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 60, paddingVertical: spacing.sm },
  rowBody: { flex: 1, minWidth: 0, alignItems: "flex-start" },
  rowValue: { flexShrink: 0, maxWidth: "45%", textAlign: "right" },
  dim: { opacity: 0.45 },
  notePill: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, maxWidth: "100%" },
  noteDot: { width: 6, height: 6, borderRadius: 3 },
  note: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.md },
  noteText: { flex: 1, minWidth: 0 },
  matchPill: { paddingLeft: 8, paddingVertical: 4 },
  emptyCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg },
});
