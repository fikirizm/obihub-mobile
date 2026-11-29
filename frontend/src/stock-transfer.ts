// Depolar arası stok transferi (saf modül; birim testi dev/test-stock-transfer.mjs).
// Sunucu: routers/stock_transfers.py — GET /stock/transfers (status, warehouse_id, q, cursor, limit → {items, next_cursor}),
// GET /stock/transfers/{id}, POST /stock/transfers {name, date, from_warehouse_id, to_warehouse_id, note?, lines:[{product_id, quantity}]}
// + Idempotency-Key (201 {transfer, warnings} | 200 aynı anahtar), POST /{id}/cancel {reason}, POST /{id}/parasut-sync, GET /{id}/pdf.
// Yetki: okuma inventory.view, yazma inventory.manage. Web: pages/stock/Transfer*.jsx. Eksi stok engel değil uyarıdır.

type Kind = "success" | "warning" | "error" | "info" | "neutral";
const enc = encodeURIComponent;
export const LIMIT = 50;

export function listPath(f: { status?: string; warehouseId?: string; q?: string; cursor?: string | null; limit?: number }) {
  const p = new URLSearchParams();
  const pairs: [string, unknown][] = [["status", f.status], ["warehouse_id", f.warehouseId], ["q", f.q], ["cursor", f.cursor], ["limit", f.limit ?? LIMIT]];
  for (const [k, v] of pairs) if (v !== undefined && v !== null && String(v).trim() !== "") p.set(k, String(v).trim());
  return `/stock/transfers?${p.toString()}`;
}
export const detailPath = (id: string) => `/stock/transfers/${enc(id)}`;
export const cancelPath = (id: string) => `${detailPath(id)}/cancel`;
export const retryPath = (id: string) => `${detailPath(id)}/parasut-sync`;
export const pdfPath = (id: string) => `${detailPath(id)}/pdf`;

const STATUS: Record<string, [string, Kind]> = {
  applying: ["Uygulanıyor", "info"],
  applied: ["Uygulandı", "success"],
  cancelling: ["İptal ediliyor", "warning"],
  cancelled: ["İptal edildi", "neutral"],
  failed: ["Tamamlanamadı", "error"],
};
export const statusView = (s: unknown) => {
  const v = STATUS[String(s || "")];
  return v ? { label: v[0], kind: v[1] } : { label: String(s || ""), kind: "neutral" as Kind };
};
export const STATUS_FILTERS = [
  { id: "", label: "Tümü" },
  { id: "applied", label: "Uygulandı" },
  { id: "cancelled", label: "İptal edildi" },
  { id: "applying", label: "Uygulanıyor" },
  { id: "failed", label: "Tamamlanamadı" },
];

const PARASUT: Record<string, [string, Kind]> = {
  pending: ["Paraşüt'e gönderiliyor", "info"],
  sent: ["Paraşüt'e iletildi", "success"],
  failed: ["Paraşüt'e iletilemedi", "error"],
};
export function parasutView(t: any): { label: string; kind: Kind; retryable: boolean; text: string; rejected: string[] } | null {
  const s = t?.parasut_sync;
  if (!s || typeof s !== "object" || !PARASUT[s.status]) return null;
  const rejected = (Array.isArray(s.rejected) ? s.rejected : []).map(
    (r: any) => `${r?.product_name || "Ürün"} · ${r?.warehouse_name || "Paraşüt deposu"}${r?.phase === "reverse" ? " (iptal)" : ""}${r?.reason ? `: ${r.reason}` : ""}`
  );
  let text = "";
  if (s.status === "failed")
    text = rejected.length
      ? "Paraşüt bazı adımları kabul etmedi. Paraşüt'te düzeltip yeniden gönderin; iletilmiş adımlar tekrar yazılmaz."
      : String(s.error?.detail || "Paraşüt'e ulaşılamadı.");
  return { label: PARASUT[s.status][0], kind: PARASUT[s.status][1], retryable: s.retryable === true, text, rejected };
}

export const canCancel = (t: any) => t?.status === "applied" || t?.status === "failed";
export const isPending = (t: any) => t?.status === "applying" || t?.status === "cancelling";
export const lineState = (l: any) => (l?.reversed ? "Geri alındı" : l?.applied ? "Uygulandı" : "Bekliyor");
export const lineNegative = (l: any) => (Array.isArray(l?.warnings) ? l.warnings : []).some((w: any) => w?.code === "NEGATIVE_STOCK");

