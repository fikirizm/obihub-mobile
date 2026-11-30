// Birim testi: src/cargo-parts.ts — aynı sipariş için ek kargo barkodu ("2. koli"). Web CargoLabelSidebar handleCreateNewBarcode:
// POST /hepsijet/create-shipment/{id} → {success, barcode, message}; cargo_barcodes[] sona eklenir, cargo_tracking son barkod.
// Pazaryerleri (Trendyol, Hepsiburada, N11, Idefix, Pazarama) kendi kargosunu kullanır: ek koli yok (N11 "Etiketi hazırla" ayrı).
// Çalıştırma: node dev/test-cargo-parts.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/cargo-parts.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const woo = { status: "processing", channel: "woocommerce" };
t("koli listesi: barkodlar sırayla, tek barkodda 'Takip no', çoklu barkodda 'N. koli'", () => {
  assert.deepEqual(m.partRows({ ...woo }, "woocommerce"), []);
  assert.deepEqual(m.partRows({ ...woo, cargo_tracking: "HJ1" }, "woocommerce").map((r) => [r.barcode, r.title]), [["HJ1", "Takip no"]]);
  const two = m.partRows({ ...woo, cargo_barcodes: [{ barcode: "HJ1", created_at: "2026-11-29T10:00:00Z" }, { barcode: " HJ2 " }, { barcode: "HJ1" }, { barcode: "" }], cargo_tracking: "HJ2" }, "woocommerce");
  assert.deepEqual(two.map((r) => [r.barcode, r.title]), [["HJ1", "1. koli"], ["HJ2", "2. koli"]]);
  assert.equal(two[0].createdAt, "2026-11-29T10:00:00Z");
  assert.deepEqual(m.partRows({ status: "processing", cargo_barcodes: [{ barcode: "X" }] }, "trendyol"), []);
  for (const ch of ["hepsiburada", "n11", "idefix", "pazarama"]) assert.deepEqual(m.partRows({ cargo_barcodes: [{ barcode: "X" }] }, ch), [], ch);
  assert.equal(m.partRows({ ...woo, cargo_tracking: "HJ9" }, "website").length, 1);
});

t("yeni koli: yalnız barkodu olan, açık, pazaryeri dışı siparişte", () => {
  assert.equal(m.canAddPart({ ...woo, cargo_tracking: "HJ1" }, "woocommerce"), true);
  assert.equal(m.canAddPart({ ...woo }, "woocommerce"), false); // ilk barkod "Gönderi oluştur" ile
  assert.equal(m.canAddPart({ status: "cancelled", cargo_tracking: "HJ1" }, "woocommerce"), false);
  assert.equal(m.canAddPart({ status: "deleted", cargo_tracking: "HJ1" }, "website"), false);
  assert.equal(m.canAddPart({ status: "shipped", cargo_tracking: "HJ1" }, "website"), true);
  assert.equal(m.canAddPart({ status: "processing", cargo_barcodes: [{ barcode: "X" }] }, "n11"), false);
});

t("onay metni sıradaki koli numarasını söyler", () => {
  const c = m.addPartConfirm(1);
  assert.equal(c.title, "Yeni koli eklensin mi?");
  assert.equal(c.message, "Bu sipariş için 2. koli barkodu oluşturulacak ve kargoya ayrı gönderilir.");
  assert.equal(c.confirmLabel, "Barkod oluştur");
  assert.ok(m.addPartConfirm(3).message.includes("4. koli"));
});

t("sonuç: başarıda barkod sona eklenir, takip no son barkod; sürüyor ve hata", () => {
  const o = { ...woo, cargo_barcodes: [{ barcode: "HJ1" }], cargo_tracking: "HJ1" };
  const r = m.newPartResult(o, { success: true, barcode: "HJ2" }, "2026-11-30T10:00:00Z");
  assert.equal(r.kind, "success");
  assert.equal(r.barcode, "HJ2");
  assert.equal(r.text, "2. koli barkodu oluşturuldu: HJ2");
  assert.deepEqual(r.patch, { cargo_barcodes: [{ barcode: "HJ1" }, { barcode: "HJ2", created_at: "2026-11-30T10:00:00Z" }], cargo_tracking: "HJ2" });
  // Yalnız cargo_tracking olan eski kayıt: önce o barkod listeye alınır, sıra korunur.
  const legacy = m.newPartResult({ ...woo, cargo_tracking: "HJ1" }, { success: true, barcode: "HJ2" }, "t");
  assert.deepEqual(legacy.patch.cargo_barcodes.map((b) => b.barcode), ["HJ1", "HJ2"]);
  const busy = m.newPartResult(o, { success: false, in_progress: true, message: "" }, "t");
  assert.deepEqual([busy.kind, busy.text, busy.patch], ["info", "Bu sipariş için barkod oluşturma sürüyor; birazdan yenileyin.", null]);
  const err = m.newPartResult(o, { success: false, message: "Adres eksik" }, "t");
  assert.deepEqual([err.kind, err.text, err.barcode], ["error", "Adres eksik", ""]);
  assert.equal(m.newPartResult(o, null, "t").text, "Yeni barkod oluşturulamadı.");
  const noCode = m.newPartResult(o, { success: true, message: "Gönderi oluşturuldu" }, "t");
  assert.deepEqual([noCode.kind, noCode.barcode, noCode.patch], ["success", "", null]);
});

t("kullanıcı kararı 30 Kas: ayrı takip numaralı ek gönderi kapalı (tek takip no + koli adedi beklenir)", () => {
  assert.equal(m.SEPARATE_PART_SHIPMENT, false);
});

