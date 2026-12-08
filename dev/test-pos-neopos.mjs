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
  const catchBlock = read("app/pos.tsx").split("if (viaNeopos) {")[2].split("return;")[0];
  assert.match(catchBlock, /nextPosKey\(keyRef\.current, e,/);
});
console.log(`${n} test geçti`);
