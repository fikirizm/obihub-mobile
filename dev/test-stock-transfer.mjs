// Birim testi: src/stock-transfer.ts (depolar arası transfer; sunucu routers/stock_transfers.py, web pages/stock/Transfer*.jsx).
// Çalıştırma: node dev/test-stock-transfer.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/stock-transfer.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("liste yolu: boş süzgeçler gönderilmez, imleç ve sınır", () => {
  assert.equal(m.listPath({}), "/stock/transfers?limit=50");
  assert.equal(m.listPath({ status: "applied", q: " TRF ", warehouseId: "w1", cursor: "c2" }), "/stock/transfers?status=applied&warehouse_id=w1&q=TRF&cursor=c2&limit=50");
  assert.equal(m.detailPath("a/b"), "/stock/transfers/a%2Fb");
  assert.equal(m.cancelPath("x"), "/stock/transfers/x/cancel");
  assert.equal(m.retryPath("x"), "/stock/transfers/x/parasut-sync");
  assert.equal(m.pdfPath("x"), "/stock/transfers/x/pdf");
});

t("durum etiketleri web ile aynı; süzgeç seçenekleri", () => {
  assert.deepEqual(m.statusView("applying"), { label: "Uygulanıyor", kind: "info" });
  assert.deepEqual(m.statusView("applied"), { label: "Uygulandı", kind: "success" });
  assert.deepEqual(m.statusView("cancelling"), { label: "İptal ediliyor", kind: "warning" });
  assert.deepEqual(m.statusView("cancelled"), { label: "İptal edildi", kind: "neutral" });
  assert.deepEqual(m.statusView("failed"), { label: "Tamamlanamadı", kind: "error" });
  assert.deepEqual(m.statusView("garip"), { label: "garip", kind: "neutral" });
  assert.deepEqual(m.STATUS_FILTERS.map((f) => f.label), ["Tümü", "Uygulandı", "İptal edildi", "Uygulanıyor", "Tamamlanamadı"]);
});

t("Paraşüt durumu: yoksa null; failed/pending/sent", () => {
  assert.equal(m.parasutView({ parasut_sync: null }), null);
  assert.equal(m.parasutView({}), null);
  assert.deepEqual(m.parasutView({ parasut_sync: { status: "sent" } }), { label: "Paraşüt'e iletildi", kind: "success", retryable: false, text: "", rejected: [] });
  const f = m.parasutView({ parasut_sync: { status: "failed", retryable: true, error: { detail: "Paraşüt'e ulaşılamadı (zaman aşımı)." }, rejected: [] } });
  assert.equal(f.kind, "error");
  assert.equal(f.retryable, true);
  assert.equal(f.text, "Paraşüt'e ulaşılamadı (zaman aşımı).");
  const r = m.parasutView({ parasut_sync: { status: "failed", retryable: true, rejected: [{ product_name: "Kupa", warehouse_name: "Merkez", phase: "reverse", reason: "Stok yetersiz" }] } });
  assert.equal(r.text, "Paraşüt bazı adımları kabul etmedi. Paraşüt'te düzeltip yeniden gönderin; iletilmiş adımlar tekrar yazılmaz.");
  assert.deepEqual(r.rejected, ["Kupa · Merkez (iptal): Stok yetersiz"]);
  assert.equal(m.parasutView({ parasut_sync: { status: "pending", retryable: false } }).label, "Paraşüt'e gönderiliyor");
});

t("iptal yalnız uygulandı/tamamlanamadı iken; bekleyen durum", () => {
  assert.equal(m.canCancel({ status: "applied" }), true);
  assert.equal(m.canCancel({ status: "failed" }), true);
  for (const s of ["applying", "cancelling", "cancelled"]) assert.equal(m.canCancel({ status: s }), false);
  assert.equal(m.isPending({ status: "applying" }), true);
  assert.equal(m.isPending({ status: "cancelling" }), true);
  assert.equal(m.isPending({ status: "applied" }), false);
});

t("satır durumu ve eksi stok uyarısı", () => {
  assert.equal(m.lineState({ applied: true, reversed: false }), "Uygulandı");
  assert.equal(m.lineState({ applied: true, reversed: true }), "Geri alındı");
  assert.equal(m.lineState({ applied: false }), "Bekliyor");
  assert.equal(m.lineNegative({ warnings: [{ code: "NEGATIVE_STOCK" }] }), true);
  assert.equal(m.lineNegative({ warnings: [] }), false);
  assert.equal(m.lineNegative({}), false);
});

