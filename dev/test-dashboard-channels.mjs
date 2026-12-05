// Birim testi: src/dashboard-channels.ts (T-0043 madde 1). Sunucu: /dashboard/stats today_channels (T-0040):
// {channel, provider ("pos"|"invoice"|sağlayıcı), integration_id, orders, revenue}. Web: Genel Bakış kanal kırılımı (T-0051).
// Çalıştırma: node dev/test-dashboard-channels.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/dashboard-channels.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const { channelParts } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("kasa, pazaryeri (mağazalar toplanır), fatura sırasıyla", () => {
  assert.deepEqual(
    channelParts([
      { provider: "invoice", revenue: 250 },
      { provider: "trendyol", revenue: 300.1 },
      { provider: "pos", revenue: 800 },
      { provider: "trendyol", revenue: 150.2 },
    ]),
    [{ label: "Kasa", revenue: 800 }, { label: "Pazaryeri", revenue: 450.3 }, { label: "Fatura", revenue: 250 }]
  );
});
t("web mağazası ayrı adlanır", () => {
  assert.deepEqual(channelParts([{ provider: "web", revenue: 90 }]), [{ label: "Web mağazası", revenue: 90 }]);
});
t("alan yoksa (eski sunucu / önbellek) ya da boşsa kırılım yok", () => {
  assert.deepEqual(channelParts(undefined), []);
  assert.deepEqual(channelParts([]), []);
});
console.log(`\n${n} test geçti`);
