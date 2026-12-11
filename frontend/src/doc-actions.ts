// Belge detayı işlem hiyerarşisi (saf modül; birim testi dev/test-doc-actions.mjs). T-0142 madde 2: satış ve gider faturası.
// Tek ana işlem (açık bakiye varsa Tahsilat al / Ödeme ekle), bağlamsal en çok 3 (Hatırlat · Paylaş · Düzenle; olmayanın yerine
// PDF, bilgiler…), kalanlar "Diğer işlemler" sayfasında, İptal/Sil en altta "Riskli işlemler". İşlev kaldırılmaz; her işlem tek yerde.

export type DocAction =
  | "collect" | "pay" | "officialize" | "remind" | "share" | "edit" | "pdf" | "meta" | "cheque" | "copy"
  | "return" | "dispatch" | "archive" | "unarchive" | "events" | "cancel" | "delete";

export const ACTION_LABELS: Record<DocAction, string> = {
  collect: "Tahsilat al",
  pay: "Ödeme ekle",
  officialize: "Resmileştir",
  remind: "Hatırlat",
  share: "Paylaş",
  edit: "Düzenle",
  pdf: "PDF / Yazdır",
  meta: "Fatura ismi ve bilgiler",
  cheque: "Çek al",
  copy: "Kopyasını oluştur",
  return: "İade oluştur",
  dispatch: "İrsaliye oluştur",
  archive: "Faturayı arşivle",
  unarchive: "Arşivden çıkar",
  events: "Geçmiş",
  cancel: "Faturayı iptal et",
  delete: "Faturayı sil",
};

const PRIMARY: DocAction[] = ["collect", "pay", "officialize"];
const CONTEXT: DocAction[] = ["remind", "share", "edit", "pdf", "meta", "copy", "events"];
const RISKY: DocAction[] = ["cancel", "delete"];
const MORE: DocAction[] = ["collect", "pay", "officialize", "cheque", "remind", "share", "edit", "pdf", "meta", "copy", "return", "dispatch", "archive", "unarchive", "events"];

export function actionLayout(available: DocAction[], maxContextual = 3) {
  const has = new Set(available);
  const primary = PRIMARY.find((a) => has.has(a)) ?? null;
  const contextual = CONTEXT.filter((a) => has.has(a) && a !== primary).slice(0, maxContextual);
  const used = new Set<DocAction>([...(primary ? [primary] : []), ...contextual]);
  const risky = RISKY.filter((a) => has.has(a));
  const more = MORE.filter((a) => has.has(a) && !used.has(a));
  return { primary, contextual, more, risky };
}
