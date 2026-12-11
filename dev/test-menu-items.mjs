// Birim testi: src/menu-items.ts (T-0142 tasarım turu 1). Çalıştırma: node dev/test-menu-items.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const js = ts.transpileModule(readFileSync(join(here, "../frontend/src/menu-items.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const items = [
  { key: "pos", title: "Hızlı satış", subtitle: "Barkod okut", group: "trade" },
  { key: "products", title: "Ürünler", subtitle: "Arama, barkod, stok", group: "product" },
  { key: "finance-reports", title: "Finans raporları", subtitle: "KDV, nakit akışı", group: "finance" },
  { key: "settings", title: "Ayarlar", subtitle: "Profil ve görünüm", group: "system" },
  { key: "sms", title: "SMS", subtitle: "Netgsm", group: "system" },
];
t("grup sırası: Ticaret · Ürün ve lojistik · Finans ve belgeler · İletişim ve sistem; boş grup yok", () => {
  assert.deepEqual(m.MENU_GROUPS.map((g) => g.title), ["Ticaret", "Ürün ve lojistik", "Finans ve belgeler", "İletişim ve sistem"]);
  const g = m.groupMenu(items.filter((x) => x.group !== "finance"));
  assert.deepEqual(g.map((x) => x.key), ["trade", "product", "system"]);
  assert.deepEqual(g[2].items.map((x) => x.key), ["settings", "sms"]);
});
t("arama: başlık ve açıklamada, Türkçe harf ve büyük/küçük duyarsız", () => {
  assert.deepEqual(m.searchMenu(items, "ürün").map((x) => x.key), ["products"]);
  assert.deepEqual(m.searchMenu(items, "URUN").map((x) => x.key), ["products"]);
  assert.deepEqual(m.searchMenu(items, "kdv").map((x) => x.key), ["finance-reports"]);
  assert.deepEqual(m.searchMenu(items, "  ").length, 5);
  assert.deepEqual(m.searchMenu(items, "ışık"), []);
});
t("son açılanlar: en yeni başta, tekrarsız, en çok 4", () => {
  let r = [];
  for (const k of ["a", "b", "c", "a", "d", "e"]) r = m.pushRecent(r, k);
  assert.deepEqual(r, ["e", "d", "a", "c"]);
});
t("sık kullanılanlar yalnız görünür (yetkili) öğelerden", () => {
  const fav = m.favorites(["sms", "gizli", "products"], items);
  assert.deepEqual(fav.map((x) => x.key), ["sms", "products"]);
  assert.deepEqual(m.favorites(null, items), []);
});
console.log(`\n${n} test geçti`);
