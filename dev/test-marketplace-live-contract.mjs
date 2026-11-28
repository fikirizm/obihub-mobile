// Sözleşme testi: canlı pazaryeri yayını (obihub2027/main 07d0431bf) yetenek yanıtları → mobil ayrıştırıcılar.
// Fikstür backend kodundan üretildi (dev/fixtures/marketplace-live-07d0431bf.json): sorular ve hakediş yetenekleri,
// /integrations/capabilities kaydı. Çalıştırma: node dev/test-marketplace-live-contract.mjs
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
const mf = await load("marketplace-finance.ts");
const mq = await load("marketplace-questions.ts");
const fx = JSON.parse(readFileSync(join(here, "fixtures/marketplace-live-07d0431bf.json"), "utf8"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

// Router yanıtı: {channels: [...capabilities(), connected, sync_error(, last_sync_at)]}
const withConn = (rows, providers) => rows.map((c) => ({ ...c, connected: providers.includes(c.provider), sync_error: null, last_sync_at: null }));

t("canlı kayıt: HB hakedişi 'coming_soon' iki uçtan da okunur", () => {
  const hb = fx.finance_caps.find((c) => c.provider === "hepsiburada");
  assert.equal(hb.status, "coming_soon");
  assert.equal(hb.coming_soon, true);
  assert.equal(hb.enabled, false);
  assert.deepEqual([...mf.soonProviders(fx.finance_caps, null)], ["hepsiburada"]);
  assert.deepEqual([...mf.soonProviders([], fx.registry)], ["hepsiburada"]);
  assert.deepEqual([...mf.soonProviders(fx.finance_caps, fx.registry)], ["hepsiburada"]);
});

t("hakediş: Trendyol+HB bağlı firma — HB 'hazırlanıyor', tutar/kesinti notu yok", () => {
  const caps = withConn(fx.finance_caps, ["trendyol", "hepsiburada"]);
  const soon = mf.soonProviders(caps, fx.registry);
  const ch = mf.financeChannels(caps, soon);
  assert.deepEqual(ch.map((o) => o.label), ["Tüm kanallar", "Trendyol", "Hepsiburada — hazırlanıyor"]);
  const notes = mf.capNotes(caps, soon);
  assert.deepEqual(notes, ["Hepsiburada hakediş özeti hazırlanıyor."]);
  const u = mf.unsupportedOf(caps, "hepsiburada", soon);
  assert.equal(u.soon, true);
  assert.equal(u.title, "Hepsiburada hakediş özeti hazırlanıyor");
  assert.equal(mf.unsupportedOf(caps, "trendyol", soon), null);
  assert.equal(mf.unsupportedOf(caps, "", soon), null);
  assert.equal(mf.financeMenuVisible({ channels: caps }), true);
});

t("hakediş: yalnız HB bağlı firma — menü görünür, ekran 'yakında' durumu (hata değil)", () => {
  const caps = withConn(fx.finance_caps, ["hepsiburada"]);
  const soon = mf.soonProviders(caps, fx.registry);
  assert.equal(mf.financeMenuVisible({ channels: caps }), true);
  assert.deepEqual(mf.financeIssues(caps.map((c) => ({ ...c, sync_error: "eski hata" })), soon), []);
  assert.deepEqual(mf.capNotes(caps, soon), ["Hepsiburada hakediş özeti hazırlanıyor."]);
});

t("hakediş: N11/Pazarama bağlı — destek yok etiketleri, İdefix kısmi notu", () => {
  const caps = withConn(fx.finance_caps, ["idefix", "n11", "pazarama"]);
  const soon = mf.soonProviders(caps, fx.registry);
  const ch = mf.financeChannels(caps, soon).map((o) => o.label);
  assert.deepEqual(ch, ["Tüm kanallar", "İdefix", "N11 — Pazaryeri API'si desteklemiyor", "Pazarama — Henüz desteklenmiyor"]);
  const notes = mf.capNotes(caps, soon);
  assert.ok(notes[0].startsWith("İdefix: Yalnız sipariş kalemi"));
  assert.ok(notes.some((x) => x.startsWith("N11: Pazaryeri API'si desteklemiyor.")));
  assert.equal(mf.unsupportedOf(caps, "n11", soon).title, "Pazaryeri API'si desteklemiyor");
});

t("hakediş: hiç bağlı kanal yok — menü gizli", () => {
  assert.equal(mf.financeMenuVisible({ channels: withConn(fx.finance_caps, []) }), false);
  assert.equal(mf.financeMenuVisible(null), false);
});

t("sorular: canlı kanal kaydı — Trendyol/HB/İdefix açık, menü yalnız bağlı açık kanalla", () => {
  const open = fx.questions_caps.filter((c) => c.enabled).map((c) => c.provider);
  assert.ok(open.includes("trendyol") && open.includes("hepsiburada") && open.includes("idefix"));
  const caps = withConn(fx.questions_caps, ["trendyol"]);
  assert.deepEqual(mq.questionsMenu({ channels: caps }, { waiting: 2, verifying: 1, due_soon: 1 }), { visible: true, count: 3, urgent: true });
  assert.deepEqual(mq.questionsMenu({ channels: withConn(fx.questions_caps, []) }, { waiting: 5 }), { visible: false, count: 0, urgent: false });
  const closed = fx.questions_caps.filter((c) => !c.enabled).map((c) => c.provider);
  if (closed.length) assert.equal(mq.questionsMenu({ channels: withConn(fx.questions_caps, closed) }, { waiting: 5 }).visible, false);
});

t("sorular: HB 'unverified' ama açık — süzgeçte normal seçenek", () => {
  const caps = withConn(fx.questions_caps, ["hepsiburada"]);
  const opts = mq.channelOptions(caps);
  assert.deepEqual(opts.map((o) => o.label), ["Tüm kanallar", "Hepsiburada"]);
  assert.equal(opts[1].disabled, undefined);
});

t("sorular: canlı durum etiketleri (unknown/expired dahil) olduğu gibi yazılır", () => {
  const rows = [
    ["verifying", "Onay bekleniyor", "info"],
    ["answered", "Cevaplandı", "success"],
    ["rejected", "Reddedildi", "error"],
    ["expired", "Süresi doldu", "neutral"],
    ["unknown", "Durum doğrulanamadı", "neutral"],
  ];
  for (const [status, status_label, kind] of rows) assert.deepEqual(mq.badgeView({ status, status_label, can_answer: false }), { label: status_label, kind });
});

console.log(`\n${n} test geçti`);
