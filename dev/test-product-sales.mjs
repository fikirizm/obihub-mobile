// Birim testi: src/product-sales.ts (T-0086). Web: pages/reports/productSalesModel.js; uç GET /reports/products.
// Çalıştırma: node dev/test-product-sales.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/product-sales.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("istek yolu: dönem, kırılım, kanal, kategori", () => {
  assert.equal(m.productsPath({ from: "2026-12-01", to: "2026-12-07", group: "product", channel: "", category: "" }), "/reports/products?from=2026-12-01&to=2026-12-07&group=product");
  assert.equal(m.productsPath({ from: "2026-12-01", to: "2026-12-07", group: "category", channel: "pos", category: "c 1" }), "/reports/products?from=2026-12-01&to=2026-12-07&group=category&channel=pos&category_id=c%201");
});
t("kanal kodu ham yazılmaz; sıra Fatura, Kasa, Web, pazaryerleri", () => {
  assert.equal(m.channelLabel("trendyol"), "Trendyol");
  assert.equal(m.channelLabel("n11"), "N11");
  assert.equal(m.channelLabel("ciceksepeti"), "ÇiçekSepeti");
  assert.deepEqual(m.channelOptions(["trendyol", "pos", "invoice"], "website"), [["", "Tümü"], ["invoice", "Fatura"], ["pos", "Kasa (POS)"], ["website", "Web mağazası"], ["trendyol", "Trendyol"]]);
});
t("maliyet işareti: maliyetsiz, kısmi, tahmini", () => {
  assert.equal(m.costNote({ line_count: 2, missing_cost_lines: 2 }), "maliyetsiz");
  assert.equal(m.costNote({ line_count: 3, missing_cost_lines: 1 }), "kısmi");
  assert.equal(m.costNote({ line_count: 3, missing_cost_lines: 0, estimated_cost_lines: 1 }), "tahmini");
  assert.equal(m.costNote({ line_count: 3 }), null);
});
t("uyarılar: eksik hesap, dışarıda kalan Paraşüt, döviz, maliyetsiz, tahmini", () => {
  const data = { truncated: true, scope: { excluded_external: [{ currency: "TRY", count: 2, gross: "50.00" }] } };
  const notes = m.reportNotes(data, { currency: "TRY", totals: { missing_cost_lines: 1, estimated_cost_lines: 2 } });
  assert.equal(notes[0].tone, "warning");
  assert.match(notes[0].text, /rapor eksik hesaplandı/);
  assert.match(notes[1].text, /^2 Paraşüt satış faturası kalemsiz/);
  assert.equal(notes.length, 4);
  assert.match(m.reportNotes({}, { currency: "EUR", totals: {} })[0].text, /yalnız TL/);
});
t("CSV: Excel eşdeğeri sütunlar, uyarı satırı, formül kaçışı", () => {
  const csv = m.productsCsv({ truncated: true, group: "product" }, { currency: "TRY", rows: [{ name: "=A;B", category_name: "K", quantity: "2", net: "1200.50", vat: "240.10", gross: "1440.60", cost: null, profit: null, margin_pct: null, line_count: 1, missing_cost_lines: 1 }] });
  const lines = csv.replace("﻿", "").split("\r\n");
  assert.match(lines[0], /^Uyarı;/);
  assert.equal(lines[1], "Ürün;Kategori;Adet;Net ciro;KDV;Brüt;Maliyet;Kâr;Marj %;Maliyet notu");
  assert.equal(lines[2], "\"'=A;B\";K;2;1200,50;240,10;1440,60;;;;maliyetsiz");
});
console.log(`${n} test geçti`);
