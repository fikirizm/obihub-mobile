// Birim testi: src/doc-actions.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-doc-actions.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/doc-actions.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("açık bakiyede ana işlem Tahsilat; bağlamsal Hatırlat·Paylaş·Düzenle; riskli ayrı", () => {
  const l = m.actionLayout(["events", "delete", "cancel", "edit", "share", "remind", "pdf", "copy", "collect", "cheque", "officialize"]);
  assert.equal(l.primary, "collect");
  assert.deepEqual(l.contextual, ["remind", "share", "edit"]);
  assert.deepEqual(l.risky, ["cancel", "delete"]);
  assert.deepEqual(l.more, ["officialize", "cheque", "pdf", "copy", "events"]);
});
t("bakiye yoksa ana işlem resmileştir; yoksa hiç ana işlem yok", () => {
  assert.equal(m.actionLayout(["officialize", "share"]).primary, "officialize");
  assert.equal(m.actionLayout(["share", "pdf"]).primary, null);
});
t("bağlamsal üçe tamamlanır (duruma göre): eksik olanın yerine PDF, bilgiler", () => {
  const l = m.actionLayout(["share", "pdf", "meta", "copy", "archive"]);
  assert.deepEqual(l.contextual, ["share", "pdf", "meta"]);
  assert.deepEqual(l.more, ["copy", "archive"]);
});
t("gider faturası: ana işlem Ödeme ekle, PDF/kopya bağlamsal, arşiv diğer, sil riskli", () => {
  const l = m.actionLayout(["pay", "pdf", "copy", "events", "archive", "delete"]);
  assert.equal(l.primary, "pay");
  assert.deepEqual(l.contextual, ["pdf", "copy", "events"]);
  assert.deepEqual(l.more, ["archive"]);
  assert.deepEqual(l.risky, ["delete"]);
});
t("her işlem tam bir yerde; tekrar yok", () => {
  const all = ["collect", "pay", "officialize", "remind", "share", "edit", "pdf", "meta", "cheque", "copy", "return", "dispatch", "archive", "unarchive", "events", "cancel", "delete"];
  const l = m.actionLayout(all);
  const placed = [l.primary, ...l.contextual, ...l.more, ...l.risky].filter(Boolean);
  assert.equal(placed.length, all.length - 0);
  assert.equal(new Set(placed).size, placed.length);
});
t("etiketler Türkçe ve tanımlı", () => {
  for (const k of ["collect", "pay", "remind", "share", "edit", "cancel", "delete", "events"]) assert.ok(m.ACTION_LABELS[k], k);
  assert.equal(m.ACTION_LABELS.collect, "Tahsilat al");
  assert.equal(m.ACTION_LABELS.remind, "Hatırlat");
});
console.log(`\n${n} test geçti`);
