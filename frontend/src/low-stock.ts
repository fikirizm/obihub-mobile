// Düşük stok kuralı sunucudadır (T-0042: is_low, ?stock_state=low). Eşik girilmemiş ürün düşük sayılmaz; yerel yedek kural yok.
export type CriticalStock = { total?: number | null; by_warehouse?: Record<string, number | null> | null } | null;

export const LOW_PAGE = 200;

// Mobil ürün listesi is_low taşımayan uçtan okunduğu için düşük ürünlerin kimlikleri ayrıca alınır.
export async function lowStockIds(get: (path: string) => Promise<unknown>, state: "low" | "zero" = "low"): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let skip = 0; skip < LOW_PAGE * 50; skip += LOW_PAGE) {
    const rows = await get(`/products?stock_state=${state}&limit=${LOW_PAGE}&skip=${skip}`);
    if (!Array.isArray(rows)) throw new Error("Stok süzgeci okunamadı.");
    rows.forEach((r: any) => ids.add(String(r.id)));
    if (rows.length < LOW_PAGE) break;
  }
  return ids;
}

const entered = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function criticalText(critical: CriticalStock | undefined, warehouseNames: Record<string, string> = {}): string {
  const parts = entered(critical?.total) ? [`Toplam ${critical!.total}`] : [];
  for (const [id, v] of Object.entries(critical?.by_warehouse || {})) if (entered(v)) parts.push(`${warehouseNames[id] || "Depo"} ${v}`);
  return parts.join(" · ") || "tanımlı değil";
}

// Panel uyarısı: sunucu başlığı "N ürün kritik seviyenin altında · M ürün tükendi"; mobilde iki satır olur.
export function alertText(a: { type: string; title: string; desc?: string }): { title: string; subtitle?: string } {
  const [first, ...rest] = a.type === "low_stock" ? a.title.split(" · ") : [a.title];
  return { title: first, subtitle: rest.length ? rest.join(" · ") : a.desc };
}

// Sunucu hedefi "/urunler?filter=low|out" (out = web "Stok bitti" sekmesi).
export function stockAlertParams(path?: string): { filter: "low" | "out" } | null {
  if (path === "/stok" || path === "/urunler?filter=low") return { filter: "low" };
  return path === "/urunler?filter=out" ? { filter: "out" } : null;
}

// T-0069: /stock/summary totals.out_of_stock, negative_stock, low_stock, level_defined (sunucu tek tanım; Ürünler listesiyle aynı sayı).
// Eski sunucuda alanlar yoktur: hücre ve not üretilmez. Kritik altı yalnız seviyesi girilmiş ürün varken anlamlıdır.
export type StockCounts = { out?: number; negative?: number; low?: number; levelDefined?: number };
const cnt = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function stockCountCells(c: StockCounts | null | undefined): { key: "out" | "negative" | "low"; label: string; value: number; filter: "out" | "low" | null }[] {
  if (!c) return [];
  const out = cnt(c.out), neg = cnt(c.negative), low = cnt(c.low), lvl = cnt(c.levelDefined);
  const cells: { key: "out" | "negative" | "low"; label: string; value: number; filter: "out" | "low" | null }[] = [];
  if (out !== null) cells.push({ key: "out", label: "Tükendi", value: out, filter: "out" });
  if (neg !== null && neg > 0) cells.push({ key: "negative", label: "Eksi stok", value: neg, filter: null });
  if (low !== null && lvl !== null && lvl > 0) cells.push({ key: "low", label: "Kritik altı", value: low, filter: "low" });
  return cells;
}

export function stockCountsNote(c: StockCounts | null | undefined): string | null {
  return c && cnt(c.levelDefined) === 0 ? "Kritik seviye tanımlı değil; tükenenler dışında uyarı üretilmez." : null;
}
