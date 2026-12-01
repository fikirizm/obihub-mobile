// Birim testi: src/account-deletion.ts — hesap ve firma silme talebi (App Store 5.1.1(v); PM 1 Ara sözleşmesi).
// Uçlar: GET/POST/DELETE /account/deletion-request. Çalıştırma: node dev/test-account-deletion.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/account-deletion.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yol ve gövde", () => {
  assert.equal(m.DELETION_PATH, "/account/deletion-request");
  assert.deepEqual(m.requestBody("  gizli  ", ""), { password: "  gizli  " });
  assert.deepEqual(m.requestBody("gizli", "  Artık kullanmıyorum "), { password: "gizli", reason: "Artık kullanmıyorum" });
  assert.equal(m.validatePassword(""), "Onaylamak için parolanızı girin.");
  assert.equal(m.validatePassword("   "), "Onaylamak için parolanızı girin.");
  assert.equal(m.validatePassword("x"), "");
});

t("durum: yok / bekliyor; tarih biçimi", () => {
  assert.deepEqual(m.statusView({ status: "none" }), { pending: false, requestedAt: "", scheduledFor: "", text: "" });
  const v = m.statusView({ status: "pending", requested_at: "2026-12-01T09:30:00Z", scheduled_for: "2026-12-31T09:30:00Z" });
  assert.equal(v.pending, true);
  assert.equal(v.requestedAt, "01.12.2026");
  assert.equal(v.scheduledFor, "31.12.2026");
  assert.equal(v.text, "Silme talebiniz 01.12.2026 tarihinde alındı. Hesabınız ve firmanızın verileri 31.12.2026 tarihinde kalıcı olarak silinecek. O güne kadar talebi iptal edebilirsiniz.");
  assert.equal(m.statusView(null).pending, false);
  assert.equal(m.statusView({ status: "pending" }).text, "Silme talebiniz alındı. Silme gerçekleşene kadar talebi iptal edebilirsiniz.");
});

t("onay penceresi ve hata metinleri", () => {
  const c = m.confirmCopy("ObiHub Deneme Ltd.");
  assert.equal(c.title, "Hesap ve firma silinsin mi?");
  assert.equal(c.message, "ObiHub Deneme Ltd. firmasının tüm verileri 30 gün sonra kalıcı olarak silinir. Bu süre içinde talebi iptal edebilirsiniz.");
  assert.equal(c.confirmLabel, "Silme talebi aç");
  assert.equal(m.confirmCopy("").message.startsWith("Firmanızın tüm verileri"), true);
  assert.equal(m.errorText({ status: 401, code: "INVALID_PASSWORD" }), "Parola yanlış. Tekrar deneyin.");
  // PM 1 Ara: sunucu yanlış parolada 400 + detail.code INVALID_PASSWORD döner; eşleme durum koduna değil koda bağlı.
  assert.equal(m.errorText({ status: 400, code: "INVALID_PASSWORD", message: "Parola hatalı." }), "Parola yanlış. Tekrar deneyin.");
  assert.equal(m.errorText({ status: 401, message: "Oturumunuz sona erdi. Lütfen tekrar giriş yapın." }), "Oturumunuz sona erdi. Lütfen tekrar giriş yapın.");
  assert.equal(m.errorText({ status: 403, code: "ACCOUNT_DELETE_OWNER_ONLY" }), "Silme talebini yalnız firma sahibi açabilir.");
  assert.equal(m.errorText({ status: 500, message: "Sunucu hatası (500)" }), "Silme talebi şu an işlenemedi. Biraz sonra tekrar deneyin.");
  assert.equal(m.errorText({ status: 409, message: "Zaten bekleyen bir talep var." }), "Zaten bekleyen bir talep var.");
  assert.equal(m.OWNER_ONLY_TEXT, "Silme talebini yalnız firma sahibi açabilir.");
});

t("sunucu desteği: uç yoksa (404/405) ekran 'henüz kullanılamıyor' der", () => {
  assert.equal(m.unavailable({ status: 404 }), true);
  assert.equal(m.unavailable({ status: 405 }), true);
  assert.equal(m.unavailable({ status: 500 }), false);
  assert.equal(m.unavailable({ status: 0 }), false);
});

t("yanlış parola 401'i oturum düşmesi sayılmaz (ortak request yenileme/çıkış yapmaz)", () => {
  assert.equal(m.isPasswordReject(401, "INVALID_PASSWORD"), true);
  assert.equal(m.isPasswordReject(401, ""), false);
  assert.equal(m.isPasswordReject(401, undefined), false);
  assert.equal(m.isPasswordReject(403, "INVALID_PASSWORD"), false);
});

console.log(`\n${n} test geçti`);
