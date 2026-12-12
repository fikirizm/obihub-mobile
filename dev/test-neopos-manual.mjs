// T-0123: NeoPOS anahtarsız mod (mode=manual). Birim + bileşen testi; test kütüphanesi yok, kod TypeScript'ten derlenip sahtelerle çalıştırılır.
// Çalıştırma: node dev/test-neopos-manual.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (p) => readFileSync(join(here, "../frontend", p), "utf8");
function load(file, deps) {
  const js = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", js)((name) => { if (!(name in deps)) throw new Error("sahte yok: " + name); return deps[name]; }, module, module.exports);
  return module.exports;
}
const m = load("src/pos-neopos.ts", {});
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

await t("mod: sunucunun mode alanı; eski sunucuda ready → bridge; yalnız Android", () => {
  assert.equal(m.neoposMode("android", { ready: false, mode: "manual" }), "manual");
  assert.equal(m.neoposMode("android", { ready: true, mode: "bridge" }), "bridge");
  assert.equal(m.neoposMode("android", { ready: false, mode: "off" }), "off");
  assert.equal(m.neoposMode("android", { ready: true }), "bridge");
  assert.equal(m.neoposMode("android", { ready: false }), "off");
  assert.equal(m.neoposMode("android", { ready: false, mode: "bilinmeyen" }), "off");
  assert.equal(m.neoposMode("ios", { ready: false, mode: "manual" }), "off");
  assert.equal(m.neoposMode("android", null), "off");
  // Mevcut akış yalnız bridge'de görünür (manual'da anahtar yok, ödeme başlatılamaz).
  assert.equal(m.neoposVisible("android", { ready: false, mode: "manual" }), false);
});

await t("manuel satış gövdesi: kart + neopos_manual, hesabı sunucu seçer", () => {
  const body = { payment_type: "kart", total: 125.5, card_account_id: "x", payment_provider: "manual", items: [] };
  const out = m.manualSaleBody(body);
  assert.equal(out.payment_type, "kart");
  assert.equal(out.payment_provider, "neopos_manual");
  assert.equal("card_account_id" in out, false);
  assert.equal(body.card_account_id, "x", "girdi değişmez");
  assert.equal(m.NEOPOS_MANUAL_PROVIDER, "neopos_manual");
});

await t("uygulama açma: önce Play Store launch (kuruluysa uygulama), olmazsa Play sayfası", async () => {
  assert.equal(m.PAYTR_STORE_PACKAGE, "com.magaza.paytr");
  const seen = [];
  await m.openNeoposApp(async (u) => { seen.push(u); });
  assert.deepEqual(seen, ["market://launch?id=com.magaza.paytr"]);
  const seen2 = [];
  await m.openNeoposApp(async (u) => { seen2.push(u); if (u.startsWith("market:")) throw new Error("yok"); });
  assert.deepEqual(seen2, ["market://launch?id=com.magaza.paytr", "https://play.google.com/store/apps/details?id=com.magaza.paytr"]);
  await assert.rejects(m.openNeoposApp(async () => { throw new Error("yok"); }), /PayTR Mağaza/);
});

await t("ayar okuma: mode=manual sahte yanıtı korunur, eski yanıtta türetilir", async () => {
  let reply;
  const api = load("src/api-neopos.ts", { "./api": { request: async () => reply }, "./api-pos": { posSaleFrom: (x) => x, posPayload: () => ({}) }, "./api-pos-checkout": { payCheckoutDraft: async () => reply }, "./pos-neopos": m });
  reply = { ready: false, configured: false, mode: "manual", collection_account_id: "a9", collection_account: { name: "PayTR" }, missing: ["keys"] };
  assert.equal((await api.getNeoposSettings("t")).mode, "manual");
  reply = { ready: true, configured: true };
  assert.equal((await api.getNeoposSettings("t")).mode, "bridge");
  reply = { ready: false, configured: true };
  assert.equal((await api.getNeoposSettings("t")).mode, "off");
});

