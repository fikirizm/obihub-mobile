// Birim testi: src/order-steps.ts (T-0088 adım 3: adım şeridi ve "sıradaki adım" grupları). node dev/test-order-steps.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/order-steps.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const keys = (s) => s.map((x) => x.key);
const base = { group: "ready_to_ship", hasLabel: false, invoiced: false, invoiceError: false };

t("fatura zamanı kanal ayarındaki en erken durumdan", () => {
  const f = (inv, ch) => m.invoicePlan(inv, ch);
  assert.deepEqual(f({ auto_create_invoice: true, invoice_statuses: ["Delivered", "Created"] }, "trendyol"), { auto: true, when: "arrival" });
  assert.deepEqual(f({ auto_create_invoice: true, invoice_statuses: ["Shipped"] }, "hepsiburada"), { auto: true, when: "shipped" });
  assert.deepEqual(f({ auto_create_invoice: true, invoice_statuses: ["shipment_delivered"] }, "idefix"), { auto: true, when: "delivered" });
  assert.deepEqual(f({ auto_create_invoice: false, invoice_statuses: ["processing"] }, "woocommerce"), { auto: false, when: "arrival" });
  assert.deepEqual(f({ auto_create_invoice: true, invoice_status: "completed" }, "woocommerce"), { auto: true, when: "delivered" });
});
t("ayar yoksa: elle, kargodan sonra", () => {
  assert.deepEqual(m.invoicePlan(undefined, "trendyol"), { auto: false, when: "shipped" });
  assert.deepEqual(m.invoicePlan({ invoice_statuses: ["Bilinmeyen"] }, "n11"), { auto: false, when: "shipped" });
});
t("fatura adımının yeri zamana göre", () => {
  const at = (when) => keys(m.orderSteps({ ...base, plan: { auto: true, when } }));
  assert.deepEqual(at("arrival"), ["received", "invoice", "label", "cargo", "delivery"]);
  assert.deepEqual(at("shipped"), ["received", "label", "cargo", "invoice", "delivery"]);
  assert.deepEqual(at("delivered"), ["received", "label", "cargo", "delivery", "invoice"]);
});
t("tamamlanan, sıradaki, bekleyen; Otomatik / Elle notu", () => {
  const s = m.orderSteps({ ...base, hasLabel: true, plan: { auto: true, when: "shipped" } });
  assert.deepEqual(s.map((x) => x.state), ["done", "done", "current", "todo", "todo"]);
  assert.equal(s[3].note, "Otomatik");
  assert.equal(m.orderSteps({ ...base, plan: { auto: false, when: "shipped" } })[3].note, "Elle");
});
t("ayar okunamadıysa not yok, fatura grubu uydurulmaz", () => {
  assert.equal(m.orderSteps({ ...base, plan: { auto: null, when: "shipped" } })[3].note, "");
  assert.equal(m.nextStepKey({ paymentAwaiting: false, takeNeeded: false, hasLabel: false, invoiced: false, invoiceError: false, plan: { auto: null, when: "arrival" } }), "label");
});
t("kesilmiş fatura tamam; hata kırmızı; not yok", () => {
  const done = m.orderSteps({ ...base, invoiced: true, plan: { auto: true, when: "shipped" } });
  assert.equal(done[3].state, "done");
  assert.equal(done[3].note, "");
  const bad = m.orderSteps({ ...base, invoiceError: true, plan: { auto: true, when: "shipped" } });
  assert.equal(bad[3].state, "error");
});
t("kargodaki ve teslim edilen sipariş", () => {
  const s = m.orderSteps({ ...base, group: "shipped", invoiced: true, plan: { auto: true, when: "shipped" } });
  assert.deepEqual(s.map((x) => x.state), ["done", "done", "done", "done", "current"]);
  const d = m.orderSteps({ ...base, group: "delivered", invoiced: true, plan: { auto: true, when: "shipped" } });
  assert.ok(d.every((x) => x.state === "done"));
});
t("iptal, iade, silinmiş: şerit yok", () => {
  for (const group of ["cancelled", "returned", "deleted", null]) assert.deepEqual(m.orderSteps({ ...base, group, plan: { auto: false, when: "shipped" } }), []);
});
t("sıradaki adım", () => {
  const k = (o) => m.nextStepKey({ paymentAwaiting: false, takeNeeded: false, hasLabel: false, invoiceError: false, invoiced: false, plan: { auto: true, when: "shipped" }, ...o });
  assert.equal(k({ paymentAwaiting: true }), "payment");
  assert.equal(k({ takeNeeded: true }), "take");
  assert.equal(k({}), "label");
  assert.equal(k({ hasLabel: true }), "handover");
  // Fatura yalnız "sipariş gelince" kanalında ve elle ya da hatalıysa sıradaki iştir.
  assert.equal(k({ plan: { auto: false, when: "arrival" } }), "invoice");
  assert.equal(k({ invoiceError: true, plan: { auto: true, when: "arrival" } }), "invoice");
  assert.equal(k({ plan: { auto: true, when: "arrival" } }), "label");
  assert.equal(k({ invoiceError: true }), "label");
  assert.equal(k({ invoiced: true, plan: { auto: false, when: "arrival" } }), "label");
});
t("gruplar akış sırasında, boş grup yok, her kayıt bir grupta", () => {
  const items = [{ id: 1, k: "handover" }, { id: 2, k: "take" }, { id: 3, k: "handover" }, { id: 4, k: "invoice" }, { id: 5, k: "payment" }];
  const g = m.groupByStep(items, (o) => o.k);
  assert.deepEqual(g.map((x) => x.key), ["payment", "take", "invoice", "handover"]);
  assert.deepEqual(g.map((x) => x.title), ["Ödemesi beklenen", "İşleme alınacak", "Faturası kesilecek", "Kargoya verilecek"]);
  assert.deepEqual(g[3].items.map((o) => o.id), [1, 3]);
  assert.equal(g.flatMap((x) => x.items).length, 5);
});
console.log(`${n} test geçti`);
