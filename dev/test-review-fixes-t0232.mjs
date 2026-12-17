// T-0232: 1.1.34 bağımsız inceleme düzeltmeleri. Çalıştırma: node dev/test-review-fixes-t0232.mjs
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../frontend");
const require = createRequire(join(root, "package.json"));
const ts = require("typescript");
const read = (rel) => readFileSync(join(root, rel), "utf8");

// TS modülünü (göreli içe aktarmalarıyla) CommonJS olarak çalıştırır; dış paketler `stubs` ile verilir.
function load(file, stubs = {}, cache = new Map()) {
  const path = resolve(root, file);
  if (cache.has(path)) return cache.get(path).exports;
  const mod = { exports: {} };
  cache.set(path, mod);
  const js = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const req = (name) => {
    if (name in stubs) return stubs[name];
    if (!name.startsWith(".")) return {};
    const base = resolve(dirname(path), name);
    return load([`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find(existsSync), stubs, cache);
  };
  new Function("require", "module", "exports", js)(req, mod, mod.exports);
  return mod.exports;
}

let n = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); n++; console.log("ok -", name); } catch (e) { fail++; console.log("NOT OK -", name, "\n   ", String(e.message).split("\n")[0]); }
}

await t("1: belge içindeki hiçbir gezinme dış tarayıcıyı açmaz (gerçek react-native-webview süzgeci)", async () => {
  const opened = [];
  const Linking = { canOpenURL: async () => true, openURL: async (u) => opened.push(u) };
  const shared = load("node_modules/react-native-webview/src/WebViewShared.tsx", {
    "react-native": { Linking, Platform: { OS: "ios" }, StyleSheet: { create: (x) => x } },
    "escape-string-regexp": require("escape-string-regexp"),
  });
  const c = read("src/components/HtmlDocumentModal.tsx");
  const whitelist = JSON.parse(c.match(/originWhitelist=\{(\[[^\]]*\])\}/)[1]);
  const doc = load("src/html-document.ts");
  const loaded = [];
  const handler = shared.createOnShouldStartLoadWithRequest((ok, url) => loaded.push([ok, url]), whitelist, (r) => doc.allowDocumentRequest(r.url));
  const urls = ["https://izle.example/a", "http://x.example", "tel:05320000000", "mailto:a@b.co", "data:text/html,x", "file:///etc/hosts"];
  for (const url of [...urls, "about:blank"]) handler({ nativeEvent: { url, lockIdentifier: 1 } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(opened, []);
  assert.deepEqual(loaded.filter(([ok]) => ok).map(([, u]) => u), ["about:blank"]);
  assert.match(c, /allowDocumentRequest\(r\.url\)/);
  assert.match(c, /setSupportMultipleWindows=\{false\}/);
  assert.match(c, /allowsLinkPreview=\{false\}/);
});

await t("1: uzak kaynak CSP ile kapalı; DOCTYPE başta kalır; iki platform da güvenli HTML'i gösterir", async () => {
  const doc = load("src/html-document.ts");
  const out = doc.safeDocumentHtml("<!doctype html><html><head><style>a{}</style></head><body><img src=https://x/p.gif></body></html>");
  assert.match(out, /^<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'">/);
  assert.match(doc.safeDocumentHtml('<?xml version="1.0"?>\n<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0//EN">\n<html></html>'), /XHTML 1\.0\/\/EN"><meta http-equiv/);
  assert.match(doc.safeDocumentHtml("<p>a</p>"), /^<meta http-equiv="Content-Security-Policy"[^>]*><p>a<\/p>$/);
  const c = read("src/components/HtmlDocumentModal.tsx");
  assert.match(c, /srcDoc: safeDocumentHtml\(html\)/);
  assert.match(c, /html: safeDocumentHtml\(html\)/);
});

// Sahte sunucu: product-stock tüm ürünleri (arşivli dahil) sayfalar; arşiv ucu verilen kimlikleri döner.
function catalogApi({ products, archived, archiveStatus = 200 }) {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    let status = 200, body;
    if (u.pathname.endsWith("/products")) {
      status = archiveStatus;
      body = status === 200 ? archived.map((id) => ({ id })) : { detail: "Liste süzgeci geçersiz." };
    } else {
      const page = Number(u.searchParams.get("page")), per = Number(u.searchParams.get("per_page"));
      body = { products: products.slice((page - 1) * per, page * per), total: products.length, integrations: [] };
    }
    const text = JSON.stringify(body);
    return { ok: status === 200, status, text: async () => text, json: async () => body, headers: { get: () => "application/json" } };
  };
  return load("src/api.ts", { "react-native": { Platform: { OS: "ios" } }, "expo-constants": { default: {} } });
}
const rows = (count) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Ürün ${i}` }));

await t("2: aramada arşiv ucu daha çok eşleşse de total küçülmez, sayfalama sürer", async () => {
  const api = catalogApi({ products: rows(5), archived: ["z1", "z2", "z3", "z4"] });
  const r = await api.getCatalog("t", { search: "ürün", perPage: 2 });
  assert.equal(r.total, 5);
  assert.equal(r.hasMore, true);
  assert.equal((await api.getCatalog("t", { search: "ürün", perPage: 2, page: 3 })).hasMore, false);
});
await t("2: aramada gerçekten gizlenen satır kadar düşer (sayfalar boyunca, iki kez sayılmaz)", async () => {
  const api = catalogApi({ products: rows(5), archived: ["p0", "p3", "z1"] });
  assert.equal((await api.getCatalog("t", { search: "ürün", perPage: 2 })).total, 4);
  assert.equal((await api.getCatalog("t", { search: "ürün", perPage: 2, page: 2 })).total, 3);
  assert.equal((await api.getCatalog("t", { search: "ürün", perPage: 2, page: 2 })).total, 3);
});
await t("2: aramasız listede total arşiv kadar düşer (eski davranış)", async () => {
  const api = catalogApi({ products: rows(5), archived: ["p4"] });
  const r = await api.getCatalog("u", { perPage: 2 });
  assert.equal(r.total, 4);
  assert.equal(r.hasMore, true);
});
await t("2: arşiv okunamazsa liste eksilmez ve hata sessiz yutulmaz", async () => {
  const api = catalogApi({ products: rows(3), archived: [], archiveStatus: 422 });
  const warn = console.warn, seen = [];
  console.warn = (...a) => seen.push(a.join(" "));
  try {
    const r = await api.getCatalog("v", { perPage: 2 });
    assert.equal(r.total, 3);
    assert.equal(r.products.length, 2);
    assert.equal(r.hasMore, true);
    assert.equal(r.archiveFilterFailed, true);
    assert.equal(seen.length, 1);
  } finally { console.warn = warn; }
});
await t("2: ürün listesi sonraki sayfayı sunucu sayfalamasına göre ister", async () => {
  const c = read("app/products/index.tsx");
  assert.doesNotMatch(c, /products\.length < total/);
  assert.match(c, /setHasMore\(res\.hasMore\)/);
  assert.match(c, /setHasMore\(false\)/);
});

await t("3: items alanı olmayan iade satırı ekranı çökertmez", async () => {
  const c = read("src/components/orders/OrderReturns.tsx");
  assert.doesNotMatch(c, /row\.items\.map/);
  assert.match(c, /\(row\.items \|\| \[\]\)\.map/);
});

await t("4: 409 ya da item'sız yanıtta kart sunucudan yeniden yüklenir", async () => {
  const m = load("src/web-return.ts");
  assert.equal(m.freshItem({ item: { id: "r1", items: [] } }, "r1")?.id, "r1");
  for (const out of [{}, null, undefined, { item: null }, { item: { id: "r1" } }, { item: { id: "r2", items: [] } }]) assert.equal(m.freshItem(out, "r1"), null);
  const c = read("src/components/orders/OrderReturns.tsx");
  assert.match(c, /const item = freshItem\(out, row\.id\);\s*if \(item\) onUpdated\(item\);\s*else onReload\(\);/);
  assert.match(c, /e\?\.status === 409[\s\S]{0,200}onReload\(\)/);
  assert.match(c, /e\?\.code === "RETURN_LOCKED"[\s\S]{0,80}setMode\(""\)/);
  assert.match(c, /onReload=\{\(\) => \{\s*load\(\);\s*onDone\(\);/);
});

await t("5: 409 sonrası yorum ürününe göre aranır; bulunamazsa pencere kapanır ve ileti çıkar", async () => {
  const m = load("src/web-reviews.ts");
  assert.equal(m.listPath("all", 1, "u/1"), "/settings/website/reviews?status=all&page=1&product_id=u%2F1");
  assert.equal(m.listPath("pending", 2), "/settings/website/reviews?status=pending&page=2");
  const calls = [];
  const get = async (p) => { calls.push(p); const page = Number(new URLSearchParams(p.split("?")[1]).get("page")); return { pages: 3, items: [{ id: `y${page}` }] }; };
  assert.equal((await m.findReview(get, { id: "y3", product_id: "u1" }))?.id, "y3");
  assert.equal(calls.length, 3);
  assert.match(calls[0], /product_id=u1$/);
  assert.equal(await m.findReview(get, { id: "yok" }), null);
  assert.equal(await m.findReview(async () => { throw new Error("ağ"); }, { id: "y1" }), null);
  assert.match(m.CONFLICT_CLOSED, /yeniden/);
  const c = read("app/web-reviews/index.tsx");
  assert.match(c, /findReview\(/);
  assert.match(c, /setOpen\(null\);\s*toast\(CONFLICT_CLOSED, "error"\)/);
});

await t("6: company_missing düz dize gelirse 'undefined' yazılmaz", async () => {
  const w = load("src/web-store.ts");
  const text = w.companyMissingText({ is_published: false, company_missing: ["Unvan", { label: "Telefon" }, { key: "x" }, null] });
  assert.equal(text, "Yayına almak için zorunlu şirket bilgileri eksik: Unvan, Telefon, x. Web panelinde doldurup taslağı kaydedin.");
  assert.equal(w.companyMissingText({ is_published: false, company_missing: [{}] }), "Yayına almak için zorunlu şirket bilgileri eksik. Web panelinde doldurup taslağı kaydedin.");
});

console.log(`\n${n} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
