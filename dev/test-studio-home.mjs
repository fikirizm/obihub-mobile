// Birim testi: src/studio-home.ts (T-0144 ana sayfa: dönem, kıyas, 7 gün eğrisi, kanallar, Obi satırı).
// Çalıştırma: node dev/test-studio-home.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/studio-home.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

// 60 gün, en eski → bugün. Gün i'nin cirosu i+1 (bugün = 60), sipariş 1.
const daily = Array.from({ length: 60 }, (_, i) => ({ date: `d${String(i).padStart(2, "0")}`, total: i + 1, count: 1 }));
const sum = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k).reduce((s, x) => s + x, 0);

t("dönem etiketleri", () => assert.deepEqual([...m.PERIODS], ["Bugün", "Dün", "Son 7 gün", "Son 30 gün"]));

t("Bugün: sunucunun bugün rakamı; aynı saat verisi yoksa yüzde yok, 'Dün tüm gün'", () => {
  const f = m.periodFigures(daily, 0, { todayRevenue: 75, todayOrders: 3 });
  assert.equal(f.total, 75);
  assert.equal(f.count, 3);
  assert.equal(f.prev, 59);
  assert.equal(f.prevLabel, "Dün tüm gün");
  assert.equal(f.pct, null);
});
t("Bugün: dünle aynı saate kadar kıyas", () => {
  const f = m.periodFigures(daily, 0, { todayRevenue: 60, todayOrders: 2, sameTime: { revenue: 48, orders: 1 } });
  assert.equal(f.prev, 48);
  assert.equal(f.prevLabel, "Dün bu saate kadar");
  assert.equal(f.pct, 25);
});
t("Dün, 7 ve 30 gün önceki eş dönemle", () => {
  const d = m.periodFigures(daily, 1, {});
  assert.deepEqual([d.total, d.count, d.prev, d.prevLabel], [59, 1, 58, "Önceki gün"]);
  const w = m.periodFigures(daily, 2, { todayRevenue: 60 });
  assert.deepEqual([w.total, w.count, w.prev, w.prevLabel], [sum(54, 60), 7, sum(47, 53), "Önceki 7 gün"]);
  const mo = m.periodFigures(daily, 3, {});
  assert.deepEqual([mo.total, mo.prev, mo.prevLabel], [sum(31, 60), sum(1, 30), "Önceki 30 gün"]);
  assert.equal(Math.round(mo.pct), Math.round(100 * (sum(31, 60) / sum(1, 30) - 1)));
});
t("bugünkü nokta sunucunun bugün rakamından küçükse bugün rakamı alınır (7 gün toplamı)", () => {
  const w = m.periodFigures(daily, 2, { todayRevenue: 100, todayOrders: 4 });
  assert.equal(w.total, sum(54, 59) + 100);
  assert.equal(w.count, 6 + 4);
});
t("önceki dönem sıfır ya da eksik veri: yüzde yok", () => {
  const zero = daily.map((p, i) => (i < 30 ? { ...p, total: 0, count: 0 } : p));
  assert.equal(m.periodFigures(zero, 3, {}).pct, null);
  const short = daily.slice(-10);
  const f = m.periodFigures(short, 3, {});
  assert.equal(f.prev, null);
  assert.equal(f.pct, null);
});
t("günlük veri yoksa yalnız Bugün hazır", () => {
  const f = m.periodFigures(null, 0, { todayRevenue: 12, todayOrders: 1 });
  assert.equal(f.ready, true);
  assert.equal(f.total, 12);
  assert.equal(m.periodFigures(null, 2, {}).ready, false);
});

