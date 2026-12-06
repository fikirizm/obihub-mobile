// Birim testi: src/purchased-items.ts (T-0066 / T-0062). GET /customers/{id}/purchased-items: sayılar dize, KDV dahil satır toplamı.
// Çalıştırma: node dev/test-purchased-items.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/purchased-items.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const money = (v, c) => `${v} ${c}`;

t("yol: tarih ve sayfa; boş süzgeç eklenmez", () => {
  assert.equal(m.purchasedPath("c 1", { page: 2, perPage: 50, dateFrom: "2026-01-01" }), "/customers/c%201/purchased-items?page=2&per_page=50&date_from=2026-01-01");
  assert.equal(m.purchasedPath("c1", {}), "/customers/c1/purchased-items?page=1&per_page=50");
});
t("dönem düğmeleri başlangıç günü", () => {
  assert.equal(m.periodFrom("all", "2026-12-06"), undefined);
  assert.equal(m.periodFrom("30", "2026-12-06"), "2026-11-06");
  assert.equal(m.periodFrom("365", "2026-12-06"), "2025-12-06");
});
t("yanıt: satır, özet, kesilme", () => {
  const r = m.parsePurchased({
    total: 2, page: 1, per_page: 50, truncated: true,
    items: [{ date: "2026-12-01", source_type: "invoice", source_id: "i1", document_no: "SF-1", product_id: "p1", name: "Tişört", unit: "Adet", quantity: "3", unit_price: "100.00", line_total: "360.00", currency: "TRY" },
            { date: "2026-12-02", source_type: "pos_sale", source_id: "s1", document_no: "", product_id: null, name: "Poşet", unit: "", quantity: "1", unit_price: "1", line_total: "1.20", currency: "TRY" }],
    summary: [{ product_id: "p1", name: "Tişört", currency: "TRY", quantity: "3", total: "360.00", line_count: 1, last_date: "2026-12-01" }],
  });
  assert.equal(r.total, 2);
  assert.equal(r.truncated, true);
  assert.equal(r.items.length, 2);
  assert.equal(r.summary[0].name, "Tişört");
});
t("satır alt metni ve kaynak", () => {
  assert.equal(m.itemSubtitle({ date: "2026-12-01", document_no: "SF-1", quantity: "3", unit: "Adet", unit_price: "100.00", currency: "TRY" }, money, (d) => d), "2026-12-01 · SF-1 · 3 Adet × 100.00 TRY");
  assert.equal(m.itemSubtitle({ date: "2026-12-02", document_no: "", quantity: "1", unit: "", unit_price: "1", currency: "TRY" }, money, (d) => d), "2026-12-02 · 1 × 1 TRY");
  assert.deepEqual(m.itemTarget({ source_type: "invoice", source_id: "i1" }), { pathname: "/local-invoices/[id]", params: { id: "i1" }, label: "Faturayı aç" });
  assert.equal(m.itemTarget({ source_type: "x", source_id: "i1" }), null);
});
t("bozuk yanıt boş döner", () => {
  const r = m.parsePurchased(null);
  assert.deepEqual([r.total, r.items.length, r.summary.length, r.truncated], [0, 0, 0, false]);
});
console.log(`${n} test geçti`);
