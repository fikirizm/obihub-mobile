// Birim testi: src/low-stock.ts (T-0043 madde 2). Sunucu (T-0042): ürün yanıtında is_low; GET /products?stock_state=low;
// critical_stock {total, by_warehouse}. Eşik girilmemiş ürün düşük sayılmaz; istemcide yedek kural yok.
// Çalıştırma: node dev/test-low-stock.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (f) => readFileSync(join(here, "../frontend", f), "utf8");
const js = ts.transpileModule(read("src/low-stock.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

await t("düşük kümesi sunucu süzgecinden, tüm sayfalar", async () => {
  const paths = [];
  const rows = Array.from({ length: m.LOW_PAGE + 2 }, (_, i) => ({ id: `p${i}` }));
  const ids = await m.lowStockIds(async (path) => {
    paths.push(path);
    const skip = Number(/skip=(\d+)/.exec(path)[1]);
    return rows.slice(skip, skip + m.LOW_PAGE);
  });
  assert.equal(ids.size, m.LOW_PAGE + 2);
  assert.deepEqual(paths, [`/products?stock_state=low&limit=${m.LOW_PAGE}&skip=0`, `/products?stock_state=low&limit=${m.LOW_PAGE}&skip=${m.LOW_PAGE}`]);
});
await t("kritik seviye metni: toplam, depo, tanımsız", () => {
  assert.equal(m.criticalText(null), "tanımlı değil");
  assert.equal(m.criticalText({}), "tanımlı değil");
  assert.equal(m.criticalText({ total: null, by_warehouse: {} }), "tanımlı değil");
  assert.equal(m.criticalText({ total: 0 }), "Toplam 0");
  assert.equal(m.criticalText({ total: 5, by_warehouse: { w1: 2, w9: 3 } }, { w1: "Merkez" }), "Toplam 5 · Merkez 2 · Depo 3");
});
await t("ekranlarda istemci eşiği kalmadı", () => {
  const list = read("app/products/index.tsx"), detail = read("app/products/[id].tsx");
  assert.doesNotMatch(list, /LEGACY_LOW_STOCK|stock <= 5|\/dashboard\/low-stock/);
  assert.doesNotMatch(detail, /stock <= 5/);
});
await t("panel uyarısı: düşük ve tükenen iki satır; tek parça varsa açıklama kalır", () => {
  assert.deepEqual(m.alertText({ type: "low_stock", title: "3 ürün kritik seviyenin altında · 2 ürün tükendi", desc: "A" }), { title: "3 ürün kritik seviyenin altında", subtitle: "2 ürün tükendi" });
  assert.deepEqual(m.alertText({ type: "low_stock", title: "2 ürün tükendi", desc: "A" }), { title: "2 ürün tükendi", subtitle: "A" });
  assert.deepEqual(m.alertText({ type: "stale_orders", title: "x · y", desc: "B" }), { title: "x · y", subtitle: "B" });
});
await t("uyarı hedefi: sunucunun /urunler yolu ürün listesine gider", () => {
  assert.deepEqual(m.stockAlertParams("/urunler?filter=low"), { filter: "low" });
  assert.deepEqual(m.stockAlertParams("/stok"), { filter: "low" });
  assert.deepEqual(m.stockAlertParams("/urunler?filter=out"), { filter: "out" });
  assert.equal(m.stockAlertParams("/siparisler"), null);
});
await t("stok bitti: sunucu süzgeci stock_state=zero (web sekmesi) ve ürün ekranında çip", async () => {
  const paths = [];
  const ids = await m.lowStockIds(async (path) => { paths.push(path); return [{ id: "p1" }]; }, "zero");
  assert.deepEqual([...ids], ["p1"]);
  assert.equal(paths[0], `/products?stock_state=zero&limit=${m.LOW_PAGE}&skip=0`);
  const list = read("app/products/index.tsx");
  assert.match(list, /label(=|: )"(Stok bitti|Tükendi)"/);
  assert.match(list, /products-filter-out/);
});
// T-0066 / T-0069: /stock/summary totals.out_of_stock, negative_stock, low_stock, level_defined (tek tanım; Ürünler ile aynı sayı)
t("T-0069: stok sayı hücreleri: tükendi, eksi, kritik altı", () => {
  const cells = m.stockCountCells({ out: 608, negative: 2, low: 14, levelDefined: 40 });
  assert.deepEqual(cells.map((c) => [c.key, c.label, c.value, c.filter]), [
    ["out", "Tükendi", 608, "out"],
    ["negative", "Eksi stok", 2, null],
    ["low", "Kritik altı", 14, "low"],
  ]);
});
t("T-0069: eksi stok yoksa gizli; seviye girilmemişse kritik altı yok, not var", () => {
  assert.deepEqual(m.stockCountCells({ out: 0, negative: 0, low: 0, levelDefined: 0 }).map((c) => c.key), ["out"]);
  assert.equal(m.stockCountsNote({ out: 5, negative: 0, low: 0, levelDefined: 0 }), "Kritik seviye tanımlı değil; tükenenler dışında uyarı üretilmez.");
  assert.equal(m.stockCountsNote({ out: 5, negative: 0, low: 0, levelDefined: 3 }), null);
});
t("T-0069: eski sunucu (alan yok) → hücre ve not yok", () => {
  assert.deepEqual(m.stockCountCells(null), []);
  assert.deepEqual(m.stockCountCells({}), []);
  assert.equal(m.stockCountsNote({}), null);
});
console.log(`\n${n} test geçti`);
