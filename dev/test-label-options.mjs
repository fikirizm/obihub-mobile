// Birim testi: src/label-options.ts (E2: kanal başına etiket şablonları ve varsayılan; web components/CargoLabelSidebar.js).
// Çalıştırma: node dev/test-label-options.mjs  (obihub-mobile kökünden)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/label-options.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const tpl = (p) => m.labelOptionsFor(p).map((o) => o.template);

t("kanal anahtarı web ile aynı", () => {
  assert.equal(m.channelKeyOf("WooCommerce"), "woocommerce");
  assert.equal(m.channelKeyOf("trendyol-2"), "trendyol");
  assert.equal(m.channelKeyOf(""), "other");
});
t("E2: WooCommerce ve diğerlerinde varsayılan orijinal HepsiJet etiketi, ikinci seçenek ürünlü etiket", () => {
  assert.deepEqual(tpl("woocommerce"), ["original", "cargo"]);
  assert.deepEqual(tpl("other"), ["original", "cargo"]);
  assert.deepEqual(tpl("amazon"), ["original", "cargo"]);
  assert.equal(m.labelOptionsFor("woocommerce")[0].label, "Orijinal HepsiJet etiketi");
  assert.equal(m.labelOptionsFor("woocommerce")[1].label, "Ürünlü etiket");
});
t("pazaryerleri değişmedi: Trendyol / n11 / Pazarama yalnız ürünlü, Hepsiburada ürünlü önce, Idefix ortak HepsiJet önce", () => {
  assert.deepEqual(tpl("trendyol"), ["product"]);
  assert.deepEqual(tpl("n11"), ["product"]);
  assert.deepEqual(tpl("pazarama"), ["product"]);
  assert.deepEqual(tpl("hepsiburada"), ["product", "marketplace"]);
  assert.deepEqual(tpl("idefix"), ["shared", "product"]);
});

t("Yurtiçi (ya da başka kargo) takipli siparişte Orijinal HepsiJet etiketi yok; HepsiJet ya da sağlayıcısız siparişte var", () => {
  assert.deepEqual(m.labelOptionsFor("website", "yurtici").map((o) => o.template), ["cargo"]);
  assert.deepEqual(m.labelOptionsFor("woocommerce", "Yurtici").map((o) => o.template), ["cargo"]);
  assert.deepEqual(m.labelOptionsFor("website", "hepsijet").map((o) => o.template), ["original", "cargo"]);
  assert.deepEqual(m.labelOptionsFor("website", "").map((o) => o.template), ["original", "cargo"]);
  assert.deepEqual(m.labelOptionsFor("website").map((o) => o.template), ["original", "cargo"]);
  assert.deepEqual(m.labelOptionsFor("idefix", "yurtici").map((o) => o.template), ["shared", "product"]);
});
const choice = (p, cargo, stored) => {
  const c = m.orderLabelChoice(p, cargo, stored);
  return [c.main.template, c.other?.template ?? null];
};
t("T-0146: mağaza ayarı ana türü belirler; diğer tür ikinci seçenek", () => {
  assert.deepEqual(choice("hepsiburada", null, "marketplace"), ["marketplace", "product"]);
  assert.deepEqual(choice("idefix", null, "product"), ["product", "shared"]);
  assert.deepEqual(choice("woocommerce", "hepsijet", "product"), ["cargo", "original"]); // sunucu "product" = mobil "cargo"
  assert.deepEqual(choice("woocommerce", null, "original"), ["original", "cargo"]);
  assert.deepEqual(choice("trendyol", null, "product"), ["product", null]);
});
t("T-0146: ayar yoksa, bilinmiyorsa ya da siparişe uymuyorsa ilk seçenek", () => {
  assert.deepEqual(choice("hepsiburada"), ["product", "marketplace"]);
  assert.deepEqual(choice("woocommerce", null, "bozuk"), ["original", "cargo"]);
  assert.deepEqual(choice("woocommerce", "yurtici", "original"), ["cargo", null]);
});
t("T-0146: mağaza ayarı seçenekleri sunucudan; tek seçenekte boş", () => {
  const opts = (provider, list) => m.labelSettingOptions({ provider, label_template_options: list });
  assert.deepEqual(opts("shopify", ["original", "product"]), [
    { value: "original", label: "Orijinal HepsiJet etiketi" },
    { value: "product", label: "Ürünlü etiket" },
  ]);
  assert.deepEqual(opts("idefix", ["shared", "product"]).map((o) => o.label), ["HepsiJet ortak etiketi", "Idefix ürünlü etiketi"]);
  assert.deepEqual(opts("trendyol", []), []);
  assert.deepEqual(m.labelSettingOptions({ provider: "amazon" }), []);
});
t("T-0242: mağaza ayarı okunamazsa (istek düştü, mağaza eldeki listede yok, iki tür var) tür söylenir", () => {
  const two = m.orderLabelChoice("hepsiburada");
  assert.equal(m.labelSettingUnread(true, [], "s1", two), true);
  assert.equal(m.labelSettingUnread(true, [{ id: "s1" }], "s1", two), false); // eski liste ayarı taşıyor
  assert.equal(m.labelSettingUnread(false, [], "s1", two), false);
  assert.equal(m.labelSettingUnread(true, [], "s1", m.orderLabelChoice("trendyol")), false); // tek tür
  assert.equal(m.labelUnreadNotice(two.main), 'Mağaza etiket ayarı okunamadı; "Ürünlü etiket" basılıyor.');
});
t("T-0242: ekranlar kullanır — ayrıntı düğmesinde tür, listede bildirim; diğer tür takip no/barkod ister", () => {
  const detail = readFileSync(join(here, "../frontend/app/orders/[id].tsx"), "utf8");
  const list = readFileSync(join(here, "../frontend/app/(tabs)/orders.tsx"), "utf8");
  for (const src of [detail, list]) {
    assert.match(src, /labelSettingUnread\(/);
    assert.match(src, /labelUnreadNotice\(/);
  }
  assert.equal(detail.match(/label=\{printLabelText\}/g)?.length, 2); // üst ana düğme + kart düğmesi
  assert.match(detail, /const otherLabel = cloudBarcodes \|\| trackingNo \? label\.other : null;/);
  assert.match(detail, /\{otherLabel \? \(\s*<Button\s+testID="label-more-btn"/);
});
console.log(`\n${n} test geçti`);
