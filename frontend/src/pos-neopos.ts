// PayTR NeoPOS (temassız tahsilat) — saf kurallar (birim testli: dev/test-pos-neopos.mjs). Sözleşme: docs/paytr-neopos-plan.md.
// Parayı PayTR'nin uygulaması alır; satışı yalnız sunucu, ödemeyi doğruladıktan sonra yazar. Anahtarlar cihazda tutulmaz.

// Ödeme uygulaması işlem bitince bu adresle ObiHub'ı açar (app.json intentFilters ile aynı olmalı).
export const NEOPOS_RETURN_URL = "https://api.obihub.app/neopos/donus";
export const NEOPOS_PENDING_KEY = "obihub_neopos_pending";
// Koşul cümlesi PayTR'nin NeoPOS sayfasından (kullanıcı kararı 8 Ara: bizde de yazılsın).
export const NEOPOS_NOTE = "PayTR'ye göre NeoPOS, POS ihtiyacı olan ve yazarkasa mükellefi olmayan işletmeler tarafından kullanılabilir.";
export const NEOPOS_APPS_TEXT = "Telefonda PayTR ve NeoPOS uygulamaları kurulu, NFC açık olmalı.";

export type NeoposStatus = { ready: boolean; mode?: string };
// T-0122/T-0123: bridge = anahtarla tutar NeoPOS'a aktarılır (mevcut akış); manual = anahtar yok, tutar PayTR Mağaza
// uygulamasında girilir, kasiyer dönüşte "Ödeme alındı" der; off = kapalı. Eski sunucu (mode yok): ready → bridge.
export type NeoposMode = "bridge" | "manual" | "off";
// draftId: T-0130 taslağa bağlı ödeme (hata/iptalde taslak "Ödeme bekleyen satışlar"da kalır).
export type NeoposPending = { id: string; total: number; draftId?: string };
export type NeoposState = "pending" | "paid" | "failed" | "cancelled";

export function neoposVisible(os: string, status: NeoposStatus | null | undefined): boolean {
  return neoposMode(os, status) === "bridge";
}

export function neoposMode(os: string, status: NeoposStatus | null | undefined): NeoposMode {
  if (os !== "android" || !status) return "off";
  if (status.mode === undefined || status.mode === null) return status.ready ? "bridge" : "off";
  return status.mode === "bridge" || status.mode === "manual" ? status.mode : "off";
}

export const NEOPOS_MANUAL_PROVIDER = "neopos_manual";
// Kart bacağının hesabını sunucu seçer (NeoPOS ayarındaki tahsilat hesabı); istemci hesap göndermez.
export function manualSaleBody<T extends Record<string, any>>(body: T): Omit<T, "card_account_id"> & { payment_provider: string } {
  const { card_account_id: _drop, ...rest } = body;
  return { ...rest, payment_provider: NEOPOS_MANUAL_PROVIDER };
}

// PayTR Mağaza (NeoPOS) Android paket adı — cihazda doğrulanacak (T-0123).
export const PAYTR_STORE_PACKAGE = "com.magaza.paytr";
export const NEOPOS_MANUAL_HINT = "NeoPOS'ta bu tutarı girin";
// market://launch kuruluysa uygulamayı, değilse Play sayfasını açar; Play Store yoksa web sayfası.
export async function openNeoposApp(open: (url: string) => Promise<unknown>): Promise<void> {
  const urls = [`market://launch?id=${PAYTR_STORE_PACKAGE}`, `https://play.google.com/store/apps/details?id=${PAYTR_STORE_PACKAGE}`];
  for (const u of urls) {
    try {
      await open(u);
      return;
    } catch {
      // sıradaki
    }
  }
  throw new Error("PayTR Mağaza uygulaması açılamadı. Google Play'den kurun.");
}

export function safePaymentUrl(url: string): boolean {
  return /^https:\/\/www\.paytr\.com\//.test(String(url || ""));
}

