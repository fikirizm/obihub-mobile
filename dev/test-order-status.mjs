// Birim testi: src/order-status.ts — sipariş durum standardı (PM 30 Kas; web orderModel isPaymentAwaiting, orderGroupOf,
// getOrderStatusMeta, isNewPaidOrder; sunucu order_status.is_payment_awaiting). Çalıştırma: node dev/test-order-status.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/order-status.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("ödeme bekliyor: pazaryeri dışı new/pending her zaman; pazaryerinde yalnız ham durum", () => {
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "website" }), true);
  assert.equal(m.isPaymentAwaiting({ status: "new", channel: "woocommerce" }), true);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "trendyol", trendyol_status: "Created" }), false);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "trendyol", trendyol_status: "Awaiting" }), true);
  for (const s of ["waiting", "Pending", "PaymentAwaiting", "payment-awaiting", "payment_awaiting"]) assert.equal(m.isPaymentAwaiting({ status: "new", channel: "hepsiburada", hepsiburada_status: s }), true, s);
  assert.equal(m.isPaymentAwaiting({ status: "new", channel: "hepsiburada", hepsiburada_status: "Open" }), false);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "pazarama", pazarama_status: "WaitingForPayment" }), true);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "amazon", amazon_status: "PendingAvailability" }), true);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "amazon", amazon_status: "Unshipped" }), false);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "n11" }), false);
  assert.equal(m.isPaymentAwaiting({ status: "processing", channel: "website" }), false);
  assert.equal(m.isPaymentAwaiting({ status: "pending", channel: "trendyol", trendyol_status: "UnDelivered" }), false);
});

t("çip: Ödeme bekleniyor / Hazırlanıyor / Gönderime hazır / Teslim edilemedi", () => {
  const v = (o) => { const x = m.orderStatusView(o); return [x.label, x.kind, x.group]; };
  assert.deepEqual(v({ status: "pending", channel: "website" }), ["Ödeme bekleniyor", "warning", "pending"]);
  assert.deepEqual(v({ status: "new", channel: "website" }), ["Ödeme bekleniyor", "warning", "pending"]);
  assert.deepEqual(v({ status: "pending", channel: "trendyol", trendyol_status: "Created" }), ["Hazırlanıyor", "info", "ready_to_ship"]);
  assert.deepEqual(v({ status: "processing", channel: "website" }), ["Hazırlanıyor", "info", "ready_to_ship"]);
  assert.deepEqual(v({ status: "ready_to_ship", channel: "trendyol" }), ["Gönderime hazır", "info", "ready_to_ship"]);
  assert.deepEqual(v({ status: "shipped", channel: "trendyol" }), ["Kargoda", "info", "shipped"]);
  assert.deepEqual(v({ status: "shipped", channel: "trendyol", trendyol_status: "UnDelivered" }), ["Teslim edilemedi", "warning", "shipped"]);
  assert.deepEqual(v({ status: "processing", channel: "hepsiburada", hepsiburada_status: "undelivered" }), ["Teslim edilemedi", "warning", "shipped"]);
  assert.deepEqual(v({ status: "delivered", channel: "trendyol", trendyol_status: "UnDelivered" }), ["Tamamlandı", "success", "delivered"]);
  assert.deepEqual(v({ status: "completed" }), ["Tamamlandı", "success", "delivered"]);
  assert.deepEqual(v({ status: "cancelled" }), ["İptal", "error", "cancelled"]);
  assert.deepEqual(v({ status: "refunded" }), ["İade", "neutral", "returned"]);
  assert.deepEqual(v({ status: "deleted" }), ["Silinmiş", "neutral", "deleted"]);
  assert.deepEqual(v({ status: "on-hold", channel: "website" }), ["Ödeme bekleniyor", "warning", "pending"]);
  assert.deepEqual(v({ status: "merged" }), ["merged", "neutral", null]);
});

t("teslim edilemedi: kapalı (kargo dışı) siparişte uyarı yok; ham alan adları", () => {
  assert.equal(m.isUndelivered({ status: "shipped", trendyol_status: "UnDelivered" }), true);
  assert.equal(m.isUndelivered({ status: "pending", hepsiburada_status: "undelivered" }), true);
  assert.equal(m.isUndelivered({ status: "shipped", idefix_status: "shipment_undeliver" }), true);
  assert.equal(m.isUndelivered({ status: "cancelled", trendyol_status: "UnDelivered" }), false);
  assert.equal(m.isUndelivered({ status: "shipped", trendyol_status: "Shipped" }), false);
  assert.ok(m.UNDELIVERED_NOTE.includes("teslim edemedi"));
});

