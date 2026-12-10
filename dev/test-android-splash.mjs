// T-0127: Android 12+ açılış ekranı simgeyi 288dp tuvalde 192dp çaplı daireye maskeler.
// expo-splash-screen görseli imageWidth×imageWidth kutuya "contain" sığdırıp 288dp tuvalin ortasına koyar.
// Görünür (opak) her piksel dairenin içinde, kenardan pay bırakarak kalmalı.
// Çalıştırma: node dev/test-android-splash.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const root = join(dirname(fileURLToPath(import.meta.url)), "../frontend");
const { PNG } = createRequire(join(root, "package.json"))("pngjs");
const app = JSON.parse(readFileSync(join(root, "app.json"), "utf8")).expo;
const entry = app.plugins.find((p) => Array.isArray(p) && p[0] === "expo-splash-screen");
const base = entry[1];
const android = { ...base, ...(base.android || {}) };
const ios = { ...base, ...(base.ios || {}) };
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const CANVAS = 288, MASK_R = 96, MARGIN = 6; // dp

function maxRadiusDp(imagePath, imageWidth) {
  const png = PNG.sync.read(readFileSync(join(root, imagePath)));
  const scale = imageWidth / Math.max(png.width, png.height); // contain
  const cx = png.width / 2, cy = png.height / 2;
  let max = 0;
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    if (png.data[(y * png.width + x) * 4 + 3] < 16) continue;
    const dx = Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx)), dy = Math.max(Math.abs(y - cy), Math.abs(y + 1 - cy));
    max = Math.max(max, Math.hypot(dx, dy) * scale);
  }
  return max;
}

t("Android: logo 192dp daire maskesinin içinde (pay 6dp)", () => {
  const r = maxRadiusDp(android.image, android.imageWidth ?? 200);
  assert.ok(r <= MASK_R - MARGIN, `en uzak opak piksel ${r.toFixed(1)}dp > ${MASK_R - MARGIN}dp`);
});
t("Android: logo okunur büyüklükte (≥110dp genişlik)", () => {
  assert.ok((android.imageWidth ?? 200) >= 110 && (android.imageWidth ?? 200) <= CANVAS);
});
t("iOS açılış ekranı değişmedi", () => {
  assert.equal(ios.image, "./assets/images/splash-image.png");
  assert.equal(ios.imageWidth, 200);
  assert.equal(ios.backgroundColor, "#000");
});
console.log(`${n} test geçti`);
