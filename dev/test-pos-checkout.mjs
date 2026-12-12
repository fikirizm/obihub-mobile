// T-0130: POS temassız tahsilat — müşteri formu kuralları, taslak, otomatik fatura durumu ve /pos/checkout çağrıları.
// Çalıştırma: node dev/test-pos-checkout.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (p) => readFileSync(join(here, "../frontend", p), "utf8");
function load(file, deps) {
  const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", js)((name) => { if (!(name in deps)) throw new Error("sahte yok: " + name); return deps[name]; }, module, module.exports);
  return module.exports;
}
const edoc = load("src/edoc-recipient.ts", {});
const data = load("src/data-tr-il-ilce.ts", {});
const m = load("src/pos-checkout.ts", { "./edoc-recipient": edoc, "./data-tr-il-ilce": data });
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

const person = { ...m.emptyForm("individual"), first_name: "Ayşe", last_name: "Yılmaz", email: "Ayse@Ornek.com ", phone: "0532 123 45 67", city: "İzmir", district: "Bornova" };
const company = { ...m.emptyForm("company"), company_name: "Örnek Ltd", vkn: "1234567890", tax_office: "Bornova", email: "a@b.co", phone: "+90 532 123 45 67", city: "İzmir", district: "Bornova" };

await t("bireysel: ad, soyad, e-posta, telefon, il, ilçe zorunlu; adres ve TCKN isteğe bağlı", () => {
  const e = m.validateForm(m.emptyForm("individual"));
  assert.deepEqual(Object.keys(e).sort(), ["city", "district", "email", "first_name", "last_name", "phone"]);
  assert.deepEqual(m.validateForm(person), {});
  const req = m.formFields("individual").filter((f) => f.required).map((f) => f.key);
  assert.deepEqual(req, ["first_name", "last_name", "email", "phone", "city", "district"]);
  assert.deepEqual(m.formFields("individual").filter((f) => !f.required).map((f) => f.key), ["address", "tckn"]);
});

await t("şirket: şirket adı, VKN, vergi dairesi + iletişim ve il/ilçe zorunlu", () => {
  const e = m.validateForm(m.emptyForm("company"));
  assert.deepEqual(Object.keys(e).sort(), ["city", "company_name", "district", "email", "phone", "tax_office", "vkn"]);
  assert.equal(m.validVkn("1234567890"), true, "örnek VKN sağlamalı");
  assert.deepEqual(m.validateForm(company), {});
  assert.match(m.validateForm({ ...company, vkn: "1234567891" }).vkn, /VKN/);
  // şahıs şirketi: VKN yerine geçerli TCKN
  assert.deepEqual(m.validateForm({ ...company, vkn: "10000000146" }), {});
  assert.match(m.validateForm({ ...company, vkn: "11111111111" }).vkn, /VKN/);
});

await t("TCKN: boşsa 11111111111 gönderilir, doluysa sağlama; not metni", () => {
  assert.equal(m.customerBody(person).tckn, "11111111111");
  assert.equal(m.customerBody({ ...person, tckn: "100 000 001 46" }).tckn, "10000000146");
  assert.match(m.validateForm({ ...person, tckn: "12345678901" }).tckn, /TC kimlik/);
  assert.deepEqual(m.validateForm({ ...person, tckn: "11111111111" }), {});
  assert.match(m.TCKN_NOTE, /11111111111/);
  assert.match(m.TCKN_NOTE, /nihai tüketici/);
});

await t("e-posta ve telefon biçimi (sunucu normalize_phone ile aynı)", () => {
  assert.match(m.validateForm({ ...person, email: "ayse@" }).email, /e-posta/);
  for (const ok of ["05321234567", "5321234567", "+90 532 123 45 67", "905321234567", "+49 30 1234567"]) assert.equal(m.validPhone(ok), true, ok);
  for (const bad of ["123", "00532123456", "0532-ABC", "02"]) assert.equal(m.validPhone(bad), false, bad);
});

