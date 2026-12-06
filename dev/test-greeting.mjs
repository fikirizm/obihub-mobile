// Birim testi: src/greeting.ts (T-0088 Panel selamı). Çalıştırma: node dev/test-greeting.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/greeting.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("saate göre selam", () => {
  assert.equal(m.greetingWord(5), "Günaydın");
  assert.equal(m.greetingWord(11), "Günaydın");
  assert.equal(m.greetingWord(12), "İyi günler");
  assert.equal(m.greetingWord(17), "İyi günler");
  assert.equal(m.greetingWord(18), "İyi akşamlar");
  assert.equal(m.greetingWord(2), "İyi akşamlar");
});
t("ilk ad ve boş ad", () => {
  assert.equal(m.greeting(9, "Ayşe Yılmaz"), "Günaydın, Ayşe");
  assert.equal(m.greeting(9, "  "), "Günaydın");
  assert.equal(m.greeting(20, undefined), "İyi akşamlar");
});
console.log(`${n} test geçti`);
