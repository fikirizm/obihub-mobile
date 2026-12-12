// Birim testi: src/pos-neopos.ts — NeoPOS temassız tahsilat kuralları (T-0098).
// Çalıştırma: node dev/test-pos-neopos.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (p) => readFileSync(join(here, "../frontend", p), "utf8");
const js = ts.transpileModule(read("src/pos-neopos.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yalnız Android'de ve hazır firmada görünür", () => {
  assert.equal(m.neoposVisible("android", { ready: true }), true);
  assert.equal(m.neoposVisible("ios", { ready: true }), false);
  assert.equal(m.neoposVisible("web", { ready: true }), false);
  assert.equal(m.neoposVisible("android", { ready: false }), false);
  assert.equal(m.neoposVisible("android", null), false);
});
t("ödeme adresi yalnız PayTR (https)", () => {
  assert.equal(m.safePaymentUrl("https://www.paytr.com/payment?paymentSessionToken=A1"), true);
  assert.equal(m.safePaymentUrl("http://www.paytr.com/payment?paymentSessionToken=A1"), false);
  assert.equal(m.safePaymentUrl("https://www.paytr.com.kotu.test/payment"), false);
  assert.equal(m.safePaymentUrl("https://www.paytr.com@kotu.test/payment"), false);
  assert.equal(m.safePaymentUrl(""), false);
});
t("durum: bilinmeyen değer ödendi sayılmaz", () => {
  assert.equal(m.paymentState({ status: "paid", sale: { id: "s1" } }), "paid");
  assert.equal(m.paymentState({ status: "paid" }), "pending");
  assert.equal(m.paymentState({ status: "failed" }), "failed");
  assert.equal(m.paymentState({ status: "cancelled" }), "cancelled");
  assert.equal(m.paymentState({ status: "success" }), "pending");
  assert.equal(m.paymentState(null), "pending");
});
t("bekleyen ödeme kaydı: bozuk veri yok sayılır", () => {
  assert.deepEqual(m.parsePending(JSON.stringify({ id: "n1", total: 10 })), { id: "n1", total: 10 });
  assert.equal(m.parsePending("{"), null);
  assert.equal(m.parsePending(null), null);
  assert.equal(m.parsePending(JSON.stringify({ total: 10 })), null);
});
t("ayar gövdesi: boş alan gönderilmez (kayıtlı anahtar korunur)", () => {
  assert.deepEqual(m.settingsBody({ merchant_id: " 123456 ", merchant_key: "", merchant_salt: "  ", public_key: "pk", private_key: "" }), { merchant_id: "123456", public_key: "pk" });
});
t("PayTR koşulu ekranda yazılı", () => {
  assert.match(m.NEOPOS_NOTE, /yazarkasa mükellefi olmayan/);
  assert.match(read("app/pos.tsx"), /NEOPOS_NOTE/);
  assert.match(read("app/neopos-settings.tsx"), /NEOPOS_NOTE/);
});
t("dönüş bağlantısı app.json ile aynı; anahtarlar cihazda saklanmaz", () => {
  const u = new URL(m.NEOPOS_RETURN_URL);
  const f = JSON.parse(read("app.json")).expo.android.intentFilters[0];
  assert.equal(f.autoVerify, true);
  assert.deepEqual(f.data, [{ scheme: "https", host: u.host, pathPrefix: u.pathname }]);
  assert.doesNotMatch(read("app/neopos-settings.tsx"), /setItemAsync|AsyncStorage|storage/);
});
t("ayar satırı yalnız Android'de; kesin retten sonra işlem anahtarı yenilenir", () => {
  assert.match(read("app/settings.tsx"), /neoposAvailable && Platform\.OS === "android"/);
  // T-0130: temassız ödeme taslaktan; belirsizde aynı anahtar, kesin retten sonra yeni anahtar.
  assert.match(read("app/pos.tsx"), /payKeys\.current\[d\.id\] = nextPosKey\(key, e,/);
});
t("tahsilat hesabı: PayTR hesabı önde, uygun hesap yoksa boş", () => {
  const list = m.neoposAccounts({ card_candidates: [{ id: "a", name: "Akbank POS", provider: "" }, { id: "b", name: "PayTR bakiye", provider: "paytr" }, { id: "", name: "x" }] });
  assert.deepEqual(list.map((a) => a.id), ["b", "a"]);
  assert.equal(list[0].suggested, true);
  assert.deepEqual(m.neoposAccounts({}), []);
});
t("ayar gövdesi: yalnız değişen alanlar gider", () => {
  const saved = { configured: true, testMode: true, accountId: "a" };
  assert.deepEqual(m.settingsPatch(saved, { values: {}, testMode: true, accountId: "a" }), {});
  assert.deepEqual(m.settingsPatch(saved, { values: { merchant_key: " k " }, testMode: false, accountId: "b" }), { merchant_key: "k", test_mode: false, collection_account_id: "b" });
  assert.deepEqual(m.settingsPatch({ configured: false, testMode: true, accountId: "" }, { values: {}, testMode: true, accountId: "" }), { test_mode: true });
  assert.deepEqual(m.settingsPatch(saved, { values: {}, testMode: true, accountId: "" }), { collection_account_id: null });
});
t("durum metni: eksik olan söylenir", () => {
  assert.match(m.neoposStatusText({ ready: true, configured: true, missing: [] }), /hazır/);
  assert.match(m.neoposStatusText({ ready: false, configured: false, missing: ["keys", "collection_account"] }), /bağlanmadı/);
  assert.match(m.neoposStatusText({ ready: false, configured: true, missing: ["collection_account"] }), /Tahsilat hesabı seçilmedi/);
  assert.match(m.neoposStatusText({ ready: false, configured: true, missing: ["verification"], verifyError: "Geçersiz" }), /doğrulanamadı.*Geçersiz/);
  assert.equal(m.NEOPOS_OWNER_ONLY, "Yalnız firma sahibi değiştirebilir.");
});
t("ayar ekranı: sahip değilse salt okunur", () => {
  const src = read("app/neopos-settings.tsx");
  assert.match(src, /isOwner\(user\)/);
  assert.match(src, /NEOPOS_OWNER_ONLY/);
  assert.match(src, /testID=\{`neopos-account-/);
});
t("test ödemesi: onaylanınca başarı, satış yok", () => {
  assert.equal(m.paymentTestOk({ status: "cancelled", test: true, test_ok: true, sale: null }), true);
  assert.equal(m.paymentTestOk({ status: "cancelled", test: true, test_ok: false }), false);
  assert.equal(m.paymentTestOk({ status: "paid", test_ok: true, sale: { id: "s1" } }), false);
  assert.equal(m.paymentTestOk(null), false);
  assert.equal(m.paymentState({ status: "cancelled", test: true, test_ok: true, sale: null }), "cancelled");
  assert.equal(m.NEOPOS_TEST_OK, "Test ödemesi başarılı – satış kaydedilmedi.");
});
t("test modu etiketi satış ekranında ve düğmede; başarı iletisi hata gibi gösterilmez", () => {
  const pos = read("app/pos.tsx");
  assert.match(pos, /testID="pos-neopos-test-badge"/);
  // T-0147: TEST öneki ana "Ödeme al" düğmesinde (src/pos-pay-choice chargeLabel).
  assert.match(pos, /chargeLabel\(payment, \{ uncertain, test: neopos\.test \}\)/);
  assert.match(pos, /testID="pos-neopos-test-ok"/);
  assert.match(read("src/useNeopos.ts"), /handlers\.current\.closed\([^)]*true, draftId\)/);
});
console.log(`${n} test geçti`);
