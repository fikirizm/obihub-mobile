// Kural testi (T-0092, App Store 3.1.1): uygulamada abonelik / paket / plan satışı izi görünmez.
// "paket" (kargo kolisi), "plan" (tekrarlayan belge) ve "deneme" (yeniden deneme, ödeme test modu) başka anlamlarda kalır.
// Çalıştırma: node dev/test-store-rules.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../frontend");
const require = createRequire(join(root, "package.json"));
const ts = require("typescript");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
const files = [...walk(join(root, "app")), ...walk(join(root, "src"))];

// Yalnız ekrana gidebilecek metinler: dize, şablon parçası ve JSX metni (yorumlar ve kimlik adları değil).
function texts(file) {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const visit = (node) => {
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail) out.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}
const LOWER = /abonel[iı]|paketiniz|paketler|paket ve kullanım|deneme süre|deneme sürüm|planınız|abonelik planı|planı seçin|yükselt(in|me|\b)|web panelinden yenileyebilir|ilk ödemesini|3 ay kazan/;
const NAMES = /\b(Pro|Plus|Premium|Starter|Growth|Enterprise|Trial)\b/;
// Sunucu metnini süzen dosya aranacak sözcükleri kendisi içerir.
const FILTER_FILE = "src/store-safe.ts";

t("kullanıcıya görünen metinde abonelik izi yok", () => {
  const bad = [];
  for (const f of files) {
    const rel = relative(root, f);
    if (rel === FILTER_FILE) continue;
    for (const s of texts(f)) if (LOWER.test(s.toLocaleLowerCase("tr-TR")) || NAMES.test(s)) bad.push(`${rel}: ${s.trim().slice(0, 80)}`);
  }
  assert.deepEqual(bad, []);
});
t("abonelik ekranı, rotası ve paket modülleri yok", () => {
  for (const f of ["app/subscription.tsx", "src/plans-ui.ts", "src/subscription-ui.ts"]) assert.equal(existsSync(join(root, f)), false, f);
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /["'`]\/subscription\b|\/public\/plans|\/usage\/summary/, relative(root, f));
});

const js = ts.transpileModule(readFileSync(join(root, FILTER_FILE), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
t("sunucudan gelen abonelik metni nötrlenir; kargo paketi ve tekrarlayan plan etkilenmez", () => {
  for (const s of ["Abonelik erişimi pasif.", "Web mağaza paketinizde yok.", "Aboneliğinizi yenileyin.", "Deneme süreniz doldu.", "Pro pakete yükseltin."]) assert.equal(m.mentionsSubscription(s), true, s);
  for (const s of ["Bu paket 2 koli.", "Plan durduruldu.", "Yeniden deneme başarısız.", "PayTR test modunda bir deneme yapın.", ""]) assert.equal(m.mentionsSubscription(s), false, s);
  assert.equal(m.safeServerText("Web mağaza paketinizde yok.", {}), "Bu işlem şu an kullanılamıyor.");
  assert.equal(m.safeServerText("Sınır doldu.", { status: 402 }), "Bu işlem şu an kullanılamıyor.");
  assert.equal(m.safeServerText("Kapalı.", { code: "PLAN_FEATURE_LOCKED" }), "Bu işlem şu an kullanılamıyor.");
  assert.equal(m.safeServerText("Stok yetersiz.", { status: 409 }), "Stok yetersiz.");
});
console.log(`${n} test geçti`);
