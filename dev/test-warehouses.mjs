// Birim testi: src/warehouses.ts — Depolar listesi ve depo stoğu (salt okunur; web pages/stock/WarehousesPage.jsx, WarehouseDetailPage.jsx;
// uçlar GET /warehouses?include_archived=&with_totals=1, /warehouses/{id}?with_totals=1, /warehouses/{id}/stock, /settings/warehouse-source[/mapping]).
// Çalıştırma: node dev/test-warehouses.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/warehouses.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const MAIN = { id: "wh-main", name: "Ana depo", code: "ANA", is_default: true, archived: false, address: { district: "Kadıköy", city: "İstanbul" }, totals: { products: 12, quantity: 1240.5, negative_products: 2 }, parasut: { name: "Merkez" } };
const IST = { id: "wh-ist", name: "İstanbul depo", code: null, is_default: false, archived: false, is_abroad: false, totals: { products: 10, quantity: 95, negative_products: 0 } };
const OLD = { id: "wh-old", name: "Eski depo", archived: true, totals: { products: 0, quantity: 7, negative_products: 0 } };

t("yollar", () => {
  assert.equal(m.listPath(false), "/warehouses?include_archived=0&with_totals=1");
  assert.equal(m.listPath(true), "/warehouses?include_archived=1&with_totals=1");
  assert.equal(m.detailPath("a/b"), "/warehouses/a%2Fb?with_totals=1");
  assert.equal(m.stockPath("wh-ist", {}), "/warehouses/wh-ist/stock?only_nonzero=1&limit=50");
  assert.equal(m.stockPath("wh-ist", { q: " kahve ", cursor: "c2" }), "/warehouses/wh-ist/stock?q=kahve&only_nonzero=1&cursor=c2&limit=50");
  assert.equal(m.SOURCE_PATH, "/settings/warehouse-source");
  assert.equal(m.MAPPING_PATH, "/settings/warehouse-source/mapping");
});

t("depo kaynağı: Paraşüt depoları (salt okunur liste) / ObiHub + eşleştirme / yalnız ObiHub", () => {
  assert.equal(m.sourceMode({ parasut_connected: true, source: "parasut" }), "parasut");
  assert.equal(m.sourceMode({ parasut_connected: true, source: "obihub" }), "mapped");
  assert.equal(m.sourceMode({ parasut_connected: false, source: "parasut" }), "obihub");
  assert.equal(m.sourceMode(null), "obihub");
});

t("özet: arşivdekiler sayılmaz; toplam adet ve eksi stok", () => {
  assert.deepEqual(m.summary([MAIN, IST, OLD]), { count: "2", quantity: "1.335,5", negative: 2 });
  assert.deepEqual(m.summary([{ id: "x", name: "X" }]), { count: "1", quantity: "—", negative: 0 });
});

t("satır: kod, konum, rozetler, eksi stok", () => {
  const a = m.rowView(MAIN, true);
  assert.equal(a.title, "Ana depo");
  assert.equal(a.subtitle, "Kod: ANA · Kadıköy, İstanbul");
  assert.deepEqual(a.badges.map((b) => [b.label, b.kind]), [["Varsayılan", "success"], ["Paraşüt: Merkez", "info"], ["2 ürün eksi stokta", "error"]]);
  assert.equal(a.meta, "12 ürün · 1.240,5 adet");
  const b = m.rowView(IST, true);
  assert.equal(b.subtitle, "Kodsuz");
  assert.deepEqual(b.badges.map((x) => x.label), ["Paraşüt'le eşleşmedi"]);
  assert.deepEqual(m.rowView(IST, false).badges, []);
  assert.deepEqual(m.rowView(OLD, false).badges.map((x) => x.label), ["Arşivde"]);
  assert.equal(m.rowView({ id: "z", name: "Z", is_abroad: true }, false).subtitle, "Kodsuz · Yurt dışı");
  assert.equal(m.rowView({ id: "z", name: "Z" }, false).meta, "");
});

t("depo stoğu satırı ve değer toplamı (kuruşla)", () => {
  const r = m.stockRowView({ product_id: "p-2", name: "Filtre kâğıdı", sku: "FLT-2", barcode: null, quantity: -3, purchase_value: "-45.00", sales_value: null });
  assert.deepEqual([r.title, r.subtitle, r.qty, r.negative], ["Filtre kâğıdı", "FLT-2", "-3", true]);
  assert.equal(r.values, "Alış -45,00 TL");
  assert.equal(m.stockRowView({ name: "A", quantity: 2, purchase_value: "10.50", sales_value: "20" }).values, "Alış 10,50 TL · Satış 20,00 TL");
  assert.equal(m.stockRowView({ name: "A", quantity: 2 }).subtitle, "Kodsuz");
  assert.equal(m.sumMoney(["10.10", "0.20", null, "x", "-1.05"]), "9.25");
  assert.equal(m.sumMoney([null, undefined]), null);
  assert.equal(m.moneyText("1234.5"), "1.234,50 TL");
});

t("Paraşüt depoları modu: seçili ve varsayılan rozetleri, uyarı bantları", () => {
  const map = { parasut_warehouses: [{ id: 1, name: "Merkez", is_default: true }, { id: 2, name: "Şube" }], selected_parasut_warehouse_id: "2", selection_needed: false, parasut_reachable: false };
  assert.deepEqual(m.parasutRows(map).map((r) => [r.title, r.badges.map((b) => b.label)]), [["Merkez", ["Varsayılan"]], ["Şube", ["Stok için seçili"]]]);
  assert.deepEqual(m.parasutNotes(map), ["Paraşüt depoları şu an okunamadı; son bilinen liste gösteriliyor."]);
  assert.equal(m.parasutNotes({ selection_needed: true })[0].startsWith("Stok için depo seçilmemiş"), true);
  assert.deepEqual(m.parasutRows(null), []);
});

t("hata metni: bulunamayan depo", () => {
  assert.equal(m.errorText({ status: 404, code: "WAREHOUSE_NOT_FOUND" }), "Depo bulunamadı; silinmiş ya da başka bir firmaya ait olabilir.");
  assert.equal(m.errorText({ status: 500, message: "Sunucu hatası (500)" }), "Depolar yüklenemedi.");
  assert.equal(m.errorText({ status: 403, message: "Bu işlem için yetkiniz yok." }), "Bu işlem için yetkiniz yok.");
});

console.log(`\n${n} test geçti`);
