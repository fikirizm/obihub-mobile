// B2B web sitesi bayisi (saf modül; birim testi dev/test-dealer.mjs). Web: lib/api/websiteDealer.js, components/customers/PricingFieldsOS.jsx.
// Sözleşme: docs/pm/tasarim/web-magaza-b2b-faz2-sozlesme.md (§5 uçlar, §9 metinler). Faz 1: cari kartında website_dealer, website_member_id,
// website_dealer_group_id (PUT/POST /customers; website_member_id "" bağı kaldırır). Üyeler GET /customers/website-members?q=.
// Gruplar GET /settings/website/dealers/groups. Siparişte dealer_customer_id → "Bayi siparişi".

export type Member = { id: string; email?: string; name?: string; suggested?: boolean };

export const DEALER_TEXT: Record<string, string> = {
  DEALER_MEMBER_INVALID: "Bayi için doğrulanmış bir web sitesi üyesi seçin.",
  DEALER_PRICE_LIST_REQUIRED: "Bayi için kartta fiyat listesi ya da fiyat kaynağı olan aktif bir bayi grubu seçilmeli.",
  DEALER_PRICE_LIST_CURRENCY: "Bayi fiyat listesi Türk lirası (₺) olmalı.",
  DEALER_MEMBER_TAKEN: "Bu web üyesi başka bir cariye bağlı.",
  DEALER_CARD_TAKEN: "Bu cari kartı başka bir web üyesine bağlı.",
  DEALER_GROUP_INVALID: "Firmanıza ait bir bayi grubu seçin.",
  DEALER_GROUP_NOT_FOUND: "Bayi grubu bulunamadı.",
  DEALER_APPLICATION_NOT_FOUND: "Başvuru bulunamadı.",
  DEALER_APPLICATION_DECIDED: "Bu başvuru zaten sonuçlandırıldı.",
  INVALID_TAX_NUMBER: "Vergi kimlik numarasını kontrol edin.",
  DEALER_INVITE_EXISTS: "Bu e-postaya bekleyen başka bir davet var. Önce onu iptal edin.",
  DEALER_INVITE_NOT_PENDING: "Bu davet artık beklemede değil.",
  DEALER_INVITE_RESEND_TOO_SOON: "Daveti yeniden göndermek için biraz bekleyin.",
  DEALER_INVITE_RESEND_LIMIT: "Bu davet en fazla 3 kez yeniden gönderilebilir. Gerekirse daveti iptal edip yenisini oluşturun.",
  DEALER_INVITE_LIMIT: "Davet gönderim sınırına ulaşıldı. Lütfen daha sonra tekrar deneyin.",
  DEALER_INVITE_HOST_REQUIRED: "Davet göndermek için mağazanın yayında bir alan adı olmalı.",
  CUSTOMER_NOT_FOUND: "Cari kartı bulunamadı.",
  B2B_MEMBERS_REQUIRED: "B2B için Web müşterileri (müşteri hesapları) açık olmalı.",
  INVALID_REQUEST: "Bilgileri kontrol edin.",
};
export const DEALER_CARD_CURRENCY_TEXT =
  "Bu cari kartındaki fiyat listesi Türk lirası değil. Kartın fiyat listesini kaldırın ya da Türk lirası bir liste seçin, sonra yeniden onaylayın.";
export const DEALER_FORBIDDEN_TEXT = "Bu bölümü görme yetkiniz yok.";
export const DEALER_HINT =
  "Bayi web sitesinde KDV dahil bayi fiyatını görür; kampanya uygulanmaz. Kartta fiyat listesi ya da fiyat kaynağı olan bir bayi grubu gerekir.";
export const GROUP_HINT = "Grup; fiyat listesi, indirimler, minimum sipariş ve ödeme yöntemlerini belirler. Kartın fiyat listesi grubun önüne geçer.";

const usable = (m: unknown) => typeof m === "string" && m.trim() !== "" && !/^Sunucu hatası/.test(m.trim());

export function dealerErrorText(e: any, opts: { approval?: boolean } = {}): string | null {
  const code = typeof e?.code === "string" ? e.code : "";
  if (!code) return null;
  if (opts.approval && code === "DEALER_PRICE_LIST_CURRENCY") return DEALER_CARD_CURRENCY_TEXT;
  if (code === "INVALID_REQUEST") {
    const f = e?.data?.fields ?? e?.fields;
    return (Array.isArray(f) && f[0]?.detail) || DEALER_TEXT.INVALID_REQUEST;
  }
  if (code === "FORBIDDEN") return usable(e?.message) ? e.message.trim() : DEALER_FORBIDDEN_TEXT;
  return DEALER_TEXT[code] || null;
}
export function dealerMessage(e: any, fallback = "İşlem tamamlanamadı.", opts?: { approval?: boolean }): string {
  return dealerErrorText(e, opts) || (usable(e?.message) ? String(e.message).trim() : fallback);
}

export function orderMembers(members: unknown, cardEmail: unknown): Member[] {
  const mail = String(cardEmail || "")
    .trim()
    .toLowerCase();
  const rows = (Array.isArray(members) ? members : []).filter((x: any) => x && typeof x.id === "string") as Member[];
  const hit = (x: Member) => mail !== "" && String(x.email || "").toLowerCase() === mail;
  return [...rows.filter(hit).map((x) => ({ ...x, suggested: true })), ...rows.filter((x) => !hit(x)).map((x) => ({ ...x, suggested: false }))];
}
export const memberLabel = (x: Member) => `${[x.email, x.name].filter(Boolean).join(" · ")}${x.suggested ? " (önerilen)" : ""}`;

export type DealerFields = { website_dealer: boolean; website_member_id: string; website_dealer_group_id: string };
// Kısmi PUT: yalnız değişen bayi alanları gönderilir (ilgisiz düzenleme bayi doğrulamasına takılmasın).
export function dealerPatch(orig: DealerFields, cur: DealerFields): Partial<DealerFields> {
  const out: Partial<DealerFields> = {};
  if (Boolean(orig.website_dealer) !== Boolean(cur.website_dealer)) out.website_dealer = Boolean(cur.website_dealer);
  if ((orig.website_member_id || "") !== (cur.website_member_id || "")) out.website_member_id = cur.website_member_id || "";
  if ((orig.website_dealer_group_id || "") !== (cur.website_dealer_group_id || "")) out.website_dealer_group_id = cur.website_dealer_group_id || "";
  return out;
}

export function dealerWarning(on: boolean, priceListId: unknown, groupId: unknown): string | null {
  return on && !priceListId && !groupId ? "Fiyat listesi ya da bayi grubu seçin; fiyat kaynağı olmadan bayi kaydedilemez." : null;
}

export function groupOptions(groups: unknown, currentId: string, currentName: string): [string, string][] {
  const rows = (Array.isArray(groups) ? groups : []).filter((g: any) => g && g.id) as { id: string; name?: string; active?: boolean }[];
  const out: [string, string][] = [
    ["", "Grup yok"],
    ...rows.map((g) => [g.id, g.active === false ? `${g.name || "Grup"} (pasif)` : String(g.name || "Grup")] as [string, string]),
  ];
  if (currentId && !rows.some((g) => g.id === currentId)) out.push([currentId, currentName || "Kayıtlı bayi grubu"]);
  return out;
}

export const dealerOrderBadge = (o: any): string | null => (o?.dealer_customer_id ? "Bayi siparişi" : null);