await t("gövde: yalnız türün alanları, e-posta küçük harf", () => {
  const b = m.customerBody(person);
  assert.deepEqual(b, { type: "individual", first_name: "Ayşe", last_name: "Yılmaz", tckn: "11111111111", email: "ayse@ornek.com", phone: "0532 123 45 67", city: "İzmir", district: "Bornova", address: "" });
  const c = m.customerBody(company);
  assert.equal(c.type, "company");
  assert.equal(c.vkn, "1234567890");
  assert.equal("first_name" in c || "tckn" in c, false);
});

await t("sunucu 422 fields → alan metinleri", () => {
  const e = m.serverFieldErrors({ status: 422, code: "CHECKOUT_CUSTOMER_INVALID", data: { fields: { email: "invalid", city: "required", bilinmeyen: "required" } } });
  assert.deepEqual(Object.keys(e).sort(), ["city", "email"]);
  assert.match(e.email, /Geçerli/);
  assert.match(e.city, /İl zorunlu/);
  assert.deepEqual(m.serverFieldErrors({ message: "x" }), {});
});

await t("il/ilçe listeden; 81 il, ilçeler ile bağlı", () => {
  assert.equal(m.CITY_OPTIONS.length, 81);
  assert.equal(m.CITY_OPTIONS[0].label, "Adana");
  assert.ok(m.districtOptions("İzmir").some((o) => o.label === "Bornova"));
  assert.deepEqual(m.districtOptions("Yok"), []);
});

await t("taslak görünümü ve durum metni; taslaktan form (nihai tüketici TCKN boş)", () => {
  const d = m.draftFrom({ id: "d1", status: "open", total: 125.5, item_count: 2, customer: { type: "individual", name: "Ayşe Yılmaz", first_name: "Ayşe", last_name: "Yılmaz", tax_no: "11111111111", email: "a@b.co", phone: "05321234567", city: "İzmir", district: "Bornova" }, last_payment: { id: "p1", status: "failed", message: "Kart reddedildi" } });
  assert.equal(d.customerName, "Ayşe Yılmaz");
  assert.equal(d.total, 125.5);
  assert.equal(m.draftStatusText(d), "Ödeme alınamadı: Kart reddedildi");
  assert.equal(m.draftStatusText({ ...d, lastPayment: null }), "Ödeme bekliyor");
  assert.equal(m.draftStatusText({ ...d, lastPayment: { id: "p", status: "cancelled", message: "" } }), "Ödeme iptal edildi");
  const f = m.formFromCustomer(d.customer);
  assert.equal(f.tckn, "");
  assert.equal(f.city, "İzmir");
  assert.equal(m.formFromCustomer({ type: "company", company_name: "X", tax_no: "1234567890" }).vkn, "1234567890");
});

await t("fiş fatura durumu: bekliyor / kesildi / hata + yeniden dene; elle başlatma yalnız alıcılı tamamlanmış fişte", () => {
  assert.equal(m.invoiceState({ auto_invoice: { state: "running" } }).label, "Fatura bekliyor");
  const f = m.invoiceState({ auto_invoice: { state: "failed", error: { message: "EDM hatası" } } });
  assert.equal(f.state, "failed");
  assert.equal(f.message, "EDM hatası");
  assert.match(f.action, /yeniden dene/);
  const ok = m.invoiceState({ auto_invoice: { state: "done", email_state: "sent" } });
  assert.equal(ok.action, null);
  assert.match(ok.message, /e-postayla gönderildi/);
  assert.match(m.invoiceState({ auto_invoice: { state: "done", email_state: "failed" } }).action, /E-postayı/);
  assert.match(m.invoiceState({ status: "completed", buyer: { email: "a@b.co" } }).action, /Faturalandır/);
  assert.equal(m.invoiceState({ status: "completed" }).action, null);
  assert.equal(m.invoiceState({ status: "completed", buyer: { email: "a@b.co" }, invoice_id: "i" }).action, null);
});

