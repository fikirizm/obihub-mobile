// Panel "Dikkat isteyenler" (saf modül; birim testi dev/test-dashboard-attention.mjs). T-0142 madde 1: ciro grafiğinin üstünde.
// Sıra: gecikmiş alacak · gecikmiş borç · kritik stok · bekleyen sipariş · diğer uyarılar. Tutarlar Finans özetinden, uyarılar
// sunucunun /dashboard/smart-alerts yanıtından (istemci yeni kural üretmez).

export type AlertLike = { type: string; severity: string; title: string; desc?: string; action_path?: string };
export type PendingOrders = { value: number; label?: string; hint?: string; params?: Record<string, string> } | null | undefined;
export type AttentionGroup = "money" | "stock" | "orders" | "reviews" | "other";
export type AttentionItem = {
  key: string;
  group: AttentionGroup;
  severity: "error" | "warning";
  title?: string;
  amount?: number;
  alert?: AlertLike;
  pending?: NonNullable<PendingOrders>;
  count?: number;
};

const STOCK_PATHS = new Set(["/stok", "/urunler?filter=low", "/urunler?filter=out"]);
const isStock = (a: AlertLike) => a.type === "low_stock" || a.type === "out_of_stock" || STOCK_PATHS.has(String(a.action_path || ""));
const isOrders = (a: AlertLike) => String(a.action_path || "") === "/siparisler";
const sev = (a: AlertLike): "error" | "warning" => (a.severity === "error" ? "error" : "warning");
const pos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

export function attentionItems(input: { overdueReceivable?: number; overduePayable?: number; alerts?: AlertLike[]; pendingOrders?: PendingOrders; pendingReviews?: number }): AttentionItem[] {
  const out: AttentionItem[] = [];
  const rec = pos(input.overdueReceivable);
  const pay = pos(input.overduePayable);
  if (rec) out.push({ key: "receivable", group: "money", severity: "error", title: "Vadesi geçen alacak", amount: rec });
  if (pay) out.push({ key: "payable", group: "money", severity: "error", title: "Vadesi geçen borç", amount: pay });
  const alerts = (Array.isArray(input.alerts) ? input.alerts : []).map((a, i) => ({ a, key: `alert-${a.type}-${i}` }));
  for (const { a, key } of alerts) if (isStock(a)) out.push({ key, group: "stock", severity: sev(a), alert: a });
  const p = input.pendingOrders;
  if (p && pos(p.value)) out.push({ key: "orders-pending", group: "orders", severity: "warning", pending: p });
  const orderAlerts = alerts.filter(({ a }) => !isStock(a) && isOrders(a));
  // Önce hata tonlu (ör. 3 gündür kargolanmadı), sonra bilgi (hacim düşüşü).
  orderAlerts.sort((x, y) => (sev(x.a) === sev(y.a) ? 0 : sev(x.a) === "error" ? -1 : 1));
  for (const { a, key } of orderAlerts) out.push({ key, group: "orders", severity: sev(a), alert: a });
  const reviews = pos(input.pendingReviews);
  if (reviews) out.push({ key: "reviews-pending", group: "reviews", severity: "warning", title: "Onay bekleyen yorum", count: reviews });
  for (const { a, key } of alerts) if (!isStock(a) && !isOrders(a)) out.push({ key, group: "other", severity: sev(a), alert: a });
  return out;
}

// Dönemde satış yoksa grafik alanı tek satıra iner. Dönem verisi alınamadıysa (ready=false) mevcut düzen korunur.
export function chartCompact(points: { total?: number; count?: number }[], ready: boolean): boolean {
  if (!ready || !points.length) return false;
  return points.every((p) => !Number(p.total || 0) && !Number(p.count || 0));
}
export const compactLine = (range: string) => `Son ${range} günde satış yok`;
