// Birim testi: src/web-reviews.ts (T-0228 ürün yorumları). Sunucu: routers/website_reviews.py; web: components/website/reviewsModel.js.
// Çalıştırma: node dev/test-web-reviews.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const load = async (rel) => {
  const src = readFileSync(join(here, "../frontend/src", rel), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
};
const m = await load("web-reviews.ts");
const d = await load("dashboard-attention.ts");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("uçlar", () => {
  assert.equal(m.listPath("pending", 1), "/settings/website/reviews?status=pending&page=1");
  assert.equal(m.listPath("all", 2), "/settings/website/reviews?status=all&page=2");
  assert.equal(m.statusPath("a/b"), "/settings/website/reviews/a%2Fb/status");
  assert.equal(m.replyPath("x"), "/settings/website/reviews/x/reply");
});
t("sekmeler ve sayılar", () => {
  assert.deepEqual(m.TABS.map((x) => x.label), ["Onay bekleyen", "Yayında", "Gizli", "Tümü"]);
  const c = { pending: 2, published: 5, hidden: 1 };
  assert.equal(m.tabCount(c, "pending"), 2);
  assert.equal(m.tabCount(c, "all"), 8);
  assert.equal(m.pendingCount({ counts: c }), 2);
  assert.equal(m.pendingCount(null), 0);
});
t("duruma göre işlemler: bekleyen onayla/gizle(ret)", () => {
  assert.deepEqual(m.statusActions("pending").map((a) => [a.to, a.label]), [["published", "Onayla"], ["hidden", "Reddet (gizle)"]]);
  assert.deepEqual(m.statusActions("published").map((a) => a.to), ["hidden", "pending"]);
  assert.deepEqual(m.statusActions("hidden").map((a) => a.to), ["published", "pending"]);
});
t("yazma gövdeleri revizyon taşır", () => {
  assert.deepEqual(m.statusBody("published", { revision: 3 }), { status: "published", expected_revision: 3 });
  assert.deepEqual(m.replyBody("  Teşekkürler ", { revision: 0 }), { text: "Teşekkürler", expected_revision: 0 });
});
t("revizyon çakışması ve hatalar Türkçe", () => {
  assert.equal(m.isConflict({ status: 409 }), true);
  assert.equal(m.errorText({ status: 409 }, "x"), "Yorum siz işlem yapmadan önce değişti. Güncel hali yüklendi; kontrol edip yeniden deneyin.");
  assert.equal(m.errorText({ status: 403 }, "x"), "Yorumları yönetme yetkiniz yok.");
  assert.equal(m.errorText({ status: 404 }, "x"), "Yorum bulunamadı. Liste güncellenmiş olabilir.");
  assert.equal(m.errorText({ status: 503, message: "Şu an yapılamıyor." }, "x"), "Şu an yapılamıyor.");
  assert.equal(m.errorText({}, "Yedek"), "Yedek");
});
t("yıldız ve tarih", () => {
  assert.equal(m.stars(4), "★★★★☆");
  assert.equal(m.stars(9), "★★★★★");
  assert.equal(m.dateText("bozuk"), "—");
  assert.match(m.dateText("2026-12-01T10:00:00+00:00"), /01\.12\.2026/);
});
t("panel Dikkat: bekleyen yorum satırı", () => {
  const items = d.attentionItems({ pendingReviews: 3, pendingOrders: { value: 1 } });
  assert.deepEqual(items.map((i) => i.key), ["orders-pending", "reviews-pending"]);
  assert.equal(items[1].count, 3);
  assert.equal(items[1].group, "reviews");
  assert.equal(d.attentionItems({ pendingReviews: 0 }).length, 0);
});
console.log(`\n${n} test geçti`);
