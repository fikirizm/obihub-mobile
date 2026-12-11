// Birim testi: src/variants.ts — T-0139 ürün varyantları (sözleşme T-0056, docs/pm/urun-varyant-modeli.md):
// görünen ad, gruplu katalog satırları, ana ürün ayrıntısı ve varyant seçimi, öznitelik metni, matris, öneri kabulü, hata metni.
// Çalıştırma: node dev/test-variants.mjs  (obihub-mobile kökünden)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/variants.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const red = [{ name: "Renk", value: "Kırmızı" }, { name: "Beden", value: "M" }];

t("görünen ad: sunucu display_name önce; yoksa sunucu kuralıyla ad — etiket", () => {
  assert.equal(m.displayName({ name: "X", display_name: "Sunucu adı" }), "Sunucu adı");
  assert.equal(m.displayName({ name: "Basic Tişört", variant_attributes: red }), "Basic Tişört — Kırmızı / M");
  assert.equal(m.displayName({ name: "Basic Tişört" }), "Basic Tişört");
});
t("görünen ad: ad tüm değerleri zaten içeriyorsa (Türkçe katlama) yalnız ad", () => {
  assert.equal(m.displayName({ name: "Basic Tişört — KIRMIZI / m", variant_attributes: red }), "Basic Tişört — KIRMIZI / m");
  assert.equal(m.variantLabel(red), "Kırmızı / M");
  assert.equal(m.fold("İSTANBUL Işık"), "istanbul isik");
});

t("gruplu katalog: ana ürün satırı özet alanlarıyla, bağsız kart ürün satırı", () => {
  const rows = m.catalogRows({ items: [
    { kind: "group", id: "g1", name: "Basic Tişört", model_code: "BT-1", axes: [{ name: "Renk", values: ["Kırmızı"] }], variant_count: 6, stock_total: 14, price_min: "199.90", price_max: "249.90" },
    { kind: "product", product: { id: "p9", name: "Kupa", sku: "K1", barcode: "869", stock: 3, price: 50, image_url: "https://x/y.jpg" } },
    { kind: "bogus" },
  ], total: 2 });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { kind: "group", id: "g1", name: "Basic Tişört", modelCode: "BT-1", variantCount: 6, stockTotal: 14, priceMin: 199.9, priceMax: 249.9, filteredCount: null, filteredStock: null });
  assert.equal(rows[1].kind, "product");
  assert.equal(rows[1].product.id, "p9");
  assert.equal(rows[1].product.stock, 3);
  assert.equal(rows[1].product.price, 50);
});
t("gruplu katalog: arama varken eşleşen varyant sayısı/stoku taşınır", () => {
  const [g] = m.catalogRows({ items: [{ kind: "group", id: "g1", name: "A", variant_count: 6, stock_total: 14, filtered_variant_count: 2, filtered_stock_total: 5 }] });
  assert.equal(g.filteredCount, 2);
  assert.equal(g.filteredStock, 5);
  assert.equal(m.groupStockText(g), "2/6 varyant · 5 adet");
  assert.equal(m.groupStockText({ ...g, filteredCount: null, filteredStock: null }), "6 varyant · 14 adet");
});
t("fiyat aralığı: tek fiyat ya da 'min – max'; yoksa boş", () => {
  assert.equal(m.priceRange(100, 100, (x) => `${x} ₺`), "100 ₺");
  assert.equal(m.priceRange(100, 150, (x) => `${x} ₺`), "100 ₺ – 150 ₺");
  assert.equal(m.priceRange(null, null, (x) => `${x} ₺`), "");
});

const detail = {
  group: { id: "g1", name: "Basic Tişört", model_code: "BT-1", axes: [{ name: "Renk", values: ["Kırmızı", "Mavi"] }, { name: "Beden", values: ["S", "M"] }], variant_count: 3, stock_total: 9, price_min: "100.00", price_max: "120.00" },
  variants: [
    { id: "p1", name: "Basic Tişört — Kırmızı / S", sku: "S1", stock: 4, price: 100, variant_attributes: [{ name: "Renk", value: "Kırmızı" }, { name: "Beden", value: "S" }], variant_label: "Kırmızı / S" },
    { id: "p2", name: "Basic Tişört — Kırmızı / M", sku: "S2", stock: 5, price: 120, variant_attributes: [{ name: "Renk", value: "Kırmızı" }, { name: "Beden", value: "M" }] },
    { id: "p3", name: "Basic Tişört — Mavi / S", sku: "S3", stock: 0, price: 100, variant_attributes: [{ name: "renk", value: "MAVİ" }, { name: "Beden", value: "S" }] },
  ],
};
t("ana ürün ayrıntısı: özet + varyant satırları etiketle", () => {
  const d = m.groupDetail(detail);
  assert.equal(d.group.name, "Basic Tişört");
  assert.equal(d.group.stockTotal, 9);
  assert.equal(d.variants.length, 3);
  assert.equal(d.variants[1].label, "Kırmızı / M");
  assert.deepEqual(d.group.axes.map((a) => a.name), ["Renk", "Beden"]);
});
t("varyant seçimi: eksen değerleri, mevcut olmayan birleşim pasif, seçim kartı bulur (katlama duyarsız)", () => {
  const d = m.groupDetail(detail);
  const sel = m.selectionOf(d.variants.find((v) => v.id === "p1"), d.group.axes);
  assert.deepEqual(sel, { Renk: "Kırmızı", Beden: "S" });
  const opts = m.axisOptions(d.group.axes, d.variants, sel);
  assert.deepEqual(opts[1].values.map((v) => [v.value, v.available]), [["S", true], ["M", true]]);
  const mavi = m.axisOptions(d.group.axes, d.variants, { Renk: "Mavi", Beden: "S" });
  assert.deepEqual(mavi[1].values.map((v) => [v.value, v.available]), [["S", true], ["M", false]]);
  assert.equal(m.findVariant(d.variants, { Renk: "Mavi", Beden: "S" }).id, "p3");
  assert.equal(m.findVariant(d.variants, { Renk: "Mavi", Beden: "M" }), null);
});
t("eksen değiştirince en yakın mevcut varyant seçilir", () => {
  const d = m.groupDetail(detail);
  assert.equal(m.pickVariant(d.variants, { Renk: "Kırmızı", Beden: "M" }, "Renk", "Mavi").id, "p3");
});

