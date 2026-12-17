// T-0229: web eşdeğerlik paketi (saf kurallar + ekran bağlantıları). Çalıştırma: node dev/test-parity-t0229.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (rel) => readFileSync(join(here, "../frontend", rel), "utf8");
async function load(rel) {
  const js = ts.transpileModule(read(rel), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}
let n = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); n++; console.log("ok -", name); } catch (e) { fail++; console.log("NOT OK -", name, "\n   ", e.message.split("\n")[0]); }
}

await t("7: HepsiJet durumları web tek tablosuyla aynı; yalnız gerçek teslim 'Teslim edildi'", async () => {
  const h = await load("src/hepsijet-status.ts");
  const key = (v) => h.hepsiJetStage(v);
  assert.equal(key("DELIVERED"), "delivered");
  assert.equal(key("Alıcıya teslim edildi"), "delivered");
  for (const v of ["UNDELIVERED", "NOT_DELIVERED", "Teslim edilemedi", "Kısmen teslim edildi", "FAILED_ATTEMPT"]) assert.equal(key(v), "undelivered", v);
  assert.equal(key("Göndericiye teslim edildi"), "returned");
  assert.equal(key("İade yolda"), "returning");
  assert.equal(key("Teslimat şubesine teslim edildi"), "branch");
  assert.equal(key("Teslim edilecek"), "courier");
  assert.equal(key("Teslim alınacak"), "pickup");
  assert.equal(key("ACCEPTED"), "picked");
  assert.equal(key("OUT_FOR_DELIVERY"), "courier");
  assert.equal(key(""), "created");
  assert.equal(key("XYZ_42"), "unknown");
  assert.equal(h.hepsiJetStatusText("XYZ_42"), "Bilinmeyen durum");
  assert.equal(h.hepsiJetStatusKind("RETURNED"), "error");
  assert.match(read("app/hepsijet/index.tsx"), /from "\.\.\/\.\.\/src\/hepsijet-status"/);
});

await t("5: arşivli ürünler listeden düşer, toplam düşer, sayfalı okunur", async () => {
  const a = await load("src/archived-products.ts");
  const calls = [];
  const rows = Array.from({ length: 501 }, (_, i) => ({ id: `a${i}` }));
  const ids = await a.archivedIds(async (p) => { calls.push(p); const skip = Number(new URLSearchParams(p.split("?")[1]).get("skip")); return rows.slice(skip, skip + 500); }, "kup a");
  assert.equal(ids.size, 501);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /^\/products\?archived=only&limit=500&skip=0&search=kup\+a$/);
  assert.match(read("src/api.ts"), /archivedIds\(/);
});

await t("3: gelen fatura HTML yanıtı PDF hatasına düşmez; betiksiz gösterilir", async () => {
  const s = await load("src/incoming-source.ts");
  assert.deepEqual(s.incomingView({ mime: "text/html", html: "<p>UBL</p>" }), { kind: "html", html: "<p>UBL</p>" });
  assert.deepEqual(s.incomingView({ data_base64: "QQ==" }), { kind: "pdf", data: "QQ==" });
  assert.equal(s.incomingView({}), null);
  const c = read("src/components/HtmlDocumentModal.tsx");
  assert.match(c, /javaScriptEnabled=\{false\}/);
  assert.match(c, /sandbox: ""/);
  for (const f of ["app/incoming/[id].tsx", "app/incoming/index.tsx"]) assert.match(read(f), /HtmlDocumentModal/, f);
});

await t("2: cari formunda Cari kodu (≤50) okunur, gönderilir", async () => {
  const f = read("app/customers/new.tsx");
  assert.match(f, /label="Cari kodu"/);
  assert.match(f, /maxLength=\{50\}/);
  assert.match(f, /setCode\(String\(c\?\.code \|\| ""\)\)/);
  assert.equal((read("src/api-finans.ts").match(/code: t\(input\.code\)/g) || []).length, 2);
});

await t("4: yayın anahtarında eksik şirket bilgisi web metniyle görünür ve açma kilitlenir", async () => {
  const w = await load("src/web-store.ts");
  const missing = [{ key: "a", label: "Unvan" }, { key: "b", label: "Telefon" }];
  assert.equal(w.companyMissingText({ is_published: false, company_missing: missing }), "Yayına almak için zorunlu şirket bilgileri eksik: Unvan, Telefon. Web panelinde doldurup taslağı kaydedin.");
  assert.equal(w.companyMissingText({ is_published: true, company_missing: missing }), "");
  assert.equal(w.companyMissingText({ is_published: false, company_missing: null }), "");
  assert.match(read("app/website/index.tsx"), /companyMissingText\(pub\)/);
});

await t("8: gider kategorisi yazılabilir; Türkçe harfle süzülür, aynı ad varsa ekleme satırı çıkmaz", async () => {
  const c = await load("src/category-pick.ts");
  const items = [{ id: null, name: "Gelen fatura gideri" }, { id: "1", name: "İletişim" }, { id: "2", name: "Kira" }];
  assert.deepEqual(c.pickCategories(items, "iletisim").matches.map((x) => x.id), ["1"]);
  assert.equal(c.pickCategories(items, "iletişim").create, null);
  assert.equal(c.pickCategories(items, "  KİRA ").create, null);
  assert.equal(c.pickCategories(items, "Yakıt").create, "Yakıt");
  assert.equal(c.pickCategories(items, "").create, null);
  assert.match(read("src/components/CategoryPicker.tsx"), /categories:ensure/);
  for (const f of ["app/incoming/[id].tsx", "app/expenses/new.tsx"]) assert.match(read(f), /<CategoryPicker/, f);
});

await t("1: stok turu uyarısı bağlantı ekranına götürür", () => {
  assert.match(read("app/(tabs)/dashboard.tsx"), /\/ayarlar\/muhasebe/);
});

await t("10: ürün SEO alanları salt görüntülenir (yazma yok)", () => {
  const c = read("src/components/ProductSeoCard.tsx");
  assert.match(c, /\/settings\/website\/seo\/products\//);
  assert.doesNotMatch(c, /method: "(PUT|POST|PATCH|DELETE)"/);
  assert.match(read("app/products/[id].tsx"), /<ProductSeoCard/);
});

console.log(`\n${n} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
