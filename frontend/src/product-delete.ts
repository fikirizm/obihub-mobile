// T-0239 (web T-0179): ürün silme akışı (saf modül; birim testi dev/test-product-delete.mjs). Onay, POST ve DELETE dışarıdan verilir.
// Paraşüt kalemi varsa TEK pencere + TEK istek (POST /products/bulk-delete, detach_parasut: true); yoksa düz silme,
// izi olan ürün (PRODUCT_IN_USE) için "Arşivle" önerisi.
import type { CatalogProduct } from "./types";

type Ask = { title: string; message: string; confirmLabel: string; destructive?: boolean };
export type DeleteDeps = {
  confirm: (options: Ask) => Promise<boolean>;
  post: (path: string, body: unknown) => Promise<any>;
  del: (path: string) => Promise<any>;
};
// changed: listeler yenilenmeli · gone: seçilenlerin hepsi silindi (ayrıntı ekranı kapanır).
export type DeleteResult = { changed: boolean; gone: boolean; message: string; kind: "success" | "error" | "info" };

const BULK = "/products/bulk-delete";
const CANCELLED: DeleteResult = { changed: false, gone: false, message: "", kind: "info" };

// Web lib/mirror.mirrorOf(row).readOnly ile aynı: ayrılmış kart artık ObiHub'ındır.
export function isParasutLocked(row: any): boolean {
  const mirror = row?.mirror && typeof row.mirror === "object" ? row.mirror : null;
  if (mirror?.state === "detached") return false;
  const byKey = typeof row?.ext_key === "string" && row.ext_key.startsWith("parasut:");
  if (!(byKey || mirror?.provider === "parasut" || row?.source_kind === "parasut")) return false;
  return row.read_only === true || (row.read_only === undefined && (byKey || row.source_kind === "parasut"));
}

// Seçimdeki Paraşüt kalemleri; tek okuma (/products süzgeçsiz: en çok 5000, arşiv dahil). Okunamazsa sunucu 409 ile korur.
export async function lockedIds(get: (path: string) => Promise<unknown>, ids: string[]): Promise<string[]> {
  try {
    const rows = await get("/products");
    if (!Array.isArray(rows)) return [];
    const wanted = new Set(ids);
    return rows.filter((r: any) => wanted.has(String(r?.id)) && isParasutLocked(r)).map((r: any) => String(r.id));
  } catch {
    return [];
  }
}

export function archivedRow(p: any): CatalogProduct {
  return {
    id: String(p.id), name: String(p.name || "Ürün"), sku: p.sku || undefined, barcode: p.barcode || undefined, image_url: p.image_url || undefined,
    stock: Number(p.stock || 0), price: Number(p.price || 0), channelStocks: [], channelPrices: [],
  };
}

function detachAsk(total: number, locked: number, name?: string): Ask {
  const head =
    total === 1
      ? `${name ? `"${name}"` : "Bu ürün"} Paraşüt'ten geliyor.`
      : locked < total
        ? `Seçilenlerden ${locked} ürün Paraşüt'ten geliyor.`
        : `Seçilen ${total} ürün Paraşüt'ten geliyor.`;
  return {
    title: "Bağlantı kesilip silinsin mi?",
    message:
      `${head} Paraşüt'teki kayıt silinmez ve ürün ObiHub'a yeniden gelmez. Stok hareketi ya da belgesi olan ürün silinmez, arşivlenir.` +
      (total > locked ? ` Seçili ${total} ürünün tamamına uygulanır.` : ""),
    confirmLabel: "Bağlantıyı kes ve sil",
    destructive: true,
  };
}

function summary(deleted: number, archived: number, skipped: any[], skippedCount: number): DeleteResult {
  const parts = [deleted ? `${deleted} ürün silindi` : "", archived ? `${archived} ürün geçmiş kaydı olduğu için arşivlendi` : ""].filter(Boolean);
  const why = [...new Set(skipped.map((x) => String(x?.detail || "")).filter(Boolean))].join(" ");
  const text = [parts.length ? `${parts.join(", ")}.` : "", skippedCount ? `${skippedCount} ürün atlandı: ${why}`.trim() : ""].filter(Boolean).join(" ");
  return {
    changed: true,
    gone: !archived && !skippedCount && deleted > 0,
    message: text || "Ürün silinemedi.",
    kind: !parts.length ? "error" : skippedCount ? "info" : "success",
  };
}

