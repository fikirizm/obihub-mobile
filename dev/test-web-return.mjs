// Birim + bağ testi (T-0226): web mağazası iade kartı (web: components/orders/OrderReturns.jsx; API sözleşme §5).
// Çalıştırma: node dev/test-web-return.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (f) => readFileSync(join(here, "../frontend", f), "utf8");
const js = ts.transpileModule(read("src/web-return.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yalnız web mağazası iadesi kart açar", () => {
  assert.equal(m.hasWebReturn({ return_request: { provider: "website", state: "requested" } }), true);
  assert.equal(m.hasWebReturn({ return_request: { provider: "trendyol", state: "requested" } }), false);
  assert.equal(m.hasWebReturn(null), false);
});
t("uçlar sözleşme §5 ile aynı", () => {
  assert.equal(m.returnsPath("o/1"), "/website-returns?order_id=o%2F1");
  assert.equal(m.returnPath("r1", "approve"), "/website-returns/r1/approve");
  assert.equal(m.returnPath("r1", "pickup-dates"), "/website-returns/r1/pickup-dates");
  assert.equal(m.photoPath("r1", 0), "/website-returns/r1/photos/0");
});
t("onay gövdesi: HepsiJet günü, kendim ayarlayacağım, yeni gün", () => {
  assert.deepEqual(m.pickupBody("2026-12-18", false), { method: "hepsijet", pickup_date: "2026-12-18" });
  assert.deepEqual(m.pickupBody(m.MANUAL, false), { method: "manual" });
  assert.deepEqual(m.pickupBody("2026-12-18", true), { pickup_date: "2026-12-18" });
  assert.equal(m.defaultChoice(["2026-12-18"], false), "2026-12-18");
  assert.equal(m.defaultChoice([], false), m.MANUAL);
  assert.equal(m.defaultChoice([], true), "");
});
t("gün ve zaman metni", () => {
  assert.equal(m.formatDay("2026-12-18"), "18 Aralık Cuma");
  assert.equal(m.formatDay(""), "");
});
t("yetkisizde düğme yok; durum etiketi", () => {
  const row = { actions: { approve: true, reject: true }, status: "requested", status_text: "x", refund: { state: "none" } };
  assert.deepEqual(m.allowedActions(row, false), {});
  assert.equal(m.allowedActions(row, true).approve, true);
  assert.deepEqual(m.statusBadge(row), { label: "Kararınız bekleniyor", kind: "warning" });
  assert.deepEqual(m.statusBadge({ status: "approved", status_text: "Kurye bekleniyor" }), { label: "Kurye bekleniyor", kind: "info" });
  assert.equal(m.statusBadge({ status: "received", status_text: "Teslim alındı", refund: { state: "done" } }).kind, "success");
});
t("kart satırları: web ile aynı alanlar", () => {
  const rows = m.returnRows({
    reason_label: "Vazgeçtim (cayma hakkı)", created_at: "2026-12-16T09:00:00+00:00", pickup: { date: "2026-12-18" },
    shipment: { provider: "hepsijet", barcode: "FIK1", status_text: "Yolda", events: [{ at: "2026-12-18T10:00:00+00:00", location: "Kadıköy" }] },
    reject_reason: null, refund: { state: "waiting" }, refund_due_at: "2027-01-01T10:00:00+00:00",
  });
  assert.deepEqual(rows.map((r) => r[0]), ["Talep tarihi", "Neden", "Kurye günü", "İade gönderisi (HepsiJet)", "Son hareket", "Para iadesi son günü"]);
  assert.equal(rows[4][1], "Yolda · Kadıköy · 18 Aralık 2026 13:00");
});
t("ekran bağları: sipariş ayrıntısında kart, listede iade talepleri", () => {
  const detail = read("app/orders/[id].tsx"), card = read("src/components/orders/OrderReturns.tsx");
  assert.match(detail, /<OrderReturns[\s\S]*?canManage=\{canWriteOrder\}/);
  assert.match(detail, /hasWebReturn\(order/);
  assert.equal((detail.match(/variant=\{primaryVariant\}/g) || []).length, 3, "iade kararı beklerken ikinci dolu düğme yok (fatura, gönderi, yazdır)");
  assert.match(card, /RETURN_CONTACT_MISSING/);
  assert.match(card, /\/hepsijet\/return-contact/);
  assert.match(read("app/(tabs)/orders.tsx"), /visibleGroups\(/);
});
console.log(`${n} test geçti`);
