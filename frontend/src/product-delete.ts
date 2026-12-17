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
// changed: listeler yenilenmeli · gone: seçilenlerin hepsi silindi (ayrıntı ekranı kapanır) · remaining: işlenmeyen kimlikler (seçim korunur).
export type DeleteResult = { changed: boolean; gone: boolean; message: string; kind: "success" | "error" | "info"; remaining: string[] };

const BULK = "/products/bulk-delete";
const MAX_BULK = 500; // sunucu sınırı (422 TOO_MANY_PRODUCTS); büyük seçim sırayla parçalanır
const BUSY = "Paraşüt eşitlemesi sürüyor, birkaç dakika sonra yeniden deneyin.";
const CANCELLED: DeleteResult = { changed: false, gone: false, message: "", kind: "info", remaining: [] };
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

// inArchive: Arşiv görünümünden silme (izli ürün silinemez, arşivde kalır). missing: sunucuda zaten yok (404 parça).
type Tally = { deleted: number; archived: number; skipped: any[]; skippedCount: number; missing: number; inArchive: boolean };
const emptyTally = (inArchive = false): Tally => ({ deleted: 0, archived: 0, skipped: [], skippedCount: 0, missing: 0, inArchive });
const touched = (t: Tally) => t.deleted + t.archived + t.skippedCount + t.missing > 0;
const KEPT_ONE = "Bu ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.";

function summary({ deleted, archived, skipped, skippedCount, missing, inArchive }: Tally): DeleteResult {
  const gone = missing ? `${missing} ürün zaten silinmişti.` : "";
  const parts = [
    deleted ? `${deleted} ürün silindi` : "",
    archived && !inArchive ? `${archived} ürün geçmiş kaydı olduğu için arşivlendi` : "",
  ].filter(Boolean);
  const kept = archived && inArchive ? `${archived} ürün geçmiş kaydı olduğu için silinemez; arşivde kalır.` : "";
  const why = [...new Set(skipped.map((x) => String(x?.detail || "")).filter(Boolean))].join(" ");
  const text = [parts.length ? `${parts.join(", ")}.` : "", kept, gone, skippedCount ? `${skippedCount} ürün atlandı: ${why}`.trim() : ""].filter(Boolean).join(" ");
  return {
    changed: true,
    gone: !archived && !skippedCount && deleted + missing > 0,
    message: text || "Ürün silinemedi.",
    kind: deleted || (archived && !inArchive) ? (skippedCount || kept ? "info" : "success") : kept || gone ? "info" : "error",
    remaining: [],
  };
}

function errorText(e: any): string {
  if (e?.code === "MIRROR_BUSY") return BUSY;
  // Yanıt alınamadıysa istek işlenmiş olabilir: liste her durumda yeniden okunur.
  if (!e?.status || e.status >= 500) return `${e?.message || "Ürün silinemedi."} İşlemin sonucu için listeyi kontrol edin.`;
  return e?.message || "Ürün silinemedi.";
}

// Hatada önceki parçaların özeti korunur.
function failed(e: any, tally: Tally, remaining: string[]): DeleteResult {
  const done = touched(tally) ? `${summary(tally).message} Kalan ${remaining.length} ürün silinemedi: ` : "";
  return { changed: true, gone: false, kind: "error", message: done + errorText(e), remaining };
}

// İptal: daha önce yapılan iş varsa o bildirilir, kalanlar seçili kalır.
const stopped = (tally: Tally, remaining: string[]): DeleteResult => (touched(tally) ? { ...summary(tally), gone: false, remaining } : CANCELLED);

// Parçaları sırayla gönderir; ilk hatada durur ve hatalı parça ile sonrasını döndürür.
async function sendChunks(deps: DeleteDeps, ids: string[], detach: boolean, tally: Tally): Promise<{ error: any; remaining: string[] } | null> {
  for (let i = 0; i < ids.length; i += MAX_BULK) {
    const product_ids = ids.slice(i, i + MAX_BULK);
    try {
      const r = await deps.post(BULK, detach ? { product_ids, detach_parasut: true } : { product_ids });
      const skipped = Array.isArray(r?.skipped) ? r.skipped : [];
      tally.deleted += Number(r?.deleted_count || 0);
      tally.archived += Number(r?.archived_count || 0);
      tally.skipped.push(...skipped);
      tally.skippedCount += Number(r?.skipped_count ?? skipped.length);
    } catch (error: any) {
      // 404: parçadaki ürünlerin hiçbiri yok (önceki istek yanıtsız ama işlenmiş olabilir); sonraki parçalar gönderilir.
      if (error?.status === 404) {
        tally.missing += product_ids.length;
        continue;
      }
      return { error, remaining: ids.slice(i) };
    }
  }
  return null;
}

async function detachAndDelete(deps: DeleteDeps, ids: string[], name?: string, tally = emptyTally()): Promise<DeleteResult> {
  const stop = await sendChunks(deps, ids, true, tally);
  if (stop) return failed(stop.error, tally, stop.remaining);
  const out = summary(tally);
  if (ids.length > 1 || tally.deleted + tally.archived + tally.skippedCount > 1 || tally.missing) return out;
  if (tally.deleted) return { ...out, message: "Paraşüt bağlantısı kesildi, ürün silindi." };
  if (tally.archived && tally.inArchive) return { ...out, message: "Paraşüt bağlantısı kesildi. " + KEPT_ONE };
  if (tally.archived) return { ...out, message: "Paraşüt bağlantısı kesildi; geçmiş kaydı olduğu için ürün arşivlendi." };
  return { ...out, message: tally.skipped[0]?.detail || `${name || "Ürün"} silinemedi.` };
}