// "Ödendi" yalnız sunucu satışı da döndürdüyse.
export function paymentState(d: any): NeoposState {
  if (d?.status === "paid") return d?.sale?.id ? "paid" : "pending";
  return d?.status === "failed" || d?.status === "cancelled" ? d.status : "pending";
}

// Test ödemesi onaylanınca sunucu durumu bilerek "cancelled" yapar (satış yazılmaz); bu başarıdır, hata değil.
export const NEOPOS_TEST_OK = "Test ödemesi başarılı – satış kaydedilmedi.";
export const paymentTestOk = (d: any): boolean => d?.test_ok === true && d?.status === "cancelled" && !d?.sale;

export function parsePending(raw: string | null | undefined): NeoposPending | null {
  try {
    const d = JSON.parse(String(raw || ""));
    return d?.id ? { id: String(d.id), total: Number(d.total) || 0, ...(d.draftId ? { draftId: String(d.draftId) } : {}) } : null;
  } catch {
    return null;
  }
}

export const NEOPOS_FIELDS = [
  { key: "merchant_id", label: "Mağaza no", secret: false },
  { key: "merchant_key", label: "Mağaza parolası (merchant key)", secret: true },
  { key: "merchant_salt", label: "Mağaza gizli anahtarı (merchant salt)", secret: true },
  { key: "public_key", label: "SDK Public Key", secret: true },
  { key: "private_key", label: "SDK Private Key", secret: true },
] as const;

export function settingsBody(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of NEOPOS_FIELDS) {
    const v = String(values[f.key] || "").trim();
    if (v) out[f.key] = v;
  }
  return out;
}

export const NEOPOS_OWNER_ONLY = "Yalnız firma sahibi değiştirebilir.";

export type NeoposAccount = { id: string; name: string; suggested: boolean };

// Seçenekler POS ödeme ayarlarının uygun hesapları (web ile aynı: card_candidates). PayTR hesabı önerilir ve başa gelir.
export function neoposAccounts(d: any): NeoposAccount[] {
  const list = Array.isArray(d?.card_candidates) ? d.card_candidates : [];
  const rows = list
    .filter((a: any) => a?.id)
    .map((a: any) => ({ id: String(a.id), name: String(a.name || "Hesap"), suggested: /paytr/i.test(`${a.provider || ""} ${a.name || ""}`) }));
  return [...rows.filter((a: NeoposAccount) => a.suggested), ...rows.filter((a: NeoposAccount) => !a.suggested)];
}

// Yalnız değişen alanlar gider (sunucu yalnız gönderilenleri değiştirir). Ortam ilk kayıtta açıkça gönderilir.
export function settingsPatch(
  saved: { configured: boolean; testMode: boolean; accountId: string },
  form: { values: Record<string, string>; testMode: boolean; accountId: string }
): Record<string, string | boolean | null> {
  const body: Record<string, string | boolean | null> = settingsBody(form.values);
  if (form.testMode !== saved.testMode || !saved.configured) body.test_mode = form.testMode;
  if (form.accountId !== saved.accountId) body.collection_account_id = form.accountId || null;
  return body;
}

export function neoposStatusText(s: { ready: boolean; configured: boolean; missing: string[]; verifyError?: string; mode?: string }): string {
  if (s.ready) return "Bağlantı hazır";
  if (s.mode === "manual") return "Hazır: tutar NeoPOS'ta girilir, dönüşte \"Ödeme alındı\" ile kaydedilir";
  if (!s.configured) return "Henüz bağlanmadı";
  if (s.missing.includes("verification")) return `PayTR girişi doğrulanamadı${s.verifyError ? `: ${s.verifyError}` : ""}`;
  if (s.missing.includes("collection_account")) return "Tahsilat hesabı seçilmedi";
  return "Bilgiler kayıtlı, bağlantı henüz doğrulanmadı";
}