const failed = (e: any): DeleteResult => ({
  // Yanıt alınamadıysa istek işlenmiş olabilir: liste her durumda yeniden okunur.
  changed: true, gone: false, kind: "error",
  message: !e?.status || e.status >= 500 ? `${e?.message || "Ürün silinemedi."} İşlemin sonucu için listeyi kontrol edin.` : e?.message || "Ürün silinemedi.",
});

async function detachAndDelete(deps: DeleteDeps, ids: string[], name?: string): Promise<DeleteResult> {
  try {
    const r = await deps.post(BULK, { product_ids: ids, detach_parasut: true });
    const skipped = Array.isArray(r?.skipped) ? r.skipped : [];
    const out = summary(Number(r?.deleted_count || 0), Number(r?.archived_count || 0), skipped, Number(r?.skipped_count || 0));
    if (ids.length > 1) return out;
    if (r?.deleted_count) return { ...out, message: "Paraşüt bağlantısı kesildi, ürün silindi." };
    if (r?.archived_count) return { ...out, message: "Paraşüt bağlantısı kesildi; geçmiş kaydı olduğu için ürün arşivlendi." };
    return { ...out, message: skipped[0]?.detail || `${name || "Ürün"} silinemedi.` };
  } catch (e) {
    return failed(e);
  }
}

async function archiveInstead(deps: DeleteDeps, ids: string[], traced: string[]): Promise<DeleteResult> {
  const rest = ids.filter((id) => !traced.includes(id));
  const ok = await deps.confirm({
    title: "Silinemiyor, arşivlensin mi?",
    message:
      (ids.length === 1 ? "Bu ürün stok hareketlerinde ya da belgelerde kullanılmış." : `${traced.length} ürün stok hareketlerinde ya da belgelerde kullanılmış.`) +
      " Arşivlenen ürün listeden kalkar, geçmiş kayıtlar korunur." +
      (rest.length ? ` Kalan ${rest.length} ürün silinir.` : ""),
    confirmLabel: "Arşivle",
  });
  if (!ok) return CANCELLED;
  let archived = 0;
  try {
    for (const id of traced) {
      await deps.post(`/products/${id}/archive`, {});
      archived += 1;
    }
    let deleted = 0;
    if (rest.length) deleted = Number((await deps.post(BULK, { product_ids: rest }))?.deleted_count || 0);
    if (ids.length === 1) return { changed: true, gone: false, message: "Ürün arşivlendi.", kind: "success" };
    return summary(deleted, archived, [], 0);
  } catch (e: any) {
    const out = failed(e);
    return archived ? { ...out, message: `${archived} ürün arşivlendi, işlem tamamlanamadı: ${out.message}` } : out;
  }
}

export async function deleteProducts(deps: DeleteDeps, { ids, locked, name }: { ids: string[]; locked: string[]; name?: string }): Promise<DeleteResult> {
  if (!ids.length) return CANCELLED;
  if (locked.length) return (await deps.confirm(detachAsk(ids.length, locked.length, name))) ? detachAndDelete(deps, ids, name) : CANCELLED;
  const single = ids.length === 1;
  const ok = await deps.confirm({
    title: single ? "Ürün silinsin mi?" : `${ids.length} ürün silinsin mi?`,
    message: single ? `${name ? `"${name}"` : "Bu ürün"} kalıcı olarak silinsin mi?` : `${ids.length} ürün kalıcı olarak silinir. Bu işlem geri alınamaz.`,
    confirmLabel: "Sil",
    destructive: true,
  });
  if (!ok) return CANCELLED;
  try {
    if (single) {
      await deps.del(`/products/${ids[0]}`);
      return { changed: true, gone: true, message: "Ürün silindi.", kind: "success" };
    }
    const r = await deps.post(BULK, { product_ids: ids });
    return summary(Number(r?.deleted_count || ids.length), 0, [], 0);
  } catch (e: any) {
    const named: string[] = Array.isArray(e?.data?.product_ids) ? e.data.product_ids.map(String) : [];
    const hit = ids.filter((id) => named.includes(id));
    if (e?.code === "PRODUCT_IN_USE") return archiveInstead(deps, ids, hit.length ? hit : ids);
    if (e?.code === "MIRROR_READ_ONLY")
      return (await deps.confirm(detachAsk(ids.length, hit.length || ids.length, name))) ? detachAndDelete(deps, ids, name) : CANCELLED;
    return failed(e);
  }
}