await t("durum metni: anahtarsız mod hazır sayılır", () => {
  assert.match(m.neoposStatusText({ ready: false, configured: false, missing: ["keys"], mode: "manual" }), /tutar NeoPOS'ta girilir/);
  assert.match(m.neoposStatusText({ ready: true, configured: true, missing: [], mode: "bridge" }), /hazır/);
});

await t("bileşen: manuel panel tutarı büyük gösterir; aç / Ödeme alındı / Vazgeç", () => {
  const names = (...l) => Object.fromEntries(l.map((x) => [x, x]));
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) };
  const theme = { colors: new Proxy({}, { get: () => "#000" }) };
  const P = load("src/components/NeoposManualPanel.tsx", {
    react: { __esModule: true, default: React, ...React },
    "react-native": { ...names("View", "Text"), StyleSheet: { create: (s) => s } },
    "../ui/Button": { Button: "Button", ButtonGroup: "ButtonGroup" },
    "../theme/ThemeProvider": { useTheme: () => theme },
    "../theme/tokens": new Proxy({}, { get: () => ({}) }),
    "../utils": { formatTry: (v) => `₺${v}` },
    "../pos-neopos": m,
  });
  const calls = [];
  const tree = P.NeoposManualPanel({ total: 125.5, busy: false, onOpen: () => calls.push("open"), onReceived: () => calls.push("ok"), onCancel: () => calls.push("no") });
  const all = [];
  const walk = (x) => { if (!x || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(walk); all.push(x); walk(x.props?.children); };
  walk(tree);
  const text = JSON.stringify(tree);
  assert.match(text, /₺125.5/);
  assert.match(text, /NeoPOS'ta bu tutarı girin/);
  const btn = (id) => all.find((x) => x.props?.testID === id);
  assert.equal(btn("pos-neopos-manual-amount").type, "Text");
  btn("pos-neopos-manual-open").props.onPress();
  btn("pos-neopos-manual-received").props.onPress();
  btn("pos-neopos-manual-cancel").props.onPress();
  assert.deepEqual(calls, ["open", "ok", "no"]);
  assert.equal(btn("pos-neopos-manual-received").props.label, "Ödeme alındı");
  assert.equal(btn("pos-neopos-manual-cancel").props.label, "Vazgeç");
  const busy = P.NeoposManualPanel({ total: 1, busy: true, onOpen() {}, onReceived() {}, onCancel() {} });
  const b2 = []; const w2 = (x) => { if (!x || typeof x !== "object") return; if (Array.isArray(x)) return x.forEach(w2); b2.push(x); w2(x.props?.children); }; w2(busy);
  assert.equal(b2.find((x) => x.props?.testID === "pos-neopos-manual-received").props.busy, true);
  assert.equal(b2.find((x) => x.props?.testID === "pos-neopos-manual-cancel").props.disabled, true);
});

// T-0130: manuel mod da önce müşteri formu → taslak; "Ödeme alındı" taslaktan tek satış yazar (kart hesabını sunucu seçer).
await t("satış ekranı: manual modda düğme, taslağa bağlı onay paneli; satış taslaktan", () => {
  const pos = read("app/pos.tsx");
  assert.match(pos, /neoposAvailable\(neopos\.mode\)/, "T-0147: manuel modda da NeoPOS sekmesi");
  assert.match(pos, /neopos\.mode === "manual"/);
  assert.match(pos, /<NeoposManualPanel/);
  assert.match(pos, /completeCheckoutDraftManual\(token, manualDraft\.id\)/);
  assert.match(pos, /total=\{manualDraft\.total\}/);
  assert.match(read("src/useNeopos.ts"), /neoposMode\(Platform\.OS, s\)/);
});
await t("NeoPOS kesin retleri (409 NEOPOS_MANUAL_UNAVAILABLE, 422) sepeti kilitlemez", () => {
  const pm = load("src/pos-money.ts", {});
  assert.equal(pm.posErrorAction({ status: 409, code: "NEOPOS_MANUAL_UNAVAILABLE", message: "NeoPOS ile tahsilat kapalı." }), "new-key");
  assert.equal(pm.posErrorAction({ status: 422, code: "NEOPOS_MANUAL_ACCOUNT_MISMATCH" }), "new-key");
  assert.equal(pm.posErrorAction({ status: 409 }), "retry-same");
});
console.log(`${n} test geçti`);
