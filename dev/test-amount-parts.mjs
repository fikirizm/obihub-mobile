// Birim testi: src/amount-parts.ts (T-0144 büyük tutar tipografisi). Çalıştırma: node dev/test-amount-parts.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/amount-parts.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("tam kısım binlik noktalı, kuruş ayrı", () => {
  assert.deepEqual(m.amountParts(52428), { neg: false, whole: "52.428", cents: "00" });
  assert.deepEqual(m.amountParts(1773095.5), { neg: false, whole: "1.773.095", cents: "50" });
  assert.deepEqual(m.amountParts(0.07), { neg: false, whole: "0", cents: "07" });
});
t("kuruş yuvarlaması tam kısma taşar", () => {
  assert.deepEqual(m.amountParts(9.999), { neg: false, whole: "10", cents: "00" });
  assert.deepEqual(m.amountParts(999999.995), { neg: false, whole: "1.000.000", cents: "00" });
});
t("eksi ve geçersiz değer", () => {
  assert.deepEqual(m.amountParts(-1250.4), { neg: true, whole: "1.250", cents: "40" });
  assert.deepEqual(m.amountParts(-0.001), { neg: false, whole: "0", cents: "00" });
  assert.deepEqual(m.amountParts("abc"), { neg: false, whole: "0", cents: "00" });
  assert.deepEqual(m.amountParts("2751.5"), { neg: false, whole: "2.751", cents: "50" });
});
t("7+ haneli tutar küçülür, kısa tutar tam boy", () => {
  assert.equal(m.amountScale("52.428"), 1);
  assert.equal(m.amountScale("877"), 1);
  assert.ok(m.amountScale("1.773.095") < 1);
  assert.ok(m.amountScale("12.345.678.901") >= 0.5);
  assert.ok(m.amountScale("12.345.678") < m.amountScale("1.773.095"));
});
t("sığdırma: verilen genişliğe sığan yazı boyu (taban boyu aşmaz)", () => {
  assert.equal(m.fitSize("52.428", 48, 400), 48);
  const fs = m.fitSize("1.773.095", 48, 216);
  assert.ok(fs < 48 && fs >= 20);
  assert.ok(m.fitSize("12.345.678.901", 48, 216) < fs);
  assert.ok(m.fitSize("6.480", 48, 216) > m.fitSize("6.480.000", 48, 216));
  assert.equal(m.fitSize("1", 48, 0), 20);
});
t("T-0145 biçimli tutar metni parçalara ayrılır", () => {
  assert.deepEqual(m.splitAmountText("₺86.070,10"), { pre: "₺", whole: "86.070", cents: "10", post: "" });
  assert.deepEqual(m.splitAmountText("-₺250,00"), { pre: "−₺", whole: "250", cents: "00", post: "" });
  assert.deepEqual(m.splitAmountText("$1.250,00"), { pre: "$", whole: "1.250", cents: "00", post: "" });
  assert.deepEqual(m.splitAmountText("1.250,00 USD"), { pre: "", whole: "1.250", cents: "00", post: "USD" });
  assert.deepEqual(m.splitAmountText("12"), { pre: "", whole: "12", cents: "", post: "" });
});
t("T-0145 tutar olmayan metin bölünmez", () => {
  assert.deepEqual(m.splitAmountText("Seçilmedi"), { pre: "", whole: "", cents: "", post: "" });
  assert.deepEqual(m.splitAmountText("3 / 5 adım"), { pre: "", whole: "", cents: "", post: "" });
  assert.deepEqual(m.splitAmountText(""), { pre: "", whole: "", cents: "", post: "" });
});
console.log(`${n} test geçti`);
