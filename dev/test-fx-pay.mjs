// T-0083: dövizli borç/alacağa TL hesaptan ödeme-tahsilat (web: lib/fxPay.js + components/money/FxTlFields.jsx).
// Çalıştırma: node dev/test-fx-pay.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/fx-pay.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("tutar ve kur ayrıştırma (float yok)", () => {
  assert.equal(m.amountDot("3.600,50"), "3600.50");
  assert.equal(m.amountDot("100"), "100.00");
  assert.equal(m.amountDot("1.000"), "1000.00");
  for (const bad of ["", "0", "-5", "1,234", "abc"]) assert.equal(m.amountDot(bad), null, bad);
  assert.equal(m.rateToTr("34.3796"), "34,3796");
  assert.equal(m.rateToTr("36.5000"), "36,5");
  assert.equal(m.rateToTr(null), "");
  assert.equal(m.rateOk("36,123456"), true);
  assert.equal(m.rateOk("0"), false);
});
t("döviz ↔ TL, kuruşa yarım yukarı", () => {
  assert.equal(m.tlFromForeign("100.00", "36,5"), "3.650,00");
  assert.equal(m.foreignFromTl("3650.00", "36.5"), "100,00");
  assert.equal(m.foreignFromTl("1000.00", "36"), "27,78");
  assert.equal(m.tlFromForeign("100.00", ""), "");
});
t("son yazılan tutar alanı korunur", () => {
  let s = m.fxInit("100,00");
  s = m.fxRate(s, "36", true);              // öneri gelince döviz korunur, TL hesaplanır
  assert.deepEqual([s.tl, s.foreign], ["3.600,00", "100,00"]);
  s = m.fxTl(s, "3.700,00");
  assert.equal(s.foreign, "102,78");
  s = m.fxRate(s, "37");                    // TL yazılmıştı: TL korunur
  assert.deepEqual([s.tl, s.foreign], ["3.700,00", "100,00"]);
  s = m.fxForeign(s, "50");
  assert.equal(s.tl, "1.850,00");
  s = m.fxRate(s, "40");
  assert.deepEqual([s.tl, s.foreign], ["2.000,00", "50"]);
});
t("elle girilen kur geç gelen öneriyle ezilmez", () => {
  let s = m.fxRate(m.fxInit("10,00"), "40");
  s = m.fxRate(s, "36", true);
  assert.deepEqual([s.rate, s.tl], ["40", "400,00"]);
});
t("yarım yazılan kur tutarları bozmaz", () => {
  let s = m.fxRate(m.fxInit("10,00"), "36", true);
  s = m.fxRate(s, "36,");
  assert.deepEqual([s.rate, s.tl], ["36,", "360,00"]);
});
t("%5 sapma uyarısı", () => {
  assert.equal(m.rateFarFrom("36", "36"), false);
  assert.equal(m.rateFarFrom("38", "36"), true);
  assert.equal(m.rateFarFrom("38", ""), false);
});
t("kur açıklaması web ile aynı", () => {
  assert.match(m.rateHint({ rate: "36", rate_date: "2026-12-04" }, "36"), /TCMB alış kuru \(04\.12\.2026\)/);
  assert.match(m.rateHint({ missing: true }, "35"), /fatura kuru önerildi/);
  assert.match(m.rateHint({ missing: true }, ""), /dekontundan/);
  assert.equal(m.rateHint(null, ""), "Kur yükleniyor…");
});
t("tahsilat hesapları: dövizli caride döviz önce, TL de listelenir; öneri cari birimi", () => {
  const acc = [{ id: "t", currency: "TRY" }, { id: "u", currency: "USD" }, { id: "e", currency: "EUR" }];
  const pick = (c) => (list) => list.filter((a) => a.currency === c);
  assert.deepEqual(m.fxAccounts("USD", pick("USD")(acc), pick("TRY")(acc)).map((a) => a.id), ["u", "t"]);
  assert.deepEqual(m.fxAccounts("TRY", pick("TRY")(acc), pick("TRY")(acc)).map((a) => a.id), ["t"]);
  assert.equal(m.isFxAccount("USD", acc[0]), true);
  assert.equal(m.isFxAccount("USD", acc[1]), false);
  assert.equal(m.isFxAccount("TRY", acc[0]), false);
});
console.log(`${n} test geçti`);
