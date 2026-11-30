// Depolar listesi ve depo stoğu (salt okunur; saf modül, birim testi dev/test-warehouses.mjs).
// Web: pages/stock/WarehousesPage.jsx, WarehouseDetailPage.jsx. Uçlar: GET /warehouses?include_archived=&with_totals=1 → {items, split};
// GET /warehouses/{id}?with_totals=1; GET /warehouses/{id}/stock?q=&only_nonzero=1&cursor=&limit= → {items, next_cursor};
// GET /settings/warehouse-source → {parasut_connected, source}; GET /settings/warehouse-source/mapping (Paraşüt depoları modu).
// Depo açma, düzenleme, arşiv, varsayılan yapma ve Paraşüt eşleştirmesi web'de kalır (kurulum işi).

type O = Record<string, any>;
type Kind = "success" | "info" | "warning" | "error" | "neutral";
const enc = encodeURIComponent;
const clean = (v: unknown) => String(v ?? "").trim();

export const listPath = (includeArchived: boolean) => `/warehouses?include_archived=${includeArchived ? 1 : 0}&with_totals=1`;
export const detailPath = (id: string) => `/warehouses/${enc(id)}?with_totals=1`;
export const STOCK_LIMIT = 50;
export function stockPath(id: string, o: { q?: string; cursor?: string | null }) {
  const p: string[] = [];
  if (clean(o.q)) p.push(`q=${enc(clean(o.q))}`);
  p.push("only_nonzero=1");
  if (clean(o.cursor)) p.push(`cursor=${enc(clean(o.cursor))}`);
  p.push(`limit=${STOCK_LIMIT}`);
  return `/warehouses/${enc(id)}/stock?${p.join("&")}`;
}
export const SOURCE_PATH = "/settings/warehouse-source";
export const MAPPING_PATH = "/settings/warehouse-source/mapping";

// "parasut": depolar Paraşüt'ten okunur (salt okunur liste). "mapped": ObiHub depoları + Paraşüt eşleşmesi gösterilir. "obihub": yalnız ObiHub.
export function sourceMode(src: O | null | undefined): "parasut" | "mapped" | "obihub" {
  if (src?.parasut_connected && src?.source === "parasut") return "parasut";
  if (src?.parasut_connected && src?.source === "obihub") return "mapped";
  return "obihub";
}

export const formatQty = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(n) : "—";
};

export function summary(items: O[]) {
  const live = (Array.isArray(items) ? items : []).filter((w) => !w?.archived);
  const withTotals = live.filter((w) => w?.totals);
  const sum = (k: string) => withTotals.reduce((a, w) => a + Number(w.totals[k] || 0), 0);
  return { count: formatQty(live.length), quantity: withTotals.length ? formatQty(sum("quantity")) : "—", negative: sum("negative_products") };
}

const place = (w: O) => [w?.address?.district, w?.address?.city].filter(Boolean).join(", ") || (w?.is_abroad ? "Yurt dışı" : "");

export function rowView(w: O, mapped: boolean) {
  const badges: { label: string; kind: Kind }[] = [];
  if (w?.is_default) badges.push({ label: "Varsayılan", kind: "success" });
  if (w?.archived) badges.push({ label: "Arşivde", kind: "neutral" });
  if (mapped && !w?.archived) badges.push(w?.parasut?.name ? { label: `Paraşüt: ${w.parasut.name}`, kind: "info" } : { label: "Paraşüt'le eşleşmedi", kind: "warning" });
  const neg = Number(w?.totals?.negative_products) || 0;
  if (neg > 0) badges.push({ label: `${formatQty(neg)} ürün eksi stokta`, kind: "error" });
  const t = w?.totals;
  return {
    title: clean(w?.name) || "Depo",
    subtitle: [w?.code ? `Kod: ${w.code}` : "Kodsuz", place(w)].filter(Boolean).join(" · "),
    badges,
    meta: t ? `${formatQty(t.products)} ürün · ${formatQty(t.quantity)} adet` : "",
  };
}

// Ondalık dizelerin kuruş toplamı (float yok); hiç değer yoksa null. Web WarehouseDetailPage.sumMoney ile aynı.
export function sumMoney(values: unknown[]): string | null {
  let cents = 0;
  let any = false;
  for (const v of values) {
    const mm = /^\s*(-)?(\d+)(?:\.(\d{1,2}))?\s*$/.exec(String(v ?? ""));
    if (!mm) continue;
    any = true;
    const c = Number(mm[2]) * 100 + Number((mm[3] || "").padEnd(2, "0"));
    cents += mm[1] ? -c : c;
  }
  if (!any) return null;
  const neg = cents < 0;
  const abs = Math.abs(cents);
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}
export const moneyText = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? `${new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} TL` : "—";
};

export function stockRowView(r: O) {
  const q = Number(r?.quantity) || 0;
  const vals = [
    r?.purchase_value != null && r.purchase_value !== "" ? `Alış ${moneyText(r.purchase_value)}` : "",
    r?.sales_value != null && r.sales_value !== "" ? `Satış ${moneyText(r.sales_value)}` : "",
  ].filter(Boolean);
  return {
    title: clean(r?.name) || "Ürün",
    subtitle: [r?.sku, r?.barcode].map(clean).filter(Boolean).join(" · ") || "Kodsuz",
    qty: formatQty(q),
    negative: q < 0,
    values: vals.join(" · "),
  };
}

export function parasutRows(map: O | null | undefined) {
  const sel = clean(map?.selected_parasut_warehouse_id);
  return (Array.isArray(map?.parasut_warehouses) ? map!.parasut_warehouses : []).map((w: O) => {
    const badges: { label: string; kind: Kind }[] = [];
    if (w?.is_default) badges.push({ label: "Varsayılan", kind: "success" });
    if (sel && String(w?.id) === sel) badges.push({ label: "Stok için seçili", kind: "info" });
    return { id: String(w?.id), title: clean(w?.name) || "Depo", badges };
  });
}
export function parasutNotes(map: O | null | undefined): string[] {
  const out: string[] = [];
  if (map?.selection_needed) out.push("Stok için depo seçilmemiş: Paraşüt'te birden çok deponuz var. Web panelinde Uygulamalar > Paraşüt > Depo kaynağı'ndan seçin.");
  if (map?.parasut_reachable === false) out.push("Paraşüt depoları şu an okunamadı; son bilinen liste gösteriliyor.");
  return out;
}

export function errorText(e: any): string {
  if (e?.code === "WAREHOUSE_NOT_FOUND" || e?.status === 404) return "Depo bulunamadı; silinmiş ya da başka bir firmaya ait olabilir.";
  const msg = clean(e?.message);
  return msg && !/^Sunucu hatası/.test(msg) ? msg : "Depolar yüklenemedi.";
}
