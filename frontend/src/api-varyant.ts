// Ürün varyantları uçları (T-0139; sunucu T-0056 /product-groups). Saf dönüşümler src/variants.ts'te.
import { newIdempotencyKey, request } from "./api";
import { catalogRows, groupDetail, type CatalogRow, type VariantProduct } from "./variants";
import { rememberIfMissing } from "./catalogCache";

export async function getGroupedCatalog(token: string, o: { search?: string; skip?: number; limit?: number } = {}): Promise<{ rows: CatalogRow[]; total: number }> {
  const qs = new URLSearchParams();
  if (o.search) qs.set("search", o.search);
  qs.set("skip", String(Math.max(0, o.skip || 0)));
  qs.set("limit", String(o.limit || 30));
  const res = await request<any>(`/product-groups/catalog?${qs.toString()}`, { method: "GET" }, token);
  return { rows: catalogRows(res), total: Number(res?.total) || 0 };
}

export async function getGroup(token: string, id: string) {
  return groupDetail(await request<any>(`/product-groups/${encodeURIComponent(id)}`, { method: "GET" }, token));
}

export async function listGroups(token: string, search: string): Promise<{ id: string; name: string; modelCode: string; variantCount: number }[]> {
  const qs = new URLSearchParams({ limit: "30" });
  if (search) qs.set("search", search);
  const res = await request<any>(`/product-groups?${qs.toString()}`, { method: "GET" }, token);
  return (Array.isArray(res?.items) ? res.items : [])
    .filter((g: any) => g?.id)
    .map((g: any) => ({ id: String(g.id), name: String(g.name || "Ana ürün"), modelCode: String(g.model_code || ""), variantCount: Number(g.variant_count) || 0 }));
}

export async function getSuggestions(token: string): Promise<any[]> {
  const res = await request<any>("/product-groups/suggestions", { method: "GET" }, token);
  return Array.isArray(res?.items) ? res.items : [];
}

export function postJson<T = any>(token: string, path: string, body: unknown, headers?: Record<string, string>) {
  return request<T>(path, { method: "POST", body: JSON.stringify(body), headers }, token);
}

export async function unlinkProduct(token: string, groupId: string, productId: string) {
  return postJson(token, `/product-groups/${encodeURIComponent(groupId)}/unlink`, { product_ids: [productId] });
}

export const generateKey = () => newIdempotencyKey("varyant");

// Varyant kartını ürün ayrıntısına açmadan önce önbelleğe koyar (ayrıntı ekranı önbellekten açılır).
export function rememberVariant(v: VariantProduct) {
  rememberIfMissing({ id: v.id, name: v.name, sku: v.sku || undefined, barcode: v.barcode || undefined, image_url: v.imageUrl || undefined, stock: v.stock, reserved: 0, onHand: v.stock, price: v.price, channelStocks: [], channelPrices: [] });
}

// Bağla/özellik ekranında yazılınca ürün kartı odağa dönüşte bağ bilgisini yeniden okur.
let variantChanged = false;
export function markVariantChanged() {
  variantChanged = true;
}
export function consumeVariantChanged() {
  const v = variantChanged;
  variantChanged = false;
  return v;
}