t("öznitelik metni: 'Renk: Kırmızı; Beden: M' ↔ liste; geçersiz satırlar hata", () => {
  assert.deepEqual(m.parseAttributes("Renk: Kırmızı; Beden: M"), { ok: true, attributes: red });
  assert.equal(m.attributesText(red), "Renk: Kırmızı; Beden: M");
  assert.equal(m.parseAttributes("Renk Kırmızı").ok, false);
  assert.equal(m.parseAttributes("Renk: A; renk: B").ok, false);
  assert.equal(m.parseAttributes("A: 1; B: 2; C: 3; D: 4").ok, false);
  assert.deepEqual(m.parseAttributes("  "), { ok: true, attributes: [] });
});
t("öznitelik satırları (ad/değer alanları): boş satır atılır, ≤3, ad tekrarı yok", () => {
  assert.deepEqual(m.cleanAttributes([{ name: " Renk ", value: " Kırmızı " }, { name: "", value: "" }]), { ok: true, attributes: [{ name: "Renk", value: "Kırmızı" }] });
  assert.equal(m.cleanAttributes([{ name: "Renk", value: "" }]).ok, false);
});

t("eksen değerleri: virgülle, tekrarsız (katlama), boşsuz", () => {
  assert.deepEqual(m.axisValues("Kırmızı, mavi ,KIRMIZI,, Mavi"), ["Kırmızı", "mavi"]);
});
t("matris: eksenlerin kartezyen çarpımı, sıra korunur; eksensiz/boş değerli eksen atlanır", () => {
  const rows = m.matrixRows([{ name: "Renk", values: ["Kırmızı", "Mavi"] }, { name: "Beden", values: ["S", "M", "L"] }, { name: "", values: ["x"] }]);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0], [{ name: "Renk", value: "Kırmızı" }, { name: "Beden", value: "S" }]);
  assert.deepEqual(rows[5], [{ name: "Renk", value: "Mavi" }, { name: "Beden", value: "L" }]);
  assert.deepEqual(m.matrixRows([]), []);
});
t("matris formu: ad, KDV ve en az bir satır zorunlu; 200 satır sınırı; aynı barkod iki satırda yok", () => {
  const axes = [{ name: "Renk", values: ["Kırmızı", "Mavi"] }];
  const rows = m.matrixRows(axes).map((a) => ({ attributes: a, barcode: "", sku: "", stock: "" }));
  assert.equal(m.matrixProblem({ name: "", vatRate: "20", axes, rows }), "Ana ürün adını yazın.");
  assert.equal(m.matrixProblem({ name: "T", vatRate: "", axes, rows }), "KDV oranını seçin.");
  assert.equal(m.matrixProblem({ name: "T", vatRate: "20", axes: [], rows: [] }), "En az bir özellik ve değer yazın.");
  const dup = rows.map((r) => ({ ...r, barcode: "111" }));
  assert.equal(m.matrixProblem({ name: "T", vatRate: "20", axes, rows: dup }), "Aynı barkod iki varyantta yazılamaz.");
  const many = Array.from({ length: 201 }, (_, i) => ({ attributes: [{ name: "No", value: String(i) }], barcode: "", sku: "", stock: "" }));
  assert.equal(m.matrixProblem({ name: "T", vatRate: "20", axes, rows: many }), "Bir seferde en çok 200 varyant oluşturulabilir.");
  assert.equal(m.matrixProblem({ name: "T", vatRate: "20", axes, rows }), null);
});
t("matris gövdesi: ortak KDV/fiyat, satırda yalnız dolu alanlar; stok tamsayı", () => {
  const body = m.generateBody({ vatRate: "20", price: "199,90" }, [
    { attributes: red, sku: " S1 ", barcode: "", stock: "5" },
    { attributes: [{ name: "Renk", value: "Mavi" }], sku: "", barcode: "869", stock: "" },
  ]);
  assert.deepEqual(body, { common: { vat_rate: 20, price: "199.90" }, variants: [
    { attributes: red, sku: "S1", initial_stock: 5 },
    { attributes: [{ name: "Renk", value: "Mavi" }], barcode: "869" },
  ] });
  assert.deepEqual(m.generateBody({ vatRate: "10", price: "" }, []).common, { vat_rate: 10 });
});
t("matris sonucu: oluşan/düşen sayısı ve uyarılar Türkçe", () => {
  const s = m.generateSummary({ created: [{ product_id: "a", warnings: [{ code: "BARCODE_DUPLICATE" }] }, { product_id: "b" }], failed: [{ index: 2, code: "SKU_TAKEN", detail: "Bu stok kodu (SKU) başka bir üründe kullanılıyor." }] });
  assert.equal(s.created, 2);
  assert.equal(s.failed, 1);
  assert.match(s.text, /2 varyant oluşturuldu/);
  assert.match(s.text, /1 varyant oluşturulamadı/);
});

