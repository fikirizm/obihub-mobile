// Birim testi: src/stock-value.ts — Raporlar › Stok Değeri (web pages/reports/StockValueReportPage.jsx, lib/stockReportFormat.js;
// uç GET /reports/stock-value?warehouse_id=&q=&include_zero=1&sort=&order=&page=&per_page=). Çalıştırma: node dev/test-stock-value.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/stock-value.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yol: süzgeçler, sıralama ve sayfa", () => {
  assert.equal(m.valuePath({}), "/reports/stock-value?sort=name&order=asc&page=1&per_page=50");
  assert.equal(m.valuePath({ warehouseId: "w1", q: " kahve ", includeZero: true, sort: "purchase_value", page: 2 }),
    "/reports/stock-value?warehouse_id=w1&q=kahve&include_zero=1&sort=purchase_value&order=desc&page=2&per_page=50");
  assert.deepEqual(m.SORTS.map((s) => [s.id, s.order]), [["name", "asc"], ["purchase_value", "desc"], ["sales_value", "desc"], ["potential_profit", "desc"], ["quantity", "desc"]]);
});

t("biçim: tutar ve miktar dizeleri (float yok), yüzde", () => {
  assert.equal(m.trimMoney("36.0000"), "36.00");
  assert.equal(m.trimMoney("9.123400"), "9.1234");
  assert.equal(m.trimMoney(null), null);
  assert.equal(m.moneyText("1234.5000", "TRY"), "1.234,50\u00A0TL");
  assert.equal(m.moneyText("-12.5", "USD"), "-12,50\u00A0USD");
  assert.equal(m.moneyText(null, "TRY"), "—");
  assert.equal(m.qtyText("1240.500"), "1.240,5");
  assert.equal(m.qtyText("-3"), "-3");
  assert.equal(m.qtyText("x"), "—");
  assert.equal(m.pctText("33.40"), "%33,40");
  assert.equal(m.pctText("-5"), "-%5,00");
  assert.equal(m.pctText(null), "—");
  assert.equal(m.isNegative("-0.00"), false);
  assert.equal(m.isNegative("-2"), true);
});

t("özet kartları ve uyarı notları", () => {
  const tot = { quantity: "1335", product_count: 60, reserved_quantity: "12", purchase_value: "9510.00", sales_value: "24457.60", potential_profit: "14947.60",
    missing_cost_count: 2, missing_price_count: 0, negative_stock_count: 1, negative_hidden_count: 0, foreign_currency_count: 3 };
  const f = m.figs(tot, "TRY");
  assert.deepEqual(f.map((x) => [x.label, x.value]), [["Stok miktarı", "1.335"], ["Alış değeri", "9.510,00\u00A0TL"], ["Satış değeri", "24.457,60\u00A0TL"], ["Potansiyel kâr", "14.947,60\u00A0TL"]]);
  assert.equal(f[0].hint, "60 ürün · Açık siparişlerde ayrılan: 12");
  assert.equal(f[3].negative, false);
  assert.equal(m.figs({ ...tot, potential_profit: "-5" }, "TRY")[3].negative, true);
  const notes = m.notes(tot);
  assert.deepEqual(notes.map((x) => x.tone), ["info", "warning", "info"]);
  assert.ok(notes[0].text.startsWith("2 üründe alış maliyeti yok"));
  assert.ok(notes[2].text.startsWith("3 ürün dövizli"));
  assert.ok(m.notes({ negative_hidden_count: 4 })[0].text.includes("Stoğu olmayanlar"));
  assert.deepEqual(m.notes(null), []);
});

t("satır: kod, arşiv, tahmini maliyet, değerler, marj, eksi", () => {
  const r = m.rowView({ product_id: "p1", name: "Kupa", sku: "SKU-1", barcode: "869", archived: true, quantity: "24", unit_label: "adet", unit_cost: "50.0000", cost_source: "card_cost",
    purchase_value: "1200.00", sales_value: "3597.60", potential_profit: "2397.60", margin_pct: "66.64", currency: null }, "TRY");
  assert.equal(r.title, "Kupa");
  assert.equal(r.subtitle, "SKU-1 · 869");
  assert.equal(r.archived, true);
  assert.equal(r.qty, "24 adet");
  assert.equal(r.cost, "Birim maliyet 50,00\u00A0TL (tahmini)");
  assert.equal(r.values, "Alış 1.200,00\u00A0TL · Satış 3.597,60\u00A0TL");
  assert.equal(r.profit, "2.397,60\u00A0TL");
  assert.equal(r.margin, "Marj\u00A0%66,64");
  assert.equal(r.negative, false);
  assert.equal(r.detail, "Birim maliyet 50,00\u00A0TL (tahmini) · Kâr\u00A02.397,60\u00A0TL · Marj\u00A0%66,64");
  const neg = m.rowView({ product_id: "p2", name: "Altlık", quantity: "-3", unit_cost: null, purchase_value: null, sales_value: null, potential_profit: "-10.00", currency: "USD" }, "TRY");
  assert.deepEqual([neg.subtitle, neg.qty, neg.cost, neg.values, neg.profit, neg.margin, neg.negative, neg.profitNegative], ["Kodsuz", "-3", "Maliyet yok", "", "-10,00\u00A0USD", "", true, true]);
  assert.equal(neg.detail, "Kâr\u00A0-10,00\u00A0USD");
  assert.equal(m.rowView({ name: "X", quantity: "1", unit_cost: "5", cost_source: "avg_cost" }, "TRY").cost, "Birim maliyet 5,00\u00A0TL");
});

t("hata metinleri", () => {
  assert.equal(m.errorText({ status: 403, code: "FORBIDDEN" }), "Bu raporu görmek için yetkiniz yok.");
  assert.equal(m.errorText({ status: 403 }), "Bu raporu görmek için yetkiniz yok.");
  assert.equal(m.errorText({ code: "REPORT_UNAVAILABLE" }), "Rapor şu an hazırlanamıyor. Biraz sonra yeniden deneyin.");
  assert.equal(m.errorText({ code: "REPORT_FILTER_INVALID" }), "Filtreler geçersiz. Arama en çok 100 karakter olmalıdır.");
  assert.equal(m.errorText({ status: 500, message: "Sunucu hatası (500)" }), "Rapor yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.");
  assert.equal(m.forbidden({ status: 403 }), true);
});

console.log(`\n${n} test geçti`);
