// Birim testi: src/marketplace-returns.ts (ENT-1/S3: Trendyol ve Hepsiburada iade talepleri). Sunucu: routers/marketplace_returns.py
// GET /marketplace-returns?provider&state&limit, POST /marketplace-returns/sync, POST /{id}/dismiss-stock-advice.
// Web: components/orders/MarketplaceReturnsModal.jsx. Çalıştırma: node dev/test-marketplace-returns.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/marketplace-returns.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("liste yolu: limit 100, durum süzgeci yalnız bilinen değerle", () => {
  assert.equal(m.returnsPath(""), "/marketplace-returns?limit=100");
  assert.equal(m.returnsPath("requested"), "/marketplace-returns?limit=100&state=requested");
  assert.equal(m.returnsPath("garip"), "/marketplace-returns?limit=100");
  assert.deepEqual(m.FILTERS.map((f) => f.label), ["Tümü", "İade talebi", "Onaylandı", "Reddedildi"]);
});
t("satır görünümü: kanal + sipariş, tarih ve neden, kalemler, durum tonu", () => {
  const v = m.rowView({ id: "r1", provider: "trendyol", order_number: "TY-9", state: "requested", state_label: "İade talebi", claimed_at: "2026-11-20T10:00:00Z", reason: "Beden uymadı",
    lines: [{ name: "Tişört", quantity: 2 }, { sku: "SKU-1", quantity: 1 }, { quantity: 1 }], stock_advice: { state: "suggested", message: "2 ürünü stoğa geri alın." } });
  assert.equal(v.title, "Sipariş TY-9");
  assert.equal(v.sub, "Trendyol · 20.11.2026 · Beden uymadı");
  assert.deepEqual(v.lines, ["Tişört × 2", "SKU-1 × 1", "Ürün × 1"]);
  assert.equal(v.tone, "warning");
  assert.equal(v.stateLabel, "İade talebi");
  assert.deepEqual(v.advice, { message: "2 ürünü stoğa geri alın.", dismissable: true });
});
t("öneri: yalnız suggested yok sayılabilir; already_restored / order_not_found bilgi; none ve dismissed gizli", () => {
  const base = { id: "r", provider: "hepsiburada", state: "approved" };
  assert.deepEqual(m.rowView({ ...base, stock_advice: { state: "already_restored", message: "Zaten geri alındı." } }).advice, { message: "Zaten geri alındı.", dismissable: false });
  assert.deepEqual(m.rowView({ ...base, stock_advice: { state: "order_not_found", message: "Sipariş yok." } }).advice, { message: "Sipariş yok.", dismissable: false });
  assert.equal(m.rowView({ ...base, stock_advice: { state: "none", message: "" } }).advice, null);
  assert.equal(m.rowView({ ...base, stock_advice: { state: "dismissed", message: "x" } }).advice, null);
  const v = m.rowView({ ...base, state: "approved" });
  assert.equal(v.title, "Sipariş —");
  assert.equal(v.sub, "Hepsiburada");
  assert.equal(v.tone, "info");
  assert.equal(m.rowView({ ...base, state: "rejected" }).tone, "neutral");
});
t("yok say sonrası satır yerelde kapanır, bekleyen sayısı düşer", () => {
  const data = { items: [{ id: "a", stock_advice: { state: "suggested", message: "m" } }, { id: "b", stock_advice: { state: "suggested" } }], summary: { stock_action_needed: 2 } };
  const d = m.afterDismiss(data, "a");
  assert.equal(d.items[0].stock_advice.state, "dismissed");
  assert.equal(d.items[1].stock_advice.state, "suggested");
  assert.equal(d.summary.stock_action_needed, 1);
  assert.equal(m.afterDismiss(null, "a"), null);
});
t("okuma sonucu metni ve uyarı", () => {
  assert.deepEqual(m.syncResult({ new: 3, errors: [] }), { text: "3 yeni iade talebi okundu.", kind: "success" });
  assert.deepEqual(m.syncResult({ new: 0, errors: [] }), { text: "Yeni iade talebi yok.", kind: "info" });
  assert.equal(m.syncResult({ new: 1, errors: [{ provider: "trendyol" }] }).kind, "error");
  assert.match(m.syncResult({ errors: [{}] }).text, /iade \(claims\) izni/);
  assert.equal(m.alertText(0), "");
  assert.equal(m.alertText(2), "2 iade için stoğa geri alma kararı bekliyor.");
});

