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
t("koli listesi: barkodlar sırayla, tek barkodda 'Kargo barkodu', çoklu barkodda 'N. koli'", () => {
  assert.deepEqual(m.partRows({ ...woo }, "woocommerce"), []);
  assert.deepEqual(m.partRows({ ...woo, cargo_tracking: "HJ1" }, "woocommerce").map((r) => [r.barcode, r.title]), [["HJ1", "Kargo barkodu"]]);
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

console.log(`\n${n} test geçti`);