t("7 gün eğrisi: bugünde biter; Dün seçiliyse dünde biter", () => {
  assert.deepEqual(m.curve7(daily, 0, 0).map((x) => x.value), [54, 55, 56, 57, 58, 59, 60]);
  assert.deepEqual(m.curve7(daily, 0, 99).map((x) => x.value).slice(-1), [99]);
  assert.deepEqual(m.curve7(daily, 1, 0).map((x) => x.value), [53, 54, 55, 56, 57, 58, 59]);
  assert.deepEqual(m.curve7(daily.slice(-3), 0, 0), []);
});
t("eğri yolu: düz veride orta çizgi, değişende yükselen uç", () => {
  const flat = m.curvePath([5, 5, 5], 100, 40);
  assert.match(flat.d, /^M/);
  assert.ok(flat.points.every((p) => p[1] === 20));
  const up = m.curvePath([1, 2, 9], 100, 40);
  assert.ok(up.points[2][1] < up.points[0][1]);
  assert.equal(m.curvePath([], 100, 40).d, "");
});

const today = [
  { provider: "trendyol", channel: "Trendyol", integration_id: "i1", orders: 3, revenue: 300 },
  { provider: "pos", channel: "", orders: 2, revenue: 500 },
  { provider: "amazon", channel: "Amazon TR", integration_id: "i2", orders: 1, revenue: 50 },
];
t("kanallar: Bugün today_channels, 7 gün overview, diğer dönem yoksa null", () => {
  const rows = m.channelsFor(0, { today });
  assert.deepEqual(rows.map((r) => [r.name, r.revenue]), [["Kasa", 500], ["Trendyol", 300], ["Amazon TR", 50]]);
  assert.equal(m.channelsFor(2, { week: today }).length, 3);
  assert.equal(m.channelsFor(1, { today, week: today }), null);
  assert.equal(m.channelsFor(3, { today, week: today }), null);
  assert.equal(m.channelsFor(3, { byPeriod: { 3: today } }).length, 3);
});
t("Obi satırı dönem duyarlı", () => {
  const rows = m.channelsFor(0, { today });
  assert.equal(m.obiLine({ period: 0, rows, total: 850, focus: null }), "Bugün en çok satan kanal Kasa.");
  assert.equal(m.obiLine({ period: 2, rows, total: 850, focus: "trendyol:i1" }), "Son 7 gün satışların %35 kadarını Trendyol sağladı.");
  assert.equal(m.obiLine({ period: 1, rows: null, total: 0, focus: null }), "Dün satış yok. Siparişlerini ve stoklarını incele.");
  assert.equal(m.obiLine({ period: 3, rows: null, total: 10, focus: null }), "Son 30 gün satışlarını kanal kanal incele.");
  assert.equal(m.obiLine({ period: 0, rows, total: 850, focus: null, hidden: true }), "Siparişlerini ve stoklarını incele.");
});
t("seçili kanalın payı ve rakamı", () => {
  const rows = m.channelsFor(0, { today });
  const f = m.focusFigure(rows, "pos:");
  assert.equal(f.revenue, 500);
  assert.equal(f.orders, 2);
  assert.equal(m.focusFigure(rows, "yok:"), null);
});
t("kanal adı yoksa sağlayıcının okunur adı", () => {
  const rows = m.channelsFor(0, { today: [{ provider: "trendyol", revenue: 5 }, { provider: "hepsiburada", revenue: 4 }, { provider: "woocommerce", revenue: 3 }, { provider: "zzz", revenue: 1 }] });
  assert.deepEqual(rows.map((r) => r.name), ["Trendyol", "Hepsiburada", "WooCommerce", "zzz"]);
});
t("eğri yalnız en az 2 gün satış varsa görünür (hepsi 0 ya da tek gün → gizli)", () => {
  assert.equal(m.sparkVisible([0, 0, 0, 0, 0, 0, 0]), false);
  assert.equal(m.sparkVisible([0, 0, 0, 0, 0, 0, 120]), false);
  assert.equal(m.sparkVisible([0, 50, 0, 0, 0, 0, 120]), true);
  assert.equal(m.sparkVisible([]), false);
  assert.equal(m.sparkVisible([NaN, 5, -0]), false);
});
console.log(`${n} test geçti`);
