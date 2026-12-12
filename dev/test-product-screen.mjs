// Birim testi: src/product-screen.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-product-screen.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/product-screen.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("stok bandı tek satır (ürün sayısı başlıkta): satılabilir · tükendi · kritik", () => {
  const b = m.stockBand({ products: 1200, onHand: 50, reserved: 2, sellable: 48, counts: { out: 3, low: 4, negative: 0, levelDefined: 10 } });
  assert.equal(b.text, "Satılabilir 48 · Tükendi 3 · Kritik 4");
  assert.equal(b.alert, true);
  const neg = m.stockBand({ products: 1, onHand: 0, reserved: 0, sellable: 0, counts: { out: 1, negative: 2, low: 3 } });
  assert.equal(neg.text, "Satılabilir 0 · Tükendi 1 · Kritik 3", "eksi sayısı bantta yok (360 pt'ye sığsın); açılınca görünür");
  assert.equal(m.stockBand({ products: 1, onHand: 0, reserved: 0, sellable: 0, counts: { negative: 2 } }).alert, true);
});
t("sorun yoksa uyarı tonu yok; sayılar yoksa yalnız toplamlar", () => {
  const b = m.stockBand({ products: 2, onHand: 5, reserved: 0, sellable: 5 });
  assert.equal(b.text, "Satılabilir 5");
  assert.equal(b.alert, false);
  assert.equal(m.stockBand(null), null);
});
t("stok araçları tek menüde, yetkiye göre", () => {
  assert.deepEqual(m.stockTools({ read: true, manage: true }).map((x) => x.key), ["count", "warehouses", "transfers"]);
  assert.deepEqual(m.stockTools({ read: true, manage: false }).map((x) => x.key), ["warehouses", "transfers"]);
  assert.deepEqual(m.stockTools({ read: false, manage: false }), []);
  assert.equal(m.stockTools({ read: true, manage: true })[0].label, "Toplu sayım");
});
t("ürün detayı: satılabilir tekrar edilmez; ayrılmış yoksa kırılım hiç yok", () => {
  assert.deepEqual(m.heroFigures({ onHand: 10, reserved: 0, sellable: 10 }), []);
  const f = m.heroFigures({ onHand: 12, reserved: 2, sellable: 10 });
  assert.deepEqual(f.map((x) => x.key), ["on-hand", "reserved"]);
  assert.ok(!f.some((x) => x.label === "Satılabilir"));
});
t("görsel yoksa büyük dekoratif simge yok", () => {
  assert.equal(m.heroLeading(true), "image");
  assert.equal(m.heroLeading(false), "placeholder");
});
t("T-0144 üçlü: toplam · ayrılan · satılabilir her zaman; satılabilir ≤ 0 kötü tonda", () => {
  assert.deepEqual(m.stockTriple({ onHand: 12, reserved: 2, sellable: 10 }).map((f) => [f.key, f.label, f.value, Boolean(f.bad)]), [
    ["total", "Toplam stok", 12, false],
    ["reserved", "Ayrılan", 2, false],
    ["sellable", "Satılabilir", 10, false],
  ]);
  const z = m.stockTriple({ onHand: 1, reserved: 1, sellable: 0 });
  assert.equal(z[2].bad, true);
  assert.equal(m.stockTriple({ onHand: NaN, reserved: undefined, sellable: -3 })[0].value, 0);
  assert.equal(m.stockTriple({ onHand: 5, reserved: 0, sellable: 5, warehouse: "Merkez" })[1].label, "Ayrılan · Merkez");
});
t("T-0144 PM: başlık görseli ürün → ana görsel → ilk görsel; yalnız http(s)", () => {
  assert.equal(m.heroImageUrl("https://a/1.jpg", "https://a/2.jpg", ["https://a/3.jpg"]), "https://a/1.jpg");
  assert.equal(m.heroImageUrl("", "https://a/2.jpg", ["https://a/3.jpg"]), "https://a/2.jpg");
  assert.equal(m.heroImageUrl(null, null, ["file:///x.jpg", "https://a/3.jpg"]), "https://a/3.jpg");
  assert.equal(m.heroImageUrl(undefined, undefined, []), null);
});
console.log(`\n${n} test geçti`);
