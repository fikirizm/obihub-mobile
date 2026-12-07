// Birim testi: src/remote-print.ts — "Uzaktan yazdır" yalnız uzaktan yazdırması etkin firmada görünür (T-0093).
// Kaynak: GET /settings/auto-print (web ile aynı uç); sunucunun kuyruk koşulu enabled + bağlı bilgisayar.
// Çalıştırma: node dev/test-remote-print.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/remote-print.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const on = { allowed: true, enabled: true, has_agent_token: true };
t("etkin: açık ve bilgisayar bağlı", () => assert.equal(m.remotePrintReady(on), true));
t("kapalı anahtar, bağlı bilgisayar yok ya da izin yok: gizli", () => {
  assert.equal(m.remotePrintReady({ ...on, enabled: false }), false);
  assert.equal(m.remotePrintReady({ ...on, has_agent_token: false }), false);
  assert.equal(m.remotePrintReady({ ...on, allowed: false }), false);
});
t("yanıt yoksa gizli (web'deki güvenli varsayılan)", () => {
  assert.equal(m.remotePrintReady(null), false);
  assert.equal(m.remotePrintReady(undefined), false);
});
console.log(`${n} test geçti`);