async function archiveInstead(deps: DeleteDeps, ids: string[], traced: string[], tally: Tally): Promise<DeleteResult> {
  const rest = ids.filter((id) => !traced.includes(id));
  const ok = await deps.confirm({
    title: "Silinemiyor, arşivlensin mi?",
    message:
      (traced.length === 1 ? "Bu ürün stok hareketlerinde ya da belgelerde kullanılmış." : `${traced.length} ürün stok hareketlerinde ya da belgelerde kullanılmış.`) +
      " Arşivlenen ürün listeden kalkar, geçmiş kayıtlar korunur." +
      (rest.length ? ` Kalan ${rest.length} ürün silinir.` : ""),
    confirmLabel: "Arşivle",
  });
  if (!ok) return stopped(tally, ids);
  for (const [i, id] of traced.entries()) {
    try {
      await deps.post(`/products/${id}/archive`, {});
      tally.archived += 1;
    } catch (e) {
      return failed(e, tally, [...traced.slice(i), ...rest]);
    }
  }
  if (rest.length) return deletePlain(deps, rest, undefined, tally);
  const out = summary(tally);
  return tally.archived === 1 && !tally.deleted ? { ...out, message: "Ürün arşivlendi." } : out;
}

// Arşiv görünümünde izli ürün zaten arşivli: sorulmaz, kalanlar silinir.
async function keepArchived(deps: DeleteDeps, ids: string[], traced: string[], tally: Tally): Promise<DeleteResult> {
  const rest = ids.filter((id) => !traced.includes(id));
  tally.archived += traced.length;
  if (rest.length) return deletePlain(deps, rest, undefined, tally);
  const out = summary(tally);
  return tally.archived === 1 && !tally.deleted && !tally.missing && !tally.skippedCount ? { ...out, message: KEPT_ONE } : out;
}

// Düz toplu silme; sonraki parçada da izli ya da aynalı ürün çıkabilir: aynı pencereler yeniden açılır.
async function deletePlain(deps: DeleteDeps, ids: string[], name: string | undefined, tally: Tally): Promise<DeleteResult> {
  const stop = await sendChunks(deps, ids, false, tally);
  if (!stop) return summary(tally);
  return recover(deps, stop.error, stop.remaining, name, tally);
}

async function recover(deps: DeleteDeps, e: any, ids: string[], name: string | undefined, tally: Tally): Promise<DeleteResult> {
  const named: string[] = Array.isArray(e?.data?.product_ids) ? e.data.product_ids.map(String) : [];
  const hit = ids.filter((id) => named.includes(id));
  if (e?.code === "PRODUCT_IN_USE") return (tally.inArchive ? keepArchived : archiveInstead)(deps, ids, hit.length ? hit : ids.slice(0, MAX_BULK), tally);
  if (e?.code === "MIRROR_READ_ONLY")
    return (await deps.confirm(detachAsk(ids.length, hit.length || ids.length, name))) ? detachAndDelete(deps, ids, name, tally) : stopped(tally, ids);
  return failed(e, tally, ids);
}

export async function deleteProducts(
  deps: DeleteDeps,
  { ids, locked, name, archived = false }: { ids: string[]; locked: string[]; name?: string; archived?: boolean }
): Promise<DeleteResult> {
  if (!ids.length) return CANCELLED;
  if (locked.length) return (await deps.confirm(detachAsk(ids.length, locked.length, name))) ? detachAndDelete(deps, ids, name, emptyTally(archived)) : CANCELLED;
  const single = ids.length === 1;
  const ok = await deps.confirm({
    title: single ? "Ürün silinsin mi?" : `${ids.length} ürün silinsin mi?`,
    message: single ? `${name ? `"${name}"` : "Bu ürün"} kalıcı olarak silinsin mi?` : `${ids.length} ürün kalıcı olarak silinir. Bu işlem geri alınamaz.`,
    confirmLabel: "Sil",
    destructive: true,
  });
  if (!ok) return CANCELLED;
  if (!single) return deletePlain(deps, ids, name, emptyTally(archived));
  try {
    const r = await deps.del(`/products/${ids[0]}`);
    // İz silme sırasında oluştuysa sunucu silmez, arşivler (200, archived:true).
    if (r?.archived && archived) return { changed: true, gone: false, message: KEPT_ONE, kind: "info", remaining: [] };
    if (r?.archived) return { changed: true, gone: false, message: "Ürünün geçmiş kaydı olduğu için silinmedi, arşivlendi.", kind: "info", remaining: [] };
    return { changed: true, gone: true, message: "Ürün silindi.", kind: "success", remaining: [] };
  } catch (e: any) {
    if (e?.status === 404) return { changed: true, gone: true, message: "Ürün zaten silinmiş.", kind: "info", remaining: [] };
    return recover(deps, e, ids, name, emptyTally(archived));
  }
}
