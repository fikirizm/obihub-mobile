// T-0141 — POS temassız müşteri adımı: arama öncelikli seçici (saf modül; birim testi dev/test-pos-customer-pick.mjs).
// Sunucu (T-0140): GET /api/pos/checkout/customers?q= (≥2 harf, ≤20 satır; maskeli telefon/e-posta, eksik zorunlu alanlar),
// POST /api/pos/checkout/drafts {customer_id?, customer} — seçilen kartın boş alanlarını customer tamamlar (dolu alanı ezmez);
// birleşik veride eksik varsa 422 CHECKOUT_CUSTOMER_INVALID fields = {alan: required|invalid} → istemci yalnız onları sorar.
import { customerBody, type CustomerForm, type CustomerKind, emptyForm, type FieldKey, LABEL, validateForm } from "./pos-checkout";

export const MIN_QUERY = 2;
export const SEARCH_PLACEHOLDER = "Ad soyad, telefon ya da vergi no";
export const RECENT_KEY = "obihub.pos.recentCustomers";
export const RECENT_MAX = 6;

export type CustomerHit = {
  id: string;
  name: string;
  type: CustomerKind;
  phone: string; // maskeli
  email: string; // maskeli
  city: string;
  district: string;
  missing: FieldKey[];
  parasutLinked: boolean;
};

export const canSearch = (q: string) => cleanQuery(q).length >= MIN_QUERY;
export const cleanQuery = (q: string) => String(q || "").replace(/\s+/g, " ").trim().slice(0, 100);

const str = (v: any) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

