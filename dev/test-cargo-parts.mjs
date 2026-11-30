// Birim testi: src/cargo-parts.ts — kendi kargomuzda barkod ve koli (kullanıcı kararları 30 Kas; sunucu kendi-kargo-koli f7feeef08).
// İlk gönderi N koli tek takip no; "Yeni barkod (ayrı gönderi)" kendi koli adediyle; her barkodda "Koli ekle/değiştir" (iptal + yeniden aç).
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

const woo = { status: "processing", channel: "woocommerce", total_parcels: null };

t("barkod satırları: sırayla, barkod başına koli; tek barkodda 'Takip no'", () => {
  assert.deepEqual(m.partRows({ ...woo }, "woocommerce", true), []);
  assert.deepEqual(m.partRows({ ...woo, cargo_tracking: "HJ1", total_parcels: 3 }, "woocommerce", true).map((r) => [r.barcode, r.title, r.parcels]), [["HJ1", "Takip no", 3]]);
  const two = m.partRows({ ...woo, cargo_barcodes: [{ barcode: "HJ1", created_at: "2026-11-29T10:00:00Z", total_parcels: 2 }, { barcode: " HJ2 " }, { barcode: "HJ1" }, { barcode: "" }] }, "woocommerce", true);
  assert.deepEqual(two.map((r) => [r.barcode, r.title, r.parcels]), [["HJ1", "1. barkod", 2], ["HJ2", "2. barkod", 1]]);
  assert.equal(two[0].createdAt, "2026-11-29T10:00:00Z");
  // Koli bilgisi yoksa (sözleşme kapalı / eski sunucu) satır adı eskisi gibi
  assert.deepEqual(m.partRows({ ...woo, cargo_barcodes: [{ barcode: "A" }, { barcode: "B" }] }, "woocommerce", false).map((r) => r.title), ["1. koli", "2. koli"]);
  for (const ch of ["trendyol", "hepsiburada", "n11", "idefix", "pazarama"]) assert.deepEqual(m.partRows({ cargo_barcodes: [{ barcode: "X" }] }, ch, true), [], ch);
});

t("özet: tek barkod 'N koli · tek takip numarası', çok barkod 'N koli · B barkod'", () => {
  assert.equal(m.parcelSummary({ ...woo, cargo_barcodes: [{ barcode: "A", total_parcels: 3 }] }, "woocommerce"), "3 koli · tek takip numarası");
  assert.equal(m.parcelSummary({ ...woo, cargo_barcodes: [{ barcode: "A", total_parcels: 3 }, { barcode: "B" }] }, "woocommerce"), "4 koli · 2 barkod");
  assert.equal(m.parcelSummary({ ...woo }, "woocommerce"), "");
});

t("açılış: sözleşme bayrağı kapalıyken hiçbir yerde açılmaz; açıkken kurallar", () => {
  assert.equal(m.OWN_CARGO_PARCELS_ENABLED, true); // canlıda 0fc2500c7
  assert.equal(m.ownCargoSupported({ total_parcels: null }, "woocommerce"), true);
  assert.equal(m.ownCargoSupported({}, "woocommerce"), false);
  assert.equal(m.ownCargoRules({ total_parcels: null }, "woocommerce", false).supported, false);
  const on = (o, ch) => m.ownCargoRules(o, ch, true);
  assert.equal(on({ total_parcels: null }, "woocommerce").supported, true);
  assert.equal(on({}, "woocommerce").supported, false);
  assert.equal(on({ total_parcels: 1 }, "trendyol").supported, false);
  const withShip = { status: "processing", total_parcels: 2, cargo_barcodes: [{ barcode: "A", total_parcels: 2 }] };
  assert.equal(on(withShip, "woocommerce").newShipment, true);
  assert.equal(on({ ...withShip, cargo_provider: "yurtici" }, "woocommerce").newShipment, false);
  assert.equal(on({ ...withShip, status: "cancelled" }, "woocommerce").newShipment, false);
  assert.equal(on({ status: "processing", total_parcels: null }, "woocommerce").newShipment, false);
  assert.equal(on(withShip, "woocommerce").changeParcels, true);
  assert.equal(on({ ...withShip, status: "deleted" }, "woocommerce").changeParcels, false);
});

