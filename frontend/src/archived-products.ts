// T-0229 / T-0170: Ürün listesinin okuduğu /parasut/product-stock arşivliyi süzmez (web listesi istemcide süzer).
// Arşivli kimlikler /products?archived=only ucundan aynı aramayla okunur.
export const ARCHIVED_PAGE = 500;

export async function archivedIds(get: (path: string) => Promise<unknown>, search = ""): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let skip = 0; skip < ARCHIVED_PAGE * 20; skip += ARCHIVED_PAGE) {
    const qs = new URLSearchParams({ archived: "only", limit: String(ARCHIVED_PAGE), skip: String(skip) });
    if (search) qs.set("search", search);
    const rows = await get(`/products?${qs.toString()}`);
    if (!Array.isArray(rows)) break;
    rows.forEach((r: any) => ids.add(String(r.id)));
    if (rows.length < ARCHIVED_PAGE) break;
  }
  return ids;
}