t("form doğrulama: depolar, aynı depo, ad, tarih, satır, miktar tam sayı", () => {
  const base = { name: "Depo transferi", date: "2026-11-29", from: "w1", to: "w2", note: "" };
  const lines = [{ product_id: "p1", name: "Kupa", qty: "3" }];
  assert.deepEqual(m.validate(base, lines), {});
  assert.equal(m.validate({ ...base, from: "" }, lines).from, "Çıkış deposunu seçin.");
  assert.equal(m.validate({ ...base, to: "" }, lines).to, "Giriş deposunu seçin.");
  assert.equal(m.validate({ ...base, to: "w1" }, lines).to, "Çıkış ve giriş deposu aynı olamaz.");
  assert.equal(m.validate({ ...base, name: "  " }, lines).name, "Transfer adı zorunlu.");
  assert.equal(m.validate({ ...base, date: "29.11.2026" }, lines).date, "Tarihi YYYY-AA-GG biçiminde girin.");
  assert.equal(m.validate(base, []).lines, "En az bir ürün ekleyin.");
  for (const q of ["0", "-1", "1,5", "2.5", "", "abc"]) assert.equal(m.validate(base, [{ ...lines[0], qty: q }]).lines, "Miktar 1 ya da daha büyük tam sayı olmalı.", q);
});

t("gövde: sunucunun kabul ettiği alanlar, not boşsa gönderilmez, miktar sayı", () => {
  const body = m.transferBody({ name: " Depo transferi ", date: "2026-11-29", from: "w1", to: "w2", note: "  " }, [{ product_id: "p1", name: "Kupa", qty: " 3 " }]);
  assert.deepEqual(body, { name: "Depo transferi", date: "2026-11-29", from_warehouse_id: "w1", to_warehouse_id: "w2", lines: [{ product_id: "p1", quantity: 3 }] });
  assert.equal(m.transferBody({ name: "a", date: "2026-11-29", from: "w1", to: "w2", note: " raf " }, []).note, "raf");
});

t("ürün ekleme: aynı ürün ikinci kez eklenmez; stok takipsiz/arşiv ürün aramada gizli", () => {
  const l1 = m.addLine([], { id: "p1", name: "Kupa", sku: "K1", available: 4 });
  assert.deepEqual(l1, [{ product_id: "p1", name: "Kupa", sku: "K1", available: 4, qty: "1" }]);
  assert.equal(m.addLine(l1, { id: "p1", name: "Kupa" }).length, 1);
  assert.deepEqual(m.searchable([{ id: "a" }, { id: "b", tracks_stock: false }, { id: "c", archived: true }]).map((x) => x.id), ["a"]);
  assert.equal(m.searchPath("kupa", "w1"), "/catalog/items?q=kupa&kind=goods&warehouse_id=w1&limit=10");
  assert.equal(m.searchPath("kupa", ""), "/catalog/items?q=kupa&kind=goods&limit=10");
  assert.equal(m.overAvailable({ qty: "5", available: 4 }), true);
  assert.equal(m.overAvailable({ qty: "4", available: 4 }), false);
  assert.equal(m.overAvailable({ qty: "5", available: null }), false);
});

t("uyarı metni: eksi stoğa düşen ürünler adlarıyla", () => {
  const tr = { lines: [{ product_id: "p1", product_name: "Kupa" }, { product_id: "p2", product_name: "Defter" }] };
  assert.equal(m.warningsText([], tr), "");
  assert.equal(m.warningsText([{ code: "NEGATIVE_STOCK", product_id: "p1" }, { code: "NEGATIVE_STOCK", product_id: "p2" }], tr), "Çıkış deposunda stok eksiye düştü: Kupa, Defter.");
  assert.equal(m.warningsText([{ code: "NEGATIVE_STOCK", product_id: "p9" }], tr), "Çıkış deposunda stok eksiye düştü.");
});

t("hata metni: sunucu detail önce, yoksa koda göre", () => {
  assert.equal(m.errorText({ code: "SAME_WAREHOUSE", message: "Çıkış ve giriş deposu aynı olamaz." }), "Çıkış ve giriş deposu aynı olamaz.");
  assert.equal(m.errorText({ code: "TRANSFER_NOT_CANCELLABLE", message: "Sunucu hatası (409)" }), "Bu transfer artık iptal edilemez.");
  assert.equal(m.errorText({ status: 403, message: "" }), "Bu işlem için yetkiniz yok.");
  assert.equal(m.errorText(null), "İşlem yapılamadı.");
});

console.log(`\n${n} test geçti`);
