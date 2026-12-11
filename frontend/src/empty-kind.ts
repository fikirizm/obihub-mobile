// Boş durum ayrımı (saf modül; birim testi dev/test-empty-kind.mjs). T-0142 madde 6: Sipariş, Mağaza, Gelen faturalar, Ürünler.
// Hata → yetki yok → kaynak bağlı değil → süzgeç sonucu boş → senkron hatası → gerçekten boş. Kaynak sayısı bilinmiyorsa
// "bağlı değil" denmez.

export type EmptyKind = "error" | "no_access" | "no_source" | "filtered" | "sync_error" | "empty";
export type EmptyContext = "orders" | "stores" | "incoming" | "products";
export type EmptyAction = "retry" | "clear" | "web" | "stores" | "orders" | "import" | "new" | null;

export const WEB_INTEGRATIONS_URL = "https://app.obihub.app/panel/entegrasyonlar";

export function emptyKind(s: { error?: string | null; noAccess?: boolean; sourceCount?: number | null; filtersActive?: boolean; syncFailed?: number }): EmptyKind {
  if (s.error) return "error";
  if (s.noAccess) return "no_access";
  if (typeof s.sourceCount === "number" && s.sourceCount === 0) return "no_source";
  if (s.filtersActive) return "filtered";
  if (Number(s.syncFailed) > 0) return "sync_error";
  return "empty";
}

type Copy = { title: string; description: string; action: EmptyAction; actionLabel?: string };
const RETRY = { action: "retry" as const, actionLabel: "Tekrar dene" };
const CLEAR = { action: "clear" as const, actionLabel: "Filtreleri temizle" };

export function emptyCopy(ctx: EmptyContext, kind: EmptyKind, extra: { syncFailed?: number; error?: string; canImport?: boolean; canCreate?: boolean } = {}): Copy {
  const n = Number(extra.syncFailed) || 0;
  const T: Record<EmptyContext, Partial<Record<EmptyKind, Copy>>> = {
    orders: {
      error: { title: "Siparişler yüklenemedi", description: extra.error || "Bağlantınızı kontrol edip yeniden deneyin.", ...RETRY },
      no_source: { title: "Bağlı mağaza yok", description: "Siparişler bağladığınız mağazalardan gelir. Mağazanızı web panelinden bağlayın.", action: "web", actionLabel: "Web panelde bağla" },
      filtered: { title: "Bu süzgeçte sipariş yok", description: "Arama ya da süzgece uyan sipariş bulunmuyor.", ...CLEAR },
      sync_error: { title: "Mağaza senkronunda sorun var", description: `${n || "Bir"} mağazanın bağlantısı başarısız; yeni siparişler gelmeyebilir.`, action: "stores", actionLabel: "Mağazalara git" },
      empty: { title: "Henüz sipariş yok", description: "Mağazalarınızdan sipariş geldiğinde burada görünür.", action: null },
    },
    stores: {
      error: { title: "Mağazalar yüklenemedi", description: extra.error || "Bağlantınızı kontrol edip yeniden deneyin.", ...RETRY },
      no_access: { title: "Mağaza bağlantıları yöneticide", description: "Mağaza bağlama ve senkron ayarları hesap sahibi ya da yönetici yetkisindedir. Siparişleri Sipariş sekmesinden takip edebilirsiniz.", action: "orders", actionLabel: "Siparişlere git" },
      no_source: { title: "Bağlı mağaza yok", description: "Trendyol, Hepsiburada, n11 ya da WooCommerce mağazanızı web panelinden bağlayın.", action: "web", actionLabel: "Web panelde bağla" },
      filtered: { title: "Bu süzgeçte mağaza yok", description: "Süzgece uyan mağaza bulunmuyor.", ...CLEAR },
      empty: { title: "Bağlı mağaza yok", description: "Mağazanızı web panelinden bağlayın.", action: "web", actionLabel: "Web panelde bağla" },
    },
    incoming: {
      error: { title: "Gelen faturalar yüklenemedi", description: extra.error || "Bağlantınızı kontrol edip yeniden deneyin.", ...RETRY },
      sync_error: { title: "Fatura kaynağına ulaşılamadı", description: extra.error || "e-Fatura sağlayıcısı yanıt vermedi; biraz sonra yeniden deneyin.", ...RETRY },
      filtered: { title: "Bu görünümde fatura yok", description: "Görünüme ya da aramaya uyan gelen fatura bulunmuyor.", ...CLEAR },
      empty: { title: "Gelen fatura yok", description: "Bu kaynakta gelen e-fatura bulunmuyor.", action: null },
    },
    products: {
      error: { title: "Ürünler yüklenemedi", description: extra.error || "Bağlantınızı kontrol edip yeniden deneyin.", ...RETRY },
      filtered: { title: "Sonuç bulunamadı", description: "Aramaya ya da süzgece uyan ürün yok.", ...CLEAR },
      empty: extra.canImport
        ? { title: "Henüz ürün yok", description: "Mağazanızdaki ürünleri çekin ya da yeni ürün ekleyin.", action: "import", actionLabel: "Ürünleri kanaldan çek" }
        : extra.canCreate
          ? { title: "Henüz ürün yok", description: "İlk ürününüzü ekleyin.", action: "new", actionLabel: "Yeni ürün" }
          : { title: "Henüz ürün yok", description: "Ürünler eklendiğinde burada görünür.", action: null },
    },
  };
  return T[ctx][kind] || T[ctx].empty || { title: "Kayıt yok", description: "", action: null };
}
