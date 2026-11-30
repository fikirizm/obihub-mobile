// Birim testi: src/parcels.ts — çok kolili etiket (PM 30 Kas; sunucu hb-coklu-koli 21329db33; web HbParcelControl.jsx,
// orders/hbLabelResult.js, orders/productLabel.js). Çalıştırma: node dev/test-parcels.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/parcels.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("ürünlü etiket yolu ve varsayılan koli adedi", () => {
  assert.equal(m.PARCEL_MAX, 50);
  assert.equal(m.productLabelPath("o/1", {}), "/orders/o%2F1/product-label/pdf");
  assert.equal(m.productLabelPath("o1", { parcels: 3 }), "/orders/o1/product-label/pdf?parcels=3");
  assert.equal(m.productLabelPath("o1", { parcels: 1, variant: "shared" }), "/orders/o1/product-label/pdf?variant=shared");
  assert.equal(m.productLabelPath("o1", { parcels: 99, variant: "shared" }), "/orders/o1/product-label/pdf?variant=shared&parcels=50");
  assert.equal(m.defaultParcels({ hb_parcel_count: 3 }), 3);
  assert.equal(m.defaultParcels({ trendyol_parcel_count: "2" }), 2);
  assert.equal(m.defaultParcels({ hb_parcel_count: null }), 1);
  assert.equal(m.defaultParcels({ hb_parcel_count: 120 }), 50);
  assert.equal(m.clampParcels(0), 1);
  assert.equal(m.clampParcels(51), 50);
  assert.equal(m.clampParcels(NaN), 1);
});

t("sunucu desteği: alan yoksa koli seçimi gizli; kanal ürünlü etiket kullanıyorsa açık", () => {
  assert.equal(m.parcelSupported({}), false);
  assert.equal(m.parcelSupported({ hb_parcel_count: null }), true);
  assert.equal(m.parcelSupported({ trendyol_parcel_count: null }), true);
  assert.equal(m.showParcelPicker({ hb_parcel_count: null }, "trendyol", "product"), true);
  assert.equal(m.showParcelPicker({ hb_parcel_count: null }, "hepsiburada", "product"), true);
  assert.equal(m.showParcelPicker({ hb_parcel_count: null }, "hepsiburada", "marketplace"), false);
  assert.equal(m.showParcelPicker({ hb_parcel_count: null }, "idefix", "shared"), true);
  assert.equal(m.showParcelPicker({ hb_parcel_count: null }, "woocommerce", "original"), false);
  assert.equal(m.showParcelPicker({}, "trendyol", "product"), false);
  assert.equal(m.parcelHint(1), "");
  assert.equal(m.parcelHint(3), "Her koli için bir sayfa basılır (Koli 1/3 …). Bu bir sıra etiketidir, kargo barkodu yerine geçmez.");
});

t("HB koli kartı: düzenlenebilir, öneri uyarısı, yönlendirme", () => {
  const info = { package_number: "P1", cargo_company: "HepsiJET", editable: true, item_quantity: 25, parcel_count: 1, total_deci: 27.5, suggest_more: true, max: 50 };
  const v = m.hbParcelView(info);
  assert.deepEqual([v.editable, v.count, v.max], [true, 1, 50]);
  assert.equal(v.suggest, "Bu pakette 25 ürün (27,5 desi) var ama tek koli görünüyor. Birden çok koliye bölecekseniz adedi artırın.");
  assert.equal(v.footer, "HepsiJET · etiket her koli için ayrı basılır");
  assert.equal(m.hbParcelView({ ...info, suggest_more: false }).suggest, "");
  assert.equal(m.hbParcelView({ ...info, total_deci: 0 }).suggest, "Bu pakette 25 ürün var ama tek koli görünüyor. Birden çok koliye bölecekseniz adedi artırın.");
  const ro = m.hbParcelView({ editable: false, cargo_company: "Aras", parcel_count: 2, guidance: "Bu kargo firması (Aras) için koli adedi Hepsiburada satıcı panelinden değiştirilir.", panel_url: "https://merchant.hepsiburada.com" });
  assert.deepEqual([ro.editable, ro.count, ro.guidance, ro.panelUrl], [false, 2, "Bu kargo firması (Aras) için koli adedi Hepsiburada satıcı panelinden değiştirilir.", "https://merchant.hepsiburada.com"]);
  assert.equal(m.hbParcelView({ editable: false, panel_url: "javascript:alert(1)" }).panelUrl, "");
  assert.equal(m.hbParcelView(null), null);
});

