// Sipariş durum standardı (PM 30 Kas 2026, kullanıcı isteği; saf modül, birim testi dev/test-order-status.mjs).
// Web: frontend/src/components/orders/orderModel.js isPaymentAwaiting / orderGroupOf / getOrderStatusMeta / isNewPaidOrder;
// sunucu: order_status.is_payment_awaiting. İç durum (orders.status) değerleri DEĞİŞMEDİ; ayrım sorgu anında yapılır:
// - Bekleyen = YALNIZ ödemesi beklenen (pazaryeri dışı new/pending, ya da pazaryerinin ham durumu ödeme bekliyor).
// - Ödenmiş pazaryeri new/pending + processing + ready_to_ship = "Gönderime hazır" sekmesi.
// - Ham durumu "teslim edilemedi" olan açık/kargodaki sipariş = Kargoda + turuncu uyarı.

type O = Record<string, any>;
export type StatusKind = "success" | "info" | "warning" | "error" | "neutral";
export type Group = "pending" | "ready_to_ship" | "shipped" | "delivered" | "cancelled" | "returned" | "deleted";

const GROUPS: Record<Group, string[]> = {
  pending: ["new", "pending"],
  ready_to_ship: ["processing", "ready_to_ship"],
  shipped: ["shipped"],
  delivered: ["delivered", "completed"],
  cancelled: ["cancelled"],
  returned: ["returned", "refunded"],
  deleted: ["deleted"],
};
const KNOWN = Object.values(GROUPS).flat();
const st = (o: O) => String(o?.status || "").trim().toLowerCase();
const groupOfStatus = (s: string): Group | null => (Object.keys(GROUPS) as Group[]).find((g) => GROUPS[g].includes(s)) || null;

const MARKETPLACES = ["trendyol", "hepsiburada", "n11", "idefix", "pazarama", "amazon"];
const PAYMENT_AWAITING_RAW: Record<string, RegExp> = {
  trendyol_status: /^awaiting$/i,
  hepsiburada_status: /^(waiting|pending|paymentawaiting|payment[-_]awaiting)$/i,
  pazarama_status: /^(waitingforpayment|paymentpending)$/i,
  amazon_status: /^(pending|pendingavailability)$/i,
};
// Kanalın ham "teslim edilemedi" durumu (TY UnDelivered, HB undelivered, İdefix shipment_undeliver).
const UNDELIVERED_RAW: Record<string, string[]> = {
  trendyol_status: ["undelivered"],
  hepsiburada_status: ["undelivered"],
  idefix_status: ["shipment_undeliver", "undelivered"],
};
const CLOSED = ["shipped", "delivered", "completed", "cancelled", "returned", "refunded", "deleted", "merged"];

const hasUndeliveredRaw = (o: O) => Object.entries(UNDELIVERED_RAW).some(([k, vals]) => vals.includes(String(o?.[k] || "").trim().toLowerCase()));
const isOpenNew = (o: O) => GROUPS.pending.includes(st(o)) || (!KNOWN.includes(st(o)) && st(o) !== "merged");
const channelOf = (o: O) => String(o?.channel || o?.integration_provider || o?.provider || "").trim().toLowerCase();

export function isUndelivered(o: O): boolean {
  const s = st(o);
  if (s !== "shipped" && CLOSED.includes(s)) return false;
  return hasUndeliveredRaw(o);
}
export function isPaymentAwaiting(o: O): boolean {
  if (!isOpenNew(o) || hasUndeliveredRaw(o)) return false;
  if (!MARKETPLACES.includes(channelOf(o))) return true;
  return Object.entries(PAYMENT_AWAITING_RAW).some(([k, rx]) => rx.test(String(o?.[k] || "").trim()));
}
// Amazon teslim görünümü (canlı 897707fb5; web isAmazonDelivered): Amazon "Gönderildi"den sonra durum vermez. İç durum shipped kalır;
// FBA (AFN) ya da son teslim tarihi geçmişse, tarih yoksa sevkten (son sevk tarihi, yoksa sipariş tarihi) 14 gün sonra "Tamamlandı".
export const AMAZON_MFN_GRACE_DAYS = 14;
const toTime = (v: unknown) => { const t = v ? Date.parse(String(v)) : NaN; return Number.isFinite(t) ? t : null; };
export function isAmazonDelivered(o: O, now = Date.now()): boolean {
  if (st(o) !== "shipped" || channelOf(o) !== "amazon") return false;
  if (String(o?.amazon_fulfillment_channel || "").trim().toLowerCase() === "afn") return true;
  const ldd = toTime(o?.amazon_latest_delivery_date);
  if (ldd !== null) return ldd <= now;
  const ref = toTime(o?.amazon_latest_ship_date || o?.order_date);
  return ref !== null && ref <= now - AMAZON_MFN_GRACE_DAYS * 86400000;
}

