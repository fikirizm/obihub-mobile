// Birim testi: src/incoming-source.ts (Faz A M7). Sunucu incoming_inbox_runtime.benimpos artık hep boş döner (alış kaydı e-fatura
// alındı kanıtı değildir). Web IncomingEInvoicesPage: BenimPOS kaynakta "providerUnsupported" + yönlendirici metin.
// Çalıştırma: node dev/test-incoming-source.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
async function load(rel) {
  const src = readFileSync(join(here, "../frontend/src", rel), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}
const m = await load("incoming-source.ts");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const on = { connected: true };
const st = (o = {}) => ({ turkcell: o.tc ? on : null, trendyol: o.ty ? on : null, edm: o.edm ? on : null });
t("BenimPOS kaynak değil: tek bağlıysa yönlendirme metni", () => {
  const r = m.incomingSources({ benimpos: on, provider: "benimpos" }, st(), { source: "benimpos" });
  assert.equal(r.source, null);
  assert.equal(r.unsupported, "benimpos");
  assert.equal(r.benimposOnly, true);
  assert.equal(r.required, false);
});
t("tek bağlı kaynak kayıt olmadan seçilir (EDM, Trendyol, Turkcell, Paraşüt)", () => {
  assert.equal(m.incomingSources(null, st({ edm: 1 }), null).source, "edm-efatura");
  assert.equal(m.incomingSources(null, st({ ty: 1 }), null).source, "trendyol-efaturam");
  assert.equal(m.incomingSources(null, st({ tc: 1 }), null).source, "turkcell-efatura");
  assert.equal(m.incomingSources({ parasut: on, provider: "parasut" }, st(), null).source, "parasut");
});
t("birden fazla bağlı: kayıtlı kaynak geçerliyse o, değilse seçim gerekir (web: Firmalarım)", () => {
  const acc = { bizimhesap: on, provider: "bizimhesap" };
  const r = m.incomingSources(acc, st({ edm: 1 }), { source: "edm-efatura" });
  assert.equal(r.source, "edm-efatura");
  assert.deepEqual(r.connected, ["bizimhesap", "edm-efatura"]);
  const q = m.incomingSources(acc, st({ edm: 1 }), null);
  assert.equal(q.source, null);
  assert.equal(q.required, true);
  const z = m.incomingSources({ parasut: on, provider: "parasut" }, st({ tc: 1 }), { source: "trendyol-efaturam" });
  assert.equal(z.required, true);
});
t("BizimHesap kayıtlı kaynaksa desteklenmez metni", () => {
  const r = m.incomingSources({ bizimhesap: on, provider: "bizimhesap" }, st(), null);
  assert.equal(r.source, null);
  assert.equal(r.unsupported, "bizimhesap");
  assert.equal(m.unsupportedText("bizimhesap"), "BizimHesap gelen e-fatura listesi sunmuyor. Gelen e-faturalar için Turkcell, Trendyol E-Faturam, EDM e-Fatura veya Paraşüt bağlantısını kullanın.");
});
t("hiçbiri bağlı değil", () => {
  assert.deepEqual(m.incomingSources(null, null, null), { source: null, connected: [], required: false, unsupported: null, benimposOnly: false });
});
t("sağlayıcı yetenekleri: liste/PDF yolu ve etiket", () => {
  assert.equal(m.inboxListPath("edm-efatura", 2, 30), "/edm-efatura/inbox?page=2&page_size=30");
  assert.equal(m.inboxListPath("trendyol-efaturam", 1, 30), "/trendyol-efaturam/inbox?page=1&page_size=30");
  assert.equal(m.inboxListPath("parasut", 1, 30), null);
  assert.equal(m.pdfPath("edm-efatura", "a/b"), "/edm-efatura/inbox/a%2Fb/pdf");
  assert.equal(m.pdfPath("parasut", "7"), "/parasut/incoming-e-invoices/7/pdf");
  assert.equal(m.pdfPath("bizimhesap", "7"), null);
  assert.equal(m.SOURCE_LABELS["edm-efatura"], "EDM e-Fatura");
  assert.equal(m.SOURCE_LABELS["trendyol-efaturam"], "Trendyol E-Faturam");
  assert.equal(m.isQuickImportProvider("edm-efatura"), true);
  assert.equal(m.isQuickImportProvider("bizimhesap"), false);
});
t("sağlayıcı kutusu satırı web eşlemesiyle aynı alanlara çevrilir; içeri alınmış gizlenir", () => {
  const rows = m.boxRows({ items: [
    { ettn: "E1", invoiceNumber: "EDM2026000000001", senderName: "Tedarikçi A", senderVkn: "1234567890", issueDate: "2026-11-27", payableAmount: 1180, status: "RECEIVE - SUCCEED", import_status: "none" },
    { id: "X", invoice_number: "T1", targetTitle: "B", targetVknTckn: "11111111111", executionDate: "2026-11-26", totalAmount: 50, import_status: "applied" },
  ] });
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { id: "E1", pdf_id: "E1", invoice_no: "EDM2026000000001", sender_name: "Tedarikçi A", sender_tax_no: "1234567890", issue_date: "2026-11-27", gross_total: 1180, import_status: "none" });
  assert.equal(m.boxRows({ totalCount: 0 }).length, 0);
});
t("metinler", () => {
  assert.equal(m.BENIMPOS_TEXT, "BenimPOS alış kayıtları gelen e-fatura kaynağı değildir. Gelen e-faturalar için Turkcell, Trendyol E-Faturam, EDM e-Fatura veya Paraşüt e-fatura bağlantısını kullanın.");
  assert.equal(m.NO_SOURCE_TEXT, "Gelen e-faturalar Paraşüt, Turkcell e-Fatura, Trendyol E-Faturam veya EDM e-Fatura bağlantısıyla çalışır. Bağlantı web panelinden yapılır.");
  assert.equal(m.REQUIRED_TEXT, "Birden fazla uygulama bağlı. Web panelinde Firmalarım sayfasından kullanılacak tek kaynağı seçin.");
});
console.log(`${n} test geçti`);
