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
  MERSIS_INVALID: "Mersis numarası 16 haneli olmalıdır.",
  EMAIL_INVALID: "Geçerli bir e-posta adresi girin.",
  FIELD_TOO_LONG: "Metin çok uzun; kısaltın.",
  FIELD_INVALID: "Bu alanın değeri geçersiz.",
};
const FIELD_OF_CODE: Record<string, string> = { TAX_NUMBER_INVALID: "tax_number", MERSIS_INVALID: "mersis_no", EMAIL_INVALID: "email" };

export function profileError(err: any): { field: string | null; text: string } {
  const code = String(err?.code || "");
  const raw = String(err?.data?.field || "") || FIELD_OF_CODE[code] || "";
  const field = raw.startsWith("accountant_office.") ? `acc_${raw.split(".")[1]}` : raw;
  return { field: FIELD_KEYS.includes(field) ? field : null, text: TEXT[code] || clean(err?.message) || "Kaydedilemedi. Lütfen tekrar deneyin." };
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
