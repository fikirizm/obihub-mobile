// Bileşen testi (T-0214): src/components/orders/TransferApproval.tsx — havale bandı + onay penceresi ve sipariş listesinin tazelenme işareti.
// Sunucu: POST /settings/website/transfers/{sipariş id}/confirm, gövde {} (yinelenen istek tek tahsilat yazar).
// Çalıştırma: node dev/test-transfer-approval.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const read = (file) => readFileSync(join(here, "../frontend", file), "utf8");
function load(file, deps) {
  const js = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", js)((name) => { if (!(name in deps)) throw new Error("sahte yok: " + name); return deps[name]; }, module, module.exports);
  return module.exports;
}
const webOrder = load("src/web-order.ts", {});
const names = (...list) => Object.fromEntries(list.map((n) => [n, n]));
const order = { id: "o/1", channel: "website", status: "pending", payment_status: "awaiting_transfer", channel_order_id: "10245", customer_name: "Ayşe Yılmaz", total_amount: 1249.9 };

async function mount(props, respond = async () => ({ state: "completed" })) {
  const calls = [], toasts = [], done = [], states = [];
  let i = 0, changed = true, tree;
  const React = {
    createElement: (type, p, ...children) => ({ type, props: { ...p, children } }),
    useState(init) {
      const k = i++;
      if (!(k in states)) states[k] = init;
      return [states[k], (v) => { if (!Object.is(v, states[k])) { states[k] = v; changed = true; } }];
    },
    useRef(init) { const k = i++; if (!(k in states)) states[k] = { current: init }; return states[k]; },
  };
  const { TransferApproval } = load("src/components/orders/TransferApproval.tsx", {
    react: { __esModule: true, default: React, ...React },
    "react-native": { ...names("Text", "View"), StyleSheet: { create: (s) => s } },
    "../../api": { request: async (path, init, token) => { calls.push({ path, method: init.method, body: init.body, token }); return respond(); } },
    "../../theme/ThemeProvider": { useTheme: () => ({ colors: {} }) },
    "../../theme/tokens": { spacing: {}, type: {}, tabular: {} },
    "../../ui/Button": names("Button", "ButtonGroup"),
    "../../ui/Feedback": { useFeedback: () => ({ toast: (text, kind) => toasts.push([text, kind]) }) },
    "../../ui/ListRow": names("LineGroup", "ListRow"),
    "../../ui/Sheet": names("Sheet"),
    "../../ui/Studio": names("Notice"),
    "../../utils": { displayOrderNo: (o) => o.channel_order_id, formatTry: (n) => `₺${n}` },
    "../../web-order": webOrder,
    "../Icons": names("ClockIcon"),
  });
  async function settle() {
    for (let n = 0; n < 20; n++) {
      await new Promise((r) => setImmediate(r));
      if (!changed) return;
      changed = false; i = 0;
      tree = TransferApproval({ order, token: "t", canConfirm: true, onConfirmed: () => done.push(1), ...props });
    }
    throw new Error("bileşen durulmadı");
  }
  await settle();
  const all = (node = tree, out = []) => {
    if (Array.isArray(node)) node.forEach((c) => all(c, out));
    else if (node?.props) { out.push(node); all(node.props.children ?? null, out); }
    return out;
  };
  return { calls, toasts, done, settle, find: (type) => all().filter((e) => e.type === type), byId: (id) => all().find((e) => e.props?.testID === id) };
}
let n = 0;
async function t(name, fn) { await fn(); n++; console.log("ok -", name); }
const FUTURE = "2099-12-17T20:30:00Z";

