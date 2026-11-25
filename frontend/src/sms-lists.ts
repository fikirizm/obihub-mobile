// NetGSM kayıtlı alıcı listeleri (saf modül; birim testi dev/test-sms-lists.mjs). Canlı 0eb54ea0c; sözleşme
// docs/mobil-oturum-icin-notlar.md "NetGSM kayıtlı alıcı listeleri (25 Kas 2026)". Uçlar /netgsm/lists (GET, POST {name, members?},
// GET/PATCH/DELETE /{id}, POST /{id}/members, POST /{id}/members/remove {phones}); kampanya `recipients` YERİNE `list_id` alabilir.
// Sınırlar: firma başına 50 liste, liste başına 5.000 kişi.

export const MAX_LISTS = 50;
export const MAX_MEMBERS = 5000;
export type SmsList = { id: string; name: string; count: number; created_at?: string; updated_at?: string };
export type SmsMember = { phone: string; name?: string; source?: string };

const nf = (n: number) => String(Math.trunc(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export function listNameProblem(name: string): string | null {
  const v = String(name || "").trim();
  if (!v) return "Liste adı boş olamaz.";
  if (v.length > 80) return "Liste adı en çok 80 karakter olabilir.";
  return null;
}

export function listCampaignBody(requestId: string, text: string, commercial: boolean, iys: string, consent: boolean, listId: string) {
  return { request_id: requestId, text, commercial, iys_filter: commercial ? iys : "NONE", consent_ack: commercial ? consent : false, list_id: listId };
}

export const membersFromSelection = (sel: Record<string, string>): SmsMember[] => Object.entries(sel).map(([phone, name]) => ({ phone, name }));

export function addResultView(r: any, listName: string): { tone: "success" | "info" | "warning"; text: string } {
  const added = Number(r?.added) || 0;
  const already = Number(r?.already) || 0;
  const invalid = Number(r?.invalid) || 0;
  const skipped = Number(r?.skipped) || 0;
  const parts = [
    added ? `${nf(added)} kişi eklendi` : "yeni kişi eklenmedi",
    already ? `${nf(already)} kişi zaten listedeydi` : "",
    invalid ? `${nf(invalid)} numara geçersiz` : "",
    skipped ? `${nf(skipped)} kişi liste sınırı (${nf(MAX_MEMBERS)}) nedeniyle eklenemedi` : "",
  ].filter(Boolean);
  const tone = skipped || r?.limit_reached ? "warning" : added ? "success" : "info";
  return { tone, text: `${listName}: ${parts.join(" · ")}. Listede ${nf(Number(r?.count) || 0)} kişi.` };
}

const TEXT: Record<string, string> = {
  INVALID_LIST_NAME: "Liste adı 1–80 karakter olmalı.",
  LIST_NAME_TAKEN: "Bu adla bir liste zaten var. Başka bir ad girin.",
  LIST_LIMIT: `En çok ${MAX_LISTS} liste oluşturulabilir. Kullanmadığınız bir listeyi silin.`,
  LIST_EMPTY: "Seçilen liste boş. Önce listeye kişi ekleyin.",
  LIST_NOT_FOUND: "Liste bulunamadı; silinmiş olabilir.",
};
export function listErrorText(e: any, fallback = "İşlem tamamlanamadı."): string {
  const code = String(e?.code || "");
  if (code === "LIST_FULL") {
    const skipped = Number(e?.data?.skipped) || 0;
    return `Liste dolu (${nf(MAX_MEMBERS)} kişi).${skipped ? ` ${nf(skipped)} kişi eklenemedi.` : ""}`;
  }
  if (TEXT[code]) return TEXT[code];
  const m = typeof e?.message === "string" ? e.message.trim() : "";
  return m && !/^Sunucu hatası/.test(m) ? m : fallback;
}

const fold = (v: unknown) =>
  String(v ?? "").replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").trim();
const national = (v: unknown) => {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("90") && d.length > 2) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
};
export function filterMembers<T extends SmsMember>(members: T[], query: string): T[] {
  const q = String(query || "").trim();
  if (!q) return members;
  if (/^[\d\s+()\-.]+$/.test(q)) {
    const d = national(q);
    return d ? members.filter((m) => national(m.phone).includes(d)) : members;
  }
  const f = fold(q);
  return members.filter((m) => fold(m.name).includes(f));
}

export function listSub(l: { count?: number; updated_at?: string }): string {
  const c = Number(l?.count) || 0;
  if (!c) return "Boş liste";
  const t = Date.parse(String(l?.updated_at || ""));
  if (!Number.isFinite(t)) return `${nf(c)} kişi`;
  const d = new Date(t + 3 * 3600 * 1000);
  return `${nf(c)} kişi · ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
