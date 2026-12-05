// Birim testi: src/stock-history.ts (stok geçmişi; sunucu routers/stock_history.py GET /stock/history, web pages/stock/StockHistoryPage.jsx).
// Çalıştırma: node dev/test-stock-history.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/stock-history.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("yol: boş süzgeçler gönderilmez; tür grubu, depo, ürün, tarih, arama, imleç", () => {
  assert.equal(m.historyPath({}), "/stock/history?limit=50");
  assert.equal(
    m.historyPath({ type: "transfer", warehouseId: "w1", productId: "p1", dateFrom: "2026-11-01", dateTo: "2026-11-29", q: " kupa ", cursor: "c1" }),
    "/stock/history?product_id=p1&warehouse_id=w1&type=transfer&date_from=2026-11-01&date_to=2026-11-29&q=kupa&cursor=c1&limit=50"
  );
  assert.deepEqual(m.TYPE_FILTERS.map((f) => f.label), ["Tümü", "Girişler", "Çıkışlar", "Transferler", "Sayımlar"]);
  assert.deepEqual(m.TYPE_FILTERS.map((f) => f.id), ["", "giris", "cikis", "transfer", "sayim"]);
});

t("dönem kısayolları İstanbul gününe göre", () => {
  assert.deepEqual(m.periodRange("all", "2026-11-29"), { from: "", to: "" });
  assert.deepEqual(m.periodRange("7", "2026-11-29"), { from: "2026-11-23", to: "2026-11-29" });
  assert.deepEqual(m.periodRange("30", "2026-11-29"), { from: "2026-10-31", to: "2026-11-29" });
  assert.deepEqual(m.periodRange("month", "2026-11-29"), { from: "2026-11-01", to: "2026-11-29" });
});

const row = (o) => ({ id: "m1", created_at: "2026-11-28T09:15:00+00:00", type: "in", type_label: "Elle giriş", direction: "in", direction_label: "Giriş",
  product: { id: "p1", name: "Kupa", sku: "K1" }, quantity: 5, delta: 5, warehouse: { id: "w1", name: "Ana depo" }, counter_warehouse: null,
  warehouse_after: 12, stock_after: 20, party: null, document: null, reason: "", actor: null, legacy: false, ...o });

t("satır: giriş +, çıkış −, transfer işaretsiz; depo, kalanlar, zaman İstanbul", () => {
  const v = m.rowView(row({}));
  assert.equal(v.title, "Kupa");
  assert.equal(v.qty, "+5");
  assert.equal(v.tone, "success");
  assert.equal(v.label, "Elle giriş");
  assert.equal(v.when, "28.11.2026 12:15");
  assert.equal(v.meta, "K1 · Ana depo · Depoda kalan 12 · Toplam 20");
  const out = m.rowView(row({ direction: "out", delta: -3, quantity: 3, type_label: "Satış (POS)" }));
  assert.equal(out.qty, "-3");
  assert.equal(out.tone, "error");
  const tr = m.rowView(row({ type: "transfer", direction: "transfer", delta: 0, quantity: 4, type_label: "Transfer", counter_warehouse: { id: "w2", name: "Mağaza" }, warehouse_after: null, stock_after: 20 }));
  assert.equal(tr.qty, "4");
  assert.equal(tr.tone, "info");
  assert.equal(tr.meta, "K1 · Ana depo → Mağaza · Toplam 20");
  const big = m.rowView(row({ delta: 12500, quantity: 12500 }));
  assert.equal(big.qty, "+12.500");
});

t("eski kayıt, cari, açıklama, kullanıcı; teknik gerekçe temizlenir", () => {
  const v = m.rowView(row({ legacy: true, warehouse: null, party: { id: "c1", name: "Ayşe" }, reason: "Aşama 3 P2: Sayım farkı", actor: { id: "u", name: "Ece" } }));
  assert.equal(v.meta, "K1 · Eski kayıt · Depoda kalan 12 · Toplam 20");
  assert.equal(v.note, "Ayşe · Sayım farkı · Ece");
  assert.equal(m.rowView(row({ reason: "açılış çapası (P1)" })).note, "Açılış stoğu");
  assert.equal(m.rowView(row({})).note, "");
});

t("belge bağlantısı: mobilde ekranı olan türler", () => {
  assert.deepEqual(m.docLink({ type: "stock_transfer", id: "t1", number: "TRF-1" }), { label: "TRF-1", pathname: "/stock-transfers/[id]", id: "t1" });
  assert.deepEqual(m.docLink({ type: "order", id: "o1", number: "TY-1" }), { label: "TY-1", pathname: "/orders/[id]", id: "o1" });
  assert.deepEqual(m.docLink({ type: "sales_invoice", id: "i1", number: "OBH2026" }), { label: "OBH2026", pathname: "/local-invoices/[id]", id: "i1" });
  assert.deepEqual(m.docLink({ type: "dispatch_note", id: "d1", number: "IRS-1" }), { label: "IRS-1", pathname: "/dispatch/[id]", id: "d1" });
  assert.deepEqual(m.docLink({ type: "purchase_invoice", id: "x", number: "A1" }), { label: "A1", pathname: null, id: "x" });
  assert.equal(m.docLink({ type: "stock_transfer", id: "t1", number: null }).label, "Belge");
  assert.equal(m.docLink(null), null);
});

t("hata metni", () => {
  assert.equal(m.errorText({ status: 403, message: "" }), "Stok geçmişini görme yetkiniz yok.");
  assert.equal(m.errorText({ code: "CURSOR_INVALID", message: "Sayfa imleci geçersiz. Listeyi baştan yükleyin." }), "Sayfa imleci geçersiz. Listeyi baştan yükleyin.");
  assert.equal(m.errorText(null), "Stok geçmişi okunamadı.");
});

t("cari filtresi ve özel tarih aralığı (web eşdeğerliği, T-0030)", () => {
  assert.equal(m.historyPath({ partyId: "c1" }), "/stock/history?party_id=c1&limit=50");
  assert.deepEqual(m.filterRange("custom", " 2026-11-01 ", "2026-11-30"), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(m.filterRange("custom", "2026-11", ""), { from: "", to: "" }); // yarım yazılan tarih gönderilmez
  assert.deepEqual(m.filterRange("custom", "2026-02-31", ""), { from: "", to: "" });
  assert.deepEqual(m.filterRange("7", "x", "y", "2026-11-29"), { from: "2026-11-23", to: "2026-11-29" });
  assert.ok(m.PERIODS.some((p) => p.id === "custom"));
});

t("cari seçenekleri: yalnız ObiHub carileri, önek atılır", () => {
  assert.deepEqual(m.partyOptions({ items: [{ id: "obihub:c1", name: "Ayşe" }, { id: "p9", name: "Dış", source: "parasut" }, { id: "c2", name: "" }] }), [
    { id: "", label: "Tüm cariler" },
    { id: "c1", label: "Ayşe" },
  ]);
  assert.deepEqual(m.partyOptions(null), [{ id: "", label: "Tüm cariler" }]);
});

console.log(`\n${n} test geçti`);
