// Birim testi: src/product-delete.ts — ürün silme (T-0239, web T-0179): tek/çoklu, Paraşüt "Bağlantıyı kes ve sil" tek istek,
// izli ürün arşivi, sonuç özeti. Çalıştırma: node dev/test-product-delete.mjs  (obihub-mobile kökünden)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/product-delete.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

// Sahte bağımlılıklar: çağrılar `calls`, onay pencereleri `asks`.
function deps({ answers = [true], reply = {} } = {}) {
  const calls = [], asks = [];
  let a = 0;
  const run = (method, path, body) => {
    calls.push([method, path, body]);
    const r = reply[`${method} ${path}`];
    const v = typeof r === "function" ? r(body) : r;
    if (v && v.__error) return Promise.reject(v.__error);
    return Promise.resolve(v ?? {});
  };
  return { calls, asks, confirm: async (o) => { asks.push(o); return answers[a++] ?? false; }, post: (p, b) => run("POST", p, b), del: (p) => run("DELETE", p) };
}
const ids = (k) => Array.from({ length: k }, (_, i) => `p${i + 1}`);
const BULK = "POST /products/bulk-delete";

await t("Paraşüt kilidi: aktif ayna; ayrılmış, yerel ve salt okunur olmayan kart değil", () => {
  assert.equal(m.isParasutLocked({ read_only: true, mirror: { provider: "parasut", state: "active" } }), true);
  assert.equal(m.isParasutLocked({ ext_key: "parasut:12" }), true);
  assert.equal(m.isParasutLocked({ read_only: true, mirror: { provider: "parasut", state: "detached" } }), false);
  assert.equal(m.isParasutLocked({ read_only: false, mirror: { provider: "parasut" } }), false);
  assert.equal(m.isParasutLocked({ name: "yerel" }), false);
});

