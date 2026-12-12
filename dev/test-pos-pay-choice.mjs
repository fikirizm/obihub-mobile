// T-0147 (A): Hızlı satış ödeme sekmeleri — NeoPOS sekmesi ve tutarsız ana düğme metinleri.
// Çalıştırma: node dev/test-pos-pay-choice.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (p) => readFileSync(join(here, "../frontend", p), "utf8");
function load(file, deps) {
  const js = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", js)((name) => { if (!(name in deps)) throw new Error("sahte yok: " + name); return deps[name]; }, module, module.exports);
  return module.exports;
}
const m = load("src/pos-pay-choice.ts", {});
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("NeoPOS yoksa dört sekme, bugünkü sıra", () => {
  assert.deepEqual(m.payChoices(false).map((o) => o.value), ["nakit", "kart", "karma", "acik_hesap"]);
  assert.deepEqual(m.payChoices(false).map((o) => o.label), ["Nakit", "Kart", "Nakit + Kart", "Açık hesap"]);
});
t("NeoPOS kullanılabilirse Kart'tan sonra 'NeoPOS' sekmesi", () => {
  assert.deepEqual(m.payChoices(true).map((o) => o.label), ["Nakit", "Kart", "NeoPOS", "Nakit + Kart", "Açık hesap"]);
  assert.equal(m.payChoices(true)[2].value, "neopos");
});
t("NeoPOS yalnız bridge veya manual modda kullanılabilir", () => {
  assert.equal(m.neoposAvailable("bridge"), true);
  assert.equal(m.neoposAvailable("manual"), true);
  assert.equal(m.neoposAvailable("off"), false);
});
t("ana düğme metinleri tutar içermez", () => {
  assert.equal(m.chargeLabel("nakit"), "Nakit al");
  assert.equal(m.chargeLabel("kart"), "Kartla al");
  assert.equal(m.chargeLabel("karma"), "Nakit + kart al");
  assert.equal(m.chargeLabel("acik_hesap"), "Açık hesaba yaz");
  assert.equal(m.chargeLabel("neopos"), "Ödeme al");
  assert.equal(m.chargeLabel("neopos", { test: true }), "TEST · Ödeme al");
  for (const c of ["nakit", "kart", "karma", "acik_hesap", "neopos"]) assert.doesNotMatch(m.chargeLabel(c), /₺|\d/);
});
t("belirsiz sonuçta metin aynen kalır", () => {
  assert.equal(m.chargeLabel("nakit", { uncertain: true }), "Aynı ödemeyi yeniden gönder");
  assert.equal(m.chargeLabel("kart", { uncertain: true }), "Aynı ödemeyi yeniden gönder");
});
t("NeoPOS kalkarsa seçim Nakit'e döner; diğerleri korunur", () => {
  assert.equal(m.keepChoice("neopos", false), "nakit");
  assert.equal(m.keepChoice("neopos", true), "neopos");
  assert.equal(m.keepChoice("kart", false), "kart");
});
t("kısa not: köprü/manuel NeoPOS ve Kart (başka POS cihazı)", () => {
  assert.match(m.neoposNote("bridge"), /müşteri bilgisi/);
  assert.match(m.neoposNote("bridge"), /PayTR NeoPOS açılır/);
  assert.match(m.neoposNote("manual"), /PayTR Mağaza açılır/);
  assert.match(m.CARD_OTHER_POS_NOTE, /başka bir POS cihazıyla/i);
});

t("satış ekranı: NeoPOS sekmesinde tek ana düğme openCheckout; gövdede ayrı temassız düğmesi yok", () => {
  const pos = read("app/pos.tsx");
  assert.match(pos, /payChoices\(/);
  assert.match(pos, /<UnderlineTabs/);
  assert.match(pos, /chargeLabel\(payment/);
  assert.match(pos, /payment === "neopos" \? openCheckout\(\) : charge\(\)/);
  assert.equal((pos.match(/Temassız tahsil et/g) || []).length, 1, "gövdedeki temassız düğmeleri kalktı; yalnız müşteri formunun düğmesi");
  assert.match(pos, /testID=\{payment === "neopos" \? "pos-neopos-start" : "pos-charge"\}/);
  assert.doesNotMatch(pos, /\$\{formatTry\(totals\.total\)\} (al|yaz)`/, "ana düğmede tutar yok");
  assert.match(pos, /Aynı ödemeyi yeniden gönder|chargeLabel/);
  assert.match(pos, /submitLabel=/, "taslak formu düğmesi korunur");
});

console.log(`\n${n} test geçti`);
