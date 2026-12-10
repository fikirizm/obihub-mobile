// Firma Bilgileri (web: Ayarlar → Firma Bilgileri, pages/CompanyProfilePage.jsx). Uç: GET/PUT /company-profile.
// Doğrulama sunucudadır; yalnız değişen alanlar gönderilir, boş bırakılan alan null (kaynak değere döner).
export const PROFILE_PATH = "/company-profile";

export type Field = { key: string; label: string; max?: number; keyboard?: "number-pad" | "phone-pad" | "email-address"; multiline?: boolean };

export const LEGAL_FORMS = [
  { id: "", label: "Seçilmedi" }, { id: "sahis", label: "Şahıs işletmesi" }, { id: "limited", label: "Limited şirket" }, { id: "anonim", label: "Anonim şirket" },
  { id: "kolektif", label: "Kolektif şirket" }, { id: "komandit", label: "Komandit şirket" }, { id: "kooperatif", label: "Kooperatif" }, { id: "diger", label: "Diğer" },
];

export const SECTIONS: { title: string; fields: Field[] }[] = [
  { title: "Firma", fields: [
    { key: "title", label: "Ünvan", max: 200 }, { key: "legal_form", label: "Şirket türü" }, { key: "sector", label: "Sektör", max: 100 },
    { key: "tax_office", label: "Vergi dairesi", max: 100 }, { key: "tax_number", label: "Vergi no / T.C. kimlik no", max: 11, keyboard: "number-pad" },
    { key: "mersis_no", label: "Mersis no", max: 16, keyboard: "number-pad" }, { key: "trade_registry_no", label: "Ticaret sicil no", max: 40 },
  ] },
  { title: "Adres ve iletişim", fields: [
    { key: "address", label: "Adres", max: 300, multiline: true }, { key: "city", label: "İl", max: 80 }, { key: "district", label: "İlçe", max: 80 },
    { key: "postal_code", label: "Posta kodu", max: 10 }, { key: "country", label: "Ülke", max: 60 }, { key: "phone", label: "Telefon", max: 40, keyboard: "phone-pad" },
    { key: "email", label: "E-posta", max: 120, keyboard: "email-address" }, { key: "website", label: "Web sitesi", max: 150 },
  ] },
  { title: "Mali müşavir", fields: [
    { key: "acc_name", label: "Büro / mali müşavir adı", max: 150 }, { key: "acc_phone", label: "Müşavir telefonu", max: 40, keyboard: "phone-pad" },
    { key: "acc_email", label: "Müşavir e-postası", max: 120, keyboard: "email-address" },
  ] },
];

const ACC: Record<string, string> = { acc_name: "name", acc_phone: "phone", acc_email: "email" };
export const FIELD_KEYS = SECTIONS.flatMap((s) => s.fields.map((f) => f.key));
const LABEL: Record<string, string> = Object.fromEntries(SECTIONS.flatMap((s) => s.fields.map((f) => [f.key, f.label])));
export const SOURCE_LABEL: Record<string, string> = { obihub: "ObiHub", parasut: "Paraşüt", account: "Hesap bilgisi" };

export type Draft = Record<string, string>;
const clean = (v: unknown) => String(v ?? "").trim();

export const toDraft = (profile: any): Draft =>
  Object.fromEntries(FIELD_KEYS.map((k) => [k, clean(ACC[k] ? profile?.accountant_office?.[ACC[k]] : profile?.[k])]));

export function buildPatch(base: Draft, draft: Draft): Record<string, unknown> {
  const changed = FIELD_KEYS.filter((k) => clean(draft[k]) !== clean(base[k]));
  const patch: Record<string, unknown> = {};
  changed.filter((k) => !ACC[k]).forEach((k) => { patch[k] = clean(draft[k]) || null; });
  if (changed.some((k) => ACC[k])) patch.accountant_office = Object.fromEntries(Object.entries(ACC).map(([k, sub]) => [sub, clean(draft[k])]));
  return patch;
}

const TEXT: Record<string, string> = {
  TAX_NUMBER_INVALID: "10 haneli vergi numarası ya da 11 haneli T.C. kimlik numarası girin.",
  TAX_OFFICE_REQUIRED: "Şirketlerde vergi dairesi zorunludur. Vergi dairesi adını girin.",
  MERSIS_INVALID: "Mersis numarası 16 haneli olmalıdır.",
  EMAIL_INVALID: "Geçerli bir e-posta adresi girin.",
  FIELD_TOO_LONG: "Metin çok uzun; kısaltın.",
  FIELD_INVALID: "Bu alanın değeri geçersiz.",
};
const FIELD_OF_CODE: Record<string, string> = { TAX_NUMBER_INVALID: "tax_number", TAX_OFFICE_REQUIRED: "tax_office", MERSIS_INVALID: "mersis_no", EMAIL_INVALID: "email" };

