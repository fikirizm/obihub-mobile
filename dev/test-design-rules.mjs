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
// T-0093: yan yana düğmeler tek kaptan (eşit genişlik/yükseklik, birincil önde, tehlike sonda).
t("yan yana düğmeler ButtonGroup'ta", () => {
  for (const f of ["app/orders/[id].tsx", "app/local-invoices/[id].tsx", "app/invoices/[id].tsx", "app/cash/[id].tsx", "app/customers/[id].tsx", "src/ui/Feedback.tsx"]) assert.match(read(f), /<ButtonGroup\b/, f);
  assert.deepEqual(files.filter((f) => /<Button\b[^\n]*style=\{\{ flex: 1 \}\}/.test(read(f))), [], "elle flex verilen düğme: ButtonGroup kullan");
  assert.doesNotMatch(read("app/orders/[id].tsx"), /gridBtn|flexBtn/);
  assert.doesNotMatch(read("app/local-invoices/[id].tsx"), /lcGrid|wrapBtn/);
});
t("boş durum eylemi ortak düğme", () => assert.match(read("src/components/EmptyState.tsx"), /<Button\b/));
t("kanal ekranı sipariş listesi; ayarlar ayrı ekranda", () => {
  const list = read("app/integrations/[id].tsx"), settings = read("app/channel-settings.tsx");
  assert.doesNotMatch(list, /InvoiceSettingsCard|AmazonStockPushCard|channel-import/);
  assert.match(list, /testID="channel-settings-btn"/);
  for (const part of [/InvoiceSettingsCard/, /AmazonStockPushCard/, /"\/channel-import"/, /"\/channel-import\/queue"/]) assert.match(settings, part);
});
t("durum seçimi ortak düğmeyle", () => assert.match(read("app/orders/[id].tsx"), /testID="status-chips"[\s\S]{0,600}<Button\b/));
t("filtre sekmeleri: gri şerit, az yuvarlak; siyah oval yok", () => {
  const chip = read("src/ui/Chip.tsx");
  assert.doesNotMatch(chip, /borderRadius: 9999|selected \? colors\.textPrimary : colors\.surface/);
  assert.match(chip, /InRow\.Provider/);
});
t("ayar simgesi dişli (güneş değil)", () => assert.doesNotMatch(read("src/components/Icons.tsx"), /M12 3v2\.5M12 18\.5V21/));
t("Obi görselleri 3B", () => {
  for (const f of ["app/obi/[id].tsx", "app/(tabs)/menu.tsx"]) assert.doesNotMatch(read(f), /obi-(avatar|gosteren)\.png/, f);
});
t("form seçenekleri oval değil", () => assert.doesNotMatch(read("src/ui/FormField.tsx"), /option: \{[^}]*radius\.pill/));
t("dokunulan öğeler tam oval değil (rozetler oval kalır)", () => {
  const list = { "app/pos.tsx": ["stepper"], "app/customers/[id].tsx": ["matchLink"], "app/products/index.tsx": ["scanWrap", "scanBtn"], "app/(tabs)/dashboard.tsx": ["rangeToggle", "rangeBtn"], "app/(tabs)/orders.tsx": ["reportBtn"], "src/ui/Feedback.tsx": ["methodChip"], "src/components/ClassFilterSheet.tsx": ["barBtn"], "src/components/sms/SmsParts.tsx": ["var"] };
  for (const [f, names] of Object.entries(list)) for (const k of names) assert.doesNotMatch(read(f), new RegExp(`\\b${k}: \\{[^}]*borderRadius: (radius\\.pill|9999|999)\\b`), `${f} ${k}`);
});
t("tek seçenek ve çoklu seçim sekme şeridi değil", () => {
  assert.match(read("src/ui/Chip.tsx"), /multi \|\| React\.Children\.toArray\(children\)\.length < 2/);
  assert.match(read("app/notification-settings.tsx"), /<ChipRow multi>/);
});
t("tehlike düğmesinin simgesi varyant rengini alır; boş kanal ayarı açılmaz", () => {
  assert.match(read("src/ui/Button.tsx"), /cloneElement\(icon[^)]*color: fg/);
  assert.doesNotMatch(read("app/(tabs)/orders.tsx"), /TrashIcon size=\{14\} color=\{colors\.onSolid\}/);
  assert.doesNotMatch(read("app/products/new.tsx"), /uncertain \? colors\.onSolid/);
  assert.match(read("app/integrations/[id].tsx"), /hasChannelSettings\(/);
  assert.match(read("app/channel-settings.tsx"), /Bu kanal için ayar yok/);
});
console.log(`${n} test geçti`);
