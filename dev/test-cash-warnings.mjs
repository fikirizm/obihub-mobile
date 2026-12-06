// Birim testi: src/cash-warnings.ts (T-0058). Sunucu (T-0049): /finance/accounts items[].opening_missing, negative_cash.
// Web: components/cash/KasaOS.jsx (Paraşüt aynalı ve arşivli hesap hariç; metinler aynı).
// Çalıştırma: node dev/test-cash-warnings.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (f) => readFileSync(join(here, "../frontend", f), "utf8");
const js = ts.transpileModule(read("src/cash-warnings.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }
const money = (v, c) => `${v} ${c || "TRY"}`;

t("iki uyarı: sayı ve adlar; eksi kasada bakiye", () => {
  assert.deepEqual(
    m.cashWarnings([
      { name: "Merkez Kasa", opening_missing: true, negative_cash: true, balance: -50, currency: "TRY" },
      { name: "Banka", opening_missing: true, balance: 10 },
      { name: "Diğer", balance: 5 },
    ], money),
    [
      { key: "opening", title: "2 hesapta açılış bakiyesi girilmemiş", text: "Merkez Kasa, Banka. Bakiye yalnız ObiHub'a girilen hareketlerden hesaplanıyor; geçişteki bakiyeyi web panelinden açılış olarak girin." },
      { key: "negative", title: "Nakit kasa eksiye düştü", text: "Merkez Kasa (-50 TRY). Kasada eksi bakiye olamaz; açılış bakiyesini ya da kayıt dışı kalan girişleri kontrol edin." },
    ]
  );
});
t("Paraşüt aynalı ve arşivli hesap sayılmaz; işaret yoksa uyarı yok (eski sunucu)", () => {
  assert.deepEqual(m.cashWarnings([
    { name: "P", source_kind: "parasut", opening_missing: true, negative_cash: true },
    { name: "P2", read_only: true, opening_missing: true },
    { name: "A", archived: true, negative_cash: true },
    { name: "Eski", balance: -5, account_type: "cash" },
  ], money), []);
});
t("üç ekran da uyarıyı gösterir", () => {
  for (const f of ["app/cash/index.tsx", "app/cash/[id].tsx", "app/(tabs)/finance.tsx"]) assert.match(read(f), /<CashWarnings /, f);
});
console.log(`\n${n} test geçti`);
