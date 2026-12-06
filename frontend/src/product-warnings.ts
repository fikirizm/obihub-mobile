// Ürün oluşturma/düzenleme yanıtındaki mükerrer uyarısı (T-0066 / T-0062). Uyarı yazmayı engellemez; kayıt yapılmıştır.
// BARCODE_DUPLICATE: barkod başka üründe (existing_*). NAME_SIMILAR: normalize ad aynı (öneri; similar[] en çok 5).
export type DuplicateNotice = { title: string; message: string; existingId: string };

type Warning = { code?: string; existing_id?: string; existing_name?: string; existing_sku?: string; similar?: unknown[] };

export function duplicateNotice(warnings: unknown): DuplicateNotice | null {
  if (!Array.isArray(warnings)) return null;
  const list = warnings.filter((w): w is Warning => Boolean(w) && typeof w === "object");
  const bc = list.find((w) => w.code === "BARCODE_DUPLICATE" && w.existing_id);
  if (bc) {
    const who = bc.existing_name ? `${bc.existing_name}${bc.existing_sku ? ` (${bc.existing_sku})` : ""}` : "Başka bir ürün";
    return { title: "Aynı barkod başka üründe", message: `${who} aynı barkodu kullanıyor. Aynı ürünse yenisini kullanmayın; mevcut ürünü açabilirsiniz.`, existingId: String(bc.existing_id) };
  }
  const sim = list.find((w) => w.code === "NAME_SIMILAR" && w.existing_id);
  if (sim) {
    const more = Array.isArray(sim.similar) ? sim.similar.length - 1 : 0;
    const first = sim.existing_name || "Başka bir ürün";
    return { title: "Benzer adlı ürün var", message: `${first}${more > 0 ? ` ve ${more} ürün daha` : ""} benzer adlı. Aynı ürünse mükerrer kayıt açmış olabilirsiniz.`, existingId: String(sim.existing_id) };
  }
  return null;
}
