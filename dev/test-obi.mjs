// Birim testi: src/obi.ts ("Obi'ye Sor"; sunucu routers/obi.py, web pages/ObiAskPage.jsx + components/obi/ObiChat.jsx).
// Çalıştırma: node dev/test-obi.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/obi.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yollar", () => {
  assert.equal(m.statusPath, "/obi/status");
  assert.equal(m.chatPath, "/obi/chat");
  assert.equal(m.listPath, "/obi/conversations?page=1&per_page=50");
  assert.equal(m.convPath("a/b"), "/obi/conversations/a%2Fb");
  assert.equal(m.draftPath("x"), "/obi/conversations/x/ticket-draft");
  assert.equal(m.ticketPath("x"), "/obi/conversations/x/ticket");
});

t("gövde: mesaj kırpılır, yeni sohbette conversation_id null, bağlam mobil", () => {
  assert.deepEqual(m.chatBody("  merhaba ", null, "1.1.19"), { message: "merhaba", conversation_id: null, context: { route: "/obi", app_version: "mobil 1.1.19", browser: "ObiHub mobil" } });
  assert.equal(m.chatBody("a", "c1", "").conversation_id, "c1");
  assert.equal(m.chatBody("a", "c1", "").context.app_version, "mobil");
});

t("gönderilebilir mi: boş, uzun, hak bitti, kilit", () => {
  assert.equal(m.canSend("", 1000, 5), false);
  assert.equal(m.canSend("   ", 1000, 5), false);
  assert.equal(m.canSend("soru", 1000, 5), true);
  assert.equal(m.canSend("x".repeat(1001), 1000, 5), false);
  assert.equal(m.canSend("soru", 1000, 0), false);
  assert.equal(m.canSend("soru", 1000, null), true);
  assert.equal(m.canSend("soru", 0, null), true);
});

t("durum: günlük kullanım metni, kullanılamıyor, başlangıç soruları", () => {
  const st = { available: true, limits: { daily_limit: 100, daily_used: 12, turn_cap: 15, max_message_chars: 1000 }, starters: ["A?", "B?"], greeting: "Merhaba, ben Obi." };
  assert.deepEqual(m.statusView(st), { available: true, greeting: "Merhaba, ben Obi.", starters: ["A?", "B?"], usage: "Bugün 12 / 100 mesaj", maxChars: 1000 });
  const off = m.statusView({ available: false, limits: {}, starters: [] });
  assert.equal(off.available, false);
  assert.equal(off.usage, "");
  assert.equal(off.maxChars, 1000);
  assert.ok(off.greeting.startsWith("Merhaba, ben Obi."));
  assert.equal(m.statusView(null).starters.length, 4);
});

t("yanıt uygulama: kullanıcı ve Obi mesajı eklenir, hak ve öneri", () => {
  const prev = [{ id: "pending", role: "user", content: "Soru", pending: true }];
  const r = { conversation_id: "c1", user_message: { id: "u1", role: "user", content: "Soru" }, message: { id: "a1", role: "assistant", content: "Cevap", articles: [{ id: "k1", title: "Sipariş çekme", route: "/panel/siparisler" }] },
    turns_left: 3, turn_cap: 15, suggest_ticket: true, suggest_reason: "unsure", degraded: false };
  const out = m.applyReply(prev, r);
  assert.deepEqual(out.messages.map((x) => x.id), ["u1", "a1"]);
  assert.equal(out.conversationId, "c1");
  assert.equal(out.turnsLeft, 3);
  assert.equal(out.suggest, "Bu konuda emin değilim; yanlış yönlendirmek istemem. Destek ekibimiz bakabilir.");
  assert.equal(out.locked, false);
  assert.equal(m.applyReply([], { ...r, suggest_ticket: false, turns_left: 0 }).locked, true);
  assert.equal(m.applyReply([], { ...r, suggest_ticket: false }).suggest, "");
  assert.equal(m.applyReply([], { ...r, suggest_reason: "garip" }).suggest, m.SUGGEST.unsure);
});

t("hata: kod ve duruma göre kilit/öneri/bekleme", () => {
  assert.deepEqual(m.errorView({ status: 409, code: "obi_turn_cap", message: "Bu konuşmada mesaj sınırına ulaştık." }), { text: "Bu konuşmada mesaj sınırına ulaştık.", locked: true, suggest: m.SUGGEST.long_chat, cooldown: 0, keepInput: false });
  const daily = m.errorView({ status: 429, code: "obi_daily_limit", message: "Bugünkü Obi mesaj hakkınız doldu (günde 100)." });
  assert.equal(daily.locked, true);
  assert.equal(daily.suggest, m.SUGGEST.unresolved);
  const rate = m.errorView({ status: 429, code: "obi_rate_limited", message: "Çok hızlı yazıyorsunuz.", retryAfter: 12 });
  assert.deepEqual([rate.locked, rate.cooldown, rate.keepInput], [false, 12, true]);
  assert.equal(m.errorView({ status: 429, code: "obi_rate_limited", message: "x" }).cooldown, 30);
  const net = m.errorView({ status: 0, message: "Sunucuya bağlanılamıyor." });
  assert.equal(net.keepInput, true);
  assert.equal(net.text, "Sunucuya bağlanılamıyor.");
  assert.equal(m.errorView({ status: 500, message: "Sunucu hatası (500)" }).text, "Obi şu an yanıt veremedi.");
  // detail nesnesi içinde kod (sunucu {code, detail} gövdesi api.ts'te code'a taşınır)
  assert.equal(m.errorView({ status: 409, code: "obi_token_budget", message: "Bu konuşma uzadı." }).locked, true);
});

