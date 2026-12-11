// Birim testi: src/empty-kind.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-empty-kind.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/empty-kind.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("öncelik: hata · yetki · kaynak yok · süzgeç · senkron hatası · boş", () => {
  assert.equal(m.emptyKind({ error: "x", sourceCount: 0, filtersActive: true }), "error");
  assert.equal(m.emptyKind({ noAccess: true, sourceCount: 0 }), "no_access");
  assert.equal(m.emptyKind({ sourceCount: 0, filtersActive: true }), "no_source");
  assert.equal(m.emptyKind({ sourceCount: 2, filtersActive: true, syncFailed: 1 }), "filtered");
  assert.equal(m.emptyKind({ sourceCount: 2, syncFailed: 1 }), "sync_error");
  assert.equal(m.emptyKind({ sourceCount: 2 }), "empty");
  assert.equal(m.emptyKind({}), "empty", "kaynak sayısı bilinmiyorsa 'bağlı değil' denmez");
});
t("Sipariş: bağlı değil → web panelde bağla; süzgeç → Filtreleri temizle; senkron → Mağazalar", () => {
  assert.equal(m.emptyCopy("orders", "no_source").action, "web");
  assert.equal(m.emptyCopy("orders", "no_source").actionLabel, "Web panelde bağla");
  assert.equal(m.emptyCopy("orders", "filtered").actionLabel, "Filtreleri temizle");
  assert.equal(m.emptyCopy("orders", "sync_error", { syncFailed: 2 }).description, "2 mağazanın bağlantısı başarısız; yeni siparişler gelmeyebilir.");
  assert.equal(m.emptyCopy("orders", "sync_error").action, "stores");
  assert.equal(m.emptyCopy("orders", "error").actionLabel, "Tekrar dene");
});
t("Mağaza, Gelen faturalar ve Ürünler'de aynı ayrım", () => {
  for (const ctx of ["stores", "incoming", "products"]) {
    for (const k of ["error", "filtered", "empty"]) {
      const c = m.emptyCopy(ctx, k);
      assert.ok(c.title && c.description, `${ctx}/${k}`);
    }
    assert.equal(m.emptyCopy(ctx, "filtered").action, "clear");
  }
  assert.equal(m.emptyCopy("stores", "no_source").action, "web");
  assert.equal(m.emptyCopy("stores", "no_access").action, "orders");
  assert.equal(m.emptyCopy("incoming", "sync_error").action, "retry");
});
t("web panel adresi entegrasyonlar sayfası", () => assert.equal(m.WEB_INTEGRATIONS_URL, "https://app.obihub.app/panel/entegrasyonlar"));
console.log(`\n${n} test geçti`);