t("gönderi gövdesi ve onaylar", () => {
  assert.equal(m.OWN_CARGO_PARCEL_MAX, 20);
  assert.deepEqual(m.shipmentBody(3), { total_parcels: 3 });
  assert.deepEqual(m.shipmentBody(25, true), { total_parcels: 20, new_shipment: true });
  assert.deepEqual(m.shipmentBody(0, true), { total_parcels: 1, new_shipment: true });
  assert.equal(m.createConfirmText(1), "Sipariş için kargo firmasında gönderi açılır ve barkod üretilir.");
  assert.equal(m.createConfirmText(3), "Sipariş için kargo firmasında 3 kolili tek gönderi açılır; tüm koliler aynı takip numarasını taşır.");
  const ns = m.newShipmentConfirm(2);
  assert.deepEqual(ns, { title: "Ayrı gönderi açılsın mı?", message: "Bu sipariş için 2 kolili ayrı bir gönderi açılır; ayrı bir takip numarası oluşur.", confirmLabel: "Barkod oluştur" });
  assert.equal(m.newShipmentConfirm(1).message, "Bu sipariş için ayrı bir gönderi açılır; ayrı bir takip numarası oluşur.");
});

t("gönderi sonuçları: ilk gönderi, açık gönderi, Yurtiçi'de ayrı gönderi yok, ayrı gönderi eklenir", () => {
  assert.deepEqual(m.createShipmentResult({ success: true, barcode: "HJ1", total_parcels: 3 }), { kind: "success", text: "Gönderi oluşturuldu: HJ1 (3 koli)" });
  assert.deepEqual(m.createShipmentResult({ success: true, barcode: "HJ1", total_parcels: 1 }), { kind: "success", text: "Gönderi oluşturuldu: HJ1" });
  assert.deepEqual(m.createShipmentResult({ success: false, code: "SHIPMENT_EXISTS", barcode: "HJ9" }), { kind: "info", text: "Bu siparişin açık gönderisi zaten var (HJ9)." });
  assert.deepEqual(m.createShipmentResult({ success: false, code: "NEW_SHIPMENT_UNSUPPORTED" }), { kind: "info", text: "Bu kargo firmasında ayrı gönderi açılamıyor; koli adedini mevcut gönderide değiştirin." });
  assert.deepEqual(m.createShipmentResult({ success: false, code: "CLOSED_ORDER" }), { kind: "error", text: "İptal edilmiş, silinmiş ya da iade edilmiş siparişe kargo gönderisi açılamaz." });
  assert.equal(m.createShipmentResult({ success: false, code: "SHIPMENT_EXISTS", message: "Açık gönderi var; ek koli ya da ayrı gönderi için web panelini kullanın." }).text, "Açık gönderi var; ek koli ya da ayrı gönderi için web panelini kullanın.");
  assert.equal(m.firstParcels({ cargo_pending_parcels: 4 }), 4);
  assert.equal(m.firstParcels({ cargo_pending_parcels: 0 }), 1);
  assert.equal(m.firstParcels({ cargo_pending_parcels: 99 }), 1);
  assert.equal(m.firstParcels({}), 1);
  // PM 30 Kas (yayın 14): alan yoksa ilk gönderi total_parcels ya da 1
  assert.equal(m.firstParcels({ total_parcels: 3 }), 3);
  assert.equal(m.firstParcels({ total_parcels: 3, cargo_pending_parcels: 5 }), 5);
  assert.deepEqual(m.createShipmentResult({ success: false, in_progress: true }), { kind: "info", text: "Bu sipariş için kargo oluşturma sürüyor." });
  assert.deepEqual(m.createShipmentResult({ success: false, message: "Adres eksik" }), { kind: "error", text: "Adres eksik" });
  const o = { ...woo, cargo_barcodes: [{ barcode: "HJ1", total_parcels: 2 }], cargo_tracking: "HJ1" };
  const r = m.newShipmentResult(o, { success: true, barcode: "HJ2", total_parcels: 3 }, "2026-11-30T10:00:00Z");
  assert.equal(r.kind, "success");
  assert.equal(r.text, "Ayrı gönderi açıldı: HJ2 (3 koli)");
  assert.equal(r.barcode, "HJ2");
  assert.deepEqual(r.patch, { cargo_barcodes: [{ barcode: "HJ1", total_parcels: 2 }, { barcode: "HJ2", created_at: "2026-11-30T10:00:00Z", total_parcels: 3 }], cargo_tracking: "HJ2" });
  const legacy = m.newShipmentResult({ ...woo, cargo_tracking: "HJ1", total_parcels: 2 }, { success: true, barcode: "HJ2", total_parcels: 1 }, "t");
  assert.deepEqual(legacy.patch.cargo_barcodes.map((b) => [b.barcode, b.total_parcels]), [["HJ1", 2], ["HJ2", 1]]);
  const no = m.newShipmentResult(o, { success: false, code: "NEW_SHIPMENT_UNSUPPORTED" }, "t");
  assert.deepEqual([no.kind, no.patch, no.barcode], ["info", null, ""]);
});

