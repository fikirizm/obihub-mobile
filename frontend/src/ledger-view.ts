// Cari ekstre görünümü (T-0066 / T-0060). Sunucu /customers/{id}/ledger satırı: reversed (iptal edilmiş asıl kayıt), kind "reversal" +
// reverses_entry_id (ters kayıt), source_type/source_id (kaynak belge). Web ekstresi gibi iptal ve ters kayıt varsayılan gizli.
export type LedgerLike = {
  id?: string; debit?: number; credit?: number; balance?: number; currency?: string;
  reversed?: boolean; cancelled?: boolean; kind?: string; reverses_entry_id?: string | null;
  source_type?: string | null; source_id?: string | null;
};

export function isCancelledRow(r: LedgerLike): boolean {
  return r.cancelled === true || r.reversed === true || r.kind === "reversal" || Boolean(r.reverses_entry_id);
}

export const cancelledCount = (rows: LedgerLike[]) => rows.filter(isCancelledRow).length;

// Satırlar en yeni önce. Gizliyken çift (asıl + ters kayıt) çıkar; kalan satırların bakiyesi para birimi başına eskiden yeniye yeniden yürür:
// bakiye' = sunucu bakiyesi − o satıra kadar gizlenen satırların net etkisi (yüklenen en eski satırdan başlayarak).
export function visibleLedger<T extends LedgerLike>(rows: T[], showCancelled: boolean): T[] {
  if (showCancelled || !rows.some(isCancelledRow)) return rows;
  const hiddenNet: Record<string, number> = {};
  const out: T[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const cur = String(r.currency || "TRY").toUpperCase();
    if (isCancelledRow(r)) {
      hiddenNet[cur] = Math.round(((hiddenNet[cur] || 0) + Number(r.debit || 0) - Number(r.credit || 0)) * 100) / 100;
      continue;
    }
    out.push(r.balance == null ? r : { ...r, balance: Math.round((Number(r.balance) - (hiddenNet[cur] || 0)) * 100) / 100 });
  }
  return out.reverse();
}

// Satırdan kaynağa: yalnız mobilde ekranı olan türler. Diğerleri (açılış, tahsilat, ödeme, virman, içe aktarma, Paraşüt) bağlantısız.
export function sourceTarget(r: LedgerLike): { pathname: string; params: { id: string }; label: string } | null {
  const id = r.source_id ? String(r.source_id) : "";
  if (!id) return null;
  if (r.source_type === "invoice") return { pathname: "/local-invoices/[id]", params: { id }, label: "Faturayı aç" };
  if (r.source_type === "pos_sale") return { pathname: "/pos-receipts/[id]", params: { id }, label: "Satış fişini aç" };
  return null;
}
