// Birim testi: src/money-format.ts (T-0066 / T-0063). Web ile aynı: "−₺0,00" görünmez; eksen "1.9K₺" yerine "₺1,9K".
// Çalıştırma: node dev/test-money-format.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/money-format.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("sıfıra yuvarlanan tutar işaretsiz sıfır olur", () => {
  assert.equal(Object.is(m.noNegativeZero(-0), 0), true);
  assert.equal(Object.is(m.noNegativeZero(-0.004), 0), true);
  assert.equal(Object.is(m.noNegativeZero(0.004), 0), true);
  assert.equal(m.noNegativeZero(-0.006), -0.01);
  assert.equal(m.noNegativeZero(-12.5), -12.5);
  assert.equal(m.noNegativeZero("x"), 0);
  assert.equal(m.noNegativeZero(null), 0);
});
t("kısa tutar: önce simge, ondalık virgül", () => {
  assert.equal(m.compactTry(1900), "₺1,9K");
  assert.equal(m.compactTry(1000), "₺1K");
  assert.equal(m.compactTry(2_500_000), "₺2,5M");
  assert.equal(m.compactTry(950), "₺950");
  assert.equal(m.compactTry(0), "₺0");
  assert.equal(m.compactTry(-1900), "-₺1,9K");
  assert.equal(m.compactTry(-0.2), "₺0");
});
t("kısa sayı (simgesiz)", () => {
  assert.equal(m.compactNumber(1900), "1,9K");
  assert.equal(m.compactNumber(12), "12");
});
console.log(`${n} test geçti`);
