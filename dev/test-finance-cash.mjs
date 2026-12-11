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
console.log(`\n${n} test geçti`);
