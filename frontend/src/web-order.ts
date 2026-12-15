// ObiHub web mağaza siparişi (saf modül; birim testi dev/test-web-order.mjs). Faz A M2b/M2c.
// Sunucu: website_live_checkout.py (havale → status pending + payment_status awaiting_transfer; PayTR → paid), models.OrderDetail
// (payment_status, payment_method, shipping_fee, invoice_details, shipping_address_details). Havale onayı yalnız firma sahibinde:
// POST /settings/website/transfers/{sipariş id}/confirm (403; 409 ORDER_CANCELLED / TRANSFER_NOT_PENDING; tekrarında aynı sonuç).
// Web: components/orders/TransferApproval.jsx, orderModel.isTransferAwaiting, WebsitePaymentsPanel.jsx. Kim onaylayabilir: auth/permissions canConfirmTransfer.

type O = { channel?: string; integration_id?: string; provider?: string; integration_provider?: string; status?: string; payment_status?: string | null } | null | undefined;

export const WEB_LABEL = "Web Mağaza";

export function isWebOrder(o: O) {
  if (!o) return false;
  if (String(o.channel || "").toLowerCase() === "website") return true;
  if (String(o.integration_id || "").startsWith("website:")) return true;
  return [o.provider, o.integration_provider].some((v) => String(v || "").toLowerCase() === "website");
}

// İptalde payment_status "awaiting_transfer" kalır; kapanmış sipariş havale beklemez (T-0213).
const CLOSED = new Set(["cancelled", "canceled", "deleted", "iptal", "returned", "refunded", "merged"]);
export const awaitingTransfer = (o: O) => isWebOrder(o) && o?.payment_status === "awaiting_transfer" && !CLOSED.has(String(o?.status || "").trim().toLowerCase());

const METHOD: Record<string, string> = { bank_transfer: "Havale / EFT", paytr: "Kredi / banka kartı (PayTR)" };
export const paymentMethodText = (m: unknown) => METHOD[String(m || "")] || (m ? String(m) : "");

export const TRANSFER_LABEL = "Havale bekleniyor";
const PSTATUS: Record<string, string> = { awaiting_transfer: TRANSFER_LABEL, paid: "Ödendi", refunded: "İade edildi", failed: "Ödeme başarısız" };
export const paymentStatusText = (s: unknown) => PSTATUS[String(s || "")] || "";

export function invoiceRows(d: any): [string, string][] {
  if (!d || typeof d !== "object") return [];
  const company = d.kind === "company";
  const rows: [string, string][] = [["Fatura türü", company ? "Kurumsal" : "Bireysel"]];
  const add = (label: string, v: unknown) => {
    const s = String(v ?? "").trim();
    if (s) rows.push([label, s]);
  };
  if (company) {
    add("Şirket adı", d.company_name);
    add("Vergi dairesi", d.tax_office);
    add("Vergi numarası", d.tax_number);
  } else {
    add("Ad soyad", d.name);
    add("T.C. kimlik numarası", d.identity_number);
  }
  return rows;
}

export function shippingText(a: any) {
  if (!a || typeof a !== "object") return "";
  return [a.neighborhood, a.address_detail, a.district, a.city, a.postcode].map((x) => String(x ?? "").trim()).filter(Boolean).join(", ");
}

export const confirmPath = (orderId: string) => `/settings/website/transfers/${encodeURIComponent(orderId)}/confirm`;

export const TRANSFER_NOTE =
  "Banka hesabında bu tutarın geldiğini doğruladım. Onay, seçili banka hesabına tahsilat kaydı oluşturur. Hesap Paraşüt’ten aynalanıyorsa tahsilatı Paraşüt’e girin; ObiHub ayrıca kayıt yazmaz, siparişi ödendi yapar.";
export const transferDoneText = (no: string) => `Havale doğrulandı. #${no} hazırlanıyor.`;
const OWNER_ONLY = "Havaleyi yalnız firma sahibi doğrulayabilir.";

// Son ödeme zamanı (GET /orders/{id} transfer_expires_at, ISO) İstanbul saatiyle: "17 Aralık 2026 23:30".
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
export function transferDeadline(iso: unknown): string {
  const t = iso ? Date.parse(String(iso)) : NaN;
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600000); // Türkiye yıl boyu UTC+3
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

// Bandın metni ve düğmesi: süresi geçen havale onaylanamaz (sunucu 409 verir, sipariş kendiliğinden iptal edilir).
export function transferBand(expiresAt: unknown, allowed: boolean, now = Date.now()): { text: string; canConfirm: boolean } {
  const t = expiresAt ? Date.parse(String(expiresAt)) : NaN;
  if (Number.isFinite(t) && t <= now) return { text: "Havale süresi doldu; sipariş otomatik iptal edilecek.", canConfirm: false };
  if (!allowed) return { text: OWNER_ONLY, canConfirm: false };
  const until = transferDeadline(expiresAt);
  return { text: until ? `Son ödeme: ${until}` : "Tutar banka hesabınıza geçince doğrulayın.", canConfirm: true };
}

const ERR: Record<string, string> = {
  ORDER_CANCELLED: "İptal edilen sipariş için tahsilat onaylanamaz.",
  TRANSFER_NOT_PENDING: "Bekleyen havale bulunamadı veya süresi doldu.",
};
export function transferErrorText(e: { status?: number; code?: string; message?: string } | null | undefined) {
  if (Number(e?.status) === 403) return OWNER_ONLY;
  const m = typeof e?.message === "string" ? e.message.trim() : "";
  if (m && !/^Sunucu hatası/.test(m) && m !== e?.code) return m;
  return (e?.code && ERR[e.code]) || "Tahsilat doğrulanamadı. Yeniden deneyin.";
}

export const shipWarning = (o: O) =>
  awaitingTransfer(o) ? "Bu siparişin havalesi henüz onaylanmadı. Para gelmeden kargolamayın ya da fatura kesmeyin." : null;
