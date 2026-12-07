// Ürün Satışları raporu (T-0086; web pages/reports/productSalesModel.js). GET /reports/products (backend/reports_products.py).
// Tutarlar sunucudan dize gelir, para birimleri toplanmaz, burada hesap yoktur. Mobilde Excel yerine CSV paylaşılır.

const FIXED: Record<string, string> = { invoice: "Fatura", pos: "Kasa (POS)", website: "Web mağazası", web: "Web mağazası" };
const BRANDS: Record<string, string> = { ciceksepeti: "ÇiçekSepeti", hepsiburada: "Hepsiburada", n11: "N11", pttavm: "PttAVM", woocommerce: "WooCommerce", ikas: "ikas", shopify: "Shopify", trendyol: "Trendyol", amazon: "Amazon" };
const ORDER = ["invoice", "pos", "website", "web"];

export function channelLabel(code: unknown) {
  const c = String(code || "").trim().toLowerCase();
  if (!c) return "Kanal yok";
  return FIXED[c] || BRANDS[c] || c.charAt(0).toLocaleUpperCase("tr-TR") + c.slice(1);
}
export function channelOptions(known: unknown, selected: string): [string, string][] {
  const set = new Set([...(Array.isArray(known) ? known : []), selected].map((c) => String(c || "").toLowerCase()).filter(Boolean));
  const rank = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length);
  const list = [...set].sort((a, b) => rank(a) - rank(b) || channelLabel(a).localeCompare(channelLabel(b), "tr"));
  return [["", "Tümü"], ...list.map((c): [string, string] => [c, channelLabel(c)])];
}

export type ProductsQuery = { from: string; to: string; group: "product" | "category"; channel: string; category: string };
export const productsPath = (q: ProductsQuery) =>
  `/reports/products?from=${q.from}&to=${q.to}&group=${q.group}${q.channel ? `&channel=${encodeURIComponent(q.channel)}` : ""}${q.category ? `&category_id=${encodeURIComponent(q.category)}` : ""}`;

export function costNote(r: any): "maliyetsiz" | "kısmi" | "tahmini" | null {
  const lines = Number(r?.line_count) || 0;
  const missing = Number(r?.missing_cost_lines) || 0;
  if (missing > 0) return missing >= lines ? "maliyetsiz" : "kısmi";
  return Number(r?.estimated_cost_lines) > 0 ? "tahmini" : null;
}

export const TRUNCATED_TEXT = "Bu dönemde çok fazla satış kalemi var; rapor eksik hesaplandı ve toplamlar gerçek değerden düşük. Dönemi daraltın ya da kanal seçin.";
export const FOOTNOTE = "Kesilmiş satış faturaları ve POS satışlarındaki kalemlerden hesaplanır; iadeler eksi sayılır. Taslak, teklif, iptal ve POS fişine dönüştürülen fatura dahil değildir. Kalemi olmayan Paraşüt satış faturaları bu rapora girmez.";

export function excludedText(data: any, currency: string, amount: (v: unknown) => string): string | null {
  const hit = (Array.isArray(data?.scope?.excluded_external) ? data.scope.excluded_external : []).find((x: any) => x?.currency === currency);
  return hit && Number(hit.count) > 0 ? `${hit.count} Paraşüt satış faturası kalemsiz olduğu için bu rapora girmedi (toplam ${amount(hit.gross)}).` : null;
}

export function reportNotes(data: any, cur: any, amount: (v: unknown) => string = String): { text: string; tone: "info" | "warning" }[] {
  const code = cur?.currency || "TRY";
  const t = cur?.totals || {};
  const out: { text: string; tone: "info" | "warning" }[] = [];
  if (data?.truncated) out.push({ text: TRUNCATED_TEXT, tone: "warning" });
  const ex = excludedText(data, code, amount);
  if (ex) out.push({ text: ex, tone: "info" });
  if (code !== "TRY") out.push({ text: `Maliyet ve kâr yalnız TL belgelerde hesaplanır; ${code} satışlarında adet ve ciro görünür.`, tone: "info" });
  else if (Number(t.missing_cost_lines) > 0) out.push({ text: `${t.missing_cost_lines} satırda maliyet yok; kâr bu satırlar olmadan hesaplandı. Ürün kartına alış maliyeti girilince sonraki satışlarda hesaplanır.`, tone: "warning" });
  if (Number(t.estimated_cost_lines) > 0) out.push({ text: `${t.estimated_cost_lines} satırın maliyeti kesimde yazılmadığı için ürün kartındaki güncel maliyetten alındı (tahmini).`, tone: "info" });
  return out;
}

const cell = (v: unknown) => {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? `'${s}` : s; // elektronik tablo formülü olarak açılmasın
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const num = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

export function productsCsv(data: any, cur: any) {
  const byProduct = (data?.group || "product") === "product";
  const head = [byProduct ? "Ürün" : "Kategori", ...(byProduct ? ["Kategori"] : []), "Adet", "Net ciro", "KDV", "Brüt", "Maliyet", "Kâr", "Marj %", "Maliyet notu"];
  const rows = (Array.isArray(cur?.rows) ? cur.rows : []).map((r: any) =>
    [r.name, ...(byProduct ? [r.category_name || ""] : []), num(r.quantity), num(r.net), num(r.vat), num(r.gross), num(r.cost), num(r.profit), num(r.margin_pct), costNote(r) || ""].map(cell).join(";")
  );
  const warn = data?.truncated ? [["Uyarı", TRUNCATED_TEXT].map(cell).join(";")] : [];
  return "﻿" + [...warn, head.join(";"), ...rows].join("\r\n") + "\r\n";
}