// PM 30 Kas (sunucu kendi-kargo-koli 11e104db4): kendi kargomuzda tek gönderi, aynı takip numarasıyla N koli (1–20).
t("kendi kargo koli: sözleşme değişene dek kapalı (PM 30 Kas); kural sunucu alanı + pazaryeri dışı", () => {
  assert.equal(m.OWN_CARGO_PARCEL_MAX, 20);
  assert.equal(m.OWN_CARGO_PARCELS_ENABLED, false);
  assert.equal(m.ownCargoSupported({ total_parcels: null }, "woocommerce"), false);
  assert.equal(m.ownCargoSupported({ total_parcels: 2 }, "website"), false);
  assert.equal(m.ownCargoSupported({}, "woocommerce"), false);
  for (const ch of ["trendyol", "hepsiburada", "n11", "idefix", "pazarama"]) assert.equal(m.ownCargoSupported({ total_parcels: 1 }, ch), false, ch);
  assert.equal(m.ownParcels({ total_parcels: 3 }), 3);
  assert.equal(m.ownParcels({ total_parcels: null }), 1);
  assert.equal(m.ownParcels({ total_parcels: 40 }), 20);
  assert.equal(m.parcelInfo({ total_parcels: 3 }), "3 koli · tek takip numarası");
  assert.equal(m.parcelInfo({ total_parcels: null }), "1 koli · tek takip numarası");
});

t("gönderi açma: gövde, onay ve sonuç (SHIPMENT_EXISTS, sürüyor)", () => {
  assert.deepEqual(m.shipmentBody(3), { total_parcels: 3 });
  assert.deepEqual(m.shipmentBody(25), { total_parcels: 20 });
  assert.equal(m.createConfirmText(1), "Sipariş için kargo firmasında gönderi açılır ve barkod üretilir.");
  assert.equal(m.createConfirmText(3), "Sipariş için kargo firmasında 3 kolili tek gönderi açılır; tüm koliler aynı takip numarasını taşır.");
  assert.deepEqual(m.createShipmentResult({ success: true, barcode: "HJ1", total_parcels: 3 }), { kind: "success", text: "Gönderi oluşturuldu: HJ1 (3 koli)" });
  assert.deepEqual(m.createShipmentResult({ success: true, barcode: "HJ1", total_parcels: 1 }), { kind: "success", text: "Gönderi oluşturuldu: HJ1" });
  assert.deepEqual(m.createShipmentResult({ success: true, message: "Tamam" }), { kind: "success", text: "Tamam" });
  assert.deepEqual(m.createShipmentResult({ success: false, code: "SHIPMENT_EXISTS", barcode: "HJ9", message: "Bu siparişin açık gönderisi var." }), { kind: "info", text: "Bu siparişin açık gönderisi var." });
  assert.equal(m.createShipmentResult({ success: false, code: "SHIPMENT_EXISTS", barcode: "HJ9" }).text, "Bu siparişin açık gönderisi zaten var (HJ9).");
  assert.deepEqual(m.createShipmentResult({ success: false, in_progress: true }), { kind: "info", text: "Bu sipariş için kargo oluşturma sürüyor." });
  assert.deepEqual(m.createShipmentResult({ success: false, message: "Adres eksik" }), { kind: "error", text: "Adres eksik" });
});

t("koli adedini değiştir: onay, sonuç ve hata metinleri", () => {
  const c = m.changeParcelsConfirm(4);
  assert.equal(c.title, "Koli adedi 4 olsun mu?");
  assert.equal(c.message, "Mevcut gönderi iptal edilip 4 koliyle yeniden açılır; yeni takip numarası oluşur. Kargo teslim aldıysa yapılamaz.");
  assert.equal(c.confirmLabel, "Gönderiyi yeniden aç");
  assert.equal(m.changeParcelsPath("o/1"), "/orders/o%2F1/shipment/parcels");
  const r = m.changeParcelsResult({ success: true, barcode: "HJ2", total_parcels: 4, replaced_barcode: "HJ1" });
  assert.deepEqual(r, { kind: "success", text: "Koli adedi 4: gönderi yeniden açıldı (yeni takip no HJ2).", patch: { cargo_barcodes: [{ barcode: "HJ2" }], cargo_tracking: "HJ2", total_parcels: 4 } });
  assert.deepEqual(m.changeParcelsResult({ id: "o1", status: "processing" }), { kind: "error", text: "Koli adedi değiştirilemedi.", patch: null });
  assert.equal(m.changeParcelsResult({ success: false, message: "x" }).text, "x");
  assert.equal(m.changeParcelsError({ status: 409, message: "Gönderi iptal edilemedi; kargo teslim almış olabilir." }), "Gönderi iptal edilemedi; kargo teslim almış olabilir.");
  assert.equal(m.changeParcelsError({ status: 409, message: "" }), "Gönderi iptal edilemedi; kargo teslim almış olabilir. Eski gönderi korunur.");
  assert.equal(m.changeParcelsError({ status: 502, message: "" }), "Eski gönderi iptal edildi ama yeni gönderi açılamadı. \"Gönderi oluştur\" ile yeniden açın.");
  assert.equal(m.changeParcelsError({ status: 400, message: "Açık gönderi yok." }), "Açık gönderi yok.");
  assert.equal(m.changeParcelsError({ status: 500, message: "Sunucu hatası (500)" }), "Koli adedi değiştirilemedi.");
});

console.log(`\n${n} test geçti`);
