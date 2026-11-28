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

// ---- Faz 2: Web Bayileri ekranı (sözleşme §5.1–§5.5) ----
export type Suggestion = {
  customer_id: string;
  name?: string;
  tax_no?: string;
  email?: string;
  match?: "member" | "tax_number" | "email" | string;
  bound_to_other_member?: boolean;
  website_dealer_group_id?: string | null;
  website_dealer_group_name?: string | null;
  price_list_name?: string | null;
  price_list_currency?: string | null;
};
export type Choice = { mode: "existing" | "new"; customerId: string; groupId: string };

const lower = (v: unknown) =>
  String(v || "")
    .trim()
    .toLowerCase();

// Güvenlik: vergi no beyandır; mevcut kart yalnız üyenin kartı (match: member) ya da e-postası birebir eşleşen kartsa ön seçilir.
export function defaultChoice(app: any, suggestions: Suggestion[]): Choice {
  const list = (Array.isArray(suggestions) ? suggestions : []).filter((x) => x && x.customer_id && !x.bound_to_other_member);
  const mail = lower(app?.member_email);
  const pick = list.find((x) => x.match === "member") || list.find((x) => mail && lower(x.email) === mail);
  return pick
    ? { mode: "existing", customerId: pick.customer_id, groupId: String(pick.website_dealer_group_id || "") }
    : { mode: "new", customerId: "", groupId: "" };
}
// Üyenin mevcut bayi kartı varken "yeni cari" kapalı (seçilse 409 DEALER_MEMBER_TAKEN).
export const newAllowed = (suggestions: Suggestion[]) => !(Array.isArray(suggestions) && suggestions.some((x) => x?.match === "member"));

export function suggestionLabel(x: Suggestion): string {
  if (x?.bound_to_other_member) return "Başka bir web üyesine bağlı";
  if (x?.match === "member") return "Bu üyenin mevcut bayi kartı";
  if (x?.match === "tax_number") return "Vergi numarası eşleşiyor";
  if (x?.match === "email") return "E-posta eşleşiyor";
  return "Öneri";
}

export function choiceWarning(app: any, sel: Suggestion | null | undefined, groupId: string): string | null {
  if (!sel) return null;
  if (sel.match === "tax_number" && lower(sel.email) !== lower(app?.member_email))
    return "Vergi numarası başvuranın beyanıdır; bu kartın e-postası başvuranın e-postasıyla eşleşmiyor. Kartın bu firmaya ait olduğundan emin olun.";
  const cur = String(sel.website_dealer_group_id || "");
  if (cur && cur !== groupId)
    return groupId
      ? "Bu kart başka bir bayi grubunda; onayla seçtiğiniz gruba taşınır."
      : "Bu kart şu an bir bayi grubunda. Grup seçmeden onaylarsanız kart gruptan çıkar.";
  return null;
}

export function approveBody(c: Choice) {
  return { group_id: c.groupId || null, customer: c.mode === "existing" ? { mode: "existing", customer_id: c.customerId } : { mode: "new" } };
}
export function rejectProblem(reason: string): string | null {
  const r = String(reason || "").trim();
  if (r.length > 500) return "Gerekçe en çok 500 karakter olabilir.";
  if (/(https?:\/\/|www\.)/i.test(r)) return "Gerekçeye bağlantı eklenemez.";
  return null;
}

const tcknValid = (v: string) => {
  if (!/^[1-9]\d{10}$/.test(v)) return false;
  const d = v.split("").map(Number);
  const d10 = ((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10;
  const t10 = (d10 + 10) % 10;
  return t10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
};
export type InviteForm = {
  email: string;
  groupId?: string;
  mode: "existing" | "new";
  customerId?: string;
  name?: string;
  taxKind?: "vkn" | "tckn" | "";
  taxNumber?: string;
  taxOffice?: string;
  phone?: string;
};
export function inviteProblem(f: InviteForm): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email || "").trim())) return "Geçerli bir e-posta adresi girin.";
  if (f.mode === "existing") return f.customerId ? null : "Davet edilecek cari kartını seçin.";
  const n = String(f.name || "").trim();
  if (n.length < 2 || n.length > 200) return "Cari adı 2–200 karakter olmalı.";
  const tn = String(f.taxNumber || "").trim();
  if (tn && f.taxKind === "vkn" && !/^\d{10}$/.test(tn)) return DEALER_TEXT.INVALID_TAX_NUMBER;
  if (tn && f.taxKind === "tckn" && !tcknValid(tn)) return DEALER_TEXT.INVALID_TAX_NUMBER;
  return null;
}
export function inviteBody(f: InviteForm) {
  const base = {
    email: String(f.email || "")
      .trim()
      .toLowerCase(),
    group_id: f.groupId || null,
  };
  if (f.mode === "existing") return { ...base, customer: { mode: "existing", customer_id: f.customerId } };
  const tn = String(f.taxNumber || "").trim();
  return {
    ...base,
    customer: {
      mode: "new",
      name: String(f.name || "").trim(),
      tax_kind: tn ? f.taxKind || null : null,
      tax_number: tn,
      tax_office: String(f.taxOffice || "").trim(),
      phone: String(f.phone || "").trim(),
    },
  };
}
export function inviteResultText(r: any): string {
  if (r?.created === false) return "Bu davet zaten bekliyor.";
  if (r?.linked) return "Üye doğrulanmış olduğu için bayi hesabı hemen açıldı.";
  return "Davet e-postası gönderildi.";
}

type Kind = "success" | "warning" | "error" | "info" | "neutral";
const INVITE: Record<string, [string, Kind]> = {
  pending: ["Bekliyor", "warning"],
  accepted: ["Kabul edildi", "success"],
  cancelled: ["İptal edildi", "neutral"],
  expired: ["Süresi doldu", "neutral"],
  failed: ["Başarısız", "error"],
  preparing: ["Hazırlanıyor", "info"],
};
export const inviteStatus = (s: string) => {
  const v = INVITE[String(s || "")];
  return v ? { label: v[0], kind: v[1] } : { label: String(s || "-"), kind: "neutral" as Kind };
};
export function cardStatus(c: any): { label: string; kind: Kind } {
  if (c?.status === "suspended") return { label: "Askıda", kind: "neutral" };
  if (c?.priced === false) return { label: "Fiyat kaynağı yok", kind: "error" };
  return { label: "Etkin", kind: "success" };
}
export const pendingBadge = (summary: any) => Math.max(0, Math.trunc(Number(summary?.pending_applications) || 0));

// Menü > Müşteriler > Web Bayileri görünürlüğü (kullanıcı kararı 28 Kas 2026: yalnız B2B özelliği olan firmada). Sinyal: özetteki
// mağaza B2B modu "off" değil ya da paket hakkı (GET /billing/trial-status → plan_features.b2b_enabled, paket-yapisi). Özet
// okunamazsa (yetki yok / uç yok / ağ) gizli: ekran zaten açılamaz. Not: web kenar menüsü yalnız yetkiye bakar (B2B koşulu yok).
export function dealersMenuVisible(summary: any, planFeatures: any): boolean {
  if (!summary || typeof summary !== "object") return false;
  const mode = typeof summary.b2b_mode === "string" ? summary.b2b_mode : "";
  if (mode && mode !== "off") return true;
  return planFeatures?.b2b_enabled === true;
}
