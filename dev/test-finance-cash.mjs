// Birim testi: src/finance-cash.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-finance-cash.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const tr = (f) => ts.transpileModule(readFileSync(join(here, "../frontend/src", f), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const fxUrl = "data:text/javascript;base64," + Buffer.from(tr("fx.ts")).toString("base64");
const js = tr("finance-cash.ts").replace('from "./fx"', `from "${fxUrl}"`);
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const rates = { USD: { buying: "40" }, EUR: { buying: "45" } };
t("yalnız TL: tek satır, kapsam etiketi açık, yaklaşık yok", () => {
  const h = m.cashHeadline([{ currency: "TRY", amount: 1000 }], 999, rates, "2026-12-11");
  assert.equal(h.label, "Kasa ve banka toplamı");
  assert.equal(h.tryAmount, 1000);
  assert.deepEqual(h.foreign, []);
  assert.equal(h.approx, null);
});
t("dövizli: TL ayrı, dövizler ayrı satır, ≈ toplam TL ve kur tarihi", () => {
  const h = m.cashHeadline([{ currency: "TRY", amount: 1000 }, { currency: "USD", amount: 10 }, { currency: "EUR", amount: 2 }], 0, rates, "2026-12-11");
  assert.equal(h.label, "Kasa ve banka · TL hesaplar");
  assert.deepEqual(h.foreign, [{ currency: "USD", amount: 10 }, { currency: "EUR", amount: 2 }]);
  assert.equal(h.approx.amount, 1000 + 400 + 90);
  assert.equal(h.approx.note, "TCMB alış kuru · 11.12.2026");
});
t("bir dövizin kuru yoksa yaklaşık toplam gösterilmez; not söyler", () => {
  const h = m.cashHeadline([{ currency: "TRY", amount: 1 }, { currency: "GBP", amount: 5 }], 0, rates, null);
  assert.equal(h.approx, null);
  assert.equal(h.missingRateNote, "Döviz bakiyeleri TL toplamına katılmadı (kur alınamadı).");
});
t("hesap listesi okunamazsa özet uçtaki TL toplamı", () => {
  const h = m.cashHeadline(null, 250, null, null);
  assert.equal(h.tryAmount, 250);
  assert.equal(h.label, "Kasa ve banka toplamı");
});
t("kur tarihi yoksa yalnız kaynak", () => {
  const h = m.cashHeadline([{ currency: "TRY", amount: 0 }, { currency: "USD", amount: 1 }], 0, rates, undefined);
  assert.equal(h.approx.note, "TCMB alış kuru");
});
t("TL dağılımı: yalnız TL ve artı bakiye, tutara göre sıralı, ton koyudan açığa (T-0144)", () => {
  const d = m.tlDistribution([
    { id: "a", name: "Kasa", currency: "TRY", balance: 100 },
    { id: "b", name: "Banka", currency: "TRY", balance: 300 },
    { id: "c", name: "USD", currency: "USD", balance: 900 },
    { id: "d", name: "Eksi", currency: "TRY", balance: -50 },
    { id: "e", name: "POS", balance: 100 },
  ]);
  assert.deepEqual(d.rows.map((r) => r.id), ["b", "a", "e"]);
  assert.equal(d.total, 500);
  assert.deepEqual(d.rows.map((r) => r.share), [0.6, 0.2, 0.2]);
  assert.equal(d.rows[0].tone, 1);
  assert.ok(d.rows[1].tone < 1 && d.rows[1].tone >= 0.35);
  assert.ok(d.rows[2].tone <= d.rows[1].tone);
  assert.deepEqual(m.tlDistribution([]).rows, []);
  assert.equal(m.tlDistribution([{ id: "x", currency: "TRY", balance: 0 }]).total, 0);
});
console.log(`\n${n} test geçti`);
