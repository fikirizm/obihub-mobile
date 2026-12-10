// Bileşen testi (T-0055): app/company-profile.tsx rol bazında: yetkisiz hiç okumaz/göstermez, salt okunur kilitli, yetkili düzenler.
// Test kütüphanesi yok: ekranın gerçek kodu küçük bir hook çalıştırıcısıyla işlenir, arayüz bileşenleri ad olarak kalır.
// Çalıştırma: node dev/test-company-profile-screen.mjs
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
const profileLib = load("src/company-profile.ts", {});
const names = (...list) => Object.fromEntries(list.map((n) => [n, n]));

async function mount(user, { picked } = {}) {
  const calls = [], states = [], effects = [];
  let i = 0, queue = [], changed = true, tree;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, k) => Object.is(v, b[k]));
  const React = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(init) {
      const k = i++;
      if (!(k in states)) states[k] = typeof init === "function" ? init() : init;
      return [states[k], (v) => { const next = typeof v === "function" ? v(states[k]) : v; if (!Object.is(next, states[k])) { states[k] = next; changed = true; } }];
    },
    useCallback(fn, deps) { const k = i++; if (!same(states[k]?.deps, deps)) states[k] = { fn, deps }; return states[k].fn; },
    useEffect(fn, deps) { const k = i++; if (!same(effects[k], deps)) { effects[k] = deps; queue.push(fn); } },
  };
  const server = { profile: { title: "Deneme", legal_form: "limited", tax_number: "1234567890" }, sources: { title: "account", tax_number: "obihub" }, parasut: { connected: false }, logo: { has_logo: true, data_url: "data:image/png;base64,iVBORw0KGgo=" } };
  const auth = { token: "t", user };
  const toasts = [];
  const feedback = { toasts, toast: (m) => toasts.push(m), confirm: async () => true };
  const Screen = load("app/company-profile.tsx", {
    react: { __esModule: true, default: React, ...React },
    "react-native": { ...names("Image", "KeyboardAvoidingView", "ScrollView", "Text", "View"), Platform: { OS: "ios" }, StyleSheet: { create: (s) => s } },
    "expo-image-picker": {
      requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
      launchImageLibraryAsync: async () => (picked ? { canceled: false, assets: [picked] } : { canceled: true }),
    },
    "../src/auth/AuthProvider": { useAuth: () => auth },
    "../src/auth/permissions": permissions,
    "../src/api": { request: async (path, init) => { calls.push({ path, method: init.method, body: init.body ? JSON.parse(init.body) : undefined }); return server; } },
    "../src/company-profile": profileLib,
    "../src/components/OptionPicker": names("OptionPicker"),
    "../src/theme/ThemeProvider": { useTheme: () => ({ colors: {} }) },
    "../src/theme/tokens": { spacing: {}, type: {}, radius: {} },
    "../src/ui/Button": names("Button"),
    "../src/ui/Feedback": { useFeedback: () => feedback },
    "../src/ui/FormField": names("FormField"),
    "../src/ui/Header": names("StackHeader"),
    "../src/ui/ListRow": names("SectionTitle"),
  }).default;
  async function settle() {
    for (let n = 0; n < 20; n++) {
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
  return {
    calls, feedback, settle,
    find: (type) => all().filter((e) => e.type === type),
    byId: (id) => all().find((e) => e.props.testID === id),
    text: () => all().flatMap((e) => (e.type === "Text" ? e.props.children.flat(3).filter((c) => typeof c === "string") : [])).join(" "),
  };
}

let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }
const member = (perms) => ({ role: "member", permissions: perms });

