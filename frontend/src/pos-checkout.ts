// T-0130 — POS temassız tahsilat: müşteri formu, taslak ve otomatik fatura (saf modül; birim testi dev/test-pos-checkout.mjs).
// Sunucu (T-0129): /api/pos/checkout/* — doğrulamanın tek sahibi sunucu (422 CHECKOUT_CUSTOMER_INVALID, fields = {alan: required|invalid}).
// İstemci aynı kuralı önden uygular ki form gönderilmeden eksik alan gösterilsin; metinler burada.
import { isValidTckn } from "./edoc-recipient";
import { TR_IL_ILCE } from "./data-tr-il-ilce";

export type CustomerKind = "individual" | "company";
export type CustomerForm = {
  type: CustomerKind;
  first_name: string;
  last_name: string;
  tckn: string;
  company_name: string;
  vkn: string;
  tax_office: string;
  email: string;
  phone: string;
  city: string;
  district: string;
  address: string;
};
export type FieldKey = Exclude<keyof CustomerForm, "type">;

// GİB nihai tüketici kimliği: TCKN boşsa sunucu da bunu yazar; istemci açıkça gönderir.
export const DUMMY_TCKN = "11111111111";
export const TCKN_NOTE = "TC kimlik no girilmezse fatura nihai tüketici adına (11111111111) kesilir.";
export const KIND_OPTIONS: { value: CustomerKind; label: string }[] = [
  { value: "individual", label: "Bireysel" },
  { value: "company", label: "Kurumsal" },
];

export const LABEL: Record<FieldKey, string> = {
  first_name: "Ad",
  last_name: "Soyad",
  tckn: "TC kimlik no",
  company_name: "Şirket adı",
  vkn: "VKN",
  tax_office: "Vergi dairesi",
  email: "E-posta",
  phone: "Telefon",
  city: "İl",
  district: "İlçe",
  address: "Adres",
};

export function emptyForm(type: CustomerKind = "individual"): CustomerForm {
  return { type, first_name: "", last_name: "", tckn: "", company_name: "", vkn: "", tax_office: "", email: "", phone: "", city: "", district: "", address: "" };
}

// Ekranda gösterilen alan sırası (zorunlular yıldızlı).
export function formFields(type: CustomerKind): { key: FieldKey; required: boolean }[] {
  const head: { key: FieldKey; required: boolean }[] =
    type === "individual"
      ? [{ key: "first_name", required: true }, { key: "last_name", required: true }]
      : [{ key: "company_name", required: true }, { key: "vkn", required: true }, { key: "tax_office", required: true }];
  const tail: { key: FieldKey; required: boolean }[] = [
    { key: "email", required: true },
    { key: "phone", required: true },
    { key: "city", required: true },
    { key: "district", required: true },
    { key: "address", required: false },
  ];
  return type === "individual" ? [...head, ...tail, { key: "tckn", required: false }] : [...head, ...tail];
}

const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[A-Za-z]{2,}$/;
const digits = (v: string) => String(v || "").replace(/\s/g, "");

// Sunucu normalize_phone ile aynı: TR 0XXXXXXXXXX (11 hane), yurt dışı +<8-15 hane>.
export function validPhone(value: string): boolean {
  const raw = String(value || "").trim();
  if (!raw || !/^[\d\s()+\-.]+$/.test(raw)) return false;
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("90")) d = "0" + d.slice(2);
  else if (d.length === 10 && !d.startsWith("0")) d = "0" + d;
  else if (raw.startsWith("+") && !d.startsWith("90") && d.length >= 8 && d.length <= 15) return true;
  return d.length === 11 && d[0] === "0" && d[1] !== "0";
}

// Sunucu signup_profile.valid_vkn ile aynı (Gelir İdaresi sağlaması).
export function validVkn(value: string): boolean {
  const s = String(value || "");
  if (!/^\d{10}$/.test(s)) return false;
  const d = s.split("").map(Number);
  let total = 0;
  for (let i = 0; i < 9; i++) {
    const tmp = (d[i] + (9 - i)) % 10;
    let part = (tmp * 2 ** (9 - i)) % 9;
    if (tmp !== 0 && part === 0) part = 9;
    total += part;
  }
  return (10 - (total % 10)) % 10 === d[9];
}