t("HB koli kaydı: gövde, başarı ve hata metinleri", () => {
  assert.deepEqual(m.parcelBody(3), { parcel_count: 3 });
  assert.equal(m.parcelSavedText({ parcel_count: 3 }), "Koli adedi 3 olarak Hepsiburada'ya iletildi. Etiket her koli için ayrı basılır.");
  assert.equal(m.parcelErrorText({ status: 409, message: "Bu kargo firması için koli adedi panelden değiştirilir." }), "Bu kargo firması için koli adedi panelden değiştirilir.");
  assert.equal(m.parcelErrorText({ status: 400, message: "" }), "Koli adedi 1 ile 50 arasında olmalı.");
  assert.equal(m.parcelErrorText({ status: 502, message: "Sunucu hatası (502)" }), "Hepsiburada koli adedini kabul etmedi; birkaç dakika sonra tekrar deneyin.");
  assert.equal(m.parcelErrorText({ status: 403, message: "Bu işlem için yetkiniz yok." }), "Bu işlem için yetkiniz yok.");
});

t("HB etiket kararı: PDF / bağlantı / ZPL / koli hatası / yedek etiket", () => {
  assert.deepEqual(m.decideHbLabel({ file_url: "https://x/l.pdf" }, null, {}), { kind: "url", url: "https://x/l.pdf" });
  assert.equal(m.decideHbLabel({ file_url: "http://x/l.pdf" }, null, {}).kind, "fallback");
  assert.deepEqual(m.decideHbLabel({ data_base64: "JVBERi0xLjQ" }, null, {}), { kind: "pdf", data: "JVBERi0xLjQ" });
  const z = m.decideHbLabel({ zpl: "^XA..^XZ^XA..^XZ", parcel_count: 2 }, null, { channel_order_id: "HB-9/1" });
  assert.equal(z.kind, "zpl");
  assert.equal(z.fileName, "hepsiburada-HB-91-etiket.zpl");
  assert.equal(z.message, "Hepsiburada etiketi yalnız ZPL olarak verdi (2 koli). ZPL yazıcı bağlı değil: dosyayı paylaşıp ZPL yazıcınıza gönderin ya da etiketleri Hepsiburada panelinden PDF olarak basın.");
  assert.equal(m.decideHbLabel({ zpl: "^XA^XZ^XA^XZ^XA^XZ" }, null, {}).message.includes("(3 koli)"), true);
  assert.deepEqual(m.decideHbLabel(null, { status: 502, message: "3 koli etiketi birleştirilemedi" }, {}), { kind: "error", message: "3 koli etiketi birleştirilemedi" });
  const multi = m.decideHbLabel(null, { status: 500, message: "zaman aşımı" }, { hb_parcel_count: 2 });
  assert.equal(multi.kind, "error");
  assert.ok(multi.message.startsWith("Bu paket 2 koli;"));
  assert.deepEqual(m.decideHbLabel(null, { message: "zaman aşımı" }, { hb_parcel_count: 1 }), { kind: "fallback", message: "Hepsiburada etiketi yerine ObiHub etiketi yazdırıldı. API hata: zaman aşımı" });
  assert.equal(m.decideHbLabel({ success: false }, null, {}).message, "Hepsiburada etiketi yerine ObiHub etiketi yazdırıldı.");
});

console.log(`\n${n} test geçti`);
