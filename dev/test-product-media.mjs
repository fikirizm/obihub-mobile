// Birim testi: src/product-media.ts (T-0227, web T-0160/T-0176 kuralları). Çalıştırma: node dev/test-product-media.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/product-media.ts"), "utf8");
const m = await import("data:text/javascript;base64," + Buffer.from(ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

const vids = [{ id: "v1", src: "https://x/v.mp4", poster: "https://x/p.webp", position: 1 }];
const items = m.mediaItems(["a", "b"], "a", vids);
const keys = (l) => l.map((x) => x.src);

t("birleşik liste: video position sırasında, ana görsel başta", () => {
  assert.deepEqual(keys(items), ["a", "https://x/v.mp4", "b"]);
  assert.equal(items[0].main, true);
  assert.equal(items[1].videoId, "v1");
  assert.deepEqual(keys(m.mediaItems(["a", "b"], "b", [])), ["b", "a"]);
});
t("sola/sağa taşıma: yalnız video oynarsa PATCH yok", () => {
  const p = m.reorderPlan(items, m.moveItem(items, 1, 0));
  assert.equal(p.patch, null);
  assert.deepEqual(p.order, ["https://x/v.mp4", "a", "b"]);
});
t("ana görsel yap: görsel PATCH'i + birleşik sıra, video yerinde", () => {
  const after = m.makeMain(items, 2);
  assert.deepEqual(keys(after), ["b", "https://x/v.mp4", "a"]);
  assert.deepEqual(m.reorderPlan(items, after).patch, { images: ["b", "a"], image_url: "b" });
});
t("videosuz üründe sıra çağrısı yok", () => {
  const l = m.mediaItems(["a", "b"], "a", []);
  assert.equal(m.reorderPlan(l, m.moveItem(l, 1, 0)).order, null);
});
t("PATCH sonrası sunucunun değiştirdiği adresler sıraya yansır", () => {
  assert.deepEqual(m.orderFor(m.makeMain(items, 2), ["r2-b", "a"]), ["r2-b", "https://x/v.mp4", "a"]);
});
t("video seçimi: tür, boyut, süre, adet", () => {
  const ok = { mimeType: "video/mp4", fileSize: 1000, duration: 10000 };
  assert.equal(m.videoProblem(ok, 0), "");
  assert.equal(m.videoProblem({ ...ok, mimeType: "video/quicktime" }, 0), "Bu video türü desteklenmiyor: MP4 (H.264) ya da WebM yükleyin.");
  assert.equal(m.videoProblem({ ...ok, fileSize: 16 * 1024 * 1024 }, 0), "Video 15 MB sınırını aşıyor.");
  assert.equal(m.videoProblem({ ...ok, duration: 25000 }, 0), "Video en çok 20 saniye olabilir; kısaltıp yeniden yükleyin.");
  assert.equal(m.videoProblem(ok, 3), "Bir ürüne en çok 3 video eklenebilir.");
});
t("video türü: mime yoksa uzantıdan", () => {
  assert.equal(m.videoMime({ uri: "file:///a.mp4" }), "video/mp4");
  assert.equal(m.videoMime({ uri: "file:///a.mov" }), "video/quicktime");
  assert.equal(m.videoMime({ fileName: "a.webm", uri: "x" }), "video/webm");
});
console.log(`${n} test geçti`);
