// Birim testi: src/bulk-import.ts (T-0086). Web: components/incoming/bulkImportModel.js + BulkImportDialog.jsx.
// Çalıştırma: node dev/test-bulk-import.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/bulk-import.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }
const suppliers = [{ supplier_tax_no: "1", decision: { mode: "expense" } }, { supplier_tax_no: "2", decision: { mode: "stock", warehouse_id: "w1" } }];

await t("yalnız dokunulan tedarikçinin kararı gider", () => {
  assert.deepEqual(m.requestDecisions(suppliers, {}), {});
  assert.deepEqual(m.requestDecisions(suppliers, { 1: { mode: "stock", warehouse_id: "w2" } }), { 1: { mode: "stock", warehouse_id: "w2" } });
  assert.deepEqual(m.requestDecisions(suppliers, { 2: { mode: "expense" } }), { 2: { mode: "expense" } });
});
await t("stok alışında depo zorunlu", () => {
  assert.equal(m.missingWarehouse(suppliers, {}).length, 0);
  assert.equal(m.missingWarehouse(suppliers, { 1: { mode: "stock" } }).length, 1);
});
await t("onay 20'şer sürer, bitince durur", async () => {
  const views = [{ processed: 20, remaining: 5, state: "running" }, { processed: 25, remaining: 0, state: "done" }];
  const seen = [];
  const r = await m.runApply(async () => views.shift(), (v) => seen.push(v.processed));
  assert.deepEqual([r.stuck, r.view.processed, seen], [false, 25, [20, 25]]);
});
await t("ilerleme yoksa istek yağdırmaz", async () => {
  let calls = 0;
  const r = await m.runApply(async () => (calls++, { processed: 3, remaining: 4, state: "running" }), () => {});
  assert.deepEqual([r.stuck, calls], [true, 2]);
});
await t("sonuç özeti, geri alma ve ham kod gösterilmemesi", () => {
  const job = { state: "done", total: 4, processed: 4, counts: { imported: 2, needs_review: 1, failed: 1 }, items: [] };
  assert.equal(m.jobLine(job), "2 fatura içeri alındı · 1 inceleme gerekli · 1 alınamadı");
  assert.equal(m.canUndo(job), true);
  assert.equal(m.canUndo({ ...job, undone_at: "x" }), false);
  assert.equal(m.itemText({ status: "needs_review" }), "İnceleme gerekli: faturayı açıp tek tek içeri alın");
  assert.equal(m.itemText({ status: "imported", undo_status: "undo_blocked" }), "Geri alınamadı (ödeme ya da eşleştirme var)");
  assert.equal(m.itemText({ status: "x_y" }), "Bilinmiyor");
});
console.log(`${n} test geçti`);
