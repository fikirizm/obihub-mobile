// T-0120: Paraşüt firma seçimi / değiştirme (web ParasutCompanyPicker.jsx eşdeğeri).
// Saf modül (src/parasut-company.ts) ve ekran (app/parasut-company.tsx) rol ve sunucu yanıtlarıyla denenir.
// Çalıştırma: node dev/test-parasut-company.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
function load(file, deps) {
  const js = ts.transpileModule(readFileSync(join(here, "../frontend", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", js)((name) => { if (!(name in deps)) throw new Error("sahte yok: " + name); return deps[name]; }, module, module.exports);
  return module.exports;
}
const permissions = load("src/auth/permissions.ts", {});
const lib = load("src/parasut-company.ts", {});
const names = (...list) => Object.fromEntries(list.map((n) => [n, n]));
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }

// ── saf modül ──
await t("bağlantı durumu: yok / seçim bekleniyor / bağlı", () => {
  assert.equal(lib.parasutCompanyState(null).kind, "none");
  assert.equal(lib.parasutCompanyState({ parasut: { status: "disconnected" } }).kind, "none");
  const p = lib.parasutCompanyState({ parasut: { status: "company_selection", company_selection_required: true } });
  assert.equal(p.kind, "pending");
  assert.equal(p.subtitle, "Seçim bekleniyor: çalışılacak Paraşüt firmasını seçin");
  const c = lib.parasutCompanyState({ parasut: { connected: true, status: "connected", company_id: "42", company_name: "Deneme AŞ" } });
  assert.equal(c.kind, "connected");
  assert.equal(c.subtitle, "Deneme AŞ · Firma no: 42");
});
await t("firma seçenekleri: bağlı olan işaretli, ad yoksa Firma #id", () => {
  const rows = lib.companyOptions({ companies: [{ id: "1", name: "A" }, { id: "2", name: "" }] }, "1");
  assert.deepEqual(rows, [
    { id: "1", title: "A", hint: "Şu an bağlı · Firma no: 1", current: true },
    { id: "2", title: "Firma #2", hint: "Firma no: 2", current: false },
  ]);
  assert.deepEqual(lib.companyOptions(null, ""), []);
});
await t("gönderim: seçim gerekir; bağlıda aynı firma ve yetkisiz değişim gönderilmez", () => {
  assert.equal(lib.canSubmit({ pending: true, value: "", currentId: "", data: {} }), false);
  assert.equal(lib.canSubmit({ pending: true, value: "2", currentId: "", data: { can_change: true } }), true);
  assert.equal(lib.canSubmit({ pending: false, value: "1", currentId: "1", data: { can_change: true } }), false);
  assert.equal(lib.canSubmit({ pending: false, value: "2", currentId: "1", data: { can_change: false } }), false);
  assert.equal(lib.canSubmit({ pending: false, value: "2", currentId: "1", data: { can_change: true } }), true);
});
await t("seçim hatası: 409 onay kodu onay ister, diğerleri ileti", () => {
  assert.deepEqual(lib.selectError({ code: "PARASUT_COMPANY_SWITCH_CONFIRM", message: "Sunucu iletisi" }), { confirm: true, message: "Sunucu iletisi" });
  assert.deepEqual(lib.selectError({ code: "PARASUT_COMPANY_SWITCH_CONFIRM" }), { confirm: true, message: lib.FALLBACK_CONFIRM });
  assert.deepEqual(lib.selectError({ code: "PARASUT_SYNC_BUSY", message: "Paraşüt eşitlemesi sürüyor." }), { confirm: false, message: "Paraşüt eşitlemesi sürüyor." });
  assert.deepEqual(lib.selectError({}), { confirm: false, message: "Paraşüt firması kaydedilemedi." });
});

// ── ekran ──
async function mount(user, { acc, companies, selectReplies = [] } = {}) {
  const calls = [], states = [], effects = [];
  let i = 0, queue = [], changed = true, tree;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, k) => Object.is(v, b[k]));
  const React = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    Fragment: "Fragment",
    useState(init) {
      const k = i++;
      if (!(k in states)) states[k] = typeof init === "function" ? init() : init;
      return [states[k], (v) => { const next = typeof v === "function" ? v(states[k]) : v; if (!Object.is(next, states[k])) { states[k] = next; changed = true; } }];
    },
    useCallback(fn, deps) { const k = i++; if (!same(states[k]?.deps, deps)) states[k] = { fn, deps }; return states[k].fn; },
    useEffect(fn, deps) { const k = i++; if (!same(effects[k], deps)) { effects[k] = deps; queue.push(fn); } },
  };
  const toasts = [], confirms = [];
  let confirmAnswer = true;
  const feedback = { toast: (m, kind) => toasts.push({ m, kind }), confirm: async (o) => { confirms.push(o); return confirmAnswer; } };
  const request = async (path, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ path, method: init.method, body });
    if (path === "/settings/accounting") return acc;
    if (path === "/parasut/companies") return companies;
    if (path === "/parasut/companies/select") {
      const r = selectReplies.shift();
      if (r instanceof Error || r?.error) throw r.error;
      return r || { success: true, message: "Paraşüt firması seçildi" };
    }
    throw new Error("beklenmeyen uç " + path);
  };
  const Screen = load("app/parasut-company.tsx", {
    react: { __esModule: true, default: React, ...React },
    "react-native": { ...names("ScrollView", "Text", "View"), StyleSheet: { create: (s) => s } },
    "../src/auth/AuthProvider": { useAuth: () => ({ token: "t", user }) },
    "../src/auth/permissions": permissions,
    "../src/api": { request },
    "../src/parasut-company": lib,
    "../src/theme/ThemeProvider": { useTheme: () => ({ colors: {} }) },
    "../src/theme/tokens": { spacing: {}, type: {}, radius: {} },
    "../src/ui/Button": names("Button"),
    "../src/ui/Feedback": { useFeedback: () => feedback },
    "../src/ui/Header": names("StackHeader"),
    "../src/ui/ListRow": names("Card", "ListRow", "SectionTitle"),
  }).default;
  async function settle() {
    for (let k = 0; k < 30; k++) {
      await new Promise((r) => setImmediate(r));
      if (!changed) return;
      changed = false; i = 0; queue = [];
      tree = Screen();
      queue.forEach((fn) => fn());
    }
    throw new Error("ekran durulmadı");
  }
  await settle();
  const all = (node = tree, out = []) => {
    if (Array.isArray(node)) node.forEach((c) => all(c, out));
    else if (node && typeof node === "object") { out.push(node); all(node.props.children, out); }
    return out;
  };
  const text = () => all().flatMap((e) => [e.props.title, e.props.subtitle, ...(e.type === "Text" ? [e.props.children].flat(5) : [])])
    .filter((c) => typeof c === "string").join(" ");
  return { calls, toasts, confirms, settle, byId: (id) => all().find((e) => e.props.testID === id), find: (ty) => all().filter((e) => e.type === ty), text, setConfirm: (v) => { confirmAnswer = v; } };
}
const pendingAcc = { parasut: { status: "company_selection", company_selection_required: true } };
const connectedAcc = { parasut: { connected: true, status: "connected", company_id: "1", company_name: "A" } };
const list = (extra = {}) => ({ selected_company_id: "1", selection_required: false, companies: [{ id: "1", name: "A", is_selected: true }, { id: "2", name: "B" }], has_data: true, can_change: true, ...extra });
const member = (perms) => ({ role: "member", permissions: perms });

