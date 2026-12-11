// Birim testi: src/cancel-chain.ts — T-0136 iptal zinciri (sözleşme T-0134): plan görünümü, gövde, hata yönlendirmesi,
// kasa hareketinden belgeye, iptal/silinen arşiv bilgisi, fiş "İptal sürüyor".
// Çalıştırma: node dev/test-cancel-chain.mjs  (obihub-mobile kökünden)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/cancel-chain.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const invPlan = {
  invoice: { id: "i1", invoice_number: "FTR-1", status: "kesildi", total: 12, currency: "TRY", official: true, provider: "parasut", pos_sale_id: null },
  edoc_cancel_required: true,
  linked_payments: [
    { id: "p1", kind: "invoice_collection", action: "void", action_text: "Tahsilat iptal", amount: "12.00", cash_amount: "12.00", cash_currency: "TRY", method: "cash", account_name: "Merkez Kasa", date: "2026-12-11" },
    { id: "p2", kind: "customer_collection", action: "release", action_text: "Eşleşme kalkar", amount: "5.00", cash_amount: "5.00", cash_currency: "TRY", method: "bank" },
  ],
  amounts: { void_total: { TRY: "12.00" }, void_count: 1, release_count: 1 },
  accounts: [{ id: "a1", name: "Merkez Kasa", type: "cash", currency: "TRY", amount: "12.00" }],
  pos_prepaid: null, blocked: null, confirm_required: true, confirm_text: "Fatura iptal edilirken …",
  steps: ["edoc_cancel", "void_payments", "release_allocations", "cancel_invoice"],
};