// ---- Form ----
export type TransferForm = { name: string; date: string; from: string; to: string; note: string };
export type TransferLine = { product_id: string; name: string; sku?: string; available?: number | null; qty: string };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_INT = /^[1-9]\d{0,9}$/;

export function validate(f: TransferForm, lines: TransferLine[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.from) e.from = "Çıkış deposunu seçin.";
  if (!f.to) e.to = "Giriş deposunu seçin.";
  else if (f.from && f.from === f.to) e.to = "Çıkış ve giriş deposu aynı olamaz.";
  if (!f.name.trim()) e.name = "Transfer adı zorunlu.";
  if (!DATE.test(f.date.trim())) e.date = "Tarihi YYYY-AA-GG biçiminde girin.";
  if (!lines.length) e.lines = "En az bir ürün ekleyin.";
  else if (lines.some((l) => !POSITIVE_INT.test(String(l.qty).trim()))) e.lines = "Miktar 1 ya da daha büyük tam sayı olmalı.";
  return e;
}

export function transferBody(f: TransferForm, lines: TransferLine[]) {
  return {
    name: f.name.trim(),
    date: f.date.trim(),
    from_warehouse_id: f.from,
    to_warehouse_id: f.to,
    ...(f.note.trim() ? { note: f.note.trim() } : {}),
    lines: lines.map((l) => ({ product_id: l.product_id, quantity: Number(String(l.qty).trim()) })),
  };
}

export function addLine(lines: TransferLine[], item: any): TransferLine[] {
  if (!item?.id || lines.some((l) => l.product_id === item.id)) return lines;
  return [...lines, { product_id: String(item.id), name: String(item.name || ""), sku: item.sku || "", available: item.available ?? null, qty: "1" }];
}
export const searchable = (items: any[]) => (Array.isArray(items) ? items : []).filter((i) => i && i.tracks_stock !== false && !i.archived);
export function searchPath(q: string, warehouseId: string) {
  const p = new URLSearchParams({ q, kind: "goods" });
  if (warehouseId) p.set("warehouse_id", warehouseId);
  p.set("limit", "10");
  return `/catalog/items?${p.toString()}`;
}
export const overAvailable = (l: { qty: string; available?: number | null }) =>
  l.available !== null && l.available !== undefined && POSITIVE_INT.test(String(l.qty).trim()) && Number(l.qty) > Number(l.available);

export function warningsText(warnings: any, transfer: any) {
  const neg = (Array.isArray(warnings) ? warnings : []).filter((w) => w?.code === "NEGATIVE_STOCK");
  if (!neg.length) return "";
  const names = new Map<string, string>((Array.isArray(transfer?.lines) ? transfer.lines : []).map((l: any) => [String(l.product_id), String(l.product_name || "")]));
  const list = [...new Set(neg.map((w: any) => names.get(String(w.product_id)) || "").filter(Boolean))];
  return list.length ? `Çıkış deposunda stok eksiye düştü: ${list.join(", ")}.` : "Çıkış deposunda stok eksiye düştü.";
}

const TEXT: Record<string, string> = {
  TRANSFER_NOT_CANCELLABLE: "Bu transfer artık iptal edilemez.",
  TRANSFER_PARASUT_NOT_APPLICABLE: "Bu transfer Paraşüt'e gönderilmez.",
  IDEMPOTENCY_KEY_REUSED: "Bu işlem daha önce farklı bilgilerle gönderilmiş. Formu kapatıp yeniden açın.",
  SAME_WAREHOUSE: "Çıkış ve giriş deposu aynı olamaz.",
  WAREHOUSE_ARCHIVED: "Arşivdeki depoya ya da depodan transfer yapılamaz.",
  ITEM_NOT_TRACKED: "Stok takibi kapalı ürünler transfer edilemez.",
};
export function errorText(e: { code?: string; message?: string; status?: number } | null | undefined) {
  const m = typeof e?.message === "string" ? e.message.trim() : "";
  if (m && !/^Sunucu hatası/.test(m) && m !== e?.code) return m;
  if (e?.code && TEXT[e.code]) return TEXT[e.code];
  if (Number(e?.status) === 403) return "Bu işlem için yetkiniz yok.";
  return "İşlem yapılamadı.";
}
