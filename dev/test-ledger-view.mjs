// Birim testi: src/ledger-view.ts (T-0066 / T-0060). Cari ekstre: iptal ve ters kayıt varsayılan gizli, bakiye yeniden yürür; satırdan kaynağa.
// Çalıştırma: node dev/test-ledger-view.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/ledger-view.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

// en yeni önce (sunucu sırası). 1000 fatura, 300 tahsilat (iptal edildi + ters kayıt), 200 tahsilat
const rows = [
  { id: "c", credit: 200, debit: 0, balance: 800, currency: "TRY", date: "2026-12-03" },
  { id: "r", credit: 0, debit: 300, balance: 1000, currency: "TRY", kind: "reversal", reverses_entry_id: "b", date: "2026-12-02" },
  { id: "b", credit: 300, debit: 0, balance: 700, currency: "TRY", reversed: true, date: "2026-12-02" },
  { id: "a", credit: 0, debit: 1000, balance: 1000, currency: "TRY", date: "2026-12-01" },
];

t("iptal edilen ve ters kayıt satırı tanınır", () => {
  assert.equal(m.isCancelledRow(rows[1]), true);
  assert.equal(m.isCancelledRow(rows[2]), true);
  assert.equal(m.isCancelledRow(rows[0]), false);
  assert.equal(m.isCancelledRow({ cancelled: true }), true);
});

t("varsayılan: iptaller gizli, bakiye yeniden yürür (1000 → 800)", () => {
  const v = m.visibleLedger(rows, false);
  assert.deepEqual(v.map((r) => r.id), ["c", "a"]);
  assert.deepEqual(v.map((r) => r.balance), [800, 1000]);
  assert.equal(m.cancelledCount(rows), 2);
});

t("iptalleri göster: satırlar ve sunucu bakiyesi aynen", () => {
  const v = m.visibleLedger(rows, true);
  assert.deepEqual(v.map((r) => r.id), ["c", "r", "b", "a"]);
  assert.deepEqual(v.map((r) => r.balance), [800, 1000, 700, 1000]);
});

t("iptal yoksa liste aynı nesne dizisi", () => {
  const live = [rows[0], rows[3]];
  assert.equal(m.visibleLedger(live, false), live);
});

t("para birimi başına yürür", () => {
  const mixed = [
    { id: "e2", debit: 0, credit: 5, balance: 15, currency: "EUR" },
    { id: "t2", debit: 0, credit: 100, balance: 900, currency: "TRY" },
    { id: "e1", debit: 20, credit: 0, balance: 20, currency: "EUR", reversed: true },
    { id: "e1r", debit: 0, credit: 20, balance: 0, currency: "EUR", kind: "reversal", reverses_entry_id: "e1" },
    { id: "t1", debit: 1000, credit: 0, balance: 1000, currency: "TRY" },
  ];
  const v = m.visibleLedger(mixed, false);
  assert.deepEqual(v.map((r) => [r.id, r.balance]), [["e2", 15], ["t2", 900], ["t1", 1000]]);
});

t("kaynak: fatura ve kasa fişi ekrana, diğerleri yok", () => {
  assert.deepEqual(m.sourceTarget({ source_type: "invoice", source_id: "i1" }), { pathname: "/local-invoices/[id]", params: { id: "i1" }, label: "Faturayı aç" });
  assert.deepEqual(m.sourceTarget({ source_type: "pos_sale", source_id: "p1" }), { pathname: "/pos-receipts/[id]", params: { id: "p1" }, label: "Satış fişini aç" });
  for (const t of ["opening", "collection", "payment", "transfer", "import_mov", "parasut_transaction", "payable"]) assert.equal(m.sourceTarget({ source_type: t, source_id: "x" }), null);
  assert.equal(m.sourceTarget({ source_type: "invoice" }), null);
  assert.equal(m.sourceTarget({}), null);
});

console.log(`${n} test geçti`);
