// Birim testi: src/bizimhesap-transfer.ts (BizimHesap Yayın A; web components/sales/BizimHesapTransferCard.jsx).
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
const m = await load("bizimhesap-transfer.ts");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const NOW = Date.parse("2026-11-28T12:00:00Z");
const ago = (min) => new Date(NOW - min * 60000).toISOString();

t("belirsiz: işaretli ya da 10 dk'dan eski gönderim kilidi; guid varsa değil", () => {
  assert.equal(m.bizimhesapUncertain({ bizimhesap_state: "uncertain" }, NOW), true);
  assert.equal(m.bizimhesapUncertain({ bizimhesap_state: "uncertain", bizimhesap_invoice_guid: "G" }, NOW), false);
  assert.equal(m.bizimhesapUncertain({ officialize_lock: { provider: "bizimhesap", phase: "creating", creating_at: ago(11) } }, NOW), true);
  assert.equal(m.bizimhesapUncertain({ officialize_lock: { provider: "bizimhesap", phase: "creating", at: ago(9) } }, NOW), false);
  assert.equal(m.bizimhesapUncertain({ officialize_lock: { provider: "parasut", phase: "creating", at: ago(30) } }, NOW), false);
  assert.equal(m.bizimhesapUncertain(null, NOW), false);
});
t("aktarıldı görünümü: gerçek kimlik, tarih (İstanbul), elle doğrulama, yalnız https bağlantı, uyarı", () => {
  const v = m.transferView({ bizimhesap_state: "transferred", bizimhesap_invoice_guid: "ABC-123", bizimhesap_transferred_at: "2026-11-28T09:05:00Z",
    bizimhesap_verified_manually: true, bizimhesap_invoice_url: "https://bizimhesap.com/fatura/ABC-123", bizimhesap_warning: "Müşteri adresi eksik aktarıldı." }, NOW);
  assert.equal(v.uncertain, false);
  assert.equal(v.state, "Aktarıldı");
  assert.deepEqual(v.facts, [["BizimHesap kimliği", "ABC-123"], ["Aktarım tarihi", "28.11.2026 12:05"], ["Doğrulama", "BizimHesap panelinden elle doğrulandı"]]);
  assert.equal(v.url, "https://bizimhesap.com/fatura/ABC-123");
  assert.equal(v.warning, "Müşteri adresi eksik aktarıldı.");
  assert.equal(v.sub, "Fatura BizimHesap'a aktarıldı. e-Fatura/e-Arşiv gönderimi BizimHesap panelinden yapılır.");
  const w = m.transferView({ bizimhesap_invoice_guid: "aktarildi:i1", bizimhesap_invoice_url: "javascript:alert(1)" }, NOW);
  assert.deepEqual(w.facts, []);
  assert.equal(w.url, null);
  assert.equal(w.warning, null);
});
t("belirsiz görünüm ve hiç ilgisiz fatura", () => {
  const v = m.transferView({ bizimhesap_state: "uncertain", bizimhesap_invoice_url: "https://x" }, NOW);
  assert.equal(v.uncertain, true);
  assert.equal(v.state, "Sonuç belirsiz");
  assert.deepEqual(v.facts, []);
  assert.equal(v.url, null);
  assert.match(v.note, /^BizimHesap'ta oluşup oluşmadığı doğrulanamadı\./);
  assert.equal(m.transferView({ status: "taslak" }, NOW), null);
});
t("işaretleme gövdesi ve kimlik kontrolü (sunucu kuralı)", () => {
  assert.deepEqual(m.resolveBody("created", "  G-1_a "), { outcome: "created", guid: "G-1_a" });
  assert.deepEqual(m.resolveBody("created", ""), { outcome: "created" });
  assert.deepEqual(m.resolveBody("not_created", "G"), { outcome: "not_created" });
  assert.equal(m.guidProblem(""), null);
  assert.equal(m.guidProblem("abc/def"), "BizimHesap fatura kimliği geçersiz: yalnız harf, rakam, - ve _ (en çok 128 karakter).");
  assert.equal(m.guidProblem("x".repeat(129)) !== null, true);
});
t("hata metni: sunucunun Türkçe metni; yoksa yedek", () => {
  assert.equal(m.resolveErrorText({ code: "BIZIMHESAP_NOT_UNCERTAIN", message: "Bu faturanın BizimHesap aktarımı belirsiz durumda değil; işaretlenecek bir şey yok." }), "Bu faturanın BizimHesap aktarımı belirsiz durumda değil; işaretlenecek bir şey yok.");
  assert.equal(m.resolveErrorText({ message: "Sunucu hatası (500)" }), "İşaretleme yapılamadı. Biraz sonra yeniden deneyin.");
});
t("eski sunucu: uç yoksa (404/405 kodsuz) Türkçe metin; alanlar yoksa kart çıkmaz", () => {
  const T = "Bu işlem sunucuda henüz kullanılamıyor. Durumu BizimHesap panelinden kontrol edin; güncelleme sonrası yeniden deneyin.";
  assert.equal(m.resolveErrorText({ status: 404, message: "Not Found" }), T);
  assert.equal(m.resolveErrorText({ status: 405, message: "Method Not Allowed" }), T);
  assert.equal(m.resolveErrorText({ status: 404, message: "Fatura bulunamadı" }), "Fatura bulunamadı");
  assert.equal(m.resolveErrorText({ status: 409, code: "BIZIMHESAP_NOT_UNCERTAIN", message: "x" }), "x");
  assert.equal(m.transferView({ id: "i", status: "gonderildi", invoice_number: "A1" }, NOW), null);
});
console.log(`${n} test geçti`);