await t("yetkisiz: hiçbir uç çağrılmaz, düğme yok", async () => {
  const s = await mount(member(["orders.manage"]), { acc: connectedAcc, companies: list() });
  assert.equal(s.calls.length, 0);
  assert.equal(s.find("Button").length, 0);
  assert.match(s.text(), /yetkiniz yok/);
  assert.equal(permissions.canOpenRoute(member(["orders.manage"]), "parasut-company"), false);
});
await t("Paraşüt bağlı değil: firma listesi istenmez", async () => {
  const s = await mount({ role: "owner" }, { acc: { parasut: null }, companies: list() });
  assert.deepEqual(s.calls.map((c) => c.path), ["/settings/accounting"]);
  assert.match(s.text(), /Paraşüt bağlı değil/);
});
await t("seçim bekleyen: firma seçilir, POST confirm:false gönderilir", async () => {
  const s = await mount({ role: "owner" }, { acc: pendingAcc, companies: list({ selected_company_id: null, selection_required: true, has_data: false }) });
  assert.match(s.text(), /birden çok firma/);
  assert.equal(s.byId("parasut-company-submit").props.disabled, true);
  s.byId("parasut-company-2").props.onPress();
  await s.settle();
  s.byId("parasut-company-submit").props.onPress();
  await s.settle();
  const post = s.calls.find((c) => c.method === "POST");
  assert.deepEqual(post, { path: "/parasut/companies/select", method: "POST", body: { company_id: "2", confirm: false } });
  assert.equal(s.toasts.at(-1).kind, "success");
});
await t("bağlıda değişim: 409 onay penceresi, Evet ile confirm:true", async () => {
  const err = { code: "PARASUT_COMPANY_SWITCH_CONFIRM", message: "Önceki firmadan alınan kayıtlar silinmez; yeni firmanın kayıtları ayrıca alınır." };
  const s = await mount({ role: "owner" }, { acc: connectedAcc, companies: list(), selectReplies: [{ error: err }, { success: true, changed: true, message: "Paraşüt firması değiştirildi" }] });
  assert.equal(s.byId("parasut-company-1").props.trailing !== undefined, true);
  s.byId("parasut-company-2").props.onPress();
  await s.settle();
  s.byId("parasut-company-submit").props.onPress();
  await s.settle();
  assert.equal(s.confirms.length, 1);
  assert.equal(s.confirms[0].message.startsWith(err.message), true);
  const posts = s.calls.filter((c) => c.method === "POST").map((c) => c.body);
  assert.deepEqual(posts, [{ company_id: "2", confirm: false }, { company_id: "2", confirm: true }]);
  assert.equal(s.toasts.at(-1).m, "Paraşüt firması değiştirildi");
});
await t("onaydan vazgeçilirse ikinci istek gitmez", async () => {
  const s = await mount({ role: "owner" }, { acc: connectedAcc, companies: list(), selectReplies: [{ error: { code: "PARASUT_COMPANY_SWITCH_CONFIRM" } }] });
  s.setConfirm(false);
  s.byId("parasut-company-2").props.onPress();
  await s.settle();
  s.byId("parasut-company-submit").props.onPress();
  await s.settle();
  assert.equal(s.calls.filter((c) => c.method === "POST").length, 1);
});
await t("veri varken yetkisiz (can_change=false): uyarı, gönderim kapalı", async () => {
  const s = await mount(member(["settings.manage"]), { acc: connectedAcc, companies: list({ can_change: false }) });
  assert.match(s.text(), /yalnız firma sahibi ya da yönetici/);
  s.byId("parasut-company-2").props.onPress();
  await s.settle();
  assert.equal(s.byId("parasut-company-submit").props.disabled, true);
});
await t("salt okunur (settings.view): liste görünür, seçim ve düğme yok", async () => {
  const s = await mount(member(["settings.view"]), { acc: connectedAcc, companies: list() });
  assert.equal(s.byId("parasut-company-submit"), undefined);
  assert.equal(s.byId("parasut-company-2").props.onPress, undefined);
  assert.ok(s.calls.every((c) => c.method === "GET"));
});
console.log(`\n${n} test geçti`);
