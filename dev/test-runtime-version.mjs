// T-0246: OTA güvenliği — runtimeVersion = uygulama sürümü (iOS = Android). Fingerprint EAS ile uyuşmadığı için geçici.
// Kural: yerel modül değişen her sürümde `version` artar; aksi hâlde OTA eski ikiliye gidip çökertebilir.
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

t("tek politika: appVersion, platforma özel geçersiz kılma yok", () => {
  assert.deepEqual(app.runtimeVersion, { policy: "appVersion" });
  assert.equal(app.ios.runtimeVersion, undefined);
  assert.equal(app.android.runtimeVersion, undefined);
});
for (const platform of ["ios", "android"]) {
  t(`${platform}: runtime uygulama sürümüdür`, () => {
    assert.equal(resolve(platform).runtimeVersion, app.version);
  });
}
console.log(`${n} test geçti`);
