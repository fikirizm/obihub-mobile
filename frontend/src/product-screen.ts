// Ürünler listesi ve ürün detayı yerleşimi (saf modül; birim testi dev/test-product-screen.mjs). T-0142 madde 4-5.
// Stok özeti tek satırlık katlanır bant; Toplu sayım/Depolar/Transferler tek "Stok araçları" menüsünde (yetki web ile aynı:
// sayım stok yönetimi, depo/transfer stok görüntüleme). Detayda satılabilir stok bir kez gösterilir.

type Counts = { out?: number; negative?: number; low?: number; levelDefined?: number };
type Totals = { products: number; onHand: number; reserved: number; sellable: number; counts?: Counts | null };

const fmt = (n: number) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function stockBand(t: Totals | null | undefined): { text: string; alert: boolean } | null {
  if (!t) return null;
  const out = num(t.counts?.out), low = num(t.counts?.low), neg = num(t.counts?.negative);
  // Ürün sayısı ekran başlığında; bant 360 pt genişlikte tek satıra sığsın diye tekrar edilmez.
  const parts = [`Satılabilir ${fmt(t.sellable)}`];
  if (out > 0) parts.push(`Tükendi ${fmt(out)}`);
  if (low > 0) parts.push(`Kritik ${fmt(low)}`);
  return { text: parts.join(" · "), alert: out > 0 || neg > 0 || low > 0 };
}

export type StockTool = { key: "count" | "warehouses" | "transfers"; label: string; route: string };
export function stockTools(access: { read: boolean; manage: boolean }): StockTool[] {
  if (!access.read) return [];
  const tools: StockTool[] = [];
  if (access.manage) tools.push({ key: "count", label: "Toplu sayım", route: "/products/count" });
  tools.push({ key: "warehouses", label: "Depolar", route: "/warehouses" });
  tools.push({ key: "transfers", label: "Transferler", route: "/stock-transfers" });
  return tools;
}

// Satılabilir üstteki ana rakamdır; kırılımda tekrarlanmaz. Ayrılmış yoksa Elde = Satılabilir olduğundan kırılım gösterilmez.
export function heroFigures(s: { onHand: number; reserved: number; sellable: number }) {
  if (!num(s.reserved) && num(s.onHand) === num(s.sellable)) return [];
  return [
    { key: "on-hand", label: "Elde", value: num(s.onHand) },
    { key: "reserved", label: "Ayrılmış", value: num(s.reserved) },
  ];
}
// T-0144 PM: ürün detayı başlığında solda küçük görsel; görsel yoksa nötr yer tutucu (çizim değil).
export const heroLeading = (hasImage: boolean): "image" | "placeholder" => (hasImage ? "image" : "placeholder");
const isHttp = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);
export function heroImageUrl(productUrl?: string | null, mainUrl?: string | null, images?: (string | null | undefined)[] | null): string | null {
  return [productUrl, mainUrl, ...(Array.isArray(images) ? images : [])].find(isHttp) ?? null;
}

// T-0144 Design Lab ürün detayı: toplam / ayrılan / satılabilir üçlüsü her zaman görünür; satılabilir ≤ 0 kötü tonda.
// warehouse verilirse ayrılan ve satılabilir etiketine depo adı eklenir (varsayılan depo).
export function stockTriple(s: { onHand: number; reserved?: number; sellable: number; warehouse?: string }) {
  const tail = s.warehouse ? ` · ${s.warehouse}` : "";
  const sellable = num(s.sellable);
  return [
    { key: "total", label: "Toplam stok", value: num(s.onHand), bad: false },
    { key: "reserved", label: `Ayrılan${tail}`, value: num(s.reserved), bad: false },
    { key: "sellable", label: `Satılabilir${tail}`, value: sellable, bad: sellable <= 0 },
  ];
}
