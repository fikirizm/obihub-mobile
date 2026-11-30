// Birim testi: src/nutrition.ts — ürün besin değerleri (PM 30 Kas; sözleşme docs/pm/tasarim/urun-besin-degerleri-sozlesme.md,
// web lib/nutrition.js, backend product_nutrition.other_column). Ortak vektörler dev/fixtures/nutritionVectors.json (web'den birebir kopya).
// Çalıştırma: node dev/test-nutrition.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/nutrition.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const { vectors } = JSON.parse(readFileSync(join(here, "fixtures/nutritionVectors.json"), "utf8"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t(`ortak vektörler (${vectors.length}): sunucu ve web ile birebir`, () => {
  assert.ok(vectors.length >= 29);
  for (const [value, serving, basis, expected, unit] of vectors) {
    assert.equal(m.otherColumn(value, serving, basis, unit), expected, JSON.stringify([value, serving, basis, unit]));
  }
});

t("sözleşme örnekleri: ilk anlamlı basamak, <0,001, enerji 1 ondalık", () => {
  assert.equal(m.otherColumn("1", "4", "100g", "g"), "0,04");
  assert.equal(m.otherColumn("0.05", "50", "100g", "g"), "0,025");
  assert.equal(m.otherColumn("223.19", "50", "100g", "kcal"), "111,6");
  assert.equal(m.otherColumn("3", "3", "100g", "kcal"), "0,1");
  assert.equal(m.otherColumn("0.4", "3", "100g", "kcal"), "0");
  assert.equal(m.otherColumn("0.001", "1", "100g", "mg"), "<0,001");
  assert.equal(m.otherColumn("0", "30", "100g", "g"), "0");
  assert.equal(m.otherColumn("1,5", "50", "100g", "g"), "0,75");
});

t("doğrulama ve biçim", () => {
  assert.equal(m.validValue("12,345"), true);
  assert.equal(m.validValue("12.3456"), false);
  assert.equal(m.validValue("-1"), false);
  assert.equal(m.validValue(""), false);
  assert.equal(m.validServing("50"), true);
  assert.equal(m.validServing("0"), false);
  assert.equal(m.validServing("5000"), true);
  assert.equal(m.validServing("5000.01"), false);
  assert.equal(m.validServing("12,345"), false);
  assert.equal(m.formatEntered("223.190"), "223,19");
  assert.equal(m.formatEntered("007"), "7");
  assert.equal(m.precision("1.50", "g"), 2);
  assert.equal(m.precision("1.25", "kcal"), 1);
});

const data = {
  supported: true,
  nutrition: { serving_g: "50.00", basis: "100g", rows: [{ key: "energy_kcal", value: "223.19" }, { key: "salt", value: "0.05" }, { label: "Magnezyum", unit: "mg", value: "120" }], note: "Kafein içerir." },
  standard_rows: [{ key: "energy_kcal", label: "Enerji", unit: "kcal" }, { key: "fat", label: "Yağ", unit: "g" }, { key: "saturated_fat", label: "Doymuş yağ", unit: "g" }, { key: "salt", label: "Tuz", unit: "g" }],
  units: ["g", "mg", "µg", "kcal", "kJ"],
};

t("form: kayıttan doldurma, sütunlar, alt satır", () => {
  const f = m.initialForm(data);
  assert.equal(f.serving, "50");
  assert.equal(f.basis, "100g");
  assert.deepEqual(f.rows.map((r) => [r.key || "", r.label, r.unit, r.value]), [
    ["energy_kcal", "Enerji", "kcal", "223,19"], ["fat", "Yağ", "g", ""], ["saturated_fat", "Doymuş yağ", "g", ""], ["salt", "Tuz", "g", "0,05"], ["", "Magnezyum", "mg", "120"],
  ]);
  assert.equal(f.note, "Kafein içerir.");
  assert.deepEqual(m.columns("100g"), ["100 g", "1 porsiyon"]);
  assert.deepEqual(m.columns("serving"), ["1 porsiyon", "100 g"]);
  assert.equal(m.isSub("saturated_fat"), true);
  assert.equal(m.isSub("fat"), false);
  const empty = m.initialForm({ supported: true, nutrition: null, standard_rows: data.standard_rows });
  assert.deepEqual([empty.serving, empty.basis, empty.rows.length, empty.note], ["", "serving", 4, ""]);
  assert.equal(m.computedText(f.rows[0], f), "111,6");
  assert.equal(m.computedText(f.rows[1], f), "");
  assert.equal(m.computedText(f.rows[0], { ...f, serving: "" }), "—");
});

t("kayıt: denetim ve gövde (boş standart satır gönderilmez; silme null)", () => {
  const f = m.initialForm(data);
  assert.equal(m.validateForm({ ...f, serving: "0" }), "Porsiyon gramajını 0'dan büyük ve en çok 5000 g olarak girin.");
  assert.equal(m.validateForm({ ...f, rows: f.rows.map((r) => ({ ...r, value: "" })) }), "En az bir besin değeri girin.");
  assert.equal(m.validateForm({ ...f, rows: [...f.rows, { label: "", unit: "mg", value: "5" }] }), "Yeni satır: değeri 0 ya da daha büyük bir sayı olarak girin (en çok 3 ondalık).");
  assert.equal(m.validateForm({ ...f, rows: [{ key: "salt", label: "Tuz", unit: "g", value: "1,2345" }] }), "Tuz: değeri 0 ya da daha büyük bir sayı olarak girin (en çok 3 ondalık).");
  assert.equal(m.validateForm(f), "");
  assert.deepEqual(m.payload(f), { nutrition: { serving_g: "50", basis: "100g", note: "Kafein içerir.", rows: [
    { key: "energy_kcal", value: "223,19" }, { key: "salt", value: "0,05" }, { label: "Magnezyum", unit: "mg", value: "120" },
  ] } });
  assert.deepEqual(m.payload(null), { nutrition: null });
  assert.equal(m.nutritionPath("p/1"), "/products/p%2F1/nutrition");
  assert.equal(m.MAX_ROWS, 30);
  assert.equal(m.saveErrorText({ status: 422, code: "NUTRITION_VALUE", message: "Tuz değeri geçersiz." }), "Tuz değeri geçersiz.");
  assert.equal(m.saveErrorText({ status: 500, message: "Sunucu hatası (500)" }), "Besin değerleri kaydedilemedi.");
});

console.log(`\n${n} test geçti`);