await t("bant: başlık, son ödeme ve 'Havaleyi doğrula'; pencere kapalı", async () => {
  const s = await mount({ expiresAt: FUTURE });
  assert.equal(s.byId("transfer-band").props.title, "Havale bekleniyor");
  assert.equal(s.byId("transfer-band").props.text, "Son ödeme: 17 Aralık 2099 23:30");
  assert.equal(s.byId("web-transfer-confirm").props.label, "Havaleyi doğrula");
  assert.equal(s.byId("transfer-sheet").props.visible, false);
  assert.equal(s.calls.length, 0);
});
await t("yetkisizde ve süresi dolunca düğme yok", async () => {
  for (const [props, rx] of [[{ canConfirm: false }, /yalnız firma sahibi/], [{ expiresAt: "2020-01-01T00:00:00Z" }, /süresi doldu/]]) {
    const s = await mount(props);
    assert.match(s.byId("transfer-band").props.text, rx);
    assert.equal(s.byId("web-transfer-confirm"), undefined);
  }
});
await t("onay penceresi: tutar, sipariş no, müşteri, son ödeme ve tahsilat notu", async () => {
  const s = await mount({ expiresAt: FUTURE });
  s.byId("web-transfer-confirm").props.onPress(); await s.settle();
  const sheet = s.byId("transfer-sheet");
  assert.equal(sheet.props.visible, true);
  assert.equal(sheet.props.title, "Havale doğrulansın mı?");
  assert.deepEqual(s.find("ListRow").map((r) => [r.props.title, r.props.trailing.props.children.flat().join("")]),
    [["Tutar", "₺1249.9"], ["Sipariş no", "#10245"], ["Müşteri", "Ayşe Yılmaz"], ["Son ödeme", "17 Aralık 2099 23:30"]]);
  assert.ok(s.find("Text").some((x) => x.props.children.includes(webOrder.TRANSFER_NOTE)));
  assert.equal(s.byId("transfer-approve").props.label, "Tahsilatı onayla");
  assert.equal(s.calls.length, 0, "pencere açmak istek göndermez");
  s.byId("transfer-cancel").props.onPress(); await s.settle();
  assert.equal(s.byId("transfer-sheet").props.visible, false);
  assert.equal(s.calls.length, 0);
});
await t("onay: çift dokunuş tek istek; istek sürerken pencere kapanmaz; başarıda kapanır ve bildirir", async () => {
  let release;
  const s = await mount({}, () => new Promise((r) => (release = r)));
  s.byId("web-transfer-confirm").props.onPress(); await s.settle();
  const press = s.byId("transfer-approve").props.onPress;
  press(); press(); await s.settle();
  assert.deepEqual(s.calls, [{ path: "/settings/website/transfers/o%2F1/confirm", method: "POST", body: "{}", token: "t" }]);
  assert.equal(s.byId("transfer-approve").props.busy, true);
  s.byId("transfer-sheet").props.onClose(); await s.settle();
  assert.equal(s.byId("transfer-sheet").props.visible, true);
  release({ state: "completed" }); await s.settle();
  assert.equal(s.byId("transfer-sheet").props.visible, false);
  assert.deepEqual(s.toasts, [["Havale doğrulandı. #10245 hazırlanıyor.", "success"]]);
  assert.equal(s.done.length, 1);
});
await t("hata: sunucunun metni pencerede kalır, sipariş değişmez, yeniden denenebilir", async () => {
  const s = await mount({}, async () => { throw Object.assign(new Error("Bekleyen havale bulunamadı veya süresi doldu."), { status: 409, code: "TRANSFER_NOT_PENDING" }); });
  s.byId("web-transfer-confirm").props.onPress(); await s.settle();
  s.byId("transfer-approve").props.onPress(); await s.settle();
  assert.equal(s.byId("transfer-sheet").props.visible, true);
  assert.equal(s.byId("transfer-error").props.text, "Bekleyen havale bulunamadı veya süresi doldu.");
  assert.equal(s.byId("transfer-approve").props.busy, false);
  assert.equal(s.done.length, 0);
  s.byId("transfer-approve").props.onPress(); await s.settle();
  assert.equal(s.calls.length, 2);
});
await t("ekran bağları: ayrıntıda bant, listede rozet, onaydan sonra liste tazelenir", async () => {
  const detail = read("app/orders/[id].tsx"), list = read("app/(tabs)/orders.tsx"), row = read("src/components/OrderRow.tsx");
  assert.match(detail, /<TransferApproval[\s\S]*?canConfirm=\{canConfirmTransfer\(user\)\}/);
  assert.match(detail, /primaryAction\(\{\s*transferPending/);
  assert.match(detail, /<YurticiCard[^\n]*secondary=\{transferPending \|\| returnWaiting\}/, "havale beklerken ikinci dolu düğme yok");
  assert.match(detail, /markOrdersChanged\(\)/);
  assert.match(list, /useFocusEffect\([\s\S]*?takeOrdersChanged\(\)/);
  assert.match(row, /Havale bekleniyor|TRANSFER_LABEL/);
});
console.log(`${n} test geçti`);