export function orderGroupOf(o: O): Group | null {
  if (isAmazonDelivered(o)) return "delivered";
  if (isUndelivered(o)) return "shipped";
  if (isOpenNew(o)) return isPaymentAwaiting(o) ? "pending" : "ready_to_ship";
  return groupOfStatus(st(o));
}

const META: Record<string, [string, StatusKind]> = {
  processing: ["Hazırlanıyor", "info"],
  ready_to_ship: ["Gönderime hazır", "info"],
  shipped: ["Kargoda", "info"],
  delivered: ["Tamamlandı", "success"],
  completed: ["Tamamlandı", "success"],
  cancelled: ["İptal", "error"],
  returned: ["İade", "neutral"],
  refunded: ["İade", "neutral"],
  deleted: ["Silinmiş", "neutral"],
};
export function orderStatusView(o: O): { label: string; kind: StatusKind; group: Group | null; undelivered: boolean } {
  const group = orderGroupOf(o);
  if (isAmazonDelivered(o)) return { label: "Tamamlandı", kind: "success", group, undelivered: false };
  if (isUndelivered(o)) return { label: "Teslim edilemedi", kind: "warning", group, undelivered: true };
  // Web mağaza havalesi (T-0213): parası beklenen siparişin adı "Havale bekleniyor".
  const waiting = channelOf(o) === "website" && o?.payment_status === "awaiting_transfer" ? "Havale bekleniyor" : "Ödeme bekleniyor";
  if (isOpenNew(o)) return isPaymentAwaiting(o) ? { label: waiting, kind: "warning", group, undelivered: false } : { label: "Hazırlanıyor", kind: "info", group, undelivered: false };
  const meta = META[st(o)];
  return meta ? { label: meta[0], kind: meta[1], group, undelivered: false } : { label: String(o?.status || "-"), kind: "neutral", group, undelivered: false };
}
export const UNDELIVERED_NOTE = "Kargo bu siparişi teslim edemedi (bilgi pazaryerinden geldi). Kargo firması ya da pazaryeriyle görüşün.";

// Yerel sipariş bildirimi (sesli): ödemesi beklenen sipariş sessizdir ve "görüldü" sayılmaz; ödenince ilk kez bildirilir.
// Aynı sipariş kimliği bir kez bildirildiği için pending → processing geçişinde ikinci ses çalmaz (web isNewPaidOrder).
const TY_PROBLEM = ["undelivered", "unsupplied", "returned"];
export function isNotifiableNewOrder(o: O): boolean {
  if (hasUndeliveredRaw(o) || TY_PROBLEM.includes(String(o?.trendyol_status || "").trim().toLowerCase())) return false;
  if (!(isOpenNew(o) || st(o) === "processing")) return false;
  return !isPaymentAwaiting(o);
}

// Açık ve kargolanmamış küme (Kargolanacak kartı, "3 gündür kargolanmadı" listesi): sunucuya iç durumlarla sorulur.
export const OPEN_UNSHIPPED_STATUSES = ["new", "pending", "processing", "ready_to_ship"];
export const openListTitle = (open: boolean, stale: boolean) => (stale ? "3 gündür kargolanmadı" : open ? "Açık siparişler" : "");

const count = (v: unknown) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
// Pano kartı: sunucu `open_unshipped_orders` verirse "Kargolanacak" (dokununca tüm açık siparişler); vermezse
// `pending_orders` artık yalnız ödeme bekleyenleri sayar ("Bekleyen").
export function todoCard(stats: O | null | undefined) {
  const open = count(stats?.open_unshipped_orders);
  if (open !== null) return { key: "open", label: "Kargolanacak", hint: "Kargoya verilmedi", value: open, params: { filter: "all", open: "1", stale: "" } };
  return { key: "pending", label: "Bekleyen", hint: "Ödemesi bekleniyor", value: count(stats?.pending_orders) ?? 0, params: { filter: "pending", open: "", stale: "" } };
}