// Sunucunun eksik alan adları → formdaki alan. "name"/"tax_no" türe göre açılır.
export function missingKeys(raw: any, type: CustomerKind): FieldKey[] {
  const list: any[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.keys(raw) : [];
  const out: FieldKey[] = [];
  const add = (k: FieldKey) => {
    if (!out.includes(k)) out.push(k);
  };
  for (const r of list) {
    const k = str(r);
    if (k === "name") (type === "company" ? ["company_name"] : ["first_name", "last_name"]).forEach((x) => add(x as FieldKey));
    else if (k === "tax_no" || k === "tax_number" || k === "identity_number") add(type === "company" ? "vkn" : "tckn");
    else if (k === "type") continue;
    else if (k in LABEL) add(k as FieldKey);
  }
  return out;
}

export function hitFrom(r: any): CustomerHit {
  const type: CustomerKind = r?.type === "company" ? "company" : "individual";
  return {
    id: str(r?.id),
    name: str(r?.name) || "Adsız müşteri",
    type,
    phone: str(r?.phone_masked ?? r?.phone),
    email: str(r?.email_masked ?? r?.email),
    city: str(r?.city),
    district: str(r?.district),
    missing: missingKeys(r?.missing_fields ?? r?.missing, type),
    parasutLinked: r?.parasut_linked === true || !!r?.parasut_id,
  };
}

export function hitsFrom(d: any): CustomerHit[] {
  const rows = Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : [];
  return rows.map(hitFrom).filter((h: CustomerHit) => h.id);
}

export const kindLabel = (t: CustomerKind) => (t === "company" ? "Kurumsal" : "Bireysel");

// Kart alt metni: il/ilçe · maskeli telefon (yoksa e-posta).
export function hitSubtitle(h: CustomerHit): string {
  const place = [h.city, h.district].filter(Boolean).join(" / ");
  return [place, h.phone || h.email].filter(Boolean).join(" · ");
}

export function missingText(h: { missing: FieldKey[] }): string {
  const n = h.missing.length;
  return n ? `${n} eksik bilgi` : "";
}

// Aranan metin yeni kayıtta uygun alana dolu gelir: e-posta, telefon, 10 hane VKN (kurumsal), 11 hane TCKN, yoksa ad soyad.
export function prefillFromQuery(q: string, type: CustomerKind = "individual"): CustomerForm {
  const text = cleanQuery(q);
  const f = emptyForm(type);
  if (!text) return f;
  const digits = text.replace(/[\s()+\-.]/g, "");
  if (text.includes("@")) return { ...f, email: text };
  if (/^\d+$/.test(digits)) {
    if (/^(0?5\d{9}|905\d{9})$/.test(digits)) return { ...f, phone: text };
    if (digits.length === 10) return { ...emptyForm("company"), vkn: digits };
    if (digits.length === 11) return type === "company" ? { ...f, vkn: digits } : { ...f, tckn: digits };
    return f;
  }
  return withName(f, text);
}

// Ad soyad: son kelime soyad. Kurumsalda tamamı şirket adı.
export function withName(f: CustomerForm, name: string): CustomerForm {
  const text = cleanQuery(name);
  if (f.type === "company") return { ...f, company_name: f.company_name || text };
  const parts = text.split(" ");
  const last = parts.length > 1 ? parts.pop() || "" : "";
  return { ...f, first_name: parts.join(" "), last_name: last };
}

// Tür değişince yazılan ad korunur (bireysel ad soyad ↔ şirket adı).
export function switchKind(f: CustomerForm, type: CustomerKind): CustomerForm {
  if (f.type === type) return f;
  if (type === "company") return { ...f, type, company_name: f.company_name || [f.first_name, f.last_name].filter(Boolean).join(" ") };
  return f.first_name || f.last_name ? { ...f, type } : withName({ ...f, type }, f.company_name);
}

// Yeni kayıt formu: ad (türe göre), iletişim, il/ilçe, adres; Bireysel/Kurumsal seçimi altta, türe özel alanlar onun altında.
export function newFormLayout(type: CustomerKind): { top: { key: FieldKey; required: boolean }[]; kind: { key: FieldKey; required: boolean }[] } {
  const top: { key: FieldKey; required: boolean }[] = [
    ...(type === "individual" ? [{ key: "first_name" as FieldKey, required: true }, { key: "last_name" as FieldKey, required: true }] : []),
    { key: "email", required: true },
    { key: "phone", required: true },
    { key: "city", required: true },
    { key: "district", required: true },
    { key: "address", required: false },
  ];
  const kind: { key: FieldKey; required: boolean }[] =
    type === "company"
      ? [{ key: "company_name", required: true }, { key: "tax_office", required: true }, { key: "vkn", required: true }]
      : [{ key: "tckn", required: false }];
  return { top, kind };
}

// Seçilen kartta yalnız eksik alanlar sorulur (il seçilirse ilçe de gelir). Sıra formdaki sıra.
const ORDER: FieldKey[] = ["first_name", "last_name", "company_name", "tax_office", "vkn", "tckn", "email", "phone", "city", "district", "address"];
export function pickedFields(keys: FieldKey[]): FieldKey[] {
  const set = new Set(keys);
  if (set.has("city")) set.add("district");
  return ORDER.filter((k) => set.has(k));
}

// Yalnız sorulan alanların yerel doğrulaması (sunucu birleşik veride son sözü söyler).
export function validatePicked(f: CustomerForm, keys: FieldKey[]): Partial<Record<FieldKey, string>> {
  const all = validateForm(f);
  const out: Partial<Record<FieldKey, string>> = {};
  for (const k of keys) if (all[k]) out[k] = all[k];
  return out;
}

// Seçilen kart: tür + yalnız sorulan alanlar (kartın dolu alanları istemciden gönderilmez → ezilmez).
export function pickedBody(f: CustomerForm, keys: FieldKey[]): Record<string, string> {
  const full = customerBody(f);
  const out: Record<string, string> = { type: f.type };
  for (const k of keys) if (k in full && full[k]) out[k] = full[k];
  return out;
}

// ── son kullanılanlar (cihazda; yalnız maskeli alanlar) ─────────────────────────────────────────────────────────────────
export function parseRecent(raw: string | null): CustomerHit[] {
  try {
    const a = JSON.parse(raw || "[]");
    return Array.isArray(a) ? a.map(hitFrom).filter((h) => h.id).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(list: CustomerHit[], h: CustomerHit): CustomerHit[] {
  return [h, ...list.filter((x) => x.id !== h.id)].slice(0, RECENT_MAX);
}

// Saklanan biçim sunucu satırıyla aynı adlar (hitFrom okur); açık telefon/e-posta yazılmaz.
export function serializeRecent(list: CustomerHit[]): string {
  return JSON.stringify(
    list.slice(0, RECENT_MAX).map((h) => ({
      id: h.id,
      name: h.name,
      type: h.type,
      phone_masked: h.phone,
      email_masked: h.email,
      city: h.city,
      district: h.district,
      missing_fields: h.missing,
      parasut_linked: h.parasutLinked,
    }))
  );
}

// Taslak 422'si seçilen kartta: sunucunun eksik dediği alanlar soru listesine eklenir.
export function mergeMissing(keys: FieldKey[], serverFields: Partial<Record<FieldKey, string>>): FieldKey[] {
  return pickedFields([...keys, ...(Object.keys(serverFields) as FieldKey[])]);
}
