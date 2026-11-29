// Birim testi: src/marketplace-finance.ts (Dalga 2B Pazaryeri Hakedişleri, salt okunur). Sunucu: routers/marketplace_finance.py.
// Web: pages/MarketplaceFinancePage.jsx. Çalıştırma: node dev/test-marketplace-finance.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../frontend/package.json"));
const ts = require("typescript");
const src = readFileSync(join(here, "../frontend/src/marketplace-finance.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok -", name); }

t("İstanbul günü: UTC gece yarısı sonrası ertesi gün", () => {
  assert.equal(m.trDay(new Date("2026-11-27T21:30:00Z")), "2026-11-28");
  assert.equal(m.trDay(new Date("2026-11-27T20:30:00Z")), "2026-11-27");
});
t("dönem kısayolları", () => {
  assert.deepEqual(m.presetRange("30", "2026-11-28"), { from: "2026-10-30", to: "2026-11-28" });
  assert.deepEqual(m.presetRange("90", "2026-11-28"), { from: "2026-08-31", to: "2026-11-28" });
  assert.deepEqual(m.presetRange("this_month", "2026-11-28"), { from: "2026-11-01", to: "2026-11-28" });
  assert.deepEqual(m.presetRange("last_month", "2026-11-28"), { from: "2026-10-01", to: "2026-10-31" });
  assert.deepEqual(m.presetRange("last_month", "2026-01-15"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(m.presetRange("last_month", "2024-03-10"), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(m.PRESETS.map((p) => p.label), ["Son 30 gün", "Bu ay", "Geçen ay", "Son 90 gün"]);
});
t("para: ondalık metinden Türkçe biçim, float yok; TRY dışı kodla", () => {
  assert.equal(m.money("1234.56"), "1.234,56 ₺");
  assert.equal(m.money("-1234567.5"), "-1.234.567,50 ₺");
  assert.equal(m.money("0"), "0,00 ₺");
  assert.equal(m.money("12.30", "EUR"), "12,30 EUR");
  assert.equal(m.money(null), "—");
  assert.equal(m.money("abc"), "—");
  assert.equal(m.money("99999999999999999.99"), "99.999.999.999.999.999,99 ₺");
});
t("uç yolları: dönem + kanal, sayfa", () => {
  const r = { from: "2026-11-01", to: "2026-11-28" };
  assert.equal(m.summaryPath(r, ""), "/marketplace-finance/summary?date_from=2026-11-01&date_to=2026-11-28");
  assert.equal(m.summaryPath(r, "trendyol"), "/marketplace-finance/summary?date_from=2026-11-01&date_to=2026-11-28&provider=trendyol");
  assert.equal(m.linesPath(r, "", 2), "/marketplace-finance/lines?date_from=2026-11-01&date_to=2026-11-28&page=2&limit=50");
  assert.equal(m.reconPath(r, "hepsiburada", "amount_diff", 1), "/marketplace-finance/reconciliation?date_from=2026-11-01&date_to=2026-11-28&provider=hepsiburada&status=amount_diff&page=1&limit=50");
  assert.equal(m.jobPath("a/b"), "/marketplace-finance/sync/a%2Fb");
  assert.deepEqual(m.syncBody(r, ""), { date_from: "2026-11-01", date_to: "2026-11-28" });
  assert.deepEqual(m.syncBody(r, "trendyol"), { date_from: "2026-11-01", date_to: "2026-11-28", provider: "trendyol" });
});
t("özet satırları: her para birimi ayrı; ipuçları", () => {
  const rows = m.summaryRows({ currency: "TRY", gross_sales_text: "1000.00", commission_text: "150.00", returns_text: "50.00", cargo_text: "30.00", discount_text: "10.00",
    net_text: "760.00", pending_text: "200.00", paid_text: "560.00", other_deductions_minor: 0, platform_discount_minor: 500, platform_discount_text: "5.00", unknown_minor: 0 });
  assert.deepEqual(rows.map((r) => r.label), ["Brüt satış", "Komisyon", "İade", "Kargo", "İndirim", "Net hakediş", "Dönemde bekleyen"]);
  assert.equal(rows[5].value, "760,00 ₺");
  assert.equal(rows[5].tone, "ok");
  assert.equal(rows[1].tone, "neg");
  assert.equal(rows[4].hint, "Platform indirimi (pazaryeri karşıladı): 5,00 ₺");
  assert.equal(rows[6].hint, "Ödenen: 560,00 ₺");
  const r2 = m.summaryRows({ currency: "EUR", net_text: "1.00", unknown_minor: 100, unknown_text: "1.00", other_deductions_minor: 200, other_deductions_text: "2.00" });
  assert.equal(r2[6].hint, "Ödeme bilgisi olmayan: 1,00 EUR");
  assert.equal(r2[3].hint, "Diğer kesinti: 2,00 EUR");
  assert.equal(r2[4].value, "0,00 EUR");
});
t("hareket satırı görünümü", () => {
  const v = m.lineView({ provider: "trendyol", provider_label: "Trendyol", kind: "sale", kind_label: "Satış", type_raw: "Satış", transaction_day: "2026-11-20", order_number: "TY-1",
    document_number: "D-9", currency: "TRY", paid: false, amounts: { gross: { minor: 10000, text: "100.00" }, commission: { minor: 1500, text: "15.00" }, cargo: { minor: 0, text: "0.00" }, net: { minor: 8500, text: "85.00" }, paid_amount: { minor: 0, text: "0.00" } } });
  assert.equal(v.title, "Trendyol · Satış");
  assert.equal(v.meta, "20.11.2026 · Sipariş TY-1 · D-9");
  assert.deepEqual(v.amounts, [["Brüt", "100,00 ₺"], ["Komisyon", "15,00 ₺"]]);
  assert.deepEqual(v.main, ["Net", "85,00 ₺"]);
  assert.equal(v.negative, false);
  assert.deepEqual(v.badge, { label: "Bekliyor", kind: "warning" });
  const p = m.lineView({ provider: "hepsiburada", kind: "payment", kind_label: "Ödeme", type_raw: "Hakediş ödemesi", informational: true, currency: "TRY", amounts: { paid_amount: { minor: 5000, text: "50.00" }, net: { minor: -1, text: "-0.01" } } });
  assert.equal(p.title, "Hepsiburada · Ödeme · Hakediş ödemesi");
  assert.deepEqual(p.main, ["Ödenen", "50,00 ₺"]);
  assert.deepEqual(p.badge, { label: "Ödeme", kind: "success" });
  assert.match(p.meta, /Bilgi amaçlı \(toplama girmez\)/);
  assert.deepEqual(m.lineView({ amounts: {}, paid: null }).badge, { label: "Bilinmiyor", kind: "neutral" });
  assert.deepEqual(m.lineView({ amounts: {}, paid: true }).badge, { label: "Ödendi", kind: "success" });
  assert.equal(m.lineView({ amounts: { net: { minor: -500, text: "-5.00" } } }).negative, true);
});
t("mutabakat satırı ve süzgeç sayıları", () => {
  const v = m.reconView({ provider_label: "Trendyol", order_number: "TY-2", order_date: "2026-11-10", note: "Tutar farkı 5 TL", currency: "TRY", status: "amount_diff", status_label: "Tutar farkı",
    marketplace: { amount: { text: "100.00" }, net: { text: "80.00" } }, obihub_amount_text: "105.00", diff_text: "-5.00", diff_minor: -500 });
  assert.equal(v.title, "Trendyol · Sipariş TY-2");
  assert.equal(v.meta, "10.11.2026 · Tutar farkı 5 TL");
  assert.deepEqual(v.amounts, [["Pazaryeri", "100,00 ₺"], ["ObiHub", "105,00 ₺"], ["Fark", "-5,00 ₺"], ["Net hakediş", "80,00 ₺"]]);
  assert.deepEqual(v.badge, { label: "Tutar farkı", kind: "warning" });
  const w = m.reconView({ status: "missing_in_obihub", status_label: "ObiHub'da yok", currency: "TRY", obihub_amount_text: null, marketplace: null });
  assert.deepEqual(w.amounts, [["Pazaryeri", "—"], ["ObiHub", "—"]]);
  assert.equal(w.badge.kind, "error");
  assert.equal(m.reconView({ status: "yeni", status_label: "Yeni" }).badge.kind, "neutral");
  assert.deepEqual(m.reconFilters({ total: 9, amount_diff: 2, matched: 5 }).map((f) => [f.id, f.count]), [["", 9], ["amount_diff", 2], ["missing_in_obihub", 0], ["missing_in_marketplace", 0], ["matched", 5]]);
});
t("ödeme satırı", () => {
  const v = m.payoutView({ label: "Trendyol", source: "payment_order", ref: "PO-1", date: "2026-11-15", line_count: 12, amount_text: "1500.00", currency: "TRY" });
  assert.deepEqual(v, { title: "Trendyol · Ödeme emri PO-1", meta: "15.11.2026 · 12 kayıt", amount: "1.500,00 ₺" });
  assert.equal(m.payoutView({ label: "Hepsiburada", source: "paid_lines", line_count: 3, amount_text: "1.00" }).title, "Hepsiburada · Ödenen kayıtlar");
});
t("eşitleme işi sonucu", () => {
  assert.equal(m.jobDone({ state: "running" }), false);
  assert.equal(m.jobDone({ state: "done" }), true);
  assert.deepEqual(m.jobResult({ state: "failed", error: "Trendyol yanıt vermedi." }), { text: "Trendyol yanıt vermedi.", kind: "error" });
  assert.deepEqual(m.jobResult({ state: "failed" }), { text: "Hakediş eşitlemesi tamamlanamadı.", kind: "error" });
  assert.deepEqual(m.jobResult({ state: "done", errors: [{ message: "HB yetkisi yok." }] }), { text: "HB yetkisi yok.", kind: "error" });
  assert.deepEqual(m.jobResult({ state: "done", new: 4 }), { text: "4 yeni hakediş kaydı geldi.", kind: "success" });
  assert.deepEqual(m.jobResult({ state: "done", new: 0 }), { text: "Hakediş kayıtları güncel.", kind: "success" });
  assert.equal(m.startText({ job_id: null, message: "Hakediş okunabilecek bağlı pazaryeri yok." }), "Hakediş okunabilecek bağlı pazaryeri yok.");
  assert.equal(m.startText({ job_id: "j1" }), "");
});
t("kanal notları: kısmi ve desteklenmeyen bağlı kanallar, eşitleme hataları", () => {
  const caps = [{ provider: "trendyol", label: "Trendyol", enabled: true, connected: true, status: "supported", sync_error: "Yetki yok." },
    { provider: "idefix", label: "İdefix", enabled: true, connected: true, status: "partial", note: "Ödeme bilgisi yok." },
    { provider: "n11", label: "N11", enabled: false, connected: true, status: "unsupported", note: "SOAP." }, { provider: "amazon", label: "Amazon", enabled: false, connected: false }];
  assert.deepEqual(m.capNotes(caps), ["İdefix: Ödeme bilgisi yok.", "N11: Pazaryeri API'si desteklemiyor. SOAP."]);
  assert.deepEqual(m.financeIssues(caps), ["Trendyol: Yetki yok."]);
  assert.deepEqual(m.financeChannels(caps).map((o) => o.label), ["Tüm kanallar", "Trendyol", "İdefix", "N11 — Pazaryeri API'si desteklemiyor"]);
});

// HB hakedişi "yakında" (28 Kas PM): kural yetenek kaydından okunur (GET /integrations/capabilities finance
// ya da /marketplace-finance/capabilities); sabit kod yok. Açık işaret: status "coming_soon" ya da coming_soon true.
t("yakında kanallar: iki kaynaktan da, yalnız açık işaretle", () => {
  const reg = { items: [{ provider: "hepsiburada", label: "Hepsiburada", capabilities: { finance: { status: "coming_soon", implemented: false, note: "" } } },
    { provider: "trendyol", label: "Trendyol", capabilities: { finance: { status: "supported", implemented: false, note: "ObiHub'da yok." } } }] };
  assert.deepEqual([...m.soonProviders([], reg)], ["hepsiburada"]);
  assert.deepEqual([...m.soonProviders([{ provider: "hepsiburada", coming_soon: true }], null)], ["hepsiburada"]);
  assert.deepEqual([...m.soonProviders([{ provider: "idefix", status: "coming_soon" }], { items: [{ provider: "x", capabilities: { finance: { coming_soon: true } } }] })].sort(), ["idefix", "x"]);
  assert.equal(m.soonProviders(null, null).size, 0);
  assert.equal(m.soonText("Hepsiburada"), "Hepsiburada hakediş özeti hazırlanıyor.");
});
// PM 30 Kas (bef9924f1): HB hakedişi açıldı — kayıtta supported/enabled; "hazırlanıyor" kendiliğinden kalkar.
t("HB açık: yakında değil, seçenek düz etiket, ödeme satırı nete eklenmez", () => {
  const caps = [{ provider: "hepsiburada", label: "Hepsiburada", connected: true, enabled: true, status: "supported", coming_soon: false }];
  const reg = { items: [{ provider: "hepsiburada", capabilities: { finance: { status: "supported", implemented: true, coming_soon: false } } }] };
  const soon = m.soonProviders(caps, reg);
  assert.equal(soon.size, 0);
  assert.deepEqual(m.financeChannels(caps, soon).map((o) => o.label), ["Tüm kanallar", "Hepsiburada"]);
  assert.deepEqual(m.capNotes(caps, soon), []);
  assert.equal(m.unsupportedOf(caps, "hepsiburada", soon), null);
  const p = m.lineView({ provider: "hepsiburada", kind: "payment", currency: "TRY", amounts: { paid_amount: { minor: 1250000, text: "12500.00" }, net: { minor: 0, text: "0.00" } } });
  assert.equal(p.badge.label, "Ödeme");
  assert.equal(p.main[0], "Ödenen");
  assert.equal(p.negative, false);
});
t("yakında kanal: seçenek etiketi, not; hata ve 'desteklenmiyor' notu çıkmaz", () => {
  const caps = [{ provider: "trendyol", label: "Trendyol", enabled: true, connected: true },
    { provider: "hepsiburada", label: "Hepsiburada", enabled: false, connected: true, status: "supported", sync_error: "Eski hata" }];
  const soon = new Set(["hepsiburada"]);
  assert.deepEqual(m.financeChannels(caps, soon).map((o) => o.label), ["Tüm kanallar", "Trendyol", "Hepsiburada — hazırlanıyor"]);
  assert.deepEqual(m.capNotes(caps, soon), ["Hepsiburada hakediş özeti hazırlanıyor."]);
  assert.deepEqual(m.financeIssues(caps, soon), []);
  // Bağlı değilse de not çıkmaz; seçenekte de görünmez.
  assert.deepEqual(m.capNotes([{ provider: "hepsiburada", label: "Hepsiburada", connected: false }], soon), []);
});
t("yakında kanal seçilince: tutar/eşitleme yok, bilgi görünümü", () => {
  const caps = [{ provider: "hepsiburada", label: "Hepsiburada", enabled: true, connected: true }];
  const soon = new Set(["hepsiburada"]);
  assert.deepEqual(m.unsupportedOf(caps, "hepsiburada", soon), { title: "Hepsiburada hakediş özeti hazırlanıyor", note: "Hepsiburada hakedişleri yakında burada görünecek.", soon: true });
  assert.equal(m.unsupportedOf(caps, "", soon), null);
  assert.equal(m.unsupportedOf(caps, "hepsiburada", new Set()), null);
  // Kayıtta olmayan kanal da yetenek kaydından bilinir.
  assert.equal(m.unsupportedOf([], "hepsiburada", soon).soon, true);
});
t("yakında kanalın satırları listelerden süzülür", () => {
  const soon = new Set(["hepsiburada"]);
  assert.deepEqual(m.withoutSoon([{ provider: "trendyol" }, { provider: "hepsiburada" }], soon), [{ provider: "trendyol" }]);
  assert.deepEqual(m.withoutSoon(null, soon), []);
});

// Finans sekmesi (kullanıcı kararı 28 Kas): yalnız pazaryeri entegrasyonu olan firmada; okunamazsa gizli.
t("menü görünürlüğü: bağlı pazaryeri kanalı", () => {
  assert.equal(m.financeMenuVisible({ channels: [{ provider: "hepsiburada", enabled: false, connected: true }] }), true);
  assert.equal(m.financeMenuVisible({ channels: [{ provider: "trendyol", enabled: true, connected: false }] }), false);
  assert.equal(m.financeMenuVisible(null), false);
  assert.equal(m.financeMenuVisible({}), false);
});

// Trendyol güncel bakiye + gelecek ödemeler (canlı 3c042ae71, 29 Kas): summary.channels[].open_balance/upcoming/open_note.
const NOW_B = Date.parse("2026-11-29T09:00:00Z");
const NOTE = "Kargo ve hizmet kesintileri faturalandıkça düşer; Trendyol panelindeki tahmini tutarlar bu yüzden biraz farklı olabilir.";
const tyOne = {
  provider: "trendyol", label: "Trendyol", open_note: NOTE,
  open_balance: [{ currency: "TRY", balance_minor: 1234567, balance_text: "12345.67", line_count: 14, account_id: "111", account_label: "Ana mağaza",
    integration_id: "i1", last_sync_at: "2026-11-29T06:30:00+00:00", stale: false }],
  upcoming: [
    { date: "2026-12-01", currency: "TRY", amount_minor: 500000, amount_text: "5000.00", line_count: 6, account_id: "111", account_label: "Ana mağaza" },
    { date: null, currency: "TRY", amount_minor: -1000, amount_text: "-10.00", line_count: 1, account_id: "111", account_label: "Ana mağaza" },
  ],
};
t("güncel bakiye: tek hesap — hesap adı yazılmaz, son eşitleme İstanbul saati + sonraki ödeme", () => {
  const cards = m.balanceCards([tyOne, { provider: "idefix", label: "İdefix", open_balance: [], upcoming: [], open_note: "" }]);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0], {
    key: "trendyol--TRY", label: "Güncel bakiye · Trendyol", value: "12.345,67 ₺", stale: false,
    hint: "Son eşitleme: 29.11.2026 09:30 · Sonraki ödeme: 01.12.2026 · 5.000,00 ₺",
  });
});
t("güncel bakiye: bayat / hiç eşitlenmemiş, ödeme günü yoksa açık kayıt sayısı", () => {
  const stale = { ...tyOne, open_balance: [{ ...tyOne.open_balance[0], stale: true }], upcoming: [] };
  assert.equal(m.balanceCards([stale])[0].hint, "Bakiye güncel olmayabilir, son eşitleme: 29.11.2026 09:30 · 14 açık kayıt");
  assert.equal(m.balanceCards([stale])[0].stale, true);
  const never = { ...stale, open_balance: [{ ...stale.open_balance[0], last_sync_at: null }] };
  assert.equal(m.balanceCards([never])[0].hint, "Bakiye güncel olmayabilir, henüz eşitlenmedi · 14 açık kayıt");
});
t("güncel bakiye: iki hesap — hesap başına kart, sonraki ödeme aynı hesaptan; TRY dışı para birimi etikette", () => {
  const two = {
    ...tyOne,
    open_balance: [
      tyOne.open_balance[0],
      { ...tyOne.open_balance[0], account_id: "222", account_label: "Trendyol 222", balance_text: "100.00", currency: "EUR", line_count: 2 },
    ],
    upcoming: [
      { date: "2026-12-04", currency: "EUR", amount_text: "100.00", amount_minor: 10000, line_count: 2, account_id: "222", account_label: "Trendyol 222" },
      tyOne.upcoming[0],
    ],
  };
  const cards = m.balanceCards([two]);
  assert.deepEqual(cards.map((c) => c.label), ["Güncel bakiye · Trendyol · Ana mağaza", "Güncel bakiye · Trendyol · Trendyol 222 · EUR"]);
  assert.ok(cards[0].hint.endsWith("Sonraki ödeme: 01.12.2026 · 5.000,00 ₺"));
  assert.ok(cards[1].hint.endsWith("Sonraki ödeme: 04.12.2026 · 100,00 EUR"));
  const rows = m.upcomingRows([two]);
  assert.deepEqual(rows.map((r) => r.title), ["Trendyol · Trendyol 222", "Trendyol · Ana mağaza"]);
});
t("gelecek ödemeler: tarih yoksa 'Ödeme günü bilinmiyor', negatif tutar işaretli, not aynen", () => {
  const rows = m.upcomingRows([tyOne]);
  assert.deepEqual(rows[0], { key: "trendyol-111-2026-12-01-TRY-0", title: "Trendyol", when: "Beklenen ödeme 01.12.2026", meta: "6 kayıt", amount: "5.000,00 ₺", negative: false });
  assert.equal(rows[1].when, "Ödeme günü bilinmiyor");
  assert.equal(rows[1].negative, true);
  assert.deepEqual(m.upcomingNotes([tyOne, { provider: "idefix", upcoming: [], open_note: "" }]), [NOTE]);
  assert.deepEqual(m.upcomingNotes([{ ...tyOne, upcoming: [] }]), []);
});
t("güncel bakiye: 'yakında' kanal ve bozuk/eksik yanıt", () => {
  const hb = { ...tyOne, provider: "hepsiburada", label: "Hepsiburada", open_note: "" };
  assert.deepEqual(m.balanceCards([hb], new Set(["hepsiburada"])), []);
  assert.deepEqual(m.upcomingRows([hb], new Set(["hepsiburada"])), []);
  assert.deepEqual(m.balanceCards(null), []);
  assert.deepEqual(m.balanceCards([{ provider: "trendyol" }]), []);
  assert.deepEqual(m.upcomingRows(undefined), []);
  assert.deepEqual(m.upcomingNotes(undefined), []);
});
console.log(`${n} test geçti`);