await t("API: /pos/checkout yolları, anahtar başlığı ve gövdeler", async () => {
  const calls = [];
  let reply = {};
  const api = load("src/api-pos-checkout.ts", {
    "./api": { request: async (path, opts) => { calls.push({ path, method: opts.method, body: opts.body, key: opts.headers?.["Idempotency-Key"] }); return reply; } },
    "./api-pos": { posSaleFrom: (x) => ({ id: x?.id }) },
    "./pos-checkout": m,
    "./pos-customer-pick": load("src/pos-customer-pick.ts", { "./pos-checkout": m }),
  });
  reply = { auto_invoice: true };
  assert.deepEqual(await api.getCheckoutSettings("tk"), { autoInvoice: true });
  await api.saveCheckoutSettings("tk", false);
  assert.deepEqual(JSON.parse(calls.at(-1).body), { auto_invoice: false });
  assert.equal(calls.at(-1).method, "PUT");
  reply = { id: "d1", total: 10, customer: { name: "A" } };
  const d = await api.createCheckoutDraft("tk", { items: [] }, { type: "individual" }, "k1");
  assert.equal(d.id, "d1");
  assert.deepEqual(calls.at(-1), { path: "/pos/checkout/drafts", method: "POST", body: JSON.stringify({ sale: { items: [] }, customer: { type: "individual" } }), key: "k1" });
  reply = { items: [{ id: "a" }, { id: "b" }] };
  assert.deepEqual((await api.listCheckoutDrafts("tk")).map((x) => x.id), ["a", "b"]);
  await api.deleteCheckoutDraft("tk", "a/b");
  assert.deepEqual([calls.at(-1).path, calls.at(-1).method], ["/pos/checkout/drafts/a%2Fb", "DELETE"]);
  await api.payCheckoutDraft("tk", "d1", "k2");
  assert.deepEqual([calls.at(-1).path, calls.at(-1).key], ["/pos/checkout/drafts/d1/neopos", "k2"]);
  reply = { sale: { id: "s1" } };
  assert.equal((await api.completeCheckoutDraftManual("tk", "d1")).id, "s1");
  assert.equal(calls.at(-1).path, "/pos/checkout/drafts/d1/manual");
  await api.invoiceCheckoutSale("tk", "s1");
  assert.deepEqual([calls.at(-1).path, calls.at(-1).method], ["/pos/checkout/sales/s1/invoice", "POST"]);
});

await t("NeoPOS bekleyen ödeme taslak kimliğini korur (uygulama kapansa da)", () => {
  const neo = load("src/pos-neopos.ts", {});
  assert.deepEqual(neo.parsePending(JSON.stringify({ id: "p1", total: 5, draftId: "d1" })), { id: "p1", total: 5, draftId: "d1" });
  assert.deepEqual(neo.parsePending(JSON.stringify({ id: "p1", total: 5 })), { id: "p1", total: 5 });
});

await t("satış ekranı: temassız tahsilat önce müşteri formu, taslaklar listelenir; fiş ve ayar bağlı", () => {
  const pos = read("app/pos.tsx");
  // T-0147: köprü ve manuel modda tek ana düğme ("NeoPOS" sekmesi → "Ödeme al") müşteri formunu açar.
  assert.match(pos, /payment === "neopos" \? "pos-neopos-start"/);
  assert.match(pos, /payment === "neopos" \? openCheckout\(\) : charge\(\)/);
  assert.match(pos, /<CheckoutDrafts/);
  assert.match(pos, /<CheckoutCustomerSheet/);
  assert.doesNotMatch(pos, /charge\(true\)/, "taslaksız temassız ödeme kalmadı");
  assert.match(read("app/pos-receipts/[id].tsx"), /testID="pos-receipt-invoice"/);
  assert.match(read("app/settings.tsx"), /settings-auto-invoice-switch/);
});

console.log(`\n${n} test geçti`);
