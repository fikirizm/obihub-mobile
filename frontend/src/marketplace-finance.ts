// Pazaryeri Hakedişleri (Dalga 2B, SALT OKUNUR; saf modül, birim testi dev/test-marketplace-finance.mjs).
// Sunucu: routers/marketplace_finance.py — GET /marketplace-finance/{capabilities,summary,lines,reconciliation},
// POST /marketplace-finance/sync (202 + job_id; firma başına tek iş, 409) + GET /marketplace-finance/sync/{job_id}.
// Web: pages/MarketplaceFinancePage.jsx. Tutarlar sunucudan ondalık METİN gelir ("1234.56"); burada float hesap yok,
// para birimleri toplanmaz (her para birimi ayrı kart). Deftere/kasaya/cariye yazılmaz.

export const LIMIT = 50;
export const POLL_MS = 2000;
export const PRESETS = [
  { id: "30", label: "Son 30 gün" },
  { id: "this_month", label: "Bu ay" },
  { id: "last_month", label: "Geçen ay" },
  { id: "90", label: "Son 90 gün" },
] as const;
export const TABS = [
  { id: "lines", label: "Hareketler" },
  { id: "recon", label: "Mutabakat" },
  { id: "payouts", label: "Ödemeler" },
] as const;
export type Range = { from: string; to: string };
type Kind = "success" | "warning" | "error" | "info" | "neutral";
const LABELS: Record<string, string> = { trendyol: "Trendyol", hepsiburada: "Hepsiburada", idefix: "İdefix", n11: "N11", amazon: "Amazon", pazarama: "Pazarama" };
export const providerLabel = (p: unknown) => LABELS[String(p || "")] || String(p || "");

