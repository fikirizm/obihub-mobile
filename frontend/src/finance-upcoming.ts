// Finans "Yaklaşan vadeler" satırı (T-0066 / T-0061). Faturasız bakiye (açılış, geçmiş hareket, açık hesap kasa satışı, virman, cari bakiyesi)
// belge taşımaz; sunucu source_type verir. Tutarlar sunucudan gelir, burada hesap yok.
const SOURCE_LABEL: Record<string, string> = {
  opening: "Açılış bakiyesi",
  import_mov: "Geçmiş hareket",
  pos_sale: "Kasa satışı (açık hesap)",
  party_transfer: "Cari virmanı",
  party_balance: "Cari bakiyesi",
};
export function upcomingSubtitle(u: { kind?: string; source_type?: string | null }, dateText: string, overdue: boolean): string {
  const src = u.source_type ? SOURCE_LABEL[u.source_type] : undefined;
  return [u.kind === "receivable" ? "Alacak" : "Borç", src, dateText || "Vadesiz"].filter(Boolean).join(" · ") + (overdue ? " · vadesi geçti" : "");
}

// T-0075: faturasız kalem (belge yok, source_type var) cari kartını açar. Kart kimliği customer_id'dir; defter party_id'si değil.
export function upcomingTarget(u: { source_type?: string | null; customer_id?: string | null; title?: string }) {
  if (!u.source_type || !u.customer_id) return null;
  return { pathname: "/customers/[id]", params: { id: String(u.customer_id), name: String(u.title || "Cari"), ledger: "1", origin: "customers" } };
}
