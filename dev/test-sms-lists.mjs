// Birim testi: src/sms-lists.ts (NetGSM kayıtlı alıcı listeleri; canlı 0eb54ea0c, docs/mobil-oturum-icin-notlar.md "NetGSM kayıtlı
// alıcı listeleri"). Çalıştırma: node dev/test-sms-lists.mjs  (obihub-mobile kökünden)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/sms-lists.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("liste adı 1–80 karakter (kırpılmış)", () => {
  assert.equal(m.listNameProblem("  "), "Liste adı boş olamaz.");
  assert.equal(m.listNameProblem("x".repeat(81)), "Liste adı en çok 80 karakter olabilir.");
  assert.equal(m.listNameProblem(" VIP müşteriler "), null);
});
t("kampanya gövdesi: list_id ile, recipients yok", () => {
  assert.deepEqual(m.listCampaignBody("r1", "Merhaba", false, "BRAND", true, "L1"),
    { request_id: "r1", text: "Merhaba", commercial: false, iys_filter: "NONE", consent_ack: false, list_id: "L1" });
  assert.deepEqual(m.listCampaignBody("r1", "Kampanya", true, "BRAND", true, "L1"),
    { request_id: "r1", text: "Kampanya", commercial: true, iys_filter: "BRAND", consent_ack: true, list_id: "L1" });
});
t("üye gövdesi: seçimden {phone, name}", () => {
  assert.deepEqual(m.membersFromSelection({ "+905551112233": "Elif", "+905321234567": "" }),
    [{ phone: "+905551112233", name: "Elif" }, { phone: "+905321234567", name: "" }]);
});
t("ekleme sonucu: eklenen / zaten listede / geçersiz / sınır nedeniyle eklenemeyen", () => {
  assert.deepEqual(m.addResultView({ added: 12, already: 3, invalid: 1, skipped: 0, count: 40, limit_reached: false }, "VIP"),
    { tone: "success", text: "VIP: 12 kişi eklendi · 3 kişi zaten listedeydi · 1 numara geçersiz. Listede 40 kişi." });
  assert.deepEqual(m.addResultView({ added: 0, already: 5, invalid: 0, skipped: 0, count: 5 }, "VIP"),
    { tone: "info", text: "VIP: yeni kişi eklenmedi · 5 kişi zaten listedeydi. Listede 5 kişi." });
  assert.deepEqual(m.addResultView({ added: 2, already: 0, invalid: 0, skipped: 8, count: 5000, limit_reached: true }, "Büyük"),
    { tone: "warning", text: "Büyük: 2 kişi eklendi · 8 kişi liste sınırı (5.000) nedeniyle eklenemedi. Listede 5.000 kişi." });
});
t("hata metinleri: kodlar; LIST_FULL gövdesindeki sayılarla", () => {
  assert.equal(m.listErrorText({ code: "LIST_NAME_TAKEN", message: "x" }), "Bu adla bir liste zaten var. Başka bir ad girin.");
  assert.equal(m.listErrorText({ code: "LIST_LIMIT" }), "En çok 50 liste oluşturulabilir. Kullanmadığınız bir listeyi silin.");
  assert.equal(m.listErrorText({ code: "LIST_FULL", data: { skipped: 30 } }), "Liste dolu (5.000 kişi). 30 kişi eklenemedi.");
  assert.equal(m.listErrorText({ code: "LIST_EMPTY" }), "Seçilen liste boş. Önce listeye kişi ekleyin.");
  assert.equal(m.listErrorText({ code: "LIST_NOT_FOUND" }), "Liste bulunamadı; silinmiş olabilir.");
  assert.equal(m.listErrorText({ code: "INVALID_LIST_NAME", message: "Ad geçersiz." }), "Liste adı 1–80 karakter olmalı.");
  assert.equal(m.listErrorText({ status: 500, message: "Sunucu hatası (500)" }, "Olmadı."), "Olmadı.");
  assert.equal(m.listErrorText({ status: 422, message: "Liste ya da alıcı seçin." }), "Liste ya da alıcı seçin.");
});
t("üye araması: ad Türkçe duyarsız, numara 0/+90 önekinden bağımsız", () => {
  const ms = [{ phone: "+905551112233", name: "Şükrü Çelik" }, { phone: "+905321234567", name: "Ayşe" }];
  assert.deepEqual(m.filterMembers(ms, "sukru").map((x) => x.name), ["Şükrü Çelik"]);
  assert.deepEqual(m.filterMembers(ms, "0532").map((x) => x.name), ["Ayşe"]);
  assert.equal(m.filterMembers(ms, "").length, 2);
});
t("liste kartı alt metni", () => {
  assert.equal(m.listSub({ count: 1250, updated_at: "2026-11-25T08:00:00Z" }), "1.250 kişi · 25 Kas 2026");
  assert.equal(m.listSub({ count: 0 }), "Boş liste");
});

console.log(`\n${n} test geçti`);
