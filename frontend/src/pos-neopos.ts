// PayTR NeoPOS (temassız tahsilat) — saf kurallar (birim testli: dev/test-pos-neopos.mjs). Sözleşme: docs/paytr-neopos-plan.md.
// Parayı PayTR'nin uygulaması alır; satışı yalnız sunucu, ödemeyi doğruladıktan sonra yazar. Anahtarlar cihazda tutulmaz.

// Ödeme uygulaması işlem bitince bu adresle ObiHub'ı açar (app.json intentFilters ile aynı olmalı).
export const NEOPOS_RETURN_URL = "https://api.obihub.app/neopos/donus";
export const NEOPOS_PENDING_KEY = "obihub_neopos_pending";
// Koşul cümlesi PayTR'nin NeoPOS sayfasından (kullanıcı kararı 8 Ara: bizde de yazılsın).
export const NEOPOS_NOTE = "PayTR'ye göre NeoPOS, POS ihtiyacı olan ve yazarkasa mükellefi olmayan işletmeler tarafından kullanılabilir.";
export const NEOPOS_APPS_TEXT = "Telefonda PayTR ve NeoPOS uygulamaları kurulu, NFC açık olmalı.";

export type NeoposStatus = { ready: boolean };
export type NeoposPending = { id: string; total: number };
export type NeoposState = "pending" | "paid" | "failed" | "cancelled";

export function neoposVisible(os: string, status: NeoposStatus | null | undefined): boolean {
  return os === "android" && !!status?.ready;
}

export function safePaymentUrl(url: string): boolean {
  return /^https:\/\/www\.paytr\.com\//.test(String(url || ""));
}

// "Ödendi" yalnız sunucu satışı da döndürdüyse.
export function paymentState(d: any): NeoposState {
  if (d?.status === "paid") return d?.sale?.id ? "paid" : "pending";
  return d?.status === "failed" || d?.status === "cancelled" ? d.status : "pending";
}

export function parsePending(raw: string | null | undefined): NeoposPending | null {
  try {
    const d = JSON.parse(String(raw || ""));
    return d?.id ? { id: String(d.id), total: Number(d.total) || 0 } : null;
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