t("fatura planı: adımlar sırayla Türkçe; e-belge geri alınamaz uyarısı", () => {
  const v = m.invoicePlanView(invPlan);
  assert.deepEqual(v.steps, ["e-Belge sağlayıcıda iptal edilir (geri alınamaz)", "Bağlı tahsilat iptal edilir; kasa/banka hareketi geri alınır", "Cari tahsilatından gelen eşleşme kaldırılır; tutar carinin alacağında kalır", "Fatura iptal edilir; cari ve stok geri alınır"]);
  assert.equal(v.blocked, null);
  assert.equal(v.confirmText, "Fatura iptal edilirken …");
});
t("fatura planı: tahsilat satırları eylem etiketiyle, tutar ve hesap", () => {
  const v = m.invoicePlanView(invPlan);
  assert.equal(v.payments.length, 2);
  assert.deepEqual([v.payments[0].actionLabel, v.payments[1].actionLabel], ["İptal edilecek", "Eşleşme kalkacak"]);
  assert.deepEqual([v.payments[0].tone, v.payments[1].tone], ["error", "info"]);
  assert.equal(v.payments[0].amount, 12);
  assert.equal(v.payments[0].where, "Nakit · Merkez Kasa");
  assert.deepEqual(v.accounts, [{ name: "Merkez Kasa", amount: 12, currency: "TRY" }]);
});
t("fatura planı: yarım zincirde biten satır 'İptal edildi', engelli satır nedeniyle", () => {
  const v = m.invoicePlanView({ ...invPlan, linked_payments: [
    { ...invPlan.linked_payments[0], state: "done" },
    { id: "p3", kind: "cheque", action: "blocked", block: "COLLECTION_IS_CHEQUE", amount: "3.00", cash_amount: "3.00", cash_currency: "TRY" },
    { id: "p4", kind: "offset", action: "blocked", block: "COLLECTION_IS_OFFSET", amount: "1.00", cash_amount: "1.00", cash_currency: "TRY" },
  ] });
  assert.deepEqual(v.payments.map((p) => [p.actionLabel, p.tone]), [["İptal edildi", "success"], ["Çek · önce çeki çözün", "warning"], ["Mahsup · önce mahsubu geri alın", "warning"]]);
});
t("fatura planı: engelde (aynalı tahsilat) neden metni, adım yok", () => {
  const v = m.invoicePlanView({ ...invPlan, blocked: { code: "HAS_MIRROR_PAYMENTS", detail: "Önce Paraşüt'te silin." } });
  assert.equal(v.blocked, "Önce Paraşüt'te silin.");
});
t("zincir gövdesi: plan_hash (payment_ids yok); onay ve gerekçe", () => {
  const p = { ...invPlan, plan_hash: "h1" };
  assert.deepEqual(m.chainBody(p, " Yanlış  müşteri "), { reason: "Yanlış müşteri", confirm: true, plan_hash: "h1" });
  assert.deepEqual(m.chainBody(p, "Yanlış", true), { reason: "Yanlış", confirm: true, plan_hash: "h1", remote_missing_ack: true });
});
t("hata yönlendirmesi: plan değişti → yeni plan; sağlayıcıda yok → onay; e-Fatura → iade", () => {
  assert.deepEqual(m.chainErrorKind({ code: "PLAN_CHANGED", data: { plan: invPlan } }), { kind: "plan_changed", plan: invPlan });
  assert.equal(m.chainErrorKind({ code: "EDOC_REMOTE_MISSING", data: { remote_missing_ack_allowed: true } }).kind, "remote_missing");
  assert.equal(m.chainErrorKind({ code: "EDOC_REMOTE_MISSING", data: {} }).kind, "error");
  assert.equal(m.chainErrorKind({ code: "EDOC_CANCEL_NOT_SUPPORTED" }).kind, "suggest_return");
  assert.equal(m.chainErrorKind({ code: "CONFIRM_REQUIRED", data: { plan: invPlan } }).kind, "plan_changed");
  assert.equal(m.chainErrorKind({ code: "INVOICE_BUSY" }).kind, "error");
  // Sözleşme 17:40: plan_hash eksik ya da plan engelli → gövdedeki güncel planla pencere yenilenir.
  assert.equal(m.chainErrorKind({ code: "PLAN_HASH_REQUIRED", data: { plan: invPlan } }).kind, "plan_changed");
  assert.equal(m.chainErrorKind({ code: "COLLECTION_IS_CHEQUE", data: { plan: invPlan } }).kind, "plan_changed");
});
t("fatura iptal sonucu metni: tahsilat sayısı ve e-belge", () => {
  assert.equal(m.chainDoneText({ ok: true, edoc_cancelled: true, voided: ["p1"], released: ["p2"] }), "Fatura iptal edildi. e-Belge iptal edildi, 1 tahsilat iptal edildi, 1 eşleşme kaldırıldı.");
  assert.equal(m.chainDoneText({ ok: true, already_cancelled: true }), "Bu fatura zaten iptal edilmişti.");
  assert.equal(m.chainDoneText({ ok: true, voided: [], released: [] }), "Fatura iptal edildi.");
});

