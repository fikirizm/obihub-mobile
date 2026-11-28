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
t("yönlendiren not yok (PM 28 Kas: App Store 3.1.1/3.1.3)", () => {
  assert.equal("MANAGE_TEXT" in m, false);
});
t("abonelik plan_features: haklar listesi (null=Sınırsız, 0=Yok, bool Var/Yok); bilinmeyen alan atlanır", () => {
  const rows = m.featureRows({ max_integrations: null, max_products: 1000, max_warehouses: 1, max_print_devices: 0, order_poll_minutes: 15,
    sms_enabled: false, website_enabled: true, max_api_calls_daily: 5000, gizli_alan: 3 });
  assert.deepEqual(rows, [["Entegrasyon", "Sınırsız"], ["Ürün", "1.000"], ["Depo", "1"], ["Uzaktan yazdırma cihazı", "Yok"], ["Sipariş çekme aralığı", "15 dk"], ["SMS", "Yok"], ["Web mağaza", "Var"]]);
  assert.deepEqual(m.featureRows(null), []);
});
t("kurucu firma: yalnız rozet; fiyat kilidi tarihi/fiyat gösterilmez", () => {
  assert.equal(m.founderBadge({ cohort_id: "2026-12", tier: "standard", price_lock_until: "2028-12-01T00:00:00Z" }), "Kurucu Firma");
  assert.equal(m.founderBadge({ tier: "premium", price_lock_until: "x" }), "Kurucu Firma");
  assert.equal(m.founderBadge(null), null);
});
t("mevcut paket: plan_key öncelikli, yoksa plan / legacy", () => {
  assert.equal(m.currentPlanKey({ plan_key: "pro", plan: "growth" }), "pro");
  assert.equal(m.currentPlanKey({ plan: "enterprise" }), "premium");
  assert.equal(m.currentPlanKey({ is_trial: true, plan: "trial", plan_key: "trial" }), "trial");
  assert.equal(m.currentPlanKey(null), "");
});
console.log(`${n} test geçti`);