export function profileError(err: any): { field: string | null; text: string } {
  const code = String(err?.code || "");
  const raw = String(err?.data?.field || "") || FIELD_OF_CODE[code] || "";
  const field = raw.startsWith("accountant_office.") ? `acc_${raw.split(".")[1]}` : raw;
  // Vergi hatalarında sunucunun açıklaması (şahıs/şirket kuralı) olduğu gibi gösterilir; yoksa sabit metin.
  const taxCode = code === "TAX_NUMBER_INVALID" || code === "TAX_OFFICE_REQUIRED";
  const text = taxCode ? clean(err?.message) || TEXT[code] : TEXT[code] || clean(err?.message);
  return { field: FIELD_KEYS.includes(field) ? field : null, text: text || "Kaydedilemedi. Lütfen tekrar deneyin." };
}

// T-0054: vergi kimliği kuralı (sunucu documents/company_settings.check_tax_identity, web lib/taxIdentity.profileTaxProblem; aynı metinler).
// Şahıs: 11 hane TCKN, vergi dairesi isteğe bağlı (verilirse 2-100); şirket: 10 hane VKN + vergi dairesi. Tür seçilmemişse 11 hane şahıs.
const TAX_TEXT = {
  sahis_number: "Şahıs işletmesinde vergi kimlik numarası 11 haneli T.C. kimlik numaranızdır. Numarayı kontrol edip yeniden girin.",
  sirket_number: "Vergi numarası (VKN) geçersiz. Şirketler için 10 haneli vergi numaranızı kontrol edip yeniden girin.",
  sirket_office: "Şirketlerde vergi dairesi zorunludur. Vergi dairesi adını girin (2 ile 100 karakter).",
  sahis_office: "Vergi dairesi adı 2 ile 100 karakter olmalı ya da boş bırakılmalı.",
};
export type TaxProblem = { field: "tax_number" | "tax_office"; text: string } | null;

export function profileTaxProblem(draft: { legal_form?: unknown; tax_number?: unknown; tax_office?: unknown }): TaxProblem {
  const number = String(draft.tax_number ?? "").replace(/\s+/g, "");
  if (!number) return null;
  const personal = draft.legal_form ? draft.legal_form === "sahis" : number.length === 11;
  const kind = personal ? "sahis" : "sirket";
  if (!(personal ? validTckn(number) : validVkn(number))) return { field: "tax_number", text: TAX_TEXT[`${kind}_number`] };
  const office = String(draft.tax_office ?? "").trim().replace(/\s+/g, " ");
  if ((office || !personal) && (office.length < 2 || office.length > 100)) return { field: "tax_office", text: TAX_TEXT[`${kind}_office`] };
  return null;
}

// Yalnız vergi alanlarından biri değiştiyse denetlenir (kayıtlı eski geçersiz değer ilgisiz kaydı engellemez).
// save: Kaydet'i durduran sorun; live: yazarken gösterilen (numara 10 haneye ulaşmadan numara uyarısı yok).
const TAX_KEYS = ["legal_form", "tax_number", "tax_office"];
export function taxCheck(patch: Record<string, unknown>, draft: Draft): { save: TaxProblem; live: Record<string, string> } {
  const save = TAX_KEYS.some((k) => k in patch) ? profileTaxProblem(draft) : null;
  const early = save?.field === "tax_number" && String(draft.tax_number ?? "").replace(/\s+/g, "").length < 10;
  return { save, live: save && !early ? { [save.field]: save.text } : {} };
}

function validTckn(v: string): boolean {
  if (!/^\d{11}$/.test(v)) return false;
  const d = v.split("").map(Number);
  return d[0] !== 0 && d[9] === (((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10 + 10) % 10 && d[10] === d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
}

function validVkn(v: string): boolean {
  if (!/^\d{10}$/.test(v)) return false;
  const d = v.split("").map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const t = (d[i] + (9 - i)) % 10;
    let x = (t * 2 ** (9 - i)) % 9;
    if (t !== 0 && x === 0) x = 9;
    sum += x;
  }
  return (10 - (sum % 10)) % 10 === d[9];
}

// Paraşüt/Hesap değeri olan alan boşaltılırsa sunucu o değere döner; sessizce geri dolmasın.
export const returnedLabels = (patch: Record<string, unknown>, saved: any): string[] =>
  Object.keys(patch).filter((k) => patch[k] === null && clean(saved?.[k])).map((k) => LABEL[k]);

// Logo: sunucu kuralı PNG/JPEG, en çok 256 KB, her kenar en çok 2000 px (documents/company_settings.py).
export const LOGO_PATH = "/company-profile/logo";
export const LOGO_MAX_BYTES = 256 * 1024;

export function logoUpload(asset: { base64?: string | null; width?: number; height?: number }): { dataUrl: string } | { error: string } {
  const b64 = String(asset?.base64 || "");
  const type = b64.startsWith("/9j/") ? "jpeg" : b64.startsWith("iVBORw0KGgo") ? "png" : "";
  if (!type) return { error: "Logo PNG ya da JPEG biçiminde olmalıdır." };
  if ((b64.length * 3) / 4 - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0) > LOGO_MAX_BYTES) return { error: "Logo en çok 256 KB olabilir. Görseli küçültüp tekrar seçin." };
  if (Math.max(Number(asset.width) || 0, Number(asset.height) || 0) > 2000) return { error: "Logo en çok 2000 × 2000 piksel olabilir." };
  return { dataUrl: `data:image/${type};base64,${b64}` };
}
