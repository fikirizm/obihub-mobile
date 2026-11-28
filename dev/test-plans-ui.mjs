// Birim testi: src/plans-ui.ts (paket kataloğu, salt okuma; sözleşme paket-yapisi-2026-11-28 §0.2). Fiyat ve kurucu sayacı mobilde gösterilmez.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
async function load(rel) {
  const src = readFileSync(join(here, "../frontend/src", rel), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}
const m = await load("plans-ui.ts");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const RESP = {
  trial_days: 15, currency: "TRY",
  packages: [
    { key: "pro", name: "Pro", badge: "En çok tercih edilen", description: "Büyüyen mağazalar", monthly_price: 3990, launch_monthly_price: 2990, sort_order: 30, highlight: true,
      features: [{ label: "Web mağaza", included: true }, { label: "B2B", included: true }], limits: { max_integrations: null, max_warehouses: 5, max_products: 50000, max_orders_monthly: null, website_enabled: true } },
    { key: "starter", name: "Starter", description: "Başlangıç", monthly_price: 690, sort_order: 10, features: [{ label: "Web mağaza", included: false }], limits: { max_integrations: 1, max_products: 1000, website_enabled: false } },
    { key: "kurumsal", name: "Kurumsal", visible: false, sort_order: 50 },
    { key: "premium", name: "Premium", sort_order: 40, limits: {} },
  ],
  founder: { remaining: 100, premium_remaining: 10 },
};
t("anahtar eşlemesi: growth→pro, enterprise→premium; adlar", () => {
  assert.equal(m.normalizePlanKey(" Growth "), "pro");
  assert.equal(m.normalizePlanKey("enterprise"), "premium");
  assert.equal(m.normalizePlanKey("plus"), "plus");
  assert.equal(m.planLabel("growth"), "Pro");
  assert.equal(m.planLabel("enterprise"), "Premium");
  assert.equal(m.planLabel("trial"), "Deneme");
  assert.equal(m.planLabel("kurumsal"), "Kurumsal");
});
t("paket listesi: sıralı, gizli olmayan, mevcut işaretli; fiyat alanı yok", () => {
  const v = m.plansView(RESP, "growth");
  assert.deepEqual(v.map((p) => p.key), ["starter", "pro", "premium"]);
  const pro = v[1];
  assert.equal(pro.current, true);
  assert.equal(pro.badge, "En çok tercih edilen");
  assert.deepEqual(pro.limits, [["Entegrasyon", "Sınırsız"], ["Ürün", "50.000"], ["Aylık sipariş", "Sınırsız"], ["Depo", "5"], ["Web mağaza", "Var"]]);
  assert.deepEqual(pro.features, [{ label: "Web mağaza", included: true }, { label: "B2B", included: true }]);
  assert.equal(JSON.stringify(v).includes("990"), false);
  assert.equal(JSON.stringify(v).includes("founder"), false);
  assert.deepEqual(v[0].limits, [["Entegrasyon", "1"], ["Ürün", "1.000"], ["Web mağaza", "Yok"]]);
  assert.equal(v[0].current, false);
});
t("dizi adı plans da kabul; boş / bozuk yanıt", () => {
  assert.equal(m.plansView({ plans: [{ key: "plus", name: "Plus" }] }, "trial")[0].current, false);
  assert.deepEqual(m.plansView(null, "pro"), []);
  assert.deepEqual(m.plansView({ packages: "x" }, "pro"), []);
});
t("bilgi metni (App Store: satın alma yok)", () => {
  assert.equal(m.MANAGE_TEXT, "Paket değişikliği ve ödemeler obihub.app üzerinden yönetilir.");
});
console.log(`${n} test geçti`);
