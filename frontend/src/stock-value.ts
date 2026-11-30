// Raporlar › Stok Değeri (salt okuma; saf modül, birim testi dev/test-stock-value.mjs). Web: pages/reports/StockValueReportPage.jsx,
// lib/stockReportFormat.js. Uç: GET /reports/stock-value?warehouse_id=&q=&include_zero=1&sort=&order=&page=&per_page=
// → {items, total, per_page, currency, totals{quantity, product_count, reserved_quantity, purchase_value, sales_value, potential_profit,
// missing_cost_count, missing_price_count, negative_stock_count, negative_hidden_count, foreign_currency_count}}.
// Değerleme sunucuda; tutarlar ondalık dize kalır (float yok).

type O = Record<string, any>;
const clean = (v: unknown) => String(v ?? "").trim();
export const PER_PAGE = 50;
export const SORTS = [
  { id: "name", label: "Ada göre", order: "asc" },
  { id: "purchase_value", label: "Alış değeri", order: "desc" },
  { id: "sales_value", label: "Satış değeri", order: "desc" },
  { id: "potential_profit", label: "Potansiyel kâr", order: "desc" },
  { id: "quantity", label: "Miktar", order: "desc" },
];

export function valuePath(f: { warehouseId?: string; q?: string; includeZero?: boolean; sort?: string; page?: number }) {
  const s = SORTS.find((x) => x.id === f.sort) || SORTS[0];
  const p: string[] = [];
  if (clean(f.warehouseId)) p.push(`warehouse_id=${encodeURIComponent(clean(f.warehouseId))}`);
  if (clean(f.q)) p.push(`q=${encodeURIComponent(clean(f.q))}`);
  if (f.includeZero) p.push("include_zero=1");
  p.push(`sort=${s.id}`, `order=${s.order}`, `page=${Math.max(1, Number(f.page) || 1)}`, `per_page=${PER_PAGE}`);
  return `/reports/stock-value?${p.join("&")}`;
}

// "36.0000" → "36.00", "9.123400" → "9.1234": en az 2 hane, gereksiz sıfır yok.
export function trimMoney(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  const mm = /^(-?)(\d+)(?:\.(\d+))?$/.exec(clean(v));
  if (!mm) return null;
  return `${mm[1]}${mm[2]}.${(mm[3] || "").replace(/0+$/, "").padEnd(2, "0")}`;
}
const group = (digits: string) => digits.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export function moneyText(v: unknown, currency?: string | null): string {
  const t = trimMoney(v);
  if (t === null) return "—";
  const [, sign, int, frac] = /^(-?)(\d+)\.(\d+)$/.exec(t)!;
  const cur = clean(currency).toUpperCase() || "TRY";
  // Tutar ile para birimi arasında bölünmez boşluk: dar satırda "2.397,60 / TL" diye kırılmaz.
  return `${sign}${group(int)},${frac}\u00A0${cur === "TRY" ? "TL" : cur}`;
}
export function qtyText(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const mm = /^(-?)(\d+)(?:\.(\d+))?$/.exec(clean(v));
  if (!mm) return "—";
  const frac = (mm[3] || "").replace(/0+$/, "");
  return `${mm[1]}${group(mm[2])}${frac ? `,${frac}` : ""}`;
}
export function pctText(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const mm = /^(-?)(\d+)(?:\.(\d+))?$/.exec(clean(v));
  if (!mm) return "—";
  return `${mm[1]}%${mm[2]},${(mm[3] || "").padEnd(2, "0").slice(0, 2)}`;
}
export const isNegative = (v: unknown) => typeof v === "string" && v.trim().startsWith("-") && Number(v) !== 0;

export function figs(t: O | null | undefined, cur: string) {
  if (!t) return [];
  return [
    { label: "Stok miktarı", value: qtyText(t.quantity), hint: [`${Number(t.product_count) || 0} ürün`, Number(t.reserved_quantity) ? `Açık siparişlerde ayrılan: ${qtyText(t.reserved_quantity)}` : ""].filter(Boolean).join(" · "), negative: false },
    { label: "Alış değeri", value: moneyText(t.purchase_value, cur), hint: "Ağırlıklı ortalama maliyetle", negative: false },
    { label: "Satış değeri", value: moneyText(t.sales_value, cur), hint: "KDV hariç satış fiyatıyla", negative: false },
    { label: "Potansiyel kâr", value: moneyText(t.potential_profit, cur), hint: "Alış değeri bilinen ürünlerde satış − alış", negative: isNegative(t.potential_profit) },
  ];
}

