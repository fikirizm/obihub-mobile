// BizimHesap aktarım kartı kuralları (saf modül; birim testi dev/test-bizimhesap-transfer.mjs). BizimHesap Yayın A (28 Kas 2026).
// Web: components/sales/BizimHesapTransferCard.jsx. BizimHesap'ta fatura listesi API'si olmadığı için sonucu belirsiz aktarım (zaman
// aşımı, 5xx, guid'siz yanıt) ObiHub'ca doğrulanamaz: fatura kilitli kalır, kendiliğinden yeniden gönderilmez; kullanıcı BizimHesap
// panelinde kontrol edip POST /local-invoices/{id}/bizimhesap-resolve {outcome: "created"|"not_created", guid?} ile işaretler.
// Alanlar: bizimhesap_state (transferred|uncertain), bizimhesap_invoice_guid, bizimhesap_invoice_url, bizimhesap_transferred_at,
// bizimhesap_verified_manually, bizimhesap_warning, officialize_lock. BizimHesap firm_id sırdır: hiçbir yerde gösterilmez.

const STALE_CREATING_MS = 10 * 60 * 1000; // sunucu CREATING_STALE_SECONDS
const GUID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const TR = 3 * 3600 * 1000;
const pad = (x: number) => String(x).padStart(2, "0");

export function bizimhesapUncertain(inv: any, now = Date.now()): boolean {
  if (!inv || inv.bizimhesap_invoice_guid) return false;
  if (inv.bizimhesap_state === "uncertain") return true;
  const lock = inv.officialize_lock;
  if (!lock || lock.provider !== "bizimhesap" || lock.phase !== "creating") return false;
  const at = Date.parse(lock.creating_at || lock.at || "");
  return Number.isFinite(at) && now - at > STALE_CREATING_MS;
}
export const bizimhesapTransferred = (inv: any) => Boolean(inv?.bizimhesap_invoice_guid) || inv?.bizimhesap_state === "transferred";

const safeUrl = (u: unknown) => (typeof u === "string" && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim() : null);
// Eski kayıtlardaki "aktarildi:{id}" ObiHub'ın yazdığı yer tutucudur, BizimHesap kimliği değildir.
const realGuid = (g: unknown) => (typeof g === "string" && g.trim() && !g.startsWith("aktarildi:") ? g.trim() : null);
function dateTime(s: unknown): string | null {
  const t = Date.parse(String(s || ""));
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + TR);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export const UNCERTAIN_NOTE =
  "BizimHesap'ta oluşup oluşmadığı doğrulanamadı. BizimHesap panelinde Satışlar'dan kontrol edin. Mükerrer kayıt olmaması için fatura kendiliğinden yeniden gönderilmez; kontrol ettikten sonra aşağıdan işaretleyin.";

export type TransferView = {
  uncertain: boolean;
  state: string;
  sub: string;
  facts: [string, string][];
  url: string | null;
  warning: string | null;
  note: string | null;
};

export function transferView(inv: any, now = Date.now()): TransferView | null {
  const uncertain = bizimhesapUncertain(inv, now);
  if (!uncertain && !bizimhesapTransferred(inv)) return null;
  const facts = uncertain
    ? []
    : ([
        ["BizimHesap kimliği", realGuid(inv.bizimhesap_invoice_guid)],
        ["Aktarım tarihi", dateTime(inv.bizimhesap_transferred_at)],
        ["Doğrulama", inv.bizimhesap_verified_manually ? "BizimHesap panelinden elle doğrulandı" : null],
      ].filter(([, v]) => v) as [string, string][]);
  const warning = !uncertain && typeof inv.bizimhesap_warning === "string" && inv.bizimhesap_warning.trim() ? inv.bizimhesap_warning.trim() : null;
  return {
    uncertain,
    state: uncertain ? "Sonuç belirsiz" : "Aktarıldı",
    sub: uncertain ? "Aktarımın sonucu bilinmiyor." : "Fatura BizimHesap'a aktarıldı. e-Fatura/e-Arşiv gönderimi BizimHesap panelinden yapılır.",
    facts,
    url: uncertain ? null : safeUrl(inv.bizimhesap_invoice_url),
    warning,
    note: uncertain ? UNCERTAIN_NOTE : null,
  };
}

export type Outcome = "created" | "not_created";
export function resolveBody(outcome: Outcome, guid: string): { outcome: Outcome; guid?: string } {
  const g = String(guid || "").trim();
  return outcome === "created" && g ? { outcome, guid: g } : { outcome };
}
export function guidProblem(guid: string): string | null {
  const g = String(guid || "").trim();
  return !g || GUID_RE.test(g) ? null : "BizimHesap fatura kimliği geçersiz: yalnız harf, rakam, - ve _ (en çok 128 karakter).";
}
export const NO_ENDPOINT_TEXT = "Bu işlem sunucuda henüz kullanılamıyor. Durumu BizimHesap panelinden kontrol edin; güncelleme sonrası yeniden deneyin.";
export function resolveErrorText(err: any): string {
  const m = typeof err?.message === "string" ? err.message.trim() : "";
  // Eski sunucu (uç yok): FastAPI'nin İngilizce "Not Found" / 405'i gösterilmez.
  if (!err?.code && (err?.status === 405 || (err?.status === 404 && /^(Not Found|İstenen kayıt bulunamadı\.)?$/.test(m)))) return NO_ENDPOINT_TEXT;
  return m && !/^Sunucu hatası/.test(m) ? m : "İşaretleme yapılamadı. Biraz sonra yeniden deneyin.";
}

export const RESOLVE_COPY: Record<Outcome, { title: string; body: string; confirm: string; done: string }> = {
  created: {
    title: "Fatura BizimHesap'ta oluştu mu?",
    body: "BizimHesap panelinde Satışlar'da bu faturayı gördüyseniz işaretleyin. Fatura aktarılmış sayılır ve bir daha gönderilmez.",
    confirm: "Oluştu olarak işaretle",
    done: "BizimHesap'a aktarıldı olarak işaretlendi.",
  },
  not_created: {
    title: "Fatura BizimHesap'ta oluşmadı mı?",
    body: "BizimHesap panelinde Satışlar'da bu fatura YOKSA işaretleyin. Kilit kalkar ve fatura yeniden gönderilebilir.",
    confirm: "Oluşmadı olarak işaretle",
    done: "BizimHesap'ta oluşmadı olarak işaretlendi.",
  },
};
export const NOT_CREATED_WARNING = "Dikkat: Yanlış seçim mükerrer faturaya yol açar. Fatura BizimHesap'ta varsa yeniden gönderim ikinci bir fatura oluşturur.";
