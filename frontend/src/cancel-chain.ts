// T-0136 (sözleşme T-0134, docs/pm/tasarim/T-0134-iptal-zinciri.md): iptal zinciri görünümü — fatura/fiş iptal planı, zincir gövdesi,
// hata yönlendirmesi, kasa hareketinden belgeye, iptal/silinen arşiv bilgisi. Saf işlevler (dev/test-cancel-chain.mjs).

export const CANCELLED_VIEW = "iptal_silinen";

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const METHOD: Record<string, string> = {
  cash: "Nakit", nakit: "Nakit", bank: "Havale / EFT", havale: "Havale / EFT", eft: "Havale / EFT", card: "Kredi kartı",
  credit_card: "Kredi kartı", kredi_karti: "Kredi kartı", cek: "Çek", cheque: "Çek", diger: "Diğer", other: "Diğer",
};
const STEP: Record<string, string> = {
  edoc_cancel: "e-Belge sağlayıcıda iptal edilir (geri alınamaz)",
  void_payments: "Bağlı tahsilat iptal edilir; kasa/banka hareketi geri alınır",
  release_allocations: "Cari tahsilatından gelen eşleşme kaldırılır; tutar carinin alacağında kalır",
  cancel_invoice: "Fatura iptal edilir; cari ve stok geri alınır",
};
const ACTION: Record<string, string> = { void: "İptal edilecek", release: "Eşleşme kalkacak", blocked: "İptal edilemez" };
// Satır engeli (sözleşme 17:40 `block`): kullanıcının önce yapacağı iş.
const BLOCK: Record<string, string> = {
  HAS_MIRROR_PAYMENTS: "Paraşüt'te silinmeli",
  COLLECTION_IS_CHEQUE: "Çek · önce çeki çözün",
  COLLECTION_IS_OFFSET: "Mahsup · önce mahsubu geri alın",
  COLLECTION_VOID_IN_PROGRESS: "İptali sürüyor",
  OPERATION_PENDING: "İşlem sürüyor",
  COLLECTION_AMOUNT_INCONSISTENT: "Tutar tutarsız",
};
const KIND_BLOCK: Record<string, string> = { parasut_mirror: "HAS_MIRROR_PAYMENTS", cheque: "COLLECTION_IS_CHEQUE", offset: "COLLECTION_IS_OFFSET" };
type Tone = "error" | "info" | "warning" | "success";
function payLabel(x: any): { label: string; tone: Tone } {
  if (x?.state === "done") return { label: "İptal edildi", tone: "success" };
  if (x?.action === "blocked" || x?.block) {
    const code = String(x?.block || KIND_BLOCK[String(x?.kind)] || "");
    return { label: BLOCK[code] || ACTION.blocked, tone: "warning" };
  }
  if (x?.state === "in_progress") return { label: "İptal ediliyor", tone: "info" };
  return { label: ACTION[String(x?.action)] || "", tone: x?.action === "release" ? "info" : "error" };
}

export type PlanPayment = { id: string; actionLabel: string; tone: Tone; action: string; text: string; amount: number; currency: string; where: string; date?: string };
export type InvoicePlanView = {
  number: string;
  steps: string[];
  payments: PlanPayment[];
  accounts: { name: string; amount: number; currency: string }[];
  prepaidNote: string | null;
  blocked: string | null;
  confirmText: string | null;
};

export function invoicePlanView(p: any): InvoicePlanView {
  const payments: PlanPayment[] = (Array.isArray(p?.linked_payments) ? p.linked_payments : []).map((x: any) => ({
    id: String(x?.id || ""),
    action: String(x?.action || ""),
    actionLabel: payLabel(x).label,
    tone: payLabel(x).tone,
    text: String(x?.action_text || ""),
    amount: num(x?.cash_amount ?? x?.amount),
    currency: String(x?.cash_currency || x?.currency || "TRY"),
    where: [METHOD[String(x?.method || "").toLowerCase()] || x?.method, x?.account_name].filter(Boolean).join(" · "),
    date: x?.date || undefined,
  }));
  return {
    number: String(p?.invoice?.invoice_number || "Fatura"),
    steps: (Array.isArray(p?.steps) ? p.steps : []).map((s: string) => STEP[s]).filter(Boolean),
    payments,
    accounts: (Array.isArray(p?.accounts) ? p.accounts : []).map((a: any) => ({ name: String(a?.name || "Hesap"), amount: num(a?.amount), currency: String(a?.currency || "TRY") })),
    prepaidNote: p?.pos_prepaid ? String(p.pos_prepaid.note || "Satış fişinin tahsilatı fişte kalır.") : null,
    blocked: p?.blocked ? String(p.blocked.detail || "Bu fatura şu an iptal edilemez.") : null,
    confirmText: p?.confirm_text ? String(p.confirm_text) : null,
  };
}

