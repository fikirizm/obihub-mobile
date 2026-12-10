// Birim testi: src/company-profile.ts (T-0039). Web: pages/CompanyProfilePage.jsx, lib/companySettings.js.
// Sunucu: GET/PUT /company-profile → {profile, sources, parasut}; PUT yalnız değişen alanlar, boş = null; hata {code, detail, field}.
// Çalıştırma: node dev/test-company-profile.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/company-profile.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const profile = { title: "Deneme Ltd", legal_form: "limited", tax_number: "1234567890", city: null, accountant_office: { name: "Büro", phone: "", email: "" } };

t("taslak: boşlar metin, müşavir alanları düzleşir", () => {
  const d = m.toDraft(profile);
  assert.equal(d.title, "Deneme Ltd");
  assert.equal(d.city, "");
  assert.equal(d.acc_name, "Büro");
});
t("yalnız değişen alan gider; boşaltılan null; identity_number/company_type hiç gitmez", () => {
  const base = m.toDraft(profile);
  assert.deepEqual(m.buildPatch(base, base), {});
  assert.deepEqual(m.buildPatch(base, { ...base, city: " İzmir ", title: "" }), { title: null, city: "İzmir" });
  const patch = m.buildPatch(base, { ...base, acc_phone: "0212" });
  assert.deepEqual(patch, { accountant_office: { name: "Büro", phone: "0212", email: "" } });
  assert.ok(!m.FIELD_KEYS.includes("identity_number") && !m.FIELD_KEYS.includes("company_type"));
});
t("alan hataları: sunucu field'ı ya da kod; müşavir alt alanı", () => {
  assert.deepEqual(m.profileError({ code: "TAX_NUMBER_INVALID" }), { field: "tax_number", text: "10 haneli vergi numarası ya da 11 haneli T.C. kimlik numarası girin." });
  assert.equal(m.profileError({ code: "TAX_OFFICE_REQUIRED" }).text, "Şirketlerde vergi dairesi zorunludur. Vergi dairesi adını girin.");
  assert.equal(m.profileError({ code: "EMAIL_INVALID", data: { field: "accountant_office.email" } }).field, "acc_email");
  assert.deepEqual(m.profileError({ message: "Sunucuya bağlanılamıyor." }), { field: null, text: "Sunucuya bağlanılamıyor." });
});
t("vergi hatası: sunucu metni alanın altına; vergi dairesi alanı", () => {
  assert.deepEqual(m.profileError({ code: "TAX_NUMBER_INVALID", message: "T.C. kimlik numarası geçersiz.", data: { field: "tax_number" } }), { field: "tax_number", text: "T.C. kimlik numarası geçersiz." });
  assert.deepEqual(m.profileError({ code: "TAX_OFFICE_REQUIRED", message: "Şirketler için vergi dairesi zorunludur.", data: { field: "tax_office" } }), { field: "tax_office", text: "Şirketler için vergi dairesi zorunludur." });
  assert.equal(m.profileError({ code: "TAX_OFFICE_REQUIRED" }).field, "tax_office");
});
// T-0054 kuralı (sunucu check_tax_identity, web lib/taxIdentity.profileTaxProblem ile aynı metinler).
const TX = {
  sahis_number: "Şahıs işletmesinde vergi kimlik numarası 11 haneli T.C. kimlik numaranızdır. Numarayı kontrol edip yeniden girin.",
  sirket_number: "Vergi numarası (VKN) geçersiz. Şirketler için 10 haneli vergi numaranızı kontrol edip yeniden girin.",
  sirket_office: "Şirketlerde vergi dairesi zorunludur. Vergi dairesi adını girin (2 ile 100 karakter).",
  sahis_office: "Vergi dairesi adı 2 ile 100 karakter olmalı ya da boş bırakılmalı.",
};
t("T-0054 şahıs: 11 hane TCKN sağlaması, vergi dairesi isteğe bağlı (verilirse 2-100)", () => {
  assert.equal(m.profileTaxProblem({ legal_form: "sahis", tax_number: "10000000146", tax_office: "" }), null);
  assert.deepEqual(m.profileTaxProblem({ legal_form: "sahis", tax_number: "10000000147" }), { field: "tax_number", text: TX.sahis_number });
  assert.deepEqual(m.profileTaxProblem({ legal_form: "sahis", tax_number: "1234567890", tax_office: "Kadıköy" }), { field: "tax_number", text: TX.sahis_number });
  assert.deepEqual(m.profileTaxProblem({ legal_form: "sahis", tax_number: "10000000146", tax_office: "K" }), { field: "tax_office", text: TX.sahis_office });
});
t("T-0054 şirket: 10 hane VKN sağlaması + vergi dairesi zorunlu", () => {
  assert.equal(m.profileTaxProblem({ legal_form: "limited", tax_number: "1234567890", tax_office: "Kadıköy" }), null);
  assert.deepEqual(m.profileTaxProblem({ legal_form: "anonim", tax_number: "1234567891", tax_office: "Kadıköy" }), { field: "tax_number", text: TX.sirket_number });
  assert.deepEqual(m.profileTaxProblem({ legal_form: "limited", tax_number: "10000000146", tax_office: "Kadıköy" }), { field: "tax_number", text: TX.sirket_number });
  assert.deepEqual(m.profileTaxProblem({ legal_form: "limited", tax_number: "1234567890", tax_office: "  " }), { field: "tax_office", text: TX.sirket_office });
});
t("T-0054 tür seçilmemiş: 11 hane şahıs, diğeri şirket; numara boşsa denetim yok", () => {
  assert.equal(m.profileTaxProblem({ legal_form: "", tax_number: "10000000146" }), null);
  assert.deepEqual(m.profileTaxProblem({ legal_form: "", tax_number: "1234567890" }), { field: "tax_office", text: TX.sirket_office });
  assert.deepEqual(m.profileTaxProblem({ legal_form: "", tax_number: "12345" }), { field: "tax_number", text: TX.sirket_number });
  assert.equal(m.profileTaxProblem({ legal_form: "limited", tax_number: "", tax_office: "" }), null);
});
t("T-0054 yalnız vergi alanı değişince denetlenir; numara 10 haneye ulaşmadan anlık uyarı yok", () => {
  const bad = { legal_form: "limited", tax_number: "1112223334", tax_office: "" };   // kayıtlı eski geçersiz değer
  assert.equal(m.taxCheck({ city: "İzmir" }, bad).save, null);                          // ilgisiz alan kaydı engellenmez
  assert.equal(m.taxCheck({ legal_form: "anonim" }, bad).save.field, "tax_number");
  assert.deepEqual(m.taxCheck({ tax_number: "12345" }, { ...bad, tax_number: "12345" }).live, {});
  assert.equal(m.taxCheck({ tax_number: "12345" }, { ...bad, tax_number: "12345" }).save.field, "tax_number");
  assert.deepEqual(m.taxCheck({ tax_office: "K" }, { legal_form: "limited", tax_number: "1234567890", tax_office: "K" }).live, { tax_office: TX.sirket_office });
});
t("kaydedince kaynağa dönen alanlar bildirilir", () => {
  assert.deepEqual(m.returnedLabels({ title: null, city: "İzmir" }, { title: "Paraşüt Ünvanı", city: "İzmir" }), ["Ünvan"]);
});
console.log(`\n${n} test geçti`);