// Dalga 2A: iade aksiyonları (onay / ret / İdefix ret talebi / HB ön onay / İdefix ürün ulaştı). Düğmeleri sunucu `row.actions` belirler.
t("aksiyon görünümü: desteklenmeyen kanal notu, düğme yok", () => {
  const v = m.actionView({ provider: "pazarama", actions: { support: "unverified", note: "Pazarama panelinden işlem yapın." } });
  assert.deepEqual(v.buttons, []);
  assert.equal(v.support, "API doğrulanmadı");
  assert.equal(v.note, "Pazarama panelinden işlem yapın.");
  assert.equal(m.actionView({ provider: "n11", actions: { support: "unsupported", note: "N11 panelinden." } }).support, "API desteklemiyor");
  assert.equal(m.actionView({ provider: "trendyol" }).support, "");
});
t("aksiyon görünümü: düğmeler sırası ve İdefix ret talebi etiketi", () => {
  const hb = m.actionView({ provider: "hepsiburada", actions: { support: "supported", approve: true, reject: true, preapprove: true, reject_mode: "direct" } });
  assert.deepEqual(hb.buttons.map((b) => [b.mode, b.label]), [["preapprove", "Ön onay ver"], ["reject", "Reddet"], ["approve", "Onayla"]]);
  const idx = m.actionView({ provider: "idefix", actions: { support: "supported", approve: true, reject: true, delivered: true, reject_mode: "request", reject_hint: "Ret talebi gönder, kararı İdefix verir." } });
  assert.deepEqual(idx.buttons.map((b) => b.label), ["Ürün bana ulaştı", "Ret talebi gönder", "Onayla"]);
  assert.equal(idx.hint, "Ret talebi gönder, kararı İdefix verir.");
  const none = m.actionView({ provider: "idefix", actions: { support: "supported", reject_mode: "request", reject_hint: "x", blocked_reason: "Satıcı onayı aşamasında değil." } });
  assert.equal(none.hint, "");
  assert.equal(none.blocked, "Satıcı onayı aşamasında değil.");
});
t("aksiyon görünümü: gönderiliyor, belirsiz, son hata, tamamlandı metni", () => {
  const p = m.actionView({ provider: "trendyol", actions: { support: "supported", pending: true, approve: false } });
  assert.equal(p.pending, "İşlem pazaryerine gönderiliyor…");
  assert.equal(m.actionView({ provider: "trendyol", actions: { support: "supported", last_error: "Trendyol reddetti." } }).error, "Trendyol reddetti.");
  assert.equal(m.actionView({ provider: "trendyol", actions: { support: "supported", done: "reject" } }).done, "Ret talebi Trendyol'a gönderildi; kararı Trendyol verecek.");
  assert.equal(m.actionView({ provider: "hepsiburada", actions: { support: "supported", done: "reject" } }).done, "Ret pazaryerine gönderildi.");
  assert.equal(m.actionView({ provider: "idefix", actions: { support: "supported", done: "decline_request" } }).done, "Ret talebi İdefix'e gönderildi; kararı İdefix verecek.");
  assert.equal(m.actionView({ provider: "hepsiburada", actions: { support: "supported", done: "approve" } }).done, "Onay pazaryerine gönderildi.");
  assert.equal(m.actionView({ provider: "hepsiburada", actions: { support: "supported", done: "garip" } }).done, "");
});
t("onay metni: her aksiyon geri alınamaz uyarısı taşır", () => {
  for (const [mode, rm] of [["approve"], ["reject", "direct"], ["reject", "request"], ["preapprove"], ["delivered"]]) {
    const c = m.confirmCopy(mode, rm);
    assert.ok(c.title && c.confirmLabel, mode);
    assert.match(c.message, /geri alınamaz/, mode);
  }
  assert.equal(m.confirmCopy("reject", "request").title, "Ret talebi gönderilsin mi?");
  assert.equal(m.confirmCopy("approve").destructive, false);
  assert.equal(m.confirmCopy("reject", "direct").destructive, true);
});
t("aksiyon yolları ve ret nedenleri yolu", () => {
  assert.equal(m.actionPath("a/b", "approve"), "/marketplace-returns/a%2Fb/approve");
  assert.equal(m.actionPath("r1", "preapprove"), "/marketplace-returns/r1/preapprove");
  assert.equal(m.reasonsPath("trendyol", "r 1"), "/marketplace-returns/reject-reasons?provider=trendyol&return_id=r+1");
});
t("ret doğrulaması: neden zorunlu, dosya zorunlu nedende fotoğraf ister", () => {
  const reasons = [{ id: "51", label: "Hasar", file_required: true }, { id: "451", label: "Analiz", file_required: false }];
  assert.equal(m.rejectProblem(reasons, "", 0), "Ret nedeni seçin.");
  assert.equal(m.rejectProblem(reasons, "51", 0), "Bu ret nedeni için fotoğraf ya da belge eklemelisiniz.");
  assert.equal(m.rejectProblem(reasons, "51", 1), "");
  assert.equal(m.rejectProblem(reasons, "451", 0), "");
  assert.equal(m.rejectProblem(reasons, "yok", 0), "Ret nedeni seçin.");
  assert.equal(m.reasonLabel({ label: "Hasar", file_required: true }), "Hasar (fotoğraf zorunlu)");
  assert.equal(m.reasonLabel({ label: "Analiz" }), "Analiz");
});
t("aksiyon sonucu: belirsiz sonuç bilgi, kanal metni başarı", () => {
  assert.deepEqual(m.actionResult({ item: { action: { state: "unknown" } } }, "approve", "trendyol", "direct"), { text: "İşlem gönderildi, sonucu pazaryerinden doğrulanıyor.", kind: "info" });
  assert.equal(m.actionResult({ item: {} }, "reject", "trendyol", "direct").text, "Ret talebi Trendyol'a gönderildi.");
  assert.equal(m.actionResult({ item: {} }, "reject", "idefix", "request").text, "Ret talebi İdefix'e gönderildi.");
  assert.deepEqual(m.actionResult({}, "approve", "hepsiburada", "direct"), { text: "İşlem pazaryerine gönderildi.", kind: "success" });
});
t("aksiyon hatası: sunucunun Türkçe metni (HB ön onay 409), yoksa yedek", () => {
  assert.equal(m.actionErrorText({ status: 409, message: "Hepsiburada ön onay işlemi sürüyor; biraz sonra yeniden deneyin." }), "Hepsiburada ön onay işlemi sürüyor; biraz sonra yeniden deneyin.");
  assert.equal(m.actionErrorText({ status: 500 }), "İşlem pazaryerine gönderilemedi. Biraz sonra yeniden deneyin.");
  assert.equal(m.actionErrorText({ status: 0, message: "  " }), "İşlem pazaryerine gönderilemedi. Biraz sonra yeniden deneyin.");
});
t("satır güncelleme: sunucunun döndürdüğü kayıt yerine yazılır", () => {
  const data = { items: [{ id: "a", state: "requested", actions: { approve: true } }, { id: "b" }], summary: { requested: 1 } };
  const d = m.replaceRow(data, { id: "a", state: "approved", actions: { approve: false } });
  assert.equal(d.items[0].state, "approved");
  assert.equal(d.items[0].actions.approve, false);
  assert.equal(d.items[1].id, "b");
  assert.equal(m.replaceRow(null, { id: "a" }), null);
});
t("kanal adları: İdefix ve Pazarama da", () => {
  assert.match(m.rowView({ provider: "idefix", order_number: "1" }).sub, /^İdefix/);
  assert.match(m.rowView({ provider: "pazarama", order_number: "1" }).sub, /^Pazarama/);
});
console.log(`${n} test geçti`);
