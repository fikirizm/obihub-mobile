// T-0083: dövizli borç/alacağa TL hesaptan ödeme-tahsilat (saf modül; birim testi dev/test-fx-pay.mjs).
// Web: lib/fxPay.js + components/money/FxTlFields.jsx. BigInt; float yok. Birincil alan TL; döviz karşılığı ödeme gününün TCMB alış
// kuruyla (düzenlenebilir). TL ya da döviz alanından hangisi son yazıldıysa o korunur, diğeri kurdan hesaplanır.
const MICRO = BigInt(1000000);
const HUNDRED = BigInt(100);
const TWO = BigInt(2);
const ZERO = BigInt(0);

// "3.600,50" | "100" | "36.5" -> kuruş; pozitif ve en çok 2 ondalık değilse null.
function trCents(text: unknown): bigint | null {
  const t = String(text ?? "").trim().replace(/\s/g, "");
  const plain = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(plain);
  if (!m) return null;
  const v = BigInt(m[1]) * HUNDRED + BigInt((m[2] || "").padEnd(2, "0"));
  return v > ZERO ? v : null;
}
const dot = (c: bigint) => `${c / HUNDRED}.${String(c % HUNDRED).padStart(2, "0")}`;
const trText = (c: bigint) => `${String(c / HUNDRED).replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${String(c % HUNDRED).padStart(2, "0")}`;
function rateMicro(text: unknown): bigint | null {
  const m = /^(\d+)(?:[.,](\d{1,6}))?$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const v = BigInt(m[1]) * MICRO + BigInt((m[2] || "").padEnd(6, "0"));
  return v > ZERO ? v : null;
}

/** Türkçe tutar girişi -> "1234.50" ya da null. */
export const amountDot = (text: unknown) => {
  const c = trCents(text);
  return c === null ? null : dot(c);
};
export const rateOk = (rate: unknown) => rateMicro(rate) !== null;
/** "34.3796" -> "34,3796", "36.5000" -> "36,5". */
export const rateToTr = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? String(Number(n.toFixed(6))).replace(".", ",") : "";
};
export function tlFromForeign(foreignDot: string, rate: string) {
  const a = trCents(foreignDot);
  const r = rateMicro(rate);
  return a === null || r === null ? "" : trText((a * r + MICRO / TWO) / MICRO);
}
export function foreignFromTl(tlDot: string, rate: string) {
  const t = trCents(tlDot);
  const r = rateMicro(rate);
  return t === null || r === null ? "" : trText((t * MICRO * TWO + r) / (r * TWO));
}
export function rateFarFrom(rate: string, suggested: string) {
  const r = rateMicro(rate);
  const s = rateMicro(suggested);
  if (r === null || s === null) return false;
  return (r > s ? r - s : s - r) * HUNDRED > s * BigInt(5);
}

export type FxState = { tl: string; foreign: string; rate: string; last: "tl" | "foreign" | null; touched: boolean };
export const fxInit = (foreign = ""): FxState => ({ tl: "", foreign, rate: "", last: null, touched: false });

function recompute(s: FxState): FxState {
  if (s.last === "tl") {
    const d = amountDot(s.tl);
    const f = d ? foreignFromTl(d, s.rate) : "";
    return f ? { ...s, foreign: f } : s;
  }
  const d = amountDot(s.foreign);
  const t = d ? tlFromForeign(d, s.rate) : "";
  return t ? { ...s, tl: t } : s;
}
export function fxTl(s: FxState, tl: string): FxState {
  const d = amountDot(tl);
  const f = d ? foreignFromTl(d, s.rate) : "";
  return { ...s, tl, last: "tl", ...(f ? { foreign: f } : {}) };
}
export function fxForeign(s: FxState, foreign: string): FxState {
  const d = amountDot(foreign);
  const t = d ? tlFromForeign(d, s.rate) : "";
  return { ...s, foreign, last: "foreign", ...(t ? { tl: t } : {}) };
}
/** `suggested`: TCMB / fatura kuru önerisi; kullanıcı kur yazdıysa öneri uygulanmaz. */
export function fxRate(s: FxState, rate: string, suggested = false): FxState {
  if (suggested && (s.touched || !rate)) return s;
  const next = { ...s, rate, touched: s.touched || !suggested };
  return rateOk(rate) && !/[.,]$/.test(rate) ? recompute(next) : next;
}

export type RateInfo = { rate?: string; rate_date?: string; missing?: boolean } | null;
const trDay = (iso: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};
export function rateHint(info: RateInfo, suggested: string) {
  if (info?.rate) return `TCMB alış kuru (${trDay(info.rate_date)}). Bankanızın kuru farklıysa değiştirin.`;
  if (info?.missing) return suggested ? "Güncel TCMB kuru alınamadı; fatura kuru önerildi. Bankanızın kurunu girin." : "Güncel kur alınamadı; kuru bankanızın dekontundan girin.";
  return "Kur yükleniyor…";
}
export const RATE_FAR_TEXT = "Girdiğiniz kur önerilen kurdan (%5'ten fazla) farklı; kur farkı büyük çıkacak. Kuru kontrol edin.";

const norm = (c: unknown) => {
  const v = String(c || "").trim().toUpperCase() || "TRY";
  return v === "TRL" ? "TRY" : v;
};
/** Dövizli cari/faturada: önce o dövizin hesapları, ardından TL hesaplar. */
export function fxAccounts<A>(currency: string, own: A[], tryAccounts: A[]): A[] {
  return norm(currency) === "TRY" ? own : [...own, ...tryAccounts];
}
/** Seçilen hesap TL, borç/alacak döviz: TL + kur alanları açılır, `cash_amount` gönderilir. */
export function isFxAccount(currency: string, account: { currency?: string } | null | undefined) {
  return norm(currency) !== "TRY" && Boolean(account) && norm(account?.currency) === "TRY";
}