const REQUIRED_TEXT = (k: FieldKey) => `${LABEL[k]} zorunlu`;
const INVALID_TEXT: Partial<Record<FieldKey, string>> = {
  email: "Geçerli bir e-posta adresi girin",
  phone: "Geçerli bir telefon numarası girin (ör. 0532 123 45 67)",
  tckn: "Geçerli 11 haneli TC kimlik no girin ya da boş bırakın",
  vkn: "Geçerli 10 haneli VKN (şahıs şirketinde TCKN) girin",
};
export const fieldText = (k: FieldKey, kind: "required" | "invalid") => (kind === "required" ? REQUIRED_TEXT(k) : INVALID_TEXT[k] || `${LABEL[k]} geçersiz`);

export function validateForm(f: CustomerForm): Partial<Record<FieldKey, string>> {
  const e: Partial<Record<FieldKey, string>> = {};
  const req = (k: FieldKey, min = 1) => {
    if (String(f[k] || "").trim().length < min) e[k] = REQUIRED_TEXT(k);
  };
  if (f.type === "individual") {
    req("first_name");
    req("last_name");
    const t = digits(f.tckn);
    if (t && t !== DUMMY_TCKN && !isValidTckn(t)) e.tckn = INVALID_TEXT.tckn;
  } else {
    req("company_name", 2);
    req("tax_office", 2);
    const v = digits(f.vkn);
    if (!v) e.vkn = REQUIRED_TEXT("vkn");
    else if (!(validVkn(v) || (v !== DUMMY_TCKN && isValidTckn(v)))) e.vkn = INVALID_TEXT.vkn;
  }
  const email = f.email.trim();
  if (!email) e.email = REQUIRED_TEXT("email");
  else if (email.length > 254 || !EMAIL_RE.test(email)) e.email = INVALID_TEXT.email;
  if (!f.phone.trim()) e.phone = REQUIRED_TEXT("phone");
  else if (!validPhone(f.phone)) e.phone = INVALID_TEXT.phone;
  req("city", 2);
  req("district", 2);
  return e;
}

// Sunucuya giden müşteri bloğu: yalnız türün alanları; TCKN boşsa nihai tüketici.
export function customerBody(f: CustomerForm): Record<string, string> {
  const common = { email: f.email.trim().toLowerCase(), phone: f.phone.trim(), city: f.city.trim(), district: f.district.trim(), address: f.address.trim() };
  if (f.type === "individual")
    return { type: "individual", first_name: f.first_name.trim(), last_name: f.last_name.trim(), tckn: digits(f.tckn) || DUMMY_TCKN, ...common };
  return { type: "company", company_name: f.company_name.trim(), vkn: digits(f.vkn), tax_office: f.tax_office.trim(), ...common };
}

// Sunucunun 422 fields yanıtı → alan metinleri. Başka hata: boş.
export function serverFieldErrors(err: any): Partial<Record<FieldKey, string>> {
  const fields = err?.data?.fields;
  const out: Partial<Record<FieldKey, string>> = {};
  if (!fields || typeof fields !== "object") return out;
  for (const [k, v] of Object.entries(fields)) if (k in LABEL) out[k as FieldKey] = fieldText(k as FieldKey, v === "invalid" ? "invalid" : "required");
  return out;
}

// Taslaktaki müşteri (sunucu validate_customer çıktısı) → form; nihai tüketici TCKN'si alanı boş gösterilir.
export function formFromCustomer(c: any): CustomerForm {
  const type: CustomerKind = c?.type === "company" ? "company" : "individual";
  const s = (k: string) => (typeof c?.[k] === "string" ? c[k] : "");
  const tax = s("tax_no");
  return {
    ...emptyForm(type),
    first_name: s("first_name"),
    last_name: s("last_name"),
    company_name: s("company_name"),
    tckn: type === "individual" && tax !== DUMMY_TCKN ? tax : "",
    vkn: type === "company" ? tax : "",
    tax_office: s("tax_office"),
    email: s("email"),
    phone: s("phone"),
    city: s("city"),
    district: s("district"),
    address: s("address"),
  };
}