const cleanReason = (r: string) => String(r || "").split(/\s+/).filter(Boolean).join(" ");

// T-0134 inceleme sonrası: onay gereken planda istek plan_hash taşır (sunucu plan değiştiyse reddeder). Eski sunucuda alan yoktur.
const hashOf = (plan: any) => (plan?.plan_hash ? { plan_hash: String(plan.plan_hash) } : {});

// Onaylanan plan plan_hash ile sabitlenir: pencere açıkken plan değişirse 409 PLAN_CHANGED (hiçbir şey yazılmaz). Yarım kalan zincir
// aynı plan_hash ile yeniden gönderilince tamamlanır.
export function chainBody(plan: any, reason: string, remoteMissingAck = false) {
  return { reason: cleanReason(reason), confirm: true, ...hashOf(plan), ...(remoteMissingAck ? { remote_missing_ack: true } : {}) };
}

export type ChainErrorKind = { kind: "plan_changed"; plan: any } | { kind: "remote_missing" } | { kind: "suggest_return" } | { kind: "error" };
export function chainErrorKind(err: any): ChainErrorKind {
  const code = String(err?.code || "");
  const data = err?.data || {};
  // PLAN_CHANGED / PLAN_HASH_REQUIRED / CONFIRM_REQUIRED / plan engeli (409 blocked.code): gövdedeki güncel planla pencere yenilenir.
  if (data.plan && typeof data.plan === "object") return { kind: "plan_changed", plan: data.plan };
  if (code === "EDOC_REMOTE_MISSING" && data.remote_missing_ack_allowed === true) return { kind: "remote_missing" };
  if (code === "EDOC_CANCEL_NOT_SUPPORTED" || code === "EDOC_CANCEL_WINDOW_CLOSED") return { kind: "suggest_return" };
  return { kind: "error" };
}

// Yalnız Paraşüt faturayı bulamadığında (remote_missing_ack_allowed) sorulur.
export const REMOTE_MISSING_TEXT =
  "Paraşüt bu faturayı bulamadı. Fatura Paraşüt'te silinmişse onaylayın; e-belge yalnız ObiHub'da iptal edildi olarak işaretlenir.";

export function chainDoneText(r: any): string {
  if (r?.already_cancelled) return "Bu fatura zaten iptal edilmişti.";
  const parts: string[] = [];
  if (r?.edoc_cancelled) parts.push("e-Belge iptal edildi");
  const v = Array.isArray(r?.voided) ? r.voided.length : 0;
  const rel = Array.isArray(r?.released) ? r.released.length : 0;
  if (v) parts.push(`${v} tahsilat iptal edildi`);
  if (rel) parts.push(`${rel} eşleşme kaldırıldı`);
  return parts.length ? `Fatura iptal edildi. ${parts.join(", ")}.` : "Fatura iptal edildi.";
}

// ── POS fişi ──────────────────────────────────────────────────────────────────
export type SalePlanView = {
  number: string;
  invoice: { number: string; steps: string[]; payments: PlanPayment[] } | null;
  payments: { label: string; amount: number; currency: string; where: string; text: string }[];
  stock: string[];
  blocked: string | null;
  confirmText: string | null;
};
const qty = (n: unknown) => String(num(n)).replace(".", ",");