const salePlan = {
  sale: { id: "s1", sale_number: "SF-7", status: "completed", total: 12, payment_type: "nakit" },
  sale_payments: [{ id: "e1", kind: "pos_cash", action: "void", amount: "12.00", currency: "TRY", account_name: "Merkez Kasa", action_text: "Fiş tahsilatı geri alınacak" }],
  sale_payments_total: "12.00",
  stock_lines: [{ product_name: "Jel", quantity: 2 }],
  invoice_plan: invPlan, blocked: null, confirm_required: true, confirm_text: "Bağlı fatura iptal edilecek; …",
};
t("fiş planı: fatura adımları + fiş tahsilatı + stok iadesi", () => {
  const v = m.salePlanView(salePlan);
  assert.equal(v.invoice.number, "FTR-1");
  assert.equal(v.invoice.steps.length, 4);
  assert.deepEqual(v.payments.map((p) => [p.label, p.amount, p.where]), [["Fiş tahsilatı", 12, "Merkez Kasa"]]);
  assert.deepEqual(v.stock, ["Jel × 2"]);
  assert.equal(v.confirmText, "Bağlı fatura iptal edilecek; …");
});
t("fiş planı: taslak fatura silinir, açık hesap borcu geri alınır", () => {
  const v = m.salePlanView({ ...salePlan, invoice_plan: { draft: true, invoice: { id: "i9", invoice_number: null, status: "taslak" } },
    sale_payments: [{ id: null, kind: "open_account", action: "void", amount: "12.00", currency: "TRY" }] });
  assert.deepEqual(v.invoice.steps, ["Taslak fatura silinir"]);
  assert.equal(v.payments[0].label, "Açık hesap borcu");
});
t("fiş iptal gövdesi ve sonucu", () => {
  assert.deepEqual(m.saleCancelBody("", false), { confirm: true });
  assert.deepEqual(m.saleCancelBody("Müşteri vazgeçti", true), { confirm: true, reason: "Müşteri vazgeçti", remote_missing_ack: true });
  assert.equal(m.saleCancelDoneText({ deleted: true, invoice: { status: "iptal", edoc_cancelled: true } }), "Satış iptal edildi. Bağlı fatura ve e-belgesi iptal edildi; kasa ve stok geri alındı.");
  assert.equal(m.saleCancelDoneText({ deleted: true, invoice: null }), "Satış iptal edildi; kasa ve stok geri alındı.");
  assert.equal(m.saleCancelDoneText({ deleted: false, pending: true }), "İptal kaydedildi; kasa veya cari işlemi tamamlanıyor. Aynı fişten yeniden deneyebilirsiniz.");
});

t("kasa hareketinden belgeye: tür → ekran", () => {
  assert.deepEqual(m.documentRoute({ type: "invoice", id: "i1" }), { pathname: "/local-invoices/[id]", params: { id: "i1" } });
  assert.deepEqual(m.documentRoute({ type: "pos_sale", id: "s1" }), { pathname: "/pos-receipts/[id]", params: { id: "s1" } });
  assert.equal(m.documentRoute({ type: "customer_payment", id: "c1", web_path: "/panel/musteriler/k%201" }).params.id, "k 1");
  assert.equal(m.documentRoute(null), null);
  assert.equal(m.documentRoute({ type: "bilinmez", id: "x" }), null);
  assert.equal(m.documentLabel({ type: "invoice", number: "FTR-1" }), "Fatura FTR-1");
  assert.equal(m.documentLabel({ type: "pos_sale", number: null }), "Satış fişi");
});

t("arşiv bilgisi: iptal/silinme, gerekçe, kim, e-belge", () => {
  const a = m.archiveText({ archive_info: { kind: "cancelled", reason: "Yanlış", at: "2026-12-11T10:00:00Z", by: { name: "Ayşe" }, edoc_cancelled_at: "2026-12-11T09:59:00Z" } });
  assert.equal(a.label, "İptal edildi");
  assert.match(a.text, /Gerekçe: Yanlış/);
  assert.match(a.text, /Ayşe/);
  assert.match(a.text, /e-Belge de iptal edildi/);
  assert.equal(m.archiveText({ archive_info: { kind: "deleted", by: null } }).label, "Silindi");
  assert.equal(m.archiveText({}), null);
});
t("liste sekmesi: İptal edilenler görünümü iptal_silinen", () => {
  assert.equal(m.CANCELLED_VIEW, "iptal_silinen");
});
t("fiş: iptal sürüyor rozeti ve yeniden faturalama kapalı", () => {
  assert.equal(m.cancelInProgress({ cancel_requested_at: "2026-12-11" }), true);
  assert.equal(m.cancelInProgress({}), false);
});

t("plan_hash: planda varsa fatura ve fiş gövdesine eklenir", () => {
  assert.equal(m.chainBody({ ...invPlan, plan_hash: "h1" }, "Yanlış").plan_hash, "h1");
  assert.equal("plan_hash" in m.chainBody(invPlan, "Yanlış"), false); // faturasız/eski plan: alan yok
  assert.deepEqual(m.saleCancelBody("", false, { plan_hash: "h2" }), { confirm: true, plan_hash: "h2" });
});

console.log(`\n${n} test geçti`);