await t("yetkisiz: veri okunmaz, alan ve düğme yok", async () => {
  const s = await mount(member(["orders.manage"]));
  assert.equal(s.calls.length, 0);
  assert.equal(s.find("FormField").length, 0);
  assert.equal(s.find("Button").length, 0);
  assert.match(s.text(), /yetkiniz yok/);
  assert.equal(permissions.canOpenRoute(member(["orders.manage"]), "company-profile"), false);
});
await t("salt okunur: tüm alanlar kilitli; kaydet, logo ve kaynağa dön yok", async () => {
  for (const user of [member(["settings.view"]), { role: "manager" }]) {
    const s = await mount(user);
    assert.ok(s.find("FormField").length > 10);
    assert.ok(s.find("FormField").every((f) => f.props.editable === false));
    assert.equal(s.find("OptionPicker")[0].props.disabled, true);
    assert.equal(s.find("Button").length, 0);
    assert.ok(s.calls.every((c) => c.method === "GET"));
  }
});
await t("sahip ve ayar yöneticisi düzenler; yalnız değişen alan gönderilir", async () => {
  for (const user of [{ role: "owner" }, member(["settings.manage"])]) {
    const s = await mount(user);
    assert.ok(s.find("FormField").every((f) => f.props.editable === true));
    s.byId("company-city").props.onChangeText("İzmir");
    await s.settle();
    s.byId("company-save").props.onPress();
    await s.settle();
    assert.deepEqual(s.calls.at(-1), { path: "/company-profile", method: "PUT", body: { city: "İzmir" } });
  }
});
await t("kaynağa dön yalnız ObiHub değeri olan alanda ve alanı null gönderir", async () => {
  const s = await mount({ role: "owner" });
  assert.equal(s.byId("company-reset-title"), undefined);
  s.byId("company-reset-tax_number").props.onPress();
  await s.settle();
  assert.deepEqual(s.calls.at(-1).body, { tax_number: null });
});
await t("logo: PNG/JPEG yüklenir, büyük görsel gönderilmez, silme onaylı", async () => {
  const ok = await mount({ role: "owner" }, { picked: { base64: "/9j/AAAA", width: 400, height: 200 } });
  ok.byId("company-logo-pick").props.onPress();
  await ok.settle();
  assert.deepEqual(ok.calls.at(-1), { path: "/company-profile/logo", method: "PUT", body: { data_url: "data:image/jpeg;base64,/9j/AAAA" } });
  ok.byId("company-logo-delete").props.onPress();
  await ok.settle();
  assert.equal(ok.calls.at(-1).method, "DELETE");
  for (const picked of [{ base64: "/9j/" + "A".repeat(400000), width: 400, height: 200 }, { base64: "/9j/AAAA", width: 3000, height: 200 }, { base64: "AAAAGGZ0eXA", width: 10, height: 10 }]) {
    const bad = await mount({ role: "owner" }, { picked });
    bad.byId("company-logo-pick").props.onPress();
    await bad.settle();
    assert.equal(bad.calls.length, 1);
    assert.equal(bad.feedback.toasts.length, 1);
  }
});
await t("T-0054 vergi kimliği: kural ihlali anlık gösterilir ve gönderilmez; düzeltilince gönderilir", async () => {
  const s = await mount({ role: "owner" });   // sunucu: limited, VKN geçerli, vergi dairesi boş (eski kayıt)
  assert.equal(s.byId("company-tax_office").props.error, undefined);   // vergi alanına dokunulmadan uyarı yok
  s.byId("company-legal_form").props.onSelect({ id: "sahis" });
  await s.settle();
  assert.match(s.byId("company-tax_number").props.error, /11 haneli T\.C\. kimlik/);
  s.byId("company-save").props.onPress();
  await s.settle();
  assert.equal(s.calls.length, 1);
  s.byId("company-legal_form").props.onSelect({ id: "limited" });
  s.byId("company-tax_number").props.onChangeText("123456789");          // 9 hane: yazarken erken uyarı yok
  await s.settle();
  assert.equal(s.byId("company-tax_number").props.error, undefined);
  s.byId("company-tax_number").props.onChangeText("1234567890");          // kayıtlı değere döndü: değişiklik yok, uyarı yok
  await s.settle();
  assert.equal(s.byId("company-tax_office").props.error, undefined);
  s.byId("company-tax_office").props.onChangeText("K");
  await s.settle();
  assert.match(s.byId("company-tax_office").props.error, /vergi dairesi zorunludur/);
  s.byId("company-tax_office").props.onChangeText("Kadıköy");
  await s.settle();
  s.byId("company-save").props.onPress();
  await s.settle();
  assert.deepEqual(s.calls.at(-1), { path: "/company-profile", method: "PUT", body: { tax_office: "Kadıköy" } });
});
console.log(`\n${n} test geçti`);
