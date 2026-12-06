// Birim testi: src/product-warnings.ts (T-0066 / T-0062). POST /products ve PATCH /products/{id} yanıtındaki warnings: BARCODE_DUPLICATE, NAME_SIMILAR.
// Çalıştırma: node dev/test-product-warnings.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/product-warnings.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("uyarı yok: null", () => {
  assert.equal(m.duplicateNotice(undefined), null);
  assert.equal(m.duplicateNotice([]), null);
  assert.equal(m.duplicateNotice([{ code: "OTHER" }]), null);
  assert.equal(m.duplicateNotice("x"), null);
});
t("barkod çakışması: metin ve mevcut ürüne bağ", () => {
  const w = [{ code: "BARCODE_DUPLICATE", existing_id: "p1", existing_name: "Tişört Kırmızı", existing_sku: "TS-1", detail: "Bu barkod başka bir üründe kayıtlı." }];
  assert.deepEqual(m.duplicateNotice(w), { title: "Aynı barkod başka üründe", message: "Tişört Kırmızı (TS-1) aynı barkodu kullanıyor. Aynı ürünse yenisini kullanmayın; mevcut ürünü açabilirsiniz.", existingId: "p1" });
});
t("benzer ad: öneri, engel değil", () => {
  const w = [{ code: "NAME_SIMILAR", existing_id: "p2", existing_name: "Tisort-Kirmizi", existing_sku: "", similar: [{ id: "p2", name: "Tisort-Kirmizi", sku: "" }, { id: "p3", name: "TİŞÖRT KIRMIZI", sku: "X" }] }];
  assert.deepEqual(m.duplicateNotice(w), { title: "Benzer adlı ürün var", message: "Tisort-Kirmizi ve 1 ürün daha benzer adlı. Aynı ürünse mükerrer kayıt açmış olabilirsiniz.", existingId: "p2" });
});
t("ikisi birden: barkod önce", () => {
  const r = m.duplicateNotice([
    { code: "NAME_SIMILAR", existing_id: "p2", existing_name: "A ürün" },
    { code: "BARCODE_DUPLICATE", existing_id: "p1", existing_name: "B ürün", existing_sku: "" },
  ]);
  assert.equal(r.existingId, "p1");
  assert.equal(r.title, "Aynı barkod başka üründe");
});
console.log(`${n} test geçti`);
