// Ana sayfa (T-0144, Design Lab "Studio"): dönem rakamı, önceki dönemle kıyas, 7 gün eğrisi, kanal dağılımı, Obi satırı.
// Saf modül; birim testi dev/test-studio-home.mjs. Tüm rakamlar sunucudan: günlük satış /dashboard/sales-chart (bugün dahil,
// en eski → bugün), bugün /dashboard/stats, kanallar stats.today_channels (Bugün) ve /dashboard/overview channel_breakdown (7 gün).
// "Dün bu saate kadar" yalnız sunucu overview.yesterday_same_time verirse yazılır; yoksa yüzde gösterilmez.

export const PERIODS = ["Bugün", "Dün", "Son 7 gün", "Son 30 gün"] as const;
export type PeriodIndex = 0 | 1 | 2 | 3;
export type DayPoint = { date: string; total: number; count: number };
export type SameTime = { revenue?: number; orders?: number } | null | undefined;

const LEN = [1, 1, 7, 30];
const END = [0, 1, 0, 0]; // dönemin bugünden kaç gün önce bittiği
const PREV_LABEL = ["Dün tüm gün", "Önceki gün", "Önceki 7 gün", "Önceki 30 gün"];
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

// Gün dilimi: sondan `end` gün önce biten `len` günlük pencere. Bugünün noktası sunucunun bugün rakamından küçükse o alınır.
function windowOf(daily: DayPoint[], len: number, end: number, today?: { revenue?: number; orders?: number }) {
  const last = daily.length - 1 - end;
  const first = last - len + 1;
  if (first < 0) return null;
  let total = 0;
  let count = 0;
  for (let i = first; i <= last; i++) {
    const p = daily[i];
    if (i === daily.length - 1 && today) {
      total += Math.max(num(p.total), num(today.revenue));
      count += today.orders != null ? num(today.orders) : num(p.count);
    } else {
      total += num(p.total);
      count += num(p.count);
    }
  }
  return { total: round2(total), count };
}

export function periodFigures(
  daily: DayPoint[] | null | undefined,
  period: PeriodIndex,
  opts: { todayRevenue?: number; todayOrders?: number; sameTime?: SameTime },
): { ready: boolean; total: number; count: number; prev: number | null; prevLabel: string; pct: number | null } {
  const today = { revenue: opts.todayRevenue, orders: opts.todayOrders };
  const rows = Array.isArray(daily) ? daily : null;
  let cur: { total: number; count: number } | null = null;
  if (period === 0) cur = { total: round2(num(opts.todayRevenue)), count: num(opts.todayOrders) };
  if (rows && period === 0 && opts.todayRevenue == null) cur = windowOf(rows, 1, 0);
  if (rows && period !== 0) cur = windowOf(rows, LEN[period], END[period], today);
  if (!cur) return { ready: false, total: 0, count: 0, prev: null, prevLabel: PREV_LABEL[period], pct: null };

  let prev: number | null = null;
  let label = PREV_LABEL[period];
  let comparable = true;
  if (period === 0 && opts.sameTime && opts.sameTime.revenue != null) {
    prev = round2(num(opts.sameTime.revenue));
    label = "Dün bu saate kadar";
  } else if (rows) {
    const w = windowOf(rows, LEN[period], END[period] + LEN[period]);
    prev = w ? w.total : null;
    // Bugünün yarım günü dünün tamamıyla oranlanmaz.
    comparable = period !== 0;
  }
  const pct = comparable && prev != null && prev > 0 ? Math.round(1000 * (cur.total / prev - 1)) / 10 : null;
  return { ready: true, total: cur.total, count: cur.count, prev, prevLabel: label, pct };
}

// Son 7 günün günlük cirosu (Dün seçiliyse dünde biter). Eksik veride boş.
export function curve7(daily: DayPoint[] | null | undefined, period: PeriodIndex, todayRevenue: number): { date: string; value: number }[] {
  const rows = Array.isArray(daily) ? daily : [];
  const end = period === 1 ? 1 : 0;
  const last = rows.length - 1 - end;
  if (last - 6 < 0) return [];
  return rows.slice(last - 6, last + 1).map((p, i, a) => ({
    date: p.date,
    value: end === 0 && i === a.length - 1 ? Math.max(num(p.total), num(todayRevenue)) : num(p.total),
  }));
}

