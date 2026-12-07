// Birim testi: src/finance-upcoming.ts (T-0066 / T-0061). /finance/overview upcoming[]: faturasız satırda document_id yok, source_type var.
// Çalıştırma: node dev/test-finance-upcoming.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/finance-upcoming.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("faturasız satır kaynağını gösterir", () => {
  assert.equal(m.upcomingSubtitle({ kind: "receivable", source_type: "opening", date: null }, "", false), "Alacak · Açılış bakiyesi · Vadesiz");
  assert.equal(m.upcomingSubtitle({ kind: "payable", source_type: "import_mov" }, "12.12.2026", false), "Borç · Geçmiş hareket · 12.12.2026");
  assert.equal(m.upcomingSubtitle({ kind: "receivable", source_type: "pos_sale" }, "1 Ara", true), "Alacak · Kasa satışı (açık hesap) · 1 Ara · vadesi geçti");
  assert.equal(m.upcomingSubtitle({ kind: "receivable", source_type: "party_transfer" }, "", false), "Alacak · Cari virmanı · Vadesiz");
  assert.equal(m.upcomingSubtitle({ kind: "receivable", source_type: "party_balance" }, "", false), "Alacak · Cari bakiyesi · Vadesiz");
});
t("faturalı satır ve bilinmeyen tür: kaynak etiketi yok", () => {
  assert.equal(m.upcomingSubtitle({ kind: "receivable" }, "5 Ara", false), "Alacak · 5 Ara");
  assert.equal(m.upcomingSubtitle({ kind: "payable", source_type: "xyz" }, "5 Ara", false), "Borç · 5 Ara");
});
t("T-0075: faturasız kalem cari kartına yalnız customer_id ile gider", () => {
  assert.deepEqual(m.upcomingTarget({ source_type: "opening", customer_id: "c1", party_id: "p1", title: "Ali" }), { pathname: "/customers/[id]", params: { id: "c1", name: "Ali", ledger: "1", origin: "customers" } });
  assert.equal(m.upcomingTarget({ source_type: "opening", party_id: "p1" }), null);
  assert.equal(m.upcomingTarget({ customer_id: "c1" }), null);
});
console.log(`${n} test geçti`);