// İstanbul günü (YYYY-AA-GG; UTC+3 sabit, yaz saati yok).
export function trDay(d: Date = new Date()) {
  return new Date(d.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}
const shiftDay = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export function presetRange(preset: string, today: string = trDay()): Range {
  const [y, m] = today.split("-").map(Number);
  const pad = (v: number) => String(v).padStart(2, "0");
  if (preset === "this_month") return { from: `${y}-${pad(m)}-01`, to: today };
  if (preset === "last_month") {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}` };
  }
  if (preset === "90") return { from: shiftDay(today, -89), to: today };
  return { from: shiftDay(today, -29), to: today };
}

// "1234.56" → "1.234,56 ₺" (metin işlemi; büyük tutarda da kesin).
export function money(text: unknown, currency: string = "TRY") {
  if (text === null || text === undefined) return "—";
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(text).trim());
  if (!m) return "—";
  const int = m[2].replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = ((m[3] || "") + "00").slice(0, 2);
  return `${m[1]}${int},${frac} ${currency === "TRY" || !currency ? "₺" : currency}`;
}
const has = (v: unknown) => Number(v) !== 0 && v !== undefined && v !== null && v !== "";

function day(v: unknown) {
  const s = String(v || "");
  const t = Date.parse(s.length <= 10 ? `${s}T12:00:00Z` : s);
  if (!s || !Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}
export const dayText = day;

function qs(range: Range, provider: string, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams({ date_from: range.from, date_to: range.to });
  if (provider) p.set("provider", provider);
  for (const [k, v] of Object.entries(extra)) if (v !== "" && v !== undefined) p.set(k, String(v));
  return p.toString();
}
export const capsPath = "/marketplace-finance/capabilities";
export const syncPath = "/marketplace-finance/sync";
export const summaryPath = (r: Range, provider: string) => `/marketplace-finance/summary?${qs(r, provider)}`;
export const linesPath = (r: Range, provider: string, page: number) => `/marketplace-finance/lines?${qs(r, provider, { page, limit: LIMIT })}`;
export const reconPath = (r: Range, provider: string, status: string, page: number) => `/marketplace-finance/reconciliation?${qs(r, provider, { status, page, limit: LIMIT })}`;
export const jobPath = (id: string) => `/marketplace-finance/sync/${encodeURIComponent(id)}`;
export const syncBody = (r: Range, provider: string) => ({ date_from: r.from, date_to: r.to, ...(provider ? { provider } : {}) });

export type Fig = { label: string; value: string; tone?: "neg" | "ok"; hint?: string };
export function summaryRows(t: any): Fig[] {
  const c = String(t?.currency || "TRY");
  return [
    { label: "Brüt satış", value: money(t?.gross_sales_text ?? "0.00", c) },
    { label: "Komisyon", value: money(t?.commission_text ?? "0.00", c), tone: "neg" },
    { label: "İade", value: money(t?.returns_text ?? "0.00", c), tone: "neg" },
    { label: "Kargo", value: money(t?.cargo_text ?? "0.00", c), tone: "neg", hint: has(t?.other_deductions_minor) ? `Diğer kesinti: ${money(t.other_deductions_text, c)}` : undefined },
    {
      label: "İndirim",
      value: money(t?.discount_text ?? "0.00", c),
      tone: "neg",
      hint: has(t?.platform_discount_minor) ? `Platform indirimi (pazaryeri karşıladı): ${money(t.platform_discount_text, c)}` : undefined,
    },
    { label: "Net hakediş", value: money(t?.net_text ?? "0.00", c), tone: "ok" },
    {
      label: "Dönemde bekleyen", // 29 Kas: seçili dönemin işlem günlerine bağlı (güncel bakiye ayrı kartta)
      value: money(t?.pending_text ?? "0.00", c),
      hint: has(t?.unknown_minor) ? `Ödeme bilgisi olmayan: ${money(t.unknown_text, c)}` : `Ödenen: ${money(t?.paid_text ?? "0.00", c)}`,
    },
  ];
}

const amt = (a: any) => (a && typeof a === "object" ? a : { minor: 0, text: "0.00" });
export function lineView(it: any) {
  const c = String(it?.currency || "TRY");
  const a = it?.amounts || {};
  const label = String(it?.provider_label || providerLabel(it?.provider));
  const kindLabel = String(it?.kind_label || "");
  const amounts: [string, string][] = [];
  for (const [k, l] of [["gross", "Brüt"], ["commission", "Komisyon"], ["cargo", "Kargo"]] as const) if (has(amt(a[k]).minor)) amounts.push([l, money(amt(a[k]).text, c)]);
  const payment = it?.kind === "payment";
  const badge: { label: string; kind: Kind } = payment
    ? { label: "Ödeme", kind: "success" }
    : it?.paid === true
      ? { label: "Ödendi", kind: "success" }
      : it?.paid === false
        ? { label: "Bekliyor", kind: "warning" }
        : { label: "Bilinmiyor", kind: "neutral" };
  return {
    title: [label, kindLabel, it?.type_raw && it.type_raw !== kindLabel ? it.type_raw : ""].filter(Boolean).join(" · "),
    meta: [day(it?.transaction_day), it?.order_number ? `Sipariş ${it.order_number}` : "", it?.document_number, it?.informational ? "Bilgi amaçlı (toplama girmez)" : ""].filter(Boolean).join(" · "),
    amounts,
    main: (payment ? ["Ödenen", money(amt(a.paid_amount).text, c)] : ["Net", money(amt(a.net).text, c)]) as [string, string],
    negative: !payment && Number(amt(a.net).minor) < 0,
    badge,
  };
}

const RECON_KIND: Record<string, Kind> = { matched: "success", amount_diff: "warning", missing_in_obihub: "error", missing_in_marketplace: "info" };
export function reconView(r: any) {
  const c = String(r?.currency || "TRY");
  const amounts: [string, string][] = [
    ["Pazaryeri", r?.marketplace ? money(r.marketplace.amount?.text, c) : "—"],
    ["ObiHub", r?.obihub_amount_text !== null && r?.obihub_amount_text !== undefined ? money(r.obihub_amount_text, c) : "—"],
  ];
  if (r?.diff_text && has(r?.diff_minor)) amounts.push(["Fark", money(r.diff_text, c)]);
  if (r?.marketplace?.net) amounts.push(["Net hakediş", money(r.marketplace.net.text, c)]);
  return {
    title: [r?.provider_label, r?.order_number ? `Sipariş ${r.order_number}` : ""].filter(Boolean).join(" · "),
    meta: [day(r?.order_date), r?.note].filter(Boolean).join(" · "),
    amounts,
    badge: { label: String(r?.status_label || r?.status || ""), kind: RECON_KIND[r?.status] || ("neutral" as Kind) },
  };
}
const RECON_FILTERS = [
  ["", "Tümü", "total"],
  ["amount_diff", "Tutar farkı", "amount_diff"],
  ["missing_in_obihub", "ObiHub'da yok", "missing_in_obihub"],
  ["missing_in_marketplace", "Hakediş gelmedi", "missing_in_marketplace"],
  ["matched", "Eşleşti", "matched"],
] as const;
export const reconFilters = (sum: any) => RECON_FILTERS.map(([id, label, key]) => ({ id, label, count: Number(sum?.[key]) || 0 }));

export function payoutView(p: any) {
  return {
    title: `${p?.label || ""} · ${p?.source === "payment_order" ? `Ödeme emri ${p?.ref || ""}`.trim() : "Ödenen kayıtlar"}`,
    meta: [day(p?.date), `${Number(p?.line_count) || 0} kayıt`].filter(Boolean).join(" · "),
    amount: money(p?.amount_text, String(p?.currency || "TRY")),
  };
}

export const jobDone = (job: any) => job?.state !== "running";
export function jobResult(job: any): { text: string; kind: "success" | "error" } {
  if (job?.state === "failed") return { text: String(job.error || "Hakediş eşitlemesi tamamlanamadı."), kind: "error" };
  if (Array.isArray(job?.errors) && job.errors.length) return { text: String(job.errors[0]?.message || "Bazı kanalların hakedişleri okunamadı."), kind: "error" };
  return { text: Number(job?.new) ? `${Number(job.new)} yeni hakediş kaydı geldi.` : "Hakediş kayıtları güncel.", kind: "success" };
}
export const startText = (r: any) => (r?.job_id ? "" : String(r?.message || "Hakediş okunabilecek bağlı pazaryeri yok."));

// "Yakında" kanallar (28 Kas: HB hakedişi bu yayında kapalı). Kural yetenek kaydından okunur, sabit kod yok:
// GET /integrations/capabilities → items[].capabilities.finance ya da /marketplace-finance/capabilities kanal satırı;
// açık işaret status "coming_soon" ya da coming_soon true. (implemented:false'tan çıkarım yapılmaz: kayıtta eski notlar var.)
const isSoon = (c: any) => Boolean(c) && (c.status === "coming_soon" || c.coming_soon === true);
export function soonProviders(financeCaps: any, registry: any): Set<string> {
  const out = new Set<string>();
  for (const c of Array.isArray(financeCaps) ? financeCaps : []) if (c?.provider && isSoon(c)) out.add(String(c.provider));
  for (const it of Array.isArray(registry?.items) ? registry.items : []) if (it?.provider && isSoon(it?.capabilities?.finance)) out.add(String(it.provider));
  return out;
}
export const soonText = (label: string) => `${label} hakediş özeti hazırlanıyor.`;
export const withoutSoon = (rows: any, soon: Set<string>) => (Array.isArray(rows) ? rows : []).filter((r: any) => !soon.has(String(r?.provider || "")));
const NONE = new Set<string>();

const unsupportedLabel = (c: any) => (c?.status === "unsupported" ? "Pazaryeri API'si desteklemiyor" : "Henüz desteklenmiyor");
export function financeChannels(caps: any[], soon: Set<string> = NONE) {
  const list = Array.isArray(caps) ? caps : [];
  const anyConnected = list.some((c) => c?.connected);
  return [
    { id: "", label: "Tüm kanallar" },
    ...list
      .filter((c) => (anyConnected ? c?.connected : c?.enabled || soon.has(c?.provider)))
      .map((c) => ({ id: String(c.provider), label: soon.has(c.provider) ? `${c.label} — hazırlanıyor` : c.enabled ? String(c.label) : `${c.label} — ${unsupportedLabel(c)}` })),
  ];
}
export const financeIssues = (caps: any[], soon: Set<string> = NONE) =>
  (Array.isArray(caps) ? caps : []).filter((c) => c?.connected && c?.enabled && c?.sync_error && !soon.has(c.provider)).map((c) => `${c.label}: ${c.sync_error}`);
export function capNotes(caps: any[], soon: Set<string> = NONE) {
  const list = (Array.isArray(caps) ? caps : []).filter((c) => c?.connected);
  return [
    ...list.filter((c) => soon.has(c.provider)).map((c) => soonText(String(c.label || providerLabel(c.provider)))),
    ...list.filter((c) => !soon.has(c.provider) && c?.status === "partial").map((c) => `${c.label}: ${c.note || ""}`.trim()),
    ...list.filter((c) => !soon.has(c.provider) && !c?.enabled).map((c) => `${c.label}: ${unsupportedLabel(c)}.${c.note ? ` ${c.note}` : ""}`),
  ];
}
export const unsupportedOf = (caps: any[], provider: string, soon: Set<string> = NONE): { title: string; note: string; soon?: boolean } | null => {
  const c = (Array.isArray(caps) ? caps : []).find((x) => x?.provider === provider);
  if (provider && soon.has(provider)) {
    const label = String(c?.label || providerLabel(provider));
    return { title: `${label} hakediş özeti hazırlanıyor`, note: `${label} hakedişleri yakında burada görünecek.`, soon: true };
  }
  return provider && c && !c.enabled ? { title: unsupportedLabel(c), note: String(c.note || "") } : null;
};

// Finans sekmesi (kullanıcı kararı 28 Kas): yalnız bağlı pazaryeri entegrasyonu olan firmada görünür
// (GET /marketplace-finance/capabilities, connected); okunamazsa gizli. HB "yakında" ise ekran bilgi gösterir.
export const financeMenuVisible = (caps: any) => (Array.isArray(caps?.channels) ? caps.channels : []).some((c: any) => c?.connected === true);

// ---- Güncel bakiye + Gelecek ödemeler (canlı 3c042ae71, 29 Kas; web MarketplaceFinancePage BalanceCards/UpcomingList) ----
// GET /marketplace-finance/summary → channels[].open_balance[] (dönemden BAĞIMSIZ açık hakediş, hesap + para birimi başına),
// upcoming[] (yalnız Trendyol; beklenen ödeme günü), open_note (aynen). Para birimleri toplanmaz; tutar *_text'ten biçimlenir.
function stamp(v: unknown) {
  const t = Date.parse(String(v || ""));
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const visibleChannels = (channels: unknown, soon: Set<string>) => arr(channels).filter((c) => c && typeof c === "object" && !soon.has(String(c.provider || "")));
const multiAccount = (c: any) => new Set(arr(c?.open_balance).map((b) => String(b?.account_id || ""))).size > 1;
const chLabel = (c: any) => String(c?.label || providerLabel(c?.provider));

export type BalanceCard = { key: string; label: string; value: string; hint: string; stale: boolean };
export function balanceCards(channels: unknown, soon: Set<string> = NONE): BalanceCard[] {
  const out: BalanceCard[] = [];
  for (const c of visibleChannels(channels, soon)) {
    const multi = multiAccount(c);
    for (const b of arr(c.open_balance)) {
      const cur = String(b?.currency || "TRY");
      const next = arr(c.upcoming).find((u) => String(u?.currency || "TRY") === cur && u?.date && (!multi || u?.account_id === b?.account_id));
      const at = stamp(b?.last_sync_at);
      const synced = b?.stale ? (at ? `Bakiye güncel olmayabilir, son eşitleme: ${at}` : "Bakiye güncel olmayabilir, henüz eşitlenmedi") : at ? `Son eşitleme: ${at}` : "";
      const nextText = next ? `Sonraki ödeme: ${day(next.date)} · ${money(next.amount_text, String(next.currency || "TRY"))}` : `${Number(b?.line_count) || 0} açık kayıt`;
      out.push({
        key: `${c.provider}-${multi ? String(b?.account_id || "") : ""}-${cur}`,
        label: `Güncel bakiye · ${chLabel(c)}${multi && b?.account_label ? ` · ${b.account_label}` : ""}${cur !== "TRY" ? ` · ${cur}` : ""}`,
        value: money(b?.balance_text, cur),
        hint: [synced, nextText].filter(Boolean).join(" · "),
        stale: b?.stale === true,
      });
    }
  }
  return out;
}

export type UpcomingRow = { key: string; title: string; when: string; meta: string; amount: string; negative: boolean };
export function upcomingRows(channels: unknown, soon: Set<string> = NONE): UpcomingRow[] {
  const out: UpcomingRow[] = [];
  for (const c of visibleChannels(channels, soon)) {
    const multi = multiAccount(c);
    arr(c.upcoming).forEach((u, i) => {
      const cur = String(u?.currency || "TRY");
      out.push({
        key: `${c.provider}-${u?.account_id || ""}-${u?.date || "none"}-${cur}-${i}`,
        title: multi && u?.account_label ? `${chLabel(c)} · ${u.account_label}` : chLabel(c),
        when: u?.date ? `Beklenen ödeme ${day(u.date)}` : "Ödeme günü bilinmiyor",
        meta: `${Number(u?.line_count) || 0} kayıt`,
        amount: money(u?.amount_text, cur),
        negative: Number(u?.amount_minor) < 0,
      });
    });
  }
  return out;
}
export const upcomingNotes = (channels: unknown, soon: Set<string> = NONE) =>
  visibleChannels(channels, soon)
    .filter((c) => arr(c.upcoming).length && typeof c.open_note === "string" && c.open_note.trim())
    .map((c) => String(c.open_note).trim());
