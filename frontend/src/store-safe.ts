// App Store 3.1.1 (T-0092): uygulama abonelik, paket ya da deneme süresi göstermez, web'e yönlendirmez. Sunucu metni bunlardan
// söz ediyorsa nötr metinle değiştirilir. "paket" (kargo kolisi) ve "plan" (tekrarlayan belge) anlamları etkilenmez.
export const INACTIVE_TEXT = "Hesabınız şu an etkin değil. Firma yöneticinize başvurun.";
export const UNAVAILABLE_TEXT = "Bu işlem şu an kullanılamıyor.";

const TERMS = /abonel|paketiniz|paketler|paketi(nizi)? yükselt|pakete yükselt|paket (limit|sınır|hakk|ücret)|planınız|deneme süre|deneme sürüm|\b(pro|plus|premium) (paket|plan)/;
export const mentionsSubscription = (s: unknown) => TERMS.test(String(s || "").toLocaleLowerCase("tr-TR"));

export function safeServerText(text: string, e: { status?: number; code?: string }) {
  if (e.status === 402 || e.code === "PLAN_FEATURE_LOCKED" || e.code === "PLAN_LIMIT_REACHED") return UNAVAILABLE_TEXT;
  return mentionsSubscription(text) ? UNAVAILABLE_TEXT : text;
}

// Sunucu sözleşmesi: bu önekle başlayan 403 hesabı kilitler. Yalnız eşleştirme için; ekrana yazılmaz.
export const SUBSCRIPTION_LOCK_PREFIX = "Abonelik erişimi pasif.";
