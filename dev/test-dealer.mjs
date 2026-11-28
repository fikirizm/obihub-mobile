// Birim testi: src/dealer.ts (B2B faz 1-2; web lib/api/websiteDealer.js, PricingFieldsOS.jsx).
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
const m = await load("dealer.ts");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
t("üye sıralaması: kart e-postası eşleşen önce, (önerilen)", () => {
  const r = m.orderMembers([{ id: "1", email: "b@x.test", name: "B" }, { id: "2", email: "A@x.test", name: "A" }, { email: "kimliksiz" }], " a@X.test ");
  assert.deepEqual(r.map((x) => [x.id, x.suggested]), [["2", true], ["1", false]]);
  assert.equal(m.memberLabel(r[0]), "A@x.test · A (önerilen)");
  assert.equal(m.memberLabel({ email: "c@x.test" }), "c@x.test");
});
t("değişen bayi alanları gövdeye girer; değişmeyen girmez (kısmi PUT); üye bağı kaldırma boş metin", () => {
  const orig = { website_dealer: false, website_member_id: "", website_dealer_group_id: "" };
  assert.deepEqual(m.dealerPatch(orig, orig), {});
  assert.deepEqual(m.dealerPatch(orig, { website_dealer: true, website_member_id: "u1", website_dealer_group_id: "g1" }), { website_dealer: true, website_member_id: "u1", website_dealer_group_id: "g1" });
  assert.deepEqual(m.dealerPatch({ website_dealer: true, website_member_id: "u1", website_dealer_group_id: "g1" }, { website_dealer: true, website_member_id: "", website_dealer_group_id: "g1" }), { website_member_id: "" });
});
t("fiyat kaynağı uyarısı: bayi açık + kartta liste yok + grup yok", () => {
  assert.equal(m.dealerWarning(true, "", ""), "Fiyat listesi ya da bayi grubu seçin; fiyat kaynağı olmadan bayi kaydedilemez.");
  assert.equal(m.dealerWarning(true, "pl1", ""), null);
  assert.equal(m.dealerWarning(true, "", "g1"), null);
  assert.equal(m.dealerWarning(false, "", ""), null);
});
t("hata metinleri (sözleşme §9): kod metni, INVALID_REQUEST alan detayı, yoksa sunucu metni", () => {
  assert.equal(m.dealerMessage({ code: "DEALER_MEMBER_TAKEN", message: "x" }), "Bu web üyesi başka bir cariye bağlı.");
  assert.equal(m.dealerMessage({ code: "DEALER_PRICE_LIST_REQUIRED" }), "Bayi için kartta fiyat listesi ya da fiyat kaynağı olan aktif bir bayi grubu seçilmeli.");
  assert.equal(m.dealerMessage({ code: "DEALER_PRICE_LIST_CURRENCY" }, "", { approval: true }), "Bu cari kartındaki fiyat listesi Türk lirası değil. Kartın fiyat listesini kaldırın ya da Türk lirası bir liste seçin, sonra yeniden onaylayın.");
  assert.equal(m.dealerMessage({ code: "INVALID_REQUEST", data: { fields: [{ field: "email", detail: "E-posta geçersiz." }] } }), "E-posta geçersiz.");
  assert.equal(m.dealerMessage({ code: "BILINMEYEN", message: "Sunucu metni." }), "Sunucu metni.");
  assert.equal(m.dealerMessage({ message: "Sunucu hatası (500)" }, "Kaydedilemedi."), "Kaydedilemedi.");
});
t("grup seçenekleri: pasif işaretli, kayıtlı ama listede olmayan korunur", () => {
  assert.deepEqual(m.groupOptions([{ id: "g1", name: "Altın" }, { id: "g2", name: "Eski", active: false }], "g9", "Gümüş"), [["", "Grup yok"], ["g1", "Altın"], ["g2", "Eski (pasif)"], ["g9", "Gümüş"]]);
  assert.deepEqual(m.groupOptions(false, "", ""), [["", "Grup yok"]]);
});
t("sipariş: bayi siparişi rozeti", () => {
  assert.equal(m.dealerOrderBadge({ dealer_customer_id: "c1" }), "Bayi siparişi");
  assert.equal(m.dealerOrderBadge({ channel: "website" }), null);
});
console.log(`${n} test geçti`);