export function notes(t: O | null | undefined): { tone: "info" | "warning"; text: string }[] {
  if (!t) return [];
  const out: { tone: "info" | "warning"; text: string }[] = [];
  const n = (k: string) => Number(t[k]) || 0;
  if (n("missing_cost_count")) out.push({ tone: "info", text: `${n("missing_cost_count")} üründe alış maliyeti yok; alış değeri ve kâr bu ürünler olmadan hesaplandı, satış değerine dahildir.` });
  if (n("missing_price_count")) out.push({ tone: "info", text: `${n("missing_price_count")} üründe satış fiyatı yok; satış değeri ve kâr bu ürünler olmadan hesaplandı.` });
  if (n("negative_stock_count")) out.push({ tone: "warning", text: `${n("negative_stock_count")} üründe stok eksiye düşmüş; miktar ve değerler eksi görünür. Sayım ya da alış girişiyle düzeltin.` });
  if (n("negative_hidden_count")) out.push({ tone: "warning", text: `${n("negative_hidden_count")} üründe stok eksiye düşmüş; görmek için "Stoğu olmayanlar"ı açın.` });
  if (n("foreign_currency_count")) out.push({ tone: "info", text: `${n("foreign_currency_count")} ürün dövizli; satırda kendi para birimiyle görünür, TL toplamlarına katılmadı.` });
  return out;
}

export function rowView(r: O, cur: string) {
  const v = rowBase(r, cur);
  return { ...v, detail: [v.values ? v.cost : "", v.profit ? `Kâr\u00A0${v.profit}` : "", v.margin].filter(Boolean).join(" · ") };
}
function rowBase(r: O, cur: string) {
  const c = clean(r?.currency) || cur;
  const unitCost = trimMoney(r?.unit_cost);
  const vals = [
    trimMoney(r?.purchase_value) !== null ? `Alış ${moneyText(r.purchase_value, c)}` : "",
    trimMoney(r?.sales_value) !== null ? `Satış ${moneyText(r.sales_value, c)}` : "",
  ].filter(Boolean);
  return {
    title: clean(r?.name) || "Ürün",
    subtitle: [r?.sku, r?.barcode].map(clean).filter(Boolean).join(" · ") || "Kodsuz",
    archived: Boolean(r?.archived),
    qty: `${qtyText(r?.quantity)}${clean(r?.unit_label) ? ` ${clean(r.unit_label)}` : ""}`,
    cost: unitCost === null ? "Maliyet yok" : `Birim maliyet ${moneyText(unitCost, c)}${r?.cost_source && r.cost_source !== "avg_cost" ? " (tahmini)" : ""}`,
    values: vals.join(" · "),
    profit: trimMoney(r?.potential_profit) !== null ? moneyText(r.potential_profit, c) : "",
    // Kartın alt satırı: maliyet (değerler üstte gösterildiyse) · kâr · marj; boşsa satır çizilmez.
    detail: "",
    profitNegative: isNegative(r?.potential_profit),
    margin: r?.margin_pct === null || r?.margin_pct === undefined || r?.margin_pct === "" ? "" : `Marj\u00A0${pctText(r.margin_pct)}`,
    negative: isNegative(r?.quantity),
  };
}

const TEXTS: Record<string, string> = {
  FORBIDDEN: "Bu raporu görmek için yetkiniz yok.",
  REPORT_UNAVAILABLE: "Rapor şu an hazırlanamıyor. Biraz sonra yeniden deneyin.",
  REPORT_FILTER_INVALID: "Filtreler geçersiz. Arama en çok 100 karakter olmalıdır.",
  WAREHOUSE_NOT_FOUND: "Depo bulunamadı.",
};
export const forbidden = (e: any) => Number(e?.status) === 403 || e?.code === "FORBIDDEN";
export function errorText(e: any): string {
  if (TEXTS[clean(e?.code)]) return TEXTS[clean(e.code)];
  if (forbidden(e)) return TEXTS.FORBIDDEN;
  const msg = clean(e?.message);
  return msg && !/^Sunucu hatası/.test(msg) ? msg : "Rapor yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.";
}
