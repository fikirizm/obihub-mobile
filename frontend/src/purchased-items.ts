// Cari kartı "Aldığı ürünler" (T-0066 / T-0062): GET /customers/{id}/purchased-items. Sayılar dize; satır toplamı KDV dahil.
// Satış faturası + cariye bağlı POS satışı kalemleri; tutar hesaplanmaz, sunucudan gelir.

export type PurchasedItem = {
  date: string; source_type: string; source_id: string; document_no: string; product_id: string | null; name: string; unit: string;
  quantity: string; unit_price: string; line_total: string; currency: string;
};
export type PurchasedSummary = { product_id: string | null; name: string; currency: string; quantity: string; total: string; line_count: number; last_date: string };
export type Purchased = { total: number; page: number; truncated: boolean; items: PurchasedItem[]; summary: PurchasedSummary[] };

export function purchasedPath(customerId: string, o: { page?: number; perPage?: number; dateFrom?: string; dateTo?: string; productId?: string }): string {
  const q = [`page=${o.page || 1}`, `per_page=${o.perPage || 50}`];
  if (o.dateFrom) q.push(`date_from=${o.dateFrom}`);
  if (o.dateTo) q.push(`date_to=${o.dateTo}`);
  if (o.productId) q.push(`product_id=${encodeURIComponent(o.productId)}`);
  return `/customers/${encodeURIComponent(customerId)}/purchased-items?${q.join("&")}`;
}

// "all" | "30" | "90" | "365" (gün) → başlangıç günü (YYYY-AA-GG) ya da tümü için undefined.
export function periodFrom(period: string, today: string): string | undefined {
  const days = Number(period);
  if (!Number.isFinite(days) || days <= 0) return undefined;
  const d = new Date(`${today}T00:00:00Z`);
  if (days === 365) d.setUTCFullYear(d.getUTCFullYear() - 1);
  else d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const s = (v: unknown) => (v == null ? "" : String(v));
export function parsePurchased(d: any): Purchased {
  const items = (Array.isArray(d?.items) ? d.items : []).map((x: any) => ({
    date: s(x?.date), source_type: s(x?.source_type), source_id: s(x?.source_id), document_no: s(x?.document_no), product_id: x?.product_id ? s(x.product_id) : null,
    name: s(x?.name), unit: s(x?.unit), quantity: s(x?.quantity), unit_price: s(x?.unit_price), line_total: s(x?.line_total), currency: s(x?.currency) || "TRY",
  }));
  const summary = (Array.isArray(d?.summary) ? d.summary : []).map((x: any) => ({
    product_id: x?.product_id ? s(x.product_id) : null, name: s(x?.name), currency: s(x?.currency) || "TRY", quantity: s(x?.quantity), total: s(x?.total),
    line_count: Number(x?.line_count) || 0, last_date: s(x?.last_date),
  }));
  return { total: Number(d?.total) || 0, page: Number(d?.page) || 1, truncated: d?.truncated === true, items, summary };
}

export function itemSubtitle(
  i: { date?: string; document_no?: string; quantity?: string; unit?: string; unit_price?: string; currency?: string },
  money: (v: string, cur: string) => string,
  fmtDate: (d: string) => string
): string {
  const qty = [i.quantity, i.unit].filter(Boolean).join(" ");
  return [i.date ? fmtDate(i.date) : "", i.document_no, `${qty} × ${money(s(i.unit_price), s(i.currency) || "TRY")}`].filter(Boolean).join(" · ");
}

// Kaynak belgeye bağ (ledger-view.sourceTarget ile aynı kural; testte modül içe aktarılamadığı için burada).
export function itemTarget(i: { source_type?: string; source_id?: string }): { pathname: string; params: { id: string }; label: string } | null {
  const id = i.source_id ? String(i.source_id) : "";
  if (!id) return null;
  if (i.source_type === "invoice") return { pathname: "/local-invoices/[id]", params: { id }, label: "Faturayı aç" };
  if (i.source_type === "pos_sale") return { pathname: "/pos-receipts/[id]", params: { id }, label: "Satış fişini aç" };
  return null;
}
