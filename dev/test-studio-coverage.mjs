// T-0145: tüm ekranlar Design Lab dilinde — eski kart kalıpları (Card, koyu özet kartı HeroCard/SummaryHero/DetailHero,
// beyaz kart satırı RowCard/StatCard, ON_HERO renkleri) ve dolu renkli kutular ekranlarda ve bileşenlerde kullanılmaz.
// Çalıştırma: node dev/test-studio-coverage.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../frontend");
const walk = (d) => readdirSync(join(root, d)).flatMap((n) => {
  const p = `${d}/${n}`;
  return statSync(join(root, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
});
const files = [...walk("app"), ...walk("src")];
const read = (f) => readFileSync(join(root, f), "utf8");
// Taşıması süren dosyalar; liste yalnız kısalır, bitişte boş.
const PENDING_FILE = join(here, "studio-pending.json");
const PENDING = existsSync(PENDING_FILE) ? JSON.parse(readFileSync(PENDING_FILE, "utf8")) : [];
// Eski kalıp: koyu özet kartı, kart satırı, Card grubu, imza yüzeyi renkleri.
const LEGACY = /\b(HeroCard|SummaryHero|DetailHero|RowCard|StatCard|ON_HERO|onHero|heroGradientStart|heroGradientEnd)\b|<Card\b|\{[^}]*\bCard\b[^}]*\}\s*from\s*"[^"]*ui\/ListRow"/;
// Dolu renkli kutu (uyarı/bilgi/özet kutusu): Design Lab'da yüzey düzdür, anlam simge ve yazı renginde.
const FILLED = /backgroundColor:\s*colors\.(surfaceMuted|warningBg|amberSoft|errorBg|primarySoft|successBg|infoBg|backgroundElevated|hepsijetSoft)\b/;
const legacy = (f) => LEGACY.test(read(f)) || (!f.startsWith("src/theme/") && FILLED.test(read(f)));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("eski kart kalıbı ve dolu kutu yok", () => {
  assert.deepEqual(files.filter((f) => !PENDING.includes(f) && legacy(f)), [], "Design Lab parçalarına taşı (src/ui/Studio.tsx, LineGroup/ListRow)");
});
t("bekleyen listesi güncel", () => {
  assert.deepEqual(PENDING.filter((f) => !files.includes(f) || !legacy(f)), [], "taşınan dosya studio-pending.json'dan çıkarılmalı");
});
t("eski ortak parçalar kaldırıldı (bekleyen kalmayınca)", () => {
  if (PENDING.length) return;
  for (const f of ["src/ui/HeroCard.tsx", "src/ui/SummaryHero.tsx", "src/ui/DetailHero.tsx", "src/ui/RowCard.tsx"]) assert.equal(existsSync(join(root, f)), false, f);
});
t("grup Card değil LineGroup", () => {
  const ui = read("src/ui/ListRow.tsx");
  assert.match(ui, /export function LineGroup\b/);
  assert.doesNotMatch(ui, /export function Card\b/);
});
console.log(`${n} test geçti`);
