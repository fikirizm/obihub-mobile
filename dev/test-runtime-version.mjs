// T-0235: OTA güvenliği — runtimeVersion yerel modül değişiminde kendiliğinden ayrışmalı (iOS = Android).
// Sabit metin ya da sürüm numarasına bağlı runtime, yerel modülü olmayan eski ikiliye JS gönderip çökertebilir.
// Çalıştırma: node dev/test-runtime-version.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const root = join(dirname(fileURLToPath(import.meta.url)), "../frontend");
const app = JSON.parse(readFileSync(join(root, "app.json"), "utf8")).expo;
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const resolve = (platform) => JSON.parse(execFileSync(
  "npx", ["--no-install", "expo-updates", "runtimeversion:resolve", "--platform", platform],
  { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

t("tek politika: fingerprint, platforma özel geçersiz kılma yok", () => {
  assert.deepEqual(app.runtimeVersion, { policy: "fingerprint" });
  assert.equal(app.ios.runtimeVersion, undefined);
  assert.equal(app.android.runtimeVersion, undefined);
});
for (const platform of ["ios", "android"]) {
  t(`${platform}: runtime parmak izinden gelir ve yerel modülleri kapsar`, () => {
    const r = resolve(platform);
    assert.match(r.runtimeVersion, /^[0-9a-f]{40}$/);
    assert.ok(JSON.stringify(r.fingerprintSources).includes("node_modules/expo-video"), "expo-video parmak izinde yok");
  });
}
console.log(`${n} test geçti`);
