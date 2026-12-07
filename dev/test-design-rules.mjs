// Tasarım kuralı (T-0088): renk yalnız temadan gelir, tek imza yüzeyi, grafik yazısı uygulamanın yazı tipinde.
// Çalıştırma: node dev/test-design-rules.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import assert from "node:assert/strict";
const root = join(dirname(fileURLToPath(import.meta.url)), "../frontend");
const walk = (d) => readdirSync(join(root, d)).flatMap((n) => {
  const p = `${d}/${n}`;
  return statSync(join(root, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
});
const files = [...walk("app"), ...walk("src")];
const read = (f) => readFileSync(join(root, f), "utf8");
// Renk tanımlamasına izin verilen yerler: tema, resmî logo, kanal marka renkleri.
// Veri renkleri (kategori/etiket paleti ve hesap varsayılanı web ile aynı) ve kanal logosu çizimi de buradadır.
const ALLOWED = ["src/theme/tokens.ts", "src/brand/logo-xml.ts", "src/brand/channel-colors.ts", "src/components/PlatformLogo.tsx", "src/classification.ts", "src/api-finans.ts"];
// Henüz temizlenmemiş dosyalar. Liste yalnız kısalır; temizlenen dosya listede kalırsa test düşer.
const PENDING_FILE = join(dirname(fileURLToPath(import.meta.url)), "design-rules-pending.json");
const PENDING = existsSync(PENDING_FILE) ? JSON.parse(readFileSync(PENDING_FILE, "utf8")) : [];
const COLOR = /["'`](#[0-9a-fA-F]{3,8}\b|rgba?\(|(white|black)["'`])/;
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("renk kodu yalnız temada", () => {
  const bad = files.filter((f) => !ALLOWED.includes(f) && !PENDING.includes(f) && COLOR.test(read(f)));
  assert.deepEqual(bad, [], "tema dışı renk");
});
t("bekleyen listesi güncel", () => {
  assert.deepEqual(PENDING.filter((f) => !files.includes(f) || !COLOR.test(read(f))), [], "temizlenen dosya listeden çıkarılmalı");
});
t("tek imza yüzeyi: renk tonlu HeroCard yok", () => {
  assert.deepEqual(files.filter((f) => /["'](blue|emerald|violet)["']\s*(:|\}|\n|$|\|)|tone="(blue|emerald|violet)"/m.test(read(f))), []);
});
t("SVG yazıları uygulamanın yazı tipinde", () => {
  for (const f of files) {
    for (const tag of read(f).match(/<SvgText\b[^\n]*>/g) || []) assert.match(tag, /fontFamily=/, `${f}: ${tag.trim()}`);
  }
});
t("satır/menü simgesi tek tonlu: renk yalnız hata/uyarı tonundan", () => {
  assert.deepEqual(files.filter((f) => /<IconTile[^>]*\btint=/.test(read(f))), [], "IconTile tint kullanılmaz; tone ver");
  assert.deepEqual(files.filter((f) => f !== "src/classification.ts" && /\b(violet|emerald)(Soft)?\b/.test(read(f))), [], "kategori rengi yok");
});
// Kart ortak parçadan gelir (src/ui): kenarlık ve gölge yok.
t("ortak parça dışı kenarlıklı kart yok", () => {
  const outside = (re) => files.filter((f) => !f.startsWith("src/ui/") && re.test(read(f)));
  assert.deepEqual(outside(/borderColor: colors\.borderSubtle/), [], "Card/RowCard kullan");
  // Yüzen yüzeyler (sekme çubuğu, alt sayfa, alt eylem çubuğu) gölge alabilir; kart almaz.
  assert.deepEqual(outside(/shadows\.sm\b/), [], "kart gölgesi yok");
});
t("ortak parça dışı dolu düğme yok", () => {
  // Kaydırma eylemi düğme değil, satır kaydırmasının zemini.
  const filled = /<PressableScale\b(?:(?!<\/PressableScale>|<View)[\s\S])*?backgroundColor: colors\.primary \}/g;
  const bad = files.filter((f) => !f.startsWith("src/ui/") && [...read(f).matchAll(filled)].some((m) => !m[0].includes("swipeAction")));
  assert.deepEqual(bad, [], "Button/IconButton kullan");
});
console.log(`${n} test geçti`);