await t("100 ürün Paraşüt'ten: tek onay penceresi, tek istek (detach_parasut)", async () => {
  const d = deps({ reply: { [BULK]: { deleted_count: 97, archived_count: 2, skipped_count: 1, skipped: [{ detail: "Ödeme için ayrılmış ürün silinemez." }] } } });
  const r = await m.deleteProducts(d, { ids: ids(100), locked: ids(100) });
  assert.equal(d.asks.length, 1);
  assert.equal(d.asks[0].confirmLabel, "Bağlantıyı kes ve sil");
  assert.equal(d.asks[0].destructive, true);
  assert.match(d.asks[0].message, /100 ürün Paraşüt'ten/);
  assert.match(d.asks[0].message, /Paraşüt'teki kayıt silinmez/);
  assert.equal(d.calls.length, 1);
  assert.deepEqual(d.calls[0], ["POST", "/products/bulk-delete", { product_ids: ids(100), detach_parasut: true }]);
  assert.equal(r.message, "97 ürün silindi, 2 ürün geçmiş kaydı olduğu için arşivlendi. 1 ürün atlandı: Ödeme için ayrılmış ürün silinemez.");
  assert.equal(r.kind, "info");
  assert.equal(r.changed, true);
});

await t("karışık seçim: kaç tanesi Paraşüt'ten ve hepsine uygulandığı yazar", async () => {
  const d = deps({ answers: [false] });
  const r = await m.deleteProducts(d, { ids: ids(5), locked: ["p2"] });
  assert.match(d.asks[0].message, /Seçilenlerden 1 ürün Paraşüt'ten/);
  assert.match(d.asks[0].message, /Seçili 5 ürünün tamamına uygulanır/);
  assert.equal(d.calls.length, 0);
  assert.equal(r.changed, false);
});

await t("tekil Paraşüt ürünü: silindi / arşivlendi / atlandı iletileri", async () => {
  const one = async (res) => m.deleteProducts(deps({ reply: { [BULK]: res } }), { ids: ["p1"], locked: ["p1"], name: "Kupa" });
  assert.equal((await one({ deleted_count: 1 })).message, "Paraşüt bağlantısı kesildi, ürün silindi.");
  const a = await one({ archived_count: 1 });
  assert.equal(a.message, "Paraşüt bağlantısı kesildi; geçmiş kaydı olduğu için ürün arşivlendi.");
  assert.equal(a.gone, false);
  const s = await one({ skipped_count: 1, skipped: [{ detail: "Ödeme için ayrılmış ürün silinemez." }] });
  assert.equal(s.message, "Ödeme için ayrılmış ürün silinemez.");
  assert.equal(s.kind, "error");
});

const BUSY = "Paraşüt eşitlemesi sürüyor, birkaç dakika sonra yeniden deneyin.";

await t("409 MIRROR_BUSY (toplu, tekil Paraşüt, tekil DELETE): sabit Türkçe ileti, seçim kalır", async () => {
  const err = { __error: { status: 409, code: "MIRROR_BUSY", message: "x" } };
  const r = await m.deleteProducts(deps({ reply: { [BULK]: err } }), { ids: ids(2), locked: ids(2) });
  assert.equal(r.message, BUSY);
  assert.equal(r.kind, "error");
  assert.deepEqual(r.remaining, ids(2));
  const r2 = await m.deleteProducts(deps({ reply: { "DELETE /products/p1": err } }), { ids: ["p1"], locked: [] });
  assert.equal(r2.message, BUSY);
});

await t("1100 ürün: 500'lük parçalar sırayla, tek onay, özetler toplanır", async () => {
  for (const locked of [true, false]) {
    let open = 0;
    const d = deps({ reply: { [BULK]: (b) => ({ deleted_count: b.product_ids.length - 1, archived_count: 1 }) } });
    const post = d.post;
    d.post = async (p, b) => { assert.equal(open++, 0); try { await null; return await post(p, b); } finally { open--; } };
    const r = await m.deleteProducts(d, { ids: ids(1100), locked: locked ? ids(1100) : [] });
    assert.equal(d.asks.length, 1);
    assert.deepEqual(d.calls.map((c) => c[2].product_ids.length), [500, 500, 100]);
    assert.ok(d.calls.every((c) => Boolean(c[2].detach_parasut) === locked));
    assert.equal(r.message, "1097 ürün silindi, 3 ürün geçmiş kaydı olduğu için arşivlendi.");
    assert.deepEqual(r.remaining, []);
  }
});

await t("parça hatası: durur, yapılan özetlenir, kalan seçim döner", async () => {
  let k = 0;
  const d = deps({ reply: { [BULK]: () => (++k === 2 ? { __error: { status: 409, code: "MIRROR_BUSY" } } : { deleted_count: 500 }) } });
  const r = await m.deleteProducts(d, { ids: ids(1100), locked: ids(1100) });
  assert.equal(d.calls.length, 2);
  assert.deepEqual(r.remaining, ids(1100).slice(500));
  assert.equal(r.message, `500 ürün silindi. Kalan 600 ürün silinemedi: ${BUSY}`);
  assert.equal(r.kind, "error");
  assert.equal(r.changed, true);
});

await t("tekil DELETE archived:true: 'arşivlendi' iletisi, ekran kapanmaz", async () => {
  const d = deps({ reply: { "DELETE /products/p1": { archived: true } } });
  const r = await m.deleteProducts(d, { ids: ["p1"], locked: [] });
  assert.equal(r.message, "Ürünün geçmiş kaydı olduğu için silinmedi, arşivlendi.");
  assert.equal(r.gone, false);
  assert.equal(r.changed, true);
});

await t("yerel toplu yanıtında arşivlenen de sayılır (deleted_count 0 ise 'silindi' yazmaz)", async () => {
  const d = deps({ reply: { [BULK]: { deleted_count: 0, archived_count: 2 } } });
  const r = await m.deleteProducts(d, { ids: ids(2), locked: [] });
  assert.equal(r.message, "2 ürün geçmiş kaydı olduğu için arşivlendi.");
});

await t("ikinci parçada izli ürün: arşiv onayı, kalan parçalar silinir, toplam doğru", async () => {
  let k = 0;
  const d = deps({ answers: [true, true], reply: { [BULK]: (b) => (++k === 2 ? { __error: { status: 409, code: "PRODUCT_IN_USE", data: { product_ids: ["p501"] } } } : { deleted_count: b.product_ids.length }) } });
  const r = await m.deleteProducts(d, { ids: ids(600), locked: [] });
  assert.deepEqual(d.calls.map((c) => c[1]), ["/products/bulk-delete", "/products/bulk-delete", "/products/p501/archive", "/products/bulk-delete"]);
  assert.equal(d.calls[3][2].product_ids.length, 99);
  assert.equal(r.message, "599 ürün silindi, 1 ürün geçmiş kaydı olduğu için arşivlendi.");
});

await t("yerel tek ürün: DELETE; çoklu: tek bulk-delete (detach yok)", async () => {
  const d = deps();
  const r = await m.deleteProducts(d, { ids: ["p1"], locked: [], name: "Kupa" });
  assert.equal(d.asks[0].title, "Ürün silinsin mi?");
  assert.match(d.asks[0].message, /"Kupa" kalıcı olarak silinsin mi\?/);
  assert.deepEqual(d.calls, [["DELETE", "/products/p1", undefined]]);
  assert.equal(r.message, "Ürün silindi.");
  assert.equal(r.gone, true);
  const d2 = deps({ reply: { [BULK]: { deleted_count: 3 } } });
  const r2 = await m.deleteProducts(d2, { ids: ids(3), locked: [] });
  assert.deepEqual(d2.calls, [["POST", "/products/bulk-delete", { product_ids: ids(3) }]]);
  assert.equal(r2.message, "3 ürün silindi.");
});

await t("PRODUCT_IN_USE: arşivle önerisi; izli olan arşivlenir, kalan silinir", async () => {
  let first = true;
  const d = deps({ answers: [true, true], reply: { [BULK]: () => (first ? (first = false, { __error: { status: 409, code: "PRODUCT_IN_USE", data: { product_ids: ["p2"] } } }) : { deleted_count: 2 }) } });
  const r = await m.deleteProducts(d, { ids: ids(3), locked: [] });
  assert.equal(d.asks[1].confirmLabel, "Arşivle");
  assert.deepEqual(d.calls.slice(1), [["POST", "/products/p2/archive", {}], ["POST", "/products/bulk-delete", { product_ids: ["p1", "p3"] }]]);
  assert.equal(r.message, "2 ürün silindi, 1 ürün geçmiş kaydı olduğu için arşivlendi.");
});

await t("PRODUCT_IN_USE: vazgeçilirse hiçbir şey yazılmaz", async () => {
  const d = deps({ answers: [true, false], reply: { "DELETE /products/p1": { __error: { status: 409, code: "PRODUCT_IN_USE", message: "x" } } } });
  const r = await m.deleteProducts(d, { ids: ["p1"], locked: [] });
  assert.equal(d.calls.length, 1);
  assert.equal(r.changed, false);
});

await t("kilit bilinmiyorken 409 MIRROR_READ_ONLY: 'Bağlantıyı kes ve sil' penceresi", async () => {
  let first = true;
  const d = deps({ answers: [true, true], reply: { [BULK]: () => (first ? (first = false, { __error: { status: 409, code: "MIRROR_READ_ONLY", data: { product_ids: ["p1"] } } }) : { deleted_count: 2 }) } });
  await m.deleteProducts(d, { ids: ids(2), locked: [] });
  assert.equal(d.asks[1].confirmLabel, "Bağlantıyı kes ve sil");
  assert.deepEqual(d.calls[1][2], { product_ids: ids(2), detach_parasut: true });
});

await t("seçilenlerin kilidi tek okumayla bulunur; okunamazsa boş (sunucu 409 ile korur)", async () => {
  let reads = 0;
  const get = async () => { reads++; return [{ id: "p1", read_only: true, mirror: { provider: "parasut" } }, { id: "p2" }, { id: "p9", ext_key: "parasut:9" }]; };
  assert.deepEqual(await m.lockedIds(get, ["p1", "p2"]), ["p1"]);
  assert.equal(reads, 1);
  assert.deepEqual(await m.lockedIds(async () => { throw new Error("x"); }, ["p1"]), []);
});

await t("arşiv satırı ürün satırına çevrilir", () => {
  const p = m.archivedRow({ id: "a1", name: "Eski", sku: "S1", stock: 3, price: "12.5", image_url: "" });
  assert.deepEqual(p, { id: "a1", name: "Eski", sku: "S1", barcode: undefined, image_url: undefined, stock: 3, price: 12.5, channelStocks: [], channelPrices: [] });
});

await t("T-0242: arşiv görünümünde geçmişli ürün: 'arşivlensin mi' sorulmaz, silinemez bilgisi", async () => {
  const d = deps({ answers: [true], reply: { "DELETE /products/p1": { __error: { status: 409, code: "PRODUCT_IN_USE" } } } });
  const r = await m.deleteProducts(d, { ids: ["p1"], locked: [], archived: true });
  assert.equal(d.asks.length, 1);
  assert.equal(d.calls.length, 1);
  assert.equal(r.message, "Bu ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.");
  assert.equal(r.kind, "info");
  assert.equal(r.gone, false);
  assert.deepEqual(r.remaining, []);
});

await t("T-0242: arşivde toplu: geçmişliler kalır, diğerleri silinir", async () => {
  let k = 0;
  const d = deps({ reply: { [BULK]: (b) => (++k === 1 ? { __error: { status: 409, code: "PRODUCT_IN_USE", data: { product_ids: ["p2"] } } } : { deleted_count: b.product_ids.length }) } });
  const r = await m.deleteProducts(d, { ids: ids(3), locked: [], archived: true });
  assert.equal(d.asks.length, 1);
  assert.deepEqual(d.calls[1][2], { product_ids: ["p1", "p3"] });
  assert.equal(r.message, "2 ürün silindi. 1 ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.");
});

await t("T-0242: arşivde sunucu 'arşivlendi' dese de silinemez bilgisi verilir", async () => {
  const one = await m.deleteProducts(deps({ reply: { "DELETE /products/p1": { archived: true } } }), { ids: ["p1"], locked: [], archived: true });
  assert.equal(one.message, "Bu ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.");
  const many = await m.deleteProducts(deps({ reply: { [BULK]: { archived_count: 2 } } }), { ids: ids(2), locked: ids(2), archived: true });
  assert.equal(many.message, "2 ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.");
});

await t("T-0242: 404 veren parça (zaten silinmiş) atlanır, sonraki parçalar gönderilir", async () => {
  for (const locked of [true, false]) {
    let k = 0;
    const d = deps({ reply: { [BULK]: (b) => (++k === 1 ? { __error: { status: 404, message: "Silinecek ürün bulunamadı" } } : { deleted_count: b.product_ids.length }) } });
    const r = await m.deleteProducts(d, { ids: ids(1100), locked: locked ? ids(1100) : [] });
    assert.equal(d.calls.length, 3);
    assert.equal(r.message, "600 ürün silindi. 500 ürün zaten silinmişti.");
    assert.deepEqual(r.remaining, []);
    assert.equal(r.kind, "success");
  }
});

await t("T-0242: hepsi zaten silinmişse (toplu ve tekil) seçim boşalır", async () => {
  const gone = { __error: { status: 404, message: "Silinecek ürün bulunamadı" } };
  const many = await m.deleteProducts(deps({ reply: { [BULK]: gone } }), { ids: ids(2), locked: [] });
  assert.equal(many.message, "2 ürün zaten silinmişti.");
  assert.equal(many.changed, true);
  assert.deepEqual(many.remaining, []);
  const one = await m.deleteProducts(deps({ reply: { "DELETE /products/p1": gone } }), { ids: ["p1"], locked: [] });
  assert.equal(one.message, "Ürün zaten silinmiş.");
  assert.equal(one.gone, true);
});

await t("T-0242: ekranlar arşiv görünümünü bildirir", () => {
  const read = (f) => readFileSync(join(here, "../frontend", f), "utf8");
  assert.match(read("app/products/index.tsx"), /archived: archivedView,/);
  assert.match(read("app/products/[id].tsx"), /archived: links\?\.archived/);
});

await t("T-0242: çift dokunuş (yeniden çizim olmadan) ikinci silmeyi başlatmaz", async () => {
  const hook = ts.transpileModule(readFileSync(join(here, "../frontend/src/useProductDelete.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  let started = 0, release;
  const stubs = {
    react: { useState: (v) => [v, () => {}], useRef: (v) => ({ current: v }) },
    "./api": { request: async () => ({}) },
    "./catalogCache": { forgetProducts: () => {}, markCatalogDirty: () => {} },
    "./product-delete": { lockedIds: async () => [], deleteProducts: () => { started++; return new Promise((res) => (release = () => res({ changed: false, message: "", remaining: [] }))); } },
    "./ui/Feedback": { useFeedback: () => ({ confirm: async () => true, toast: () => {} }) },
  };
  const mod = { exports: {} };
  new Function("exports", "require", "module", hook)(mod.exports, (id) => stubs[id], mod);
  const { remove } = mod.exports.useProductDelete("t");
  const first = remove(["p1"], { locked: [] });
  const second = remove(["p1"], { locked: [] });
  assert.equal(await Promise.race([second, Promise.resolve("bekliyor")]), null);
  assert.equal(started, 1);
  release();
  await first;
  remove(["p1"], { locked: [] });
  assert.equal(started, 2); // bitince kilit açılır
});

console.log(`\n${n} test geçti`);
