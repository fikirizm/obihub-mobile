// Birim testi: src/dashboard-attention.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-dashboard-attention.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/dashboard-attention.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("sıra: gecikmiş alacak · gecikmiş borç · kritik stok · bekleyen sipariş · diğer", () => {
  const items = m.attentionItems({
    overdueReceivable: 1200,
    overduePayable: 300,
    pendingOrders: { value: 4, label: "Kargolanacak", hint: "Kargoya verilmedi", params: { filter: "all", open: "1", stale: "" } },
    alerts: [
      { type: "volume_drop", severity: "info", title: "Sipariş hacmi düştü", action_path: "/siparisler" },
      { type: "x_other", severity: "warning", title: "Başka" },
      { type: "low_stock", severity: "warning", title: "3 ürün kritik · Depo A", action_path: "/urunler?filter=low" },
      { type: "stale_orders", severity: "error", title: "2 sipariş 3 gündür kargolanmadı", action_path: "/siparisler" },
    ],
  });
  assert.deepEqual(items.map((x) => x.key), ["receivable", "payable", "alert-low_stock-2", "orders-pending", "alert-stale_orders-3", "alert-volume_drop-0", "alert-x_other-1"]);
  assert.deepEqual(items.map((x) => x.group), ["money", "money", "stock", "orders", "orders", "orders", "other"]);
});
t("sıfır tutar ve sıfır bekleyen eklenmez; hiçbir şey yoksa boş", () => {
  assert.deepEqual(m.attentionItems({ overdueReceivable: 0, overduePayable: 0, pendingOrders: { value: 0 }, alerts: [] }), []);
  assert.deepEqual(m.attentionItems({}), []);
});
t("tutar metni: alacak tahsil, borç ödeme bekliyor", () => {
  const [r, p] = m.attentionItems({ overdueReceivable: 10, overduePayable: 20 });
  assert.equal(r.title, "Vadesi geçen alacak");
  assert.equal(p.title, "Vadesi geçen borç");
  assert.equal(r.severity, "error");
  assert.equal(p.amount, 20);
});
t("stok uyarısı Ürünler hedefiyle tanınır (tür ya da yol)", () => {
  const items = m.attentionItems({ alerts: [{ type: "out_of_stock", severity: "error", title: "Stok bitti", action_path: "/urunler?filter=out" }] });
  assert.equal(items[0].group, "stock");
});
t("dönemde satış 0 ise grafik kompakt tek satır", () => {
  assert.equal(m.chartCompact([{ total: 0, count: 0 }, { total: 0, count: 0 }], true), true);
  assert.equal(m.chartCompact([{ total: 0, count: 0 }, { total: 5, count: 1 }], true), false);
  assert.equal(m.chartCompact([], false), false, "dönem verisi yoksa (alınamadı) grafik alanı korunur");
  assert.equal(m.compactLine("7"), "Son 7 günde satış yok");
});
console.log(`\n${n} test geçti`);