t("bildirim: ödeme bekleyen sessiz; ödenmiş açık sipariş bir kez; hata/kapalı yok", () => {
  assert.equal(m.isNotifiableNewOrder({ status: "pending", channel: "website" }), false);
  assert.equal(m.isNotifiableNewOrder({ status: "processing", channel: "website" }), true);
  assert.equal(m.isNotifiableNewOrder({ status: "pending", channel: "trendyol", trendyol_status: "Created" }), true);
  assert.equal(m.isNotifiableNewOrder({ status: "new", channel: "hepsiburada", hepsiburada_status: "Open" }), true);
  assert.equal(m.isNotifiableNewOrder({ status: "pending", channel: "trendyol", trendyol_status: "Awaiting" }), false);
  assert.equal(m.isNotifiableNewOrder({ status: "shipped", channel: "trendyol" }), false);
  assert.equal(m.isNotifiableNewOrder({ status: "processing", channel: "trendyol", trendyol_status: "Unsupplied" }), false);
  assert.equal(m.isNotifiableNewOrder({ status: "pending", channel: "trendyol", trendyol_status: "UnDelivered" }), false);
});

t("pano kartı: open_unshipped_orders gelince Kargolanacak, yoksa Bekleyen = ödeme bekleyen", () => {
  assert.deepEqual(m.todoCard({ pending_orders: 4 }), { key: "pending", label: "Bekleyen", hint: "Ödemesi bekleniyor", value: 4, params: { filter: "pending", open: "", stale: "" } });
  assert.deepEqual(m.todoCard({ pending_orders: 4, open_unshipped_orders: 17 }), { key: "open", label: "Kargolanacak", hint: "Kargoya verilmedi", value: 17, params: { filter: "all", open: "1", stale: "" } });
  assert.equal(m.todoCard({ pending_orders: 4, open_unshipped_orders: null }).key, "pending");
  assert.equal(m.todoCard({ open_unshipped_orders: "3" }).value, 3);
  assert.equal(m.todoCard(null).value, 0);
});

t("açık ve kargolanmamış küme: liste ve 3 gün süzgeci aynı iç durumlar", () => {
  assert.deepEqual(m.OPEN_UNSHIPPED_STATUSES, ["new", "pending", "processing", "ready_to_ship"]);
  assert.equal(m.openListTitle(true, false), "Açık siparişler");
  assert.equal(m.openListTitle(false, true), "3 gündür kargolanmadı");
  assert.equal(m.openListTitle(false, false), "");
});

// PM 30 Kas (canlı 897707fb5): Amazon teslim görünümü — iç durum shipped kalır, görünüm Tamamlandı.
t("Amazon teslim: AFN, son teslim tarihi geçmiş ya da tarih yoksa sevkten 14 gün", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const a = (o) => m.isAmazonDelivered({ status: "shipped", channel: "amazon", ...o }, now);
  assert.equal(a({ amazon_fulfillment_channel: "AFN" }), true);
  assert.equal(a({ amazon_latest_delivery_date: "2026-11-29T00:00:00Z" }), true);
  assert.equal(a({ amazon_latest_delivery_date: "2026-12-03T00:00:00Z", amazon_latest_ship_date: "2026-10-01T00:00:00Z" }), false);
  assert.equal(a({ amazon_latest_ship_date: "2026-11-10T00:00:00Z" }), true);
  assert.equal(a({ amazon_latest_ship_date: "2026-11-20T00:00:00Z" }), false);
  assert.equal(a({ order_date: "2026-11-01T00:00:00Z" }), true);
  assert.equal(a({}), false);
  assert.equal(m.isAmazonDelivered({ status: "processing", channel: "amazon", amazon_fulfillment_channel: "AFN" }, now), false);
  assert.equal(m.isAmazonDelivered({ status: "shipped", channel: "trendyol", amazon_fulfillment_channel: "AFN" }, now), false);
  const v = m.orderStatusView({ status: "shipped", channel: "amazon", amazon_fulfillment_channel: "AFN" });
  assert.deepEqual([v.label, v.kind, v.group], ["Tamamlandı", "success", "delivered"]);
  assert.equal(m.orderStatusView({ status: "shipped", channel: "amazon", amazon_latest_delivery_date: "2099-01-01T00:00:00Z" }).label, "Kargoda");
});
t("T-0214 havale bekleyen web siparişi: 'Havale bekleniyor' (web getOrderStatusMeta); diğer ödeme bekleyenler değişmez", () => {
  const v = (o) => { const x = m.orderStatusView(o); return [x.label, x.kind, x.group]; };
  assert.deepEqual(v({ channel: "website", status: "pending", payment_status: "awaiting_transfer" }), ["Havale bekleniyor", "warning", "pending"]);
  assert.deepEqual(v({ channel: "website", status: "pending" }), ["Ödeme bekleniyor", "warning", "pending"]);
  assert.deepEqual(v({ channel: "website", status: "processing", payment_status: "awaiting_transfer" }), ["Hazırlanıyor", "info", "ready_to_ship"]);
  assert.deepEqual(v({ channel: "website", status: "cancelled", payment_status: "awaiting_transfer" }), ["İptal", "error", "cancelled"]);
});
console.log(`\n${n} test geçti`);
