// Gelen faturaları toplu içeri alma (T-0086; web components/incoming/bulkImportModel.js). Uçlar: /incoming-invoices/bulk-import/*.
// Karar tedarikçi (VKN) başınadır: gider ya da stok alışı (depo zorunlu). Tutar/KDV burada hesaplanmaz.

export const BULK = "/incoming-invoices/bulk-import";
export type Decision = { mode?: "expense" | "stock"; warehouse_id?: string | null; expense_category_id?: string | null };
export type Edits = Record<string, Decision>;
export const SOURCE_LABEL: Record<string, string> = { request: "Seçtiğiniz karar", remembered: "Hatırlanan karar", default: "Varsayılan: gider" };

export function effectiveDecision(s: any, edits: Edits): Decision & { mode: "expense" | "stock" } {
  const e = edits?.[s.supplier_tax_no];
  const base: Decision = s.decision || {};
  const mode = e?.mode || base.mode || "expense";
  const warehouse_id = mode === "stock" ? (e && "warehouse_id" in e ? e.warehouse_id : base.warehouse_id) || null : null;
  return { mode, warehouse_id, expense_category_id: e?.expense_category_id ?? base.expense_category_id ?? null };
}
// İstekte yalnız kullanıcının dokunduğu tedarikçiler gider (diğerleri hatırlanan/varsayılanla kalır).
export function requestDecisions(suppliers: any[], edits: Edits) {
  const out: Edits = {};
  (suppliers || []).forEach((s) => {
    if (!(s.supplier_tax_no in edits)) return;
    const d = effectiveDecision(s, edits);
    out[s.supplier_tax_no] = { mode: d.mode, ...(d.mode === "stock" ? { warehouse_id: d.warehouse_id } : {}), ...(d.expense_category_id ? { expense_category_id: d.expense_category_id } : {}) };
  });
  return out;
}
export const missingWarehouse = (suppliers: any[], edits: Edits) =>
  (suppliers || []).filter((s) => {
    const d = effectiveDecision(s, edits);
    return d.mode === "stock" && !d.warehouse_id;
  });
export const supplierTitle = (s: any): string => s.supplier_name || (s.supplier_tax_no ? `VKN ${s.supplier_tax_no}` : "Tedarikçi bilgisi yok");
export function amountsText(amounts: Record<string, string> | undefined) {
  const parts = Object.entries(amounts || {}).map(([cur, v]) => {
    const [i, d = ""] = String(v).split(".");
    return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${(d + "00").slice(0, 2)} ${cur === "TRY" ? "₺" : cur}`;
  });
  return parts.join(" + ") || "—";
}

// Her onay çağrısı en çok 20 belge işler; aynı gövdeyle sürer. İlerleme durursa döngü kesilir.
export async function runApply(post: () => Promise<any>, onView: (v: any) => void): Promise<{ view: any; stuck: boolean }> {
  let view = await post();
  onView(view);
  while (view.remaining > 0 && view.state !== "done") {
    const before = Number(view.processed) || 0;
    view = await post();
    onView(view);
    if ((Number(view.processed) || 0) <= before && view.remaining > 0 && view.state !== "done") return { view, stuck: true };
  }
  return { view, stuck: false };
}
export const STUCK_TEXT = "İşlem ilerlemiyor. Biraz sonra “Devam et” ile sürdürün ya da kapatıp kalan faturaları tek tek içeri alın.";

const ITEM: Record<string, string> = {
  imported: "İçeri alındı",
  already_imported: "Zaten içeri alınmıştı",
  needs_review: "İnceleme gerekli: faturayı açıp tek tek içeri alın",
  failed: "İçeri alınamadı; tekrar deneyin",
  not_found: "Gelen kutusunda bulunamadı",
};
const UNDO: Record<string, string> = { undone: "Geri alındı", undo_blocked: "Geri alınamadı (ödeme ya da eşleştirme var)" };
export const itemText = (it: any): string => UNDO[it?.undo_status] || ITEM[it?.status] || "Bilinmiyor";

export function jobLine(job: any) {
  const n = (k: string) => Number(job?.counts?.[k]) || 0;
  const undone = (job?.items || []).filter((i: any) => i.undo_status === "undone").length;
  const failed = n("failed") + n("not_found");
  return [
    `${n("imported")} fatura içeri alındı`,
    n("already_imported") ? `${n("already_imported")} zaten alınmıştı` : "",
    n("needs_review") ? `${n("needs_review")} inceleme gerekli` : "",
    failed ? `${failed} alınamadı` : "",
    job?.undone_at || undone ? `${undone} geri alındı` : "",
  ].filter(Boolean).join(" · ");
}
export const canUndo = (job: any) => Number(job?.counts?.imported) > 0 && !job?.undone_at && job?.state === "done";

export function bulkErrorText(err: any, fallback = "İşlem yapılamadı. Biraz sonra yeniden deneyin.") {
  if (err?.code === "BULK_EMPTY") return "İçeri alınacak işlenmemiş fatura yok.";
  if (err?.status === 404) return "Bu kaynak için toplu içeri alma açık değil.";
  const m = typeof err?.message === "string" ? err.message.trim() : "";
  return m && !/^Sunucu hatası/.test(m) ? m : fallback;
}
