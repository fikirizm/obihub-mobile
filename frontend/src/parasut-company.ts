// T-0120: Paraşüt çok firmalı hesapta firma seçimi / değiştirme (saf modül; testi dev/test-parasut-company.mjs).
// Web ParasutCompanyPicker.jsx ile aynı sözleşme: GET /parasut/companies, POST /parasut/companies/select {company_id, confirm}.
// Veri varken sunucu 409 PARASUT_COMPANY_SWITCH_CONFIRM ile açık onay ister; kayıt silinmez. Yetki kararı sunucudadır (can_change).

export const CONFIRM_CODE = "PARASUT_COMPANY_SWITCH_CONFIRM";
export const FALLBACK_CONFIRM = "Önceki firmadan alınan kayıtlar silinmez; yeni firmanın kayıtları ayrıca alınır.";
export const CONFIRM_DETAIL =
  "Önceki firmanın faturaları, carileri ve gelen faturaları ObiHub'da kalır; yeni firmanın kayıtlarıyla karışmaz. Ürün ve cari eşleştirmeleri yeni firmada yeniden kurulur.";
export const NO_PERMISSION = "Verisi olan Paraşüt bağlantısında firmayı yalnız firma sahibi ya da yönetici değiştirebilir.";
export const PENDING_TEXT =
  "Paraşüt hesabınızda birden çok firma var. ObiHub'ın faturaları, carileri ve gelen faturaları alacağı firmayı seçin. Seçiminizi sonradan buradan değiştirebilirsiniz.";

export type CompaniesResponse = {
  selected_company_id?: string | null;
  selected_company_name?: string | null;
  selection_required?: boolean;
  companies?: { id: string; name?: string; is_selected?: boolean }[];
  has_data?: boolean;
  can_change?: boolean;
  confirm_message?: string;
};

export type CompanyState =
  | { kind: "none" }
  | { kind: "pending"; subtitle: string }
  | { kind: "connected"; subtitle: string; companyId: string };

// /settings/accounting yanıtından Paraşüt bağlantısının firma durumu.
export function parasutCompanyState(acc: any): CompanyState {
  const ps = acc?.parasut;
  if (!ps) return { kind: "none" };
  if (ps.company_selection_required || ps.status === "company_selection")
    return { kind: "pending", subtitle: "Seçim bekleniyor: çalışılacak Paraşüt firmasını seçin" };
  if (ps.connected || ps.status === "connected") {
    const id = String(ps.company_id || "");
    const subtitle = [ps.company_name, id && `Firma no: ${id}`].filter(Boolean).join(" · ") || "Bağlı";
    return { kind: "connected", subtitle, companyId: id };
  }
  return { kind: "none" };
}

export function companyOptions(data: CompaniesResponse | null | undefined, currentId: string) {
  const rows = Array.isArray(data?.companies) ? data!.companies! : [];
  return rows.map((c) => {
    const id = String(c.id);
    const current = Boolean(currentId) && id === currentId;
    return { id, title: c.name || `Firma #${id}`, hint: current ? `Şu an bağlı · Firma no: ${id}` : `Firma no: ${id}`, current };
  });
}

export function canSubmit({ pending, value, currentId, data }: { pending: boolean; value: string; currentId: string; data: CompaniesResponse | null | undefined }) {
  if (!value) return false;
  if (pending) return true;
  return value !== currentId && data?.can_change !== false;
}

export function selectError(e: any): { confirm: boolean; message: string } {
  if (e?.code === CONFIRM_CODE) return { confirm: true, message: e?.message || FALLBACK_CONFIRM };
  return { confirm: false, message: e?.message || "Paraşüt firması kaydedilemedi." };
}
