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
// ---- Faz 2: Web Bayileri ----
const APP = { id: "a1", status: "pending", member_id: "m1", member_email: "Bayi@Ornek.com", company_title: "Örnek Ltd.", tax_kind: "vkn", tax_number: "1234567890" };
t("onay varsayılanı (güvenlik §5.3): üye kartı ya da e-postası birebir eşleşen kart; yoksa yeni cari", () => {
  const sMember = [{ customer_id: "c1", match: "member", website_dealer_group_id: "g1" }, { customer_id: "c2", match: "tax_number", email: "x@y.test" }];
  assert.deepEqual(m.defaultChoice(APP, sMember), { mode: "existing", customerId: "c1", groupId: "g1" });
  const sEmail = [{ customer_id: "c2", match: "tax_number", email: "muh@ornek.com" }, { customer_id: "c3", match: "email", email: "bayi@ornek.com", website_dealer_group_id: null }];
  assert.deepEqual(m.defaultChoice(APP, sEmail), { mode: "existing", customerId: "c3", groupId: "" });
  assert.deepEqual(m.defaultChoice(APP, [{ customer_id: "c2", match: "tax_number", email: "muh@ornek.com" }]), { mode: "new", customerId: "", groupId: "" });
  assert.equal(m.newAllowed(sMember), false);
  assert.equal(m.newAllowed(sEmail), true);
});
t("öneri etiketi ve uyarılar: başka üyeye bağlı seçilemez; e-postası eşleşmeyen vergi no önerisi; grup farkı", () => {
  assert.equal(m.suggestionLabel({ match: "member" }), "Bu üyenin mevcut bayi kartı");
  assert.equal(m.suggestionLabel({ match: "tax_number" }), "Vergi numarası eşleşiyor");
  assert.equal(m.suggestionLabel({ match: "email" }), "E-posta eşleşiyor");
  assert.equal(m.suggestionLabel({ match: "tax_number", bound_to_other_member: true }), "Başka bir web üyesine bağlı");
  assert.equal(m.choiceWarning(APP, { customer_id: "c2", match: "tax_number", email: "muh@ornek.com" }, ""), "Vergi numarası başvuranın beyanıdır; bu kartın e-postası başvuranın e-postasıyla eşleşmiyor. Kartın bu firmaya ait olduğundan emin olun.");
  assert.equal(m.choiceWarning(APP, { customer_id: "c3", match: "email", email: "bayi@ornek.com", website_dealer_group_id: "g1" }, ""), "Bu kart şu an bir bayi grubunda. Grup seçmeden onaylarsanız kart gruptan çıkar.");
  assert.equal(m.choiceWarning(APP, { customer_id: "c3", match: "email", email: "bayi@ornek.com", website_dealer_group_id: "g1" }, "g1"), null);
});
t("onay ve ret gövdeleri; gerekçede bağlantı yok", () => {
  assert.deepEqual(m.approveBody({ mode: "existing", customerId: "c1", groupId: "g1" }), { group_id: "g1", customer: { mode: "existing", customer_id: "c1" } });
  assert.deepEqual(m.approveBody({ mode: "new", customerId: "", groupId: "" }), { group_id: null, customer: { mode: "new" } });
  assert.equal(m.rejectProblem("Bakınız www.ornek.com"), "Gerekçeye bağlantı eklenemez.");
  assert.equal(m.rejectProblem("x".repeat(501)), "Gerekçe en çok 500 karakter olabilir.");
  assert.equal(m.rejectProblem(" Belgeler eksik "), null);
});
t("davet gövdesi ve doğrulama", () => {
  assert.equal(m.inviteProblem({ email: "kotu", mode: "new", name: "Ab" }), "Geçerli bir e-posta adresi girin.");
  assert.equal(m.inviteProblem({ email: "a@b.co", mode: "new", name: "A" }), "Cari adı 2–200 karakter olmalı.");
  assert.equal(m.inviteProblem({ email: "a@b.co", mode: "new", name: "Abc", taxKind: "vkn", taxNumber: "123" }), "Vergi kimlik numarasını kontrol edin.");
  assert.equal(m.inviteProblem({ email: "a@b.co", mode: "existing", customerId: "" }), "Davet edilecek cari kartını seçin.");
  assert.equal(m.inviteProblem({ email: "a@b.co", mode: "existing", customerId: "c1" }), null);
  assert.deepEqual(m.inviteBody({ email: " A@B.co ", groupId: "g1", mode: "existing", customerId: "c1" }), { email: "a@b.co", group_id: "g1", customer: { mode: "existing", customer_id: "c1" } });
  assert.deepEqual(m.inviteBody({ email: "a@b.co", groupId: "", mode: "new", name: " Örnek ", taxKind: "tckn", taxNumber: "10000000146", taxOffice: "", phone: "0532" }),
    { email: "a@b.co", group_id: null, customer: { mode: "new", name: "Örnek", tax_kind: "tckn", tax_number: "10000000146", tax_office: "", phone: "0532" } });
  assert.equal(m.inviteResultText({ created: false }), "Bu davet zaten bekliyor.");
  assert.equal(m.inviteResultText({ created: true, linked: true }), "Üye doğrulanmış olduğu için bayi hesabı hemen açıldı.");
  assert.equal(m.inviteResultText({ created: true, linked: false }), "Davet e-postası gönderildi.");
});
t("durum etiketleri ve özet", () => {
  assert.deepEqual(m.inviteStatus("pending"), { label: "Bekliyor", kind: "warning" });
  assert.deepEqual(m.inviteStatus("accepted"), { label: "Kabul edildi", kind: "success" });
  assert.deepEqual(m.inviteStatus("zzz"), { label: "zzz", kind: "neutral" });
  assert.deepEqual(m.cardStatus({ status: "suspended" }), { label: "Askıda", kind: "neutral" });
  assert.deepEqual(m.cardStatus({ status: "active", priced: false }), { label: "Fiyat kaynağı yok", kind: "error" });
  assert.deepEqual(m.cardStatus({ status: "active", priced: true }), { label: "Etkin", kind: "success" });
  assert.equal(m.pendingBadge({ pending_applications: 3 }), 3);
  assert.equal(m.pendingBadge(null), 0);
});
t("menü görünürlüğü (kullanıcı kararı 28 Kas: yalnız B2B özelliği olan firmada): b2b_mode off değil ya da plan_features.b2b_enabled; okunamazsa gizli", () => {
  assert.equal(m.dealersMenuVisible({ b2b_mode: "mixed" }, null), true);
  assert.equal(m.dealersMenuVisible({ b2b_mode: "dealers_only" }, null), true);
  assert.equal(m.dealersMenuVisible({ b2b_mode: "off" }, null), false);
  assert.equal(m.dealersMenuVisible({ b2b_mode: "off" }, { b2b_enabled: true }), true);
  assert.equal(m.dealersMenuVisible({ b2b_mode: "off" }, { b2b_enabled: false }), false);
  assert.equal(m.dealersMenuVisible(null, { b2b_enabled: true }), false);
  assert.equal(m.dealersMenuVisible({}, null), false);
  assert.equal(m.dealersMenuVisible(null, null), false);
});
console.log(`${n} test geçti`);