export function salePlanView(p: any): SalePlanView {
  const ip = p?.invoice_plan;
  let invoice: SalePlanView["invoice"] = null;
  if (ip?.draft) invoice = { number: String(ip?.invoice?.invoice_number || "Taslak fatura"), steps: ["Taslak fatura silinir"], payments: [] };
  else if (ip) {
    const v = invoicePlanView(ip);
    invoice = { number: v.number, steps: v.steps, payments: v.payments };
  }
  return {
    number: String(p?.sale?.sale_number || "Satış fişi"),
    invoice,
    payments: (Array.isArray(p?.sale_payments) ? p.sale_payments : []).map((x: any) => ({
      label: x?.kind === "open_account" ? "Açık hesap borcu" : "Fiş tahsilatı",
      amount: num(x?.amount),
      currency: String(x?.currency || "TRY"),
      where: String(x?.account_name || ""),
      text: String(x?.action_text || ""),
    })),
    stock: (Array.isArray(p?.stock_lines) ? p.stock_lines : []).map((l: any) => `${l?.product_name || "Ürün"} × ${qty(l?.quantity)}`),
    blocked: p?.blocked ? String(p.blocked.detail || "Bu satış şu an iptal edilemez.") : null,
    confirmText: p?.confirm_text ? String(p.confirm_text) : null,
  };
}

export function saleCancelBody(reason: string, remoteMissingAck = false, plan?: any) {
  const r = cleanReason(reason);
  return { confirm: true, ...hashOf(plan), ...(r ? { reason: r } : {}), ...(remoteMissingAck ? { remote_missing_ack: true } : {}) };
}

export function saleCancelDoneText(r: any): string {
  if (!r?.deleted) return "İptal kaydedildi; kasa veya cari işlemi tamamlanıyor. Aynı fişten yeniden deneyebilirsiniz.";
  const inv = r?.invoice;
  if (inv && (inv.status === "iptal" || inv.status === "deleted"))
    return inv.edoc_cancelled
      ? "Satış iptal edildi. Bağlı fatura ve e-belgesi iptal edildi; kasa ve stok geri alındı."
      : "Satış iptal edildi. Bağlı fatura iptal edildi; kasa ve stok geri alındı.";
  return "Satış iptal edildi; kasa ve stok geri alındı.";
}

export const cancelInProgress = (s: any) => Boolean(s?.cancel_requested_at);

// ── Kasa/banka hareketinden belgeye ───────────────────────────────────────────
export function documentRoute(doc: any): { pathname: string; params: Record<string, string> } | null {
  if (!doc?.id) return null;
  if (doc.type === "invoice") return { pathname: "/local-invoices/[id]", params: { id: String(doc.id) } };
  if (doc.type === "pos_sale") return { pathname: "/pos-receipts/[id]", params: { id: String(doc.id) } };
  if (doc.type === "customer_payment") {
    // Cari tahsilatı: belge carinin ekranıdır (web_path /panel/musteriler/{customer_id}).
    const m = /\/musteriler\/([^/?#]+)/.exec(String(doc.web_path || ""));
    return m ? { pathname: "/customers/[id]", params: { id: decodeURIComponent(m[1]) } } : null;
  }
  return null;
}
export function documentLabel(doc: any): string {
  const base = doc?.type === "invoice" ? "Fatura" : doc?.type === "pos_sale" ? "Satış fişi" : doc?.type === "customer_payment" ? "Cari tahsilatı" : "Belge";
  return doc?.number ? `${base} ${doc.number}` : base;
}

// ── İptal edilenler / arşiv ───────────────────────────────────────────────────
const when = (v: unknown) => {
  const d = new Date(String(v || ""));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("tr-TR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
export function archiveText(inv: any): { label: string; kind: "error" | "neutral"; text: string } | null {
  const a = inv?.archive_info;
  if (!a) return null;
  const deleted = a.kind === "deleted";
  const by = a.by?.name ? String(a.by.name) : "";
  const text = [
    [when(a.at), by].filter(Boolean).join(" · "),
    a.reason ? `Gerekçe: ${a.reason}` : "",
    a.edoc_cancelled_at ? `e-Belge de iptal edildi${a.edoc_cancel_reason ? ` (${a.edoc_cancel_reason})` : ""}.` : "",
    deleted ? "Silinmiş belge salt okunurdur." : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { label: deleted ? "Silindi" : "İptal edildi", kind: deleted ? "neutral" : "error", text };
}
