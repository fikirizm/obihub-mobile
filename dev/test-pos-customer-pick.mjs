// T-0141: POS temassız müşteri adımı — arama öncelikli seçici (src/pos-customer-pick.ts), arama ucu ve customer_id'li taslak.
// Sunucu sözleşmesi T-0140. Çalıştırma: node dev/test-pos-customer-pick.mjs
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
const pc = load("src/pos-checkout.ts", { "./edoc-recipient": edoc, "./data-tr-il-ilce": data });
const m = load("src/pos-customer-pick.ts", { "./pos-checkout": pc });
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

const row = { id: "c1", name: "Ayşe Yılmaz", type: "individual", phone_masked: "0532 *** ** 67", email_masked: "a***@ornek.com", city: "İzmir", district: "Bornova", missing_fields: ["email", "city"], parasut_linked: true };

await t("arama: en az 2 harf; boşluklar sadeleşir", () => {
  assert.equal(m.canSearch("a"), false);
  assert.equal(m.canSearch("  a  "), false);
  assert.equal(m.canSearch("ay"), true);
  assert.equal(m.cleanQuery("  Ayşe   Kara "), "Ayşe Kara");
  assert.equal(m.SEARCH_PLACEHOLDER, "Ad soyad, telefon ya da vergi no");
});

await t("sonuç satırı: ad, tür rozeti, il/ilçe + maskeli telefon, eksik bilgi rozeti, Paraşüt bağı", () => {
  const h = m.hitFrom(row);
  assert.deepEqual([h.id, h.name, h.type, h.parasutLinked], ["c1", "Ayşe Yılmaz", "individual", true]);
  assert.equal(m.hitSubtitle(h), "İzmir / Bornova · 0532 *** ** 67");
  assert.equal(m.kindLabel(h.type), "Bireysel");
  assert.equal(m.kindLabel("company"), "Kurumsal");
  assert.equal(m.missingText(h), "2 eksik bilgi");
  assert.equal(m.missingText({ missing: [] }), "");
  assert.equal(m.hitSubtitle(m.hitFrom({ id: "x", email_masked: "b***@c.co" })), "b***@c.co");
  assert.deepEqual(m.hitsFrom({ items: [row, { name: "kimliksiz" }] }).map((x) => x.id), ["c1"]);
  assert.deepEqual(m.hitsFrom([row]).length, 1);
});

await t("eksik alan adları forma çevrilir: name/tax_no türe göre açılır, bilinmeyen atlanır", () => {
  assert.deepEqual(m.missingKeys(["name", "tax_no", "phone", "foo"], "individual"), ["first_name", "last_name", "tckn", "phone"]);
  assert.deepEqual(m.missingKeys(["name", "tax_no", "tax_office"], "company"), ["company_name", "vkn", "tax_office"]);
  assert.deepEqual(m.missingKeys({ email: "required" }, "individual"), ["email"]);
  assert.deepEqual(m.missingKeys(null, "individual"), []);
});

await t("yeni kayıt: aranan metin ad soyada dolu gelir (son kelime soyad); telefon/e-posta/VKN uygun alana", () => {
  const f = m.prefillFromQuery("  Ayşe Nur  Yılmaz ");
  assert.deepEqual([f.type, f.first_name, f.last_name], ["individual", "Ayşe Nur", "Yılmaz"]);
  assert.deepEqual([m.prefillFromQuery("Ayşe").first_name, m.prefillFromQuery("Ayşe").last_name], ["Ayşe", ""]);
  assert.equal(m.prefillFromQuery("0532 123 45 67").phone, "0532 123 45 67");
  assert.equal(m.prefillFromQuery("ayse@ornek.com").email, "ayse@ornek.com");
  const v = m.prefillFromQuery("1234567890");
  assert.deepEqual([v.type, v.vkn], ["company", "1234567890"]);
  assert.equal(m.prefillFromQuery("10000000146").tckn, "10000000146");
  assert.equal(m.prefillFromQuery("Örnek Ltd", "company").company_name, "Örnek Ltd");
});

await t("Bireysel ↔ Kurumsal: yazılan ad korunur; kurumsal alanlar segmentin altında açılır", () => {
  const f = m.prefillFromQuery("Ayşe Yılmaz");
  const c = m.switchKind(f, "company");
  assert.deepEqual([c.type, c.company_name], ["company", "Ayşe Yılmaz"]);
  assert.deepEqual([m.switchKind(c, "individual").first_name, m.switchKind(c, "individual").last_name], ["Ayşe", "Yılmaz"]);
  const ind = m.newFormLayout("individual");
  assert.deepEqual(ind.top.map((x) => x.key), ["first_name", "last_name", "email", "phone", "city", "district", "address"]);
  assert.deepEqual(ind.kind.map((x) => x.key), ["tckn"]);
  const co = m.newFormLayout("company");
  assert.deepEqual(co.top.map((x) => x.key), ["email", "phone", "city", "district", "address"]);
  assert.deepEqual(co.kind.map((x) => x.key), ["company_name", "tax_office", "vkn"]);
  assert.ok(co.kind.every((x) => x.required));
});