t("yüklenen sohbet: hak bittiyse kilit ve öneri", () => {
  const c = m.loadedView({ conversation: { id: "c1", turns_left: 0, status: "open", ticket_code: null }, messages: [{ id: "1", role: "user", content: "a" }] });
  assert.equal(c.locked, true);
  assert.equal(c.suggest, m.SUGGEST.long_chat);
  assert.equal(c.messages.length, 1);
  const e = m.loadedView({ conversation: { id: "c2", turns_left: 9, status: "escalated", ticket_code: "DST-1234", ticket_id: "t1" }, messages: [] });
  assert.deepEqual([e.locked, e.suggest, e.ticket], [false, "", { code: "DST-1234", id: "t1" }]);
});

t("metin: /panel bağlantıları düz metinde kalır ama ayrılır; yardım makaleleri başlık", () => {
  assert.deepEqual(m.segments("Bakın: /panel/siparisler ve http://x.com/panel/a"), [
    { type: "text", value: "Bakın: " }, { type: "link", value: "/panel/siparisler" }, { type: "text", value: " ve http://x.com/panel/a" },
  ]);
  assert.equal(m.mobileRoute("/panel/siparisler"), "/(tabs)/orders");
  assert.equal(m.mobileRoute("/panel/urunler"), "/products");
  assert.equal(m.mobileRoute("/panel/hesabim/destek-taleplerim"), "/support");
  assert.equal(m.mobileRoute("/panel/ayarlar/eposta-sablonlari"), null);
  assert.equal(m.mobileLabel("/panel/entegrasyonlar"), "Mağaza");
  assert.equal(m.mobileLabel("/panel/siparisler?durum=yeni"), "Siparişler");
  assert.equal(m.mobileLabel("/panel/ayarlar/eposta-sablonlari"), "/panel/ayarlar/eposta-sablonlari");
  assert.deepEqual(m.articleTitles({ articles: [{ title: "A" }, { title: "" }, { title: "B" }] }), ["A", "B"]);
});

t("geçmiş satırı ve talep taslağı", () => {
  assert.deepEqual(m.historyRow({ id: "c", title: "", last_preview: "son", status: "escalated" }), { title: "Yeni sohbet", preview: "son", escalated: true });
  const d = m.draftForm({ draft: { subject: "Sipariş görünmüyor", message: "Özet", category: "orders", priority: "high" } });
  assert.deepEqual(d, { subject: "Sipariş görünmüyor", message: "Özet", category: "orders", priority: "high" });
  assert.deepEqual(m.draftForm(null), { subject: "", message: "", category: "", priority: "normal" });
  assert.equal(m.validateDraft({ subject: "ab", message: "x".repeat(10) }), "Konu en az 3 karakter olmalı.");
  assert.equal(m.validateDraft({ subject: "abc", message: "kısa" }), "Mesaj en az 10 karakter olmalı.");
  assert.equal(m.validateDraft({ subject: "abc", message: "x".repeat(10) }), "");
  assert.deepEqual(m.ticketBody({ subject: " Konu ", message: " Mesaj metni burada ", category: "", priority: "normal" }, "1.1.19"), {
    subject: "Konu", message: "Mesaj metni burada", priority: "normal", context: { route: "/obi", app_version: "mobil 1.1.19", browser: "ObiHub mobil" },
  });
});

t("T-0072/T-0086: Obi kayıt bağlantıları mobil ekrana çevrilir, yardım makalesi sayılmaz", () => {
  const msg = { articles: [{ id: "cari-ekstre", kind: "record", title: "78 Event ekstresi", route: "/panel/musteriler/c-9" }, { kind: "record", title: "Finans Merkezi", route: "/panel/finans" }, { title: "Yardım", route: "/panel/siparisler" }] };
  assert.deepEqual(m.articleTitles(msg), ["Yardım"]);
  assert.deepEqual(m.recordLinks(msg), [
    { title: "78 Event ekstresi", to: { pathname: "/customers/[id]", params: { id: "c-9", name: "78 Event", ledger: "1", origin: "customers" } } },
    { title: "Finans Merkezi", to: { pathname: "/(tabs)/finance" } },
  ]);
  assert.deepEqual(m.recordLinks({ articles: [{ kind: "record", title: "x", route: "/panel/ayarlar" }] }), []);
  assert.equal(m.mobileRoute("/panel/finans"), "/(tabs)/finance");
});
t("T-0092: web abonelik yolu Obi yanıtında gösterilmez", () => {
  assert.deepEqual(m.segments("Bakın: /panel/hesabim/abonelik ve /panel/urunler"), [{ type: "text", value: "Bakın:  ve " }, { type: "link", value: "/panel/urunler" }]);
  assert.equal(m.mobileRoute("/panel/abonelik"), null);
});
console.log(`\n${n} test geçti`);