const sugNew = { id: "s1", source: "model_code", model_code: "TY-55", name: "Basic Tişört", products: [
  { id: "p1", name: "Basic Tişört Kırmızı M", sku: "", barcode: "", variant_text: "Kırmızı / M", attributes: red },
  { id: "p2", name: "Basic Tişört Mavi M", sku: "", barcode: "", variant_text: "Mavi / M", attributes: [{ name: "Renk", value: "Mavi" }, { name: "Beden", value: "M" }] },
] };
const sugInto = { ...sugNew, id: "s2", target_group_id: "g7", target_group_name: "Basic" };
t("öneri kaynağı Türkçe", () => {
  assert.equal(m.suggestionSource(sugNew), "Kanal model kodu TY-55");
  assert.equal(m.suggestionSource({ source: "woo_parent" }), "WooCommerce üst ürün");
  assert.equal(m.suggestionSource({ source: "name" }), "Benzer ad");
});
t("öneri kabulü: yeni ana ürün → POST /product-groups (ad, kod, variants)", () => {
  const r = m.acceptSuggestion(sugNew);
  assert.equal(r.path, "/product-groups");
  assert.deepEqual(r.body, { name: "Basic Tişört", model_code: "TY-55", variants: [{ product_id: "p1", attributes: red }, { product_id: "p2", attributes: sugNew.products[1].attributes }] });
});
t("öneri kabulü: var olan ana ürüne → /product-groups/{id}/link; seçilmeyen kart çıkarılır", () => {
  const r = m.acceptSuggestion(sugInto, { exclude: ["p2"] });
  assert.equal(r.path, "/product-groups/g7/link");
  assert.deepEqual(r.body, { items: [{ product_id: "p1", attributes: red }] });
  assert.equal(m.acceptSuggestion(sugNew, { exclude: ["p1", "p2"] }), null);
});

t("bağla gövdesi: var olan ana ürüne ya da yeni adla", () => {
  assert.deepEqual(m.linkRequest({ groupId: "g1", productId: "p1", attributes: red, move: true }), { path: "/product-groups/g1/link", body: { items: [{ product_id: "p1", attributes: red }], move: true } });
  assert.deepEqual(m.linkRequest({ newName: "  Kupa ", productId: "p1", attributes: [] }), { path: "/product-groups", body: { name: "Kupa", variants: [{ product_id: "p1", attributes: [] }] } });
  assert.equal(m.linkRequest({ newName: " ", productId: "p1", attributes: [] }), null);
});

t("hata metni: sunucu Türkçe metni; VARIANT_IN_OTHER_GROUP taşıma onayı ister; paket kapısı nötr", () => {
  assert.equal(m.variantError({ code: "VARIANT_DUPLICATE", message: "Bu ana üründe aynı özelliklere sahip başka bir varyant var." }).text, "Bu ana üründe aynı özelliklere sahip başka bir varyant var.");
  assert.equal(m.variantError({ code: "VARIANT_IN_OTHER_GROUP", message: "x" }).needsMove, true);
  assert.equal(m.variantError({ status: 402, code: "PLAN_LIMIT_REACHED", message: "" }).text, "Bu işlem şu an kullanılamıyor.");
  assert.equal(m.variantError(null).text, "İşlem tamamlanamadı. Tekrar deneyin.");
});

t("birleşim anahtarı sunucu gibi (sıralı, katlanmış); var olan ana üründe yalnız yeni birleşimler", () => {
  assert.equal(m.variantKey([{ name: "Renk", value: "Kırmızı" }, { name: "Beden", value: "M" }]), "beden=m|renk=kirmizi");
  const rows = m.matrixRows([{ name: "Renk", values: ["Kırmızı", "Mavi"] }, { name: "Beden", values: ["S"] }]);
  const fresh = m.newCombinations(rows, [{ attributes: [{ name: "renk", value: "KIRMIZI" }, { name: "Beden", value: "s" }] }]);
  assert.deepEqual(fresh, [[{ name: "Renk", value: "Mavi" }, { name: "Beden", value: "S" }]]);
});

console.log(`\n${n} test geçti`);