// Yumuşak eğri (kübik): genişlik w, yükseklik h; üst/alt 4 pt pay. Düz veride orta çizgi.
export function curvePath(values: number[], w: number, h: number): { d: string; points: [number, number][] } {
  if (!values.length) return { d: "", points: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 4;
  const step = values.length > 1 ? (w - 2 * pad) / (values.length - 1) : 0;
  const points = values.map((v, i) => [round2(pad + i * step), max === min ? h / 2 : round2(h - pad - ((h - 2 * pad) * (v - min)) / (max - min))] as [number, number]);
  const d = points
    .map(([x, y], i) => {
      if (!i) return `M${x} ${y}`;
      const [px, py] = points[i - 1];
      const c = (x - px) / 2;
      return `C${round2(px + c)} ${py} ${round2(x - c)} ${y} ${x} ${y}`;
    })
    .join(" ");
  return { d, points };
}

export type ChannelLike = { provider?: string; channel?: string; integration_id?: string; orders?: number; revenue?: number };
export type ChannelRow = { key: string; name: string; provider: string; integrationId: string; orders: number; revenue: number };

const PROVIDER_NAMES: Record<string, string> = { pos: "Kasa", invoice: "Fatura", web: "Web mağazası", website: "Web mağazası" };
// Sunucu kanal adı vermezse sağlayıcının okunur adı.
const MARKET_NAMES: Record<string, string> = {
  trendyol: "Trendyol", hepsiburada: "Hepsiburada", amazon: "Amazon", n11: "n11", woocommerce: "WooCommerce", woo: "WooCommerce",
  idefix: "İdefix", pazarama: "Pazarama", ciceksepeti: "Çiçeksepeti", shopify: "Shopify", ikas: "ikas", ticimax: "Ticimax",
};

function normalize(rows: ChannelLike[]): ChannelRow[] {
  return rows
    .map((r) => {
      const provider = String(r.provider || "").toLowerCase();
      const name = PROVIDER_NAMES[provider] || String(r.channel || "").trim() || MARKET_NAMES[provider] || provider || "Diğer";
      return { key: `${provider}:${r.integration_id || ""}`, name, provider, integrationId: String(r.integration_id || ""), orders: num(r.orders), revenue: round2(num(r.revenue)) };
    })
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders || a.name.localeCompare(b.name, "tr"));
}

// Dönemin kanal dağılımı; sunucu bu dönem için vermiyorsa null (ekran "kanal kırılımı yok" der).
export function channelsFor(period: PeriodIndex, src: { today?: ChannelLike[] | null; week?: ChannelLike[] | null; byPeriod?: Partial<Record<number, ChannelLike[]>> }): ChannelRow[] | null {
  const given = src.byPeriod?.[period];
  if (Array.isArray(given)) return normalize(given);
  if (period === 0 && Array.isArray(src.today)) return normalize(src.today);
  if (period === 2 && Array.isArray(src.week)) return normalize(src.week);
  return null;
}

export function focusFigure(rows: ChannelRow[] | null, key: string | null): ChannelRow | null {
  if (!rows || !key) return null;
  return rows.find((r) => r.key === key) || null;
}

// Obi satırı: dönem duyarlı tek cümle. Tutar gizliyken rakam söylenmez.
export function obiLine(input: { period: PeriodIndex; rows: ChannelRow[] | null; total: number; focus: string | null; hidden?: boolean }): string {
  const label = PERIODS[input.period];
  if (input.hidden) return "Siparişlerini ve stoklarını incele.";
  if (!(input.total > 0)) return `${label} satış yok. Siparişlerini ve stoklarını incele.`;
  const f = focusFigure(input.rows, input.focus);
  if (f) return `${label} satışların %${Math.round((100 * f.revenue) / input.total)} kadarını ${f.name} sağladı.`;
  if (input.rows && input.rows.length) return `${label} en çok satan kanal ${input.rows[0].name}.`;
  return `${label} satışlarını kanal kanal incele.`;
}

// 7 gün eğrisi yalnız en az 2 günde satış varsa anlamlıdır; hepsi 0 ya da tek günse eğri ve "7 gün" etiketi gizlenir.
export function sparkVisible(values: number[]): boolean {
  return (Array.isArray(values) ? values : []).filter((v) => Number.isFinite(v) && v !== 0).length >= 2;
}
