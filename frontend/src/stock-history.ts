// Stok geçmişi (saf modül; birim testi dev/test-stock-history.mjs).
// Sunucu: routers/stock_history.py — GET /stock/history?product_id=&warehouse_id=&type=(giris|cikis|transfer|sayim|<tür>)&date_from=&date_to=&q=&cursor=&limit=
// → {items, next_cursor}; satır: type_label, direction (in|out|transfer|none), delta, quantity, warehouse, counter_warehouse, warehouse_after,
// stock_after, party, document {type,id,number}, reason, actor, legacy. Yetki inventory.view. Web: pages/stock/StockHistoryPage.jsx.

type Tone = "success" | "error" | "info" | "neutral";
export const LIMIT = 50;
export const TYPE_FILTERS = [
  { id: "", label: "Tümü" },
  { id: "giris", label: "Girişler" },
  { id: "cikis", label: "Çıkışlar" },
  { id: "transfer", label: "Transferler" },
  { id: "sayim", label: "Sayımlar" },
];
export const PERIODS = [
  { id: "all", label: "Tüm zamanlar" },
  { id: "7", label: "Son 7 gün" },
  { id: "30", label: "Son 30 gün" },
  { id: "month", label: "Bu ay" },
  { id: "custom", label: "Tarih aralığı" },
];

export type HistoryFilters = { productId?: string; warehouseId?: string; partyId?: string; type?: string; dateFrom?: string; dateTo?: string; q?: string; cursor?: string | null };
export function historyPath(f: HistoryFilters) {
  const p = new URLSearchParams();
  const pairs: [string, unknown][] = [
    ["product_id", f.productId], ["warehouse_id", f.warehouseId], ["type", f.type], ["date_from", f.dateFrom], ["date_to", f.dateTo],
    ["party_id", f.partyId],
    ["q", f.q], ["cursor", f.cursor], ["limit", LIMIT],
  ];
  for (const [k, v] of pairs) if (v !== undefined && v !== null && String(v).trim() !== "") p.set(k, String(v).trim());
  return `/stock/history?${p.toString()}`;
}

export const trToday = (d: Date = new Date()) => new Date(d.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
const shift = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export function periodRange(id: string, today: string = trToday()): { from: string; to: string } {
  if (id === "7") return { from: shift(today, -6), to: today };
  if (id === "30") return { from: shift(today, -29), to: today };
  if (id === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  return { from: "", to: "" };
}

const validDay = (v: string) => {
  const s = String(v || "").trim();
  const t = Date.parse(`${s}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : "";
};
// Seçili döneme göre sorgu tarihleri; "custom" elle girilen günleri kullanır (geçersiz/yarım olan gönderilmez).
export function filterRange(id: string, from: string, to: string, today: string = trToday()) {
  return id === "custom" ? { from: validDay(from), to: validDay(to) } : periodRange(id, today);
}

// Web listPartyOptions ile aynı kural (GET /accounting/read-model/parties).
export function partyOptions(res: any): { id: string; label: string }[] {
  const items = (Array.isArray(res?.items) ? res.items : []).filter((p: any) => p?.id && p.name && (p.source === undefined || p.source === "obihub"));
  return [{ id: "", label: "Tüm cariler" }, ...items.map((p: any) => ({ id: String(p.id).replace(/^obihub:/, ""), label: String(p.name) }))];
}

const qty = (n: unknown) => (n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("tr-TR"));
const signed = (n: unknown) => (Number(n) > 0 ? `+${qty(n)}` : qty(n));
function stamp(v: unknown) {
  const t = Date.parse(String(v || ""));
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
// Web displayText.friendlyMovementReason ile aynı temizlik (geliştirici etiketleri kullanıcıya gösterilmez).
export function friendlyReason(reason: unknown) {
  const raw = String(reason ?? "").trim();
  if (!raw) return "";
  if (/açılış çapası/i.test(raw)) return "Açılış stoğu";
  const cleaned = raw
    .replace(/\((?:[^)]*kullanıcı onayı[^)]*)\)/gi, "")
    .replace(/\bAşama\s*\d+\s*(?:\/\s*)?(?:[A-Z]\d+[a-z]?\s*)?/gi, "")
    .replace(/^\s*(?:[A-Z]\d+[a-z]?\b[\s:–-]*)+/i, "")
    .replace(/^[\s:–-]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!cleaned) return "Stok hareketi";
  return cleaned.charAt(0).toLocaleUpperCase("tr-TR") + cleaned.slice(1);
}

const TONE: Record<string, Tone> = { in: "success", out: "error", transfer: "info" };
export function rowView(r: any) {
  const transfer = r?.direction === "transfer";
  const where = r?.legacy || !r?.warehouse ? "Eski kayıt" : `${r.warehouse.name || "Depo"}${r.counter_warehouse ? ` → ${r.counter_warehouse.name || "Depo"}` : ""}`;
  const meta = [
    r?.product?.sku || "",
    where,
    r?.warehouse_after !== null && r?.warehouse_after !== undefined ? `Depoda kalan ${qty(r.warehouse_after)}` : "",
    r?.stock_after !== null && r?.stock_after !== undefined ? `Toplam ${qty(r.stock_after)}` : "",
  ].filter(Boolean);
  return {
    title: String(r?.product?.name || "Ürün"),
    label: String(r?.type_label || r?.type || ""),
    tone: TONE[r?.direction] || ("neutral" as Tone),
    qty: transfer ? qty(r?.quantity) : signed(r?.delta ?? r?.quantity),
    when: stamp(r?.created_at),
    meta: meta.join(" · "),
    note: [r?.party?.name || "", friendlyReason(r?.reason), r?.actor?.name || ""].filter(Boolean).join(" · "),
  };
}

const DOC_ROUTES: Record<string, string> = {
  stock_transfer: "/stock-transfers/[id]",
  order: "/orders/[id]",
  sales_invoice: "/local-invoices/[id]",
  dispatch_note: "/dispatch/[id]",
};
export function docLink(doc: any): { label: string; pathname: string | null; id: string } | null {
  if (!doc || typeof doc !== "object" || !doc.type) return null;
  const id = String(doc.id || "");
  return { label: String(doc.number || "Belge"), pathname: id && DOC_ROUTES[doc.type] ? DOC_ROUTES[doc.type] : null, id };
}

export function errorText(e: { code?: string; message?: string; status?: number } | null | undefined) {
  if (Number(e?.status) === 403) return "Stok geçmişini görme yetkiniz yok.";
  const m = typeof e?.message === "string" ? e.message.trim() : "";
  if (m && !/^Sunucu hatası/.test(m) && m !== e?.code) return m;
  return "Stok geçmişi okunamadı.";
}