await t("seçilen kart: yalnız eksik alanlar sorulur, doğrulanır ve gönderilir (dolu alan ezilmez)", () => {
  assert.deepEqual(m.pickedFields(["city", "email"]), ["email", "city", "district"]);
  const f = { ...pc.emptyForm("individual"), email: "Ayse@Ornek.com " };
  const keys = m.pickedFields(["email", "city"]);
  assert.deepEqual(Object.keys(m.validatePicked(f, keys)).sort(), ["city", "district"]);
  const ok = { ...f, city: "İzmir", district: "Bornova" };
  assert.deepEqual(m.validatePicked(ok, keys), {});
  assert.deepEqual(m.pickedBody(ok, keys), { type: "individual", email: "ayse@ornek.com", city: "İzmir", district: "Bornova" });
  assert.deepEqual(m.pickedBody(ok, []), { type: "individual" });
  // sunucu 422 fields → soru listesine eklenir
  assert.deepEqual(m.mergeMissing(["email"], { phone: "Telefon zorunlu" }), ["email", "phone"]);
});

await t("son kullanılanlar: en yeni üstte, tekilleşir, en çok 6; yalnız maskeli alan saklanır; bozuk veri boş", () => {
  let list = [];
  for (let i = 0; i < 8; i++) list = m.pushRecent(list, m.hitFrom({ ...row, id: "c" + i }));
  assert.equal(list.length, 6);
  assert.equal(list[0].id, "c7");
  list = m.pushRecent(list, m.hitFrom({ ...row, id: "c3" }));
  assert.deepEqual(list.slice(0, 2).map((x) => x.id), ["c3", "c7"]);
  const raw = m.serializeRecent(list);
  assert.doesNotMatch(raw, /"phone":|"email":/);
  assert.deepEqual(m.parseRecent(raw).map((x) => x.id), list.map((x) => x.id));
  assert.equal(m.parseRecent(raw)[0].phone, "0532 *** ** 67");
  assert.deepEqual(m.parseRecent("bozuk"), []);
  assert.deepEqual(m.parseRecent(null), []);
});

await t("API: arama ucu ve customer_id'li taslak", async () => {
  const calls = [];
  let reply = {};
  const pick = m;
  const api = load("src/api-pos-checkout.ts", {
    "./api": { request: async (path, opts) => { calls.push({ path, method: opts.method, body: opts.body }); return reply; } },
    "./api-pos": { posSaleFrom: (x) => x },
    "./pos-checkout": pc,
    "./pos-customer-pick": pick,
  });
  assert.deepEqual(await api.searchCheckoutCustomers("tk", "a"), []);
  assert.equal(calls.length, 0, "kısa sorguda istek yok");
  reply = { items: [row] };
  const r = await api.searchCheckoutCustomers("tk", " Ayşe  Y&z ");
  assert.deepEqual([calls.at(-1).path, calls.at(-1).method], ["/pos/checkout/customers?q=Ay%C5%9Fe%20Y%26z", "GET"]);
  assert.equal(r[0].id, "c1");
  reply = { id: "d1", customer: { name: "A" } };
  await api.createCheckoutDraft("tk", { items: [] }, { type: "individual", email: "a@b.co" }, "k1", "c1");
  assert.deepEqual(JSON.parse(calls.at(-1).body), { sale: { items: [] }, customer_id: "c1", customer: { type: "individual", email: "a@b.co" } });
  await api.createCheckoutDraft("tk", { items: [] }, { type: "individual" }, "k2");
  assert.equal("customer_id" in JSON.parse(calls.at(-1).body), false);
});

await t("ekran: tam ekran seçici, arama önce; yeni müşteri ve eksik alan adımı; POS bağlı", () => {
  const s = read("src/components/CheckoutCustomerSheet.tsx");
  assert.match(s, /testID="checkout-search"/);
  assert.match(s, /SEARCH_PLACEHOLDER/);
  assert.match(s, /testID="checkout-recent"/);
  assert.match(s, /testID="checkout-new"/);
  assert.match(s, /testID=\{`checkout-hit-\$\{h\.id\}`\}/);
  assert.match(s, /SegmentedControl/);
  assert.match(s, /pickedFields|mergeMissing/);
  assert.match(s, /TCKN_NOTE/);
  const pos = read("app/pos.tsx");
  assert.match(pos, /createCheckoutDraft\(.*draftKey\.current, customerId\)/);
  assert.match(pos, /<CheckoutCustomerSheet/);
});

console.log(`\n${n} test geçti`);
