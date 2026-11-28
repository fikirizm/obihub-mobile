// Birim testi: src/marketplace-questions.ts (Dalga 1B Müşteri Soruları). Sunucu: routers/marketplace_questions.py,
// marketplace_questions._public. Web: pages/MarketplaceQuestionsPage.jsx. Çalıştırma: node dev/test-marketplace-questions.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/marketplace-questions.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("liste yolu: sekme, kanal, arama, sayfa", () => {
  assert.equal(m.listPath({ tab: "waiting", page: 1 }), "/marketplace-questions?status=waiting&page=1&limit=20");
  assert.equal(m.listPath({ tab: "all", provider: "trendyol", q: " kupa ", page: 2 }), "/marketplace-questions?provider=trendyol&q=kupa&page=2&limit=20");
  assert.equal(m.listPath({ tab: "garip", page: 1 }), "/marketplace-questions?page=1&limit=20");
  assert.deepEqual(m.TABS.map((x) => x.label), ["Cevap bekleyen", "Cevaplanan", "Tümü"]);
});
t("sekme sayıları: bekleyen = waiting + verifying", () => {
  const s = { waiting: 3, verifying: 2, answered: 5, total: 12 };
  assert.equal(m.tabCount(s, "waiting"), 5);
  assert.equal(m.tabCount(s, "answered"), 5);
  assert.equal(m.tabCount(s, "all"), 12);
  assert.equal(m.tabCount(undefined, "all"), 0);
  assert.equal(m.pendingCount({ waiting: 3, verifying: 2 }), 5);
  assert.equal(m.pendingCount(null), 0);
});
t("kalan süre metni", () => {
  assert.equal(m.remainingText(null), "");
  assert.equal(m.remainingText(-1), "Süre doldu");
  assert.equal(m.remainingText(30), "1 dk kaldı");
  assert.equal(m.remainingText(1800), "30 dk kaldı");
  assert.equal(m.remainingText(7200), "2 sa kaldı");
  assert.equal(m.remainingText(3 * 86400 + 5), "3 gün kaldı");
});
t("durum rozeti: bekleyen soruda kalan süre ve aciliyet; diğerlerinde sunucu etiketi aynen", () => {
  assert.deepEqual(m.badgeView({ status: "waiting", remaining_seconds: 7200 }), { label: "2 sa kaldı", kind: "error" });
  assert.deepEqual(m.badgeView({ status: "waiting", remaining_seconds: 3 * 86400 }), { label: "3 gün kaldı", kind: "warning" });
  assert.deepEqual(m.badgeView({ status: "waiting", remaining_seconds: null }), { label: "Cevap bekliyor", kind: "warning" });
  assert.deepEqual(m.badgeView({ status: "answered", status_label: "Cevaplandı" }), { label: "Cevaplandı", kind: "success" });
  // Yeni "unknown" durumu: etiket olduğu gibi, nötr ton.
  assert.deepEqual(m.badgeView({ status: "unknown", status_label: "Durum doğrulanamadı" }), { label: "Durum doğrulanamadı", kind: "neutral" });
  assert.deepEqual(m.badgeView({ status: "yepyeni", status_label: "Yeni durum" }), { label: "Yeni durum", kind: "neutral" });
  assert.equal(m.badgeView({ status: "verifying", status_label: "Onay bekleniyor" }).kind, "info");
  assert.equal(m.badgeView({ status: "rejected", status_label: "Reddedildi" }).kind, "error");
});
t("cevap düğmesi yalnız can_answer true iken", () => {
  assert.equal(m.canAnswer({ status: "waiting", can_answer: true }), true);
  assert.equal(m.canAnswer({ status: "waiting", can_answer: false }), false);
  assert.equal(m.canAnswer({ status: "unknown" }), false);
  assert.equal(m.canAnswer({ status: "waiting", can_answer: "true" }), false);
});
t("cevap kuralı ve doğrulama (kanal en az/en çok)", () => {
  const q = { provider_label: "Trendyol", rules: { min: 10, max: 2000 } };
  assert.equal(m.rulesText(q.rules), "en az 10, en çok 2000 karakter");
  assert.equal(m.rulesText({ min: 0, max: 500 }), "en çok 500 karakter");
  assert.equal(m.rulesText({}), "");
  assert.equal(m.answerProblem("  ", q), "Cevap boş olamaz.");
  assert.equal(m.answerProblem("kısa", q), "Trendyol cevabı en az 10 karakter olmalı.");
  assert.equal(m.answerProblem("x".repeat(2001), q), "Trendyol cevabı en çok 2000 karakter olabilir.");
  assert.equal(m.answerProblem("Merhaba, ürün stokta mevcut.", q), "");
  assert.equal(m.answerProblem("x".repeat(2500), { rules: {} }), "Cevap en çok 2000 karakter olabilir.");
  assert.equal(m.answerMax({ rules: { max: 0 } }), 2000);
});
t("cevap sonucu: doğrulanıyor bilgi, aksi başarı", () => {
  assert.deepEqual(m.answerResult({ status: "verifying" }), { text: "Cevap gönderildi, pazaryeri onayı bekleniyor.", kind: "info" });
  assert.deepEqual(m.answerResult({ status: "answered" }), { text: "Cevabınız pazaryerine gönderildi.", kind: "success" });
});
t("cevap hatası: sunucu metni; durum değiştiyse liste yenilenir", () => {
  assert.equal(m.answerError({ message: "Trendyol cevabı kabul etmedi: küfür", code: "MARKETPLACE_REJECTED" }).text, "Trendyol cevabı kabul etmedi: küfür");
  assert.equal(m.answerError({ message: "", code: "" }).text, "Cevap gönderilemedi. Birkaç dakika sonra yeniden deneyin.");
  assert.equal(m.answerError({ code: "QUESTION_NOT_WAITING", message: "x" }).reload, true);
  assert.equal(m.answerError({ code: "QUESTION_VERIFYING", message: "x" }).reload, true);
  assert.equal(m.answerError({ code: "MARKETPLACE_RATE_LIMITED", message: "x" }).reload, false);
});
t("eşitleme sonucu metni", () => {
  assert.deepEqual(m.syncResult({ stores: 2, new: 3, errors: [] }), { text: "3 yeni soru geldi.", kind: "success" });
  assert.deepEqual(m.syncResult({ stores: 2, new: 0, errors: [] }), { text: "Sorular güncel.", kind: "success" });
  assert.deepEqual(m.syncResult({ stores: 0, errors: [] }), { text: "Soru çekilebilecek bağlı pazaryeri yok.", kind: "info" });
  assert.deepEqual(m.syncResult({ stores: 1, errors: [{ message: "Trendyol yetki vermedi." }] }), { text: "Trendyol yetki vermedi.", kind: "error" });
  assert.equal(m.syncResult({ stores: 1, errors: [{}] }).text, "Bazı kanalların soruları okunamadı.");
});
t("kanal seçenekleri: bağlı kanallar; desteklenmeyen pasif etiketli", () => {
  const caps = [{ provider: "trendyol", label: "Trendyol", enabled: true, connected: true }, { provider: "n11", label: "N11", enabled: false, connected: true, status: "unsupported" },
    { provider: "idefix", label: "İdefix", enabled: true, connected: false }];
  assert.deepEqual(m.channelOptions(caps), [{ id: "", label: "Tüm kanallar" }, { id: "trendyol", label: "Trendyol" }, { id: "n11", label: "N11 — Pazaryeri API'si desteklemiyor", disabled: true }]);
  assert.deepEqual(m.channelOptions([{ provider: "trendyol", label: "Trendyol", enabled: true, connected: false }, { provider: "amazon", label: "Amazon", enabled: false }]).map((o) => o.id), ["", "trendyol"]);
  assert.deepEqual(m.syncIssues(caps.concat([{ provider: "hepsiburada", label: "Hepsiburada", enabled: true, connected: true, sync_error: "Yetki yok." }])), ["Hepsiburada: Yetki yok."]);
});
t("satır alt metni ve cevap bilgisi", () => {
  const q = { kind: "order", order_number: "TY-1", customer_name: "Ayşe", created_at: "2026-11-27T09:00:00Z", product: null, answer: { source: "obihub", by: "Ece", text: "x" } };
  assert.equal(m.productTitle(q), "Sipariş TY-1");
  assert.equal(m.productTitle({ kind: "product", product: { name: "Kupa" } }), "Kupa");
  assert.equal(m.productTitle({ kind: "product" }), "Ürün sorusu");
  assert.match(m.rowMeta(q), /^Ayşe · 27\.11\.2026 · Cevaplayan: Ece$/);
  assert.equal(m.answerMeta({ source: "obihub", by: "Ece", at: "2026-11-27T10:00:00Z", pending: true }), "ObiHub'dan · Ece · 27.11.2026 · onay bekleniyor");
  assert.equal(m.answerMeta({ source: "marketplace" }), "Pazaryeri panelinden");
});
t("güvenli bağlantı: yalnız http(s)", () => {
  assert.equal(m.safeUrl("https://x.com/a"), "https://x.com/a");
  assert.equal(m.safeUrl("javascript:alert(1)"), "");
  assert.equal(m.safeUrl(null), "");
});

// Menü > Operasyon (kullanıcı kararı 28 Kas): yalnız soru destekleyen pazaryeri entegrasyonu olan firmada; okunamazsa gizli.
t("menü görünürlüğü ve rozet", () => {
  const caps = { channels: [{ provider: "trendyol", enabled: true, connected: true }, { provider: "n11", enabled: false, connected: true }] };
  assert.deepEqual(m.questionsMenu(caps, { waiting: 2, verifying: 1, due_soon: 1 }), { visible: true, count: 3, urgent: true });
  assert.deepEqual(m.questionsMenu(caps, null), { visible: true, count: 0, urgent: false });
  assert.equal(m.questionsMenu({ channels: [{ provider: "n11", enabled: false, connected: true }, { provider: "trendyol", enabled: true, connected: false }] }, {}).visible, false);
  assert.equal(m.questionsMenu(null, { waiting: 5 }).visible, false);
  assert.equal(m.questionsMenu(null, { waiting: 5 }).count, 0);
  assert.equal(m.badgeText(120), "99+");
  assert.equal(m.badgeText(7), "7");
});
console.log(`${n} test geçti`);