t("koli ekle/değiştir: barkod bazlı gövde, onay, sonuç ve hata metinleri", () => {
  assert.equal(m.changeParcelsPath("o/1"), "/orders/o%2F1/shipment/parcels");
  assert.deepEqual(m.changeParcelsBody("HJ1", 4), { barcode: "HJ1", total_parcels: 4 });
  const c = m.changeParcelsConfirm("HJ1", 4);
  assert.equal(c.title, "Koli adedi 4 olsun mu?");
  assert.equal(c.message, "HJ1 gönderisi iptal edilip 4 koliyle yeniden açılır; yeni takip numarası oluşur (HJ1 geçersiz olur, etiketleri yeniden basın). Kargo teslim aldıysa yapılamaz.");
  assert.equal(c.confirmLabel, "Gönderiyi yeniden aç");
  const o = { ...woo, cargo_barcodes: [{ barcode: "HJ1", total_parcels: 2 }, { barcode: "HJ2", total_parcels: 1 }], cargo_tracking: "HJ2" };
  const r = m.changeParcelsResult(o, "HJ1", { success: true, barcode: "HJ3", total_parcels: 4, replaced_barcode: "HJ1" });
  assert.equal(r.kind, "success");
  assert.equal(r.text, "Koli adedi 4: gönderi yeniden açıldı (yeni takip no HJ3). Etiketleri yeniden basın.");
  assert.deepEqual(r.patch.cargo_barcodes.map((b) => [b.barcode, b.total_parcels]), [["HJ3", 4], ["HJ2", 1]]);
  assert.equal(r.patch.cargo_tracking, "HJ3");
  assert.deepEqual(m.changeParcelsResult(o, "HJ1", { id: "o1" }), { kind: "error", text: "Koli adedi değiştirilemedi.", patch: null });
  assert.equal(m.changeParcelsError({ status: 404, message: "" }), "Bu barkod siparişte bulunamadı; sayfayı yenileyin.");
  assert.equal(m.changeParcelsError({ status: 409, message: "Gönderi kargoya verilmiş." }), "Gönderi kargoya verilmiş.");
  assert.equal(m.changeParcelsError({ status: 409, message: "" }), "Gönderi iptal edilemedi; kargo teslim almış ya da başka bir kargo işlemi sürüyor olabilir. Eski gönderi korunur.");
  assert.equal(m.changeParcelsError({ status: 502, message: "" }), "Eski gönderi iptal edildi ama yeni gönderi açılamadı. Sayfayı yenileyip yeni barkod oluşturun.");
  assert.equal(m.changeParcelsError({ status: 400, message: "Açık gönderi yok." }), "Açık gönderi yok.");
  assert.equal(m.changeParcelsError({ status: 500, message: "Sunucu hatası (500)" }), "Koli adedi değiştirilemedi.");
});

// PM 30 Kas (yayın 14): bekleyen koli adedi. Koli değişiminde yeniden açma düşerse (502) istenen adet cargo_pending_parcels'ta bekler.
t("bekleyen koli: ayrı gönderi sayacı, 502 sonrası yerel yansıma", () => {
  const open = { status: "processing", total_parcels: 2, cargo_barcodes: [{ barcode: "A", total_parcels: 2 }] };
  assert.equal(m.newShipmentStart(open), 1);
  assert.equal(m.newShipmentStart({ ...open, cargo_pending_parcels: 4 }), 4);
  assert.equal(m.newShipmentStart({ ...open, cargo_pending_parcels: 0 }), 1);
  const o = { status: "processing", cargo_barcodes: [{ barcode: "A", total_parcels: 2 }, { barcode: "B", total_parcels: 1 }], cargo_tracking: "B" };
  assert.deepEqual(m.after502(o, "A", 5), { cargo_barcodes: [{ barcode: "B", total_parcels: 1 }], cargo_tracking: "B", cargo_pending_parcels: 5 });
  assert.deepEqual(m.after502({ status: "processing", cargo_barcodes: [{ barcode: "A", total_parcels: 2 }], cargo_tracking: "A" }, "A", 3), { cargo_barcodes: [], cargo_tracking: "", cargo_pending_parcels: 3 });
  // Açık barkod kalmadıysa "Barkod oluştur" sayacı bekleyen adetle başlar
  assert.equal(m.firstParcels({ cargo_barcodes: [], cargo_tracking: "", cargo_pending_parcels: 3 }), 3);
});

console.log(`\n${n} test geçti`);