export const CITY_OPTIONS = Object.keys(TR_IL_ILCE)
  .sort((a, b) => a.localeCompare(b, "tr-TR"))
  .map((n) => ({ id: n, label: n }));
export function districtOptions(city: string): { id: string; label: string }[] {
  return (TR_IL_ILCE[city] || []).map((n) => ({ id: n, label: n }));
}

// ── taslak ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type CheckoutDraft = {
  id: string;
  status: string;
  total: number;
  itemCount: number;
  customerName: string;
  customer: any;
  sale: any;
  createdAt: string;
  saleId: string;
  lastPayment: { id: string; status: string; message: string } | null;
};

export function draftFrom(d: any): CheckoutDraft {
  const c = d?.customer || {};
  const lp = d?.last_payment;
  return {
    id: String(d?.id || ""),
    status: String(d?.status || ""),
    total: Number(d?.total) || 0,
    itemCount: Number(d?.item_count) || 0,
    customerName: String(c?.name || [c?.first_name, c?.last_name].filter(Boolean).join(" ") || c?.company_name || "Müşteri"),
    customer: c,
    sale: d?.sale || null,
    createdAt: String(d?.created_at || ""),
    saleId: String(d?.sale_id || ""),
    lastPayment: lp?.id ? { id: String(lp.id), status: String(lp.status || ""), message: String(lp.message || "") } : null,
  };
}

// Taslak satırının alt metni: son ödeme sonucu.
export function draftStatusText(d: CheckoutDraft): string {
  const p = d.lastPayment;
  if (!p) return "Ödeme bekliyor";
  if (p.status === "pending") return "Ödeme sürüyor";
  if (p.status === "failed") return p.message ? `Ödeme alınamadı: ${p.message}` : "Ödeme alınamadı";
  if (p.status === "cancelled") return "Ödeme iptal edildi";
  return "Ödeme bekliyor";
}

export const DRAFT_KEPT_TEXT = "Satış taslağı saklandı; \"Ödeme bekleyen satışlar\"dan tek dokunuşla yeniden ödeyebilirsiniz.";

export const AUTO_INVOICE_TITLE = "POS satışlarını otomatik faturalandır";
export const AUTO_INVOICE_HINT = "Temassız tahsilatta ödeme alınınca fatura kesilir ve müşteriye e-postayla gönderilir.";

// ── otomatik fatura (fiş) ───────────────────────────────────────────────────────────────────────────────────────────────
export type InvoiceState = { state: "none" | "pending" | "done" | "failed"; label: string; tone: "info" | "success" | "error"; message: string; action: string | null };

// Fişteki fatura durumu: auto_invoice {state: pending|running|done|failed, error?: {message}, email_state?}.
// action: elle çalıştırma düğmesi (yalnız alıcı bilgisi olan ve henüz faturası kesilmemiş fiş ya da hata).
export function invoiceState(s: any): InvoiceState {
  const ai = s?.auto_invoice && typeof s.auto_invoice === "object" ? s.auto_invoice : null;
  const st = String(ai?.state || "");
  if (st === "pending" || st === "running") return { state: "pending", label: "Fatura bekliyor", tone: "info", message: "Fatura kesiliyor; müşteriye e-postayla gönderilecek.", action: null };
  if (st === "failed")
    return { state: "failed", label: "Fatura hatası", tone: "error", message: String(ai?.error?.message || "Fatura kesilemedi. Yeniden deneyin."), action: "Faturayı yeniden dene" };
  if (st === "done") {
    const mail = ai?.email_state === "sent" ? "Fatura kesildi ve müşteriye e-postayla gönderildi." : ai?.email_state === "failed" ? "Fatura kesildi; e-posta gönderilemedi." : "Fatura kesildi.";
    return { state: "done", label: "Fatura kesildi", tone: "success", message: mail, action: ai?.email_state === "failed" ? "E-postayı yeniden gönder" : null };
  }
  const canStart = !!s?.buyer?.email && !s?.invoice_id && s?.status === "completed" && !s?.deleted;
  return { state: "none", label: "", tone: "info", message: "", action: canStart ? "Faturalandır ve e-postayla gönder" : null };
}
