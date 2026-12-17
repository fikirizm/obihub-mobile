// Web mağazası iade talebi (T-0226; saf modül, testi dev/test-web-return.mjs). Web: components/orders/OrderReturns.jsx.
// Uçlar ve alanlar: docs/pm/tasarim/web-iade-sozlesme.md §5. Hangi düğmenin görüneceğine sunucu karar verir (`actions`).
export type ReturnActions = { approve?: boolean; reject?: boolean; reschedule?: boolean; receive?: boolean; refunded?: boolean };
export type WebReturn = {
  id: string;
  number: string;
  status: "requested" | "approved" | "rejected" | "cancelled" | "received";
  status_text: string;
  created_at: string;
  reason_label: string;
  note?: string;
  photo_count: number;
  items: { line: number; product_name: string; quantity: number }[];
  reject_reason?: string | null;
  pickup?: { method?: string | null; date?: string | null; place?: string; error?: string | null } | null;
  shipment?: { provider?: string; barcode?: string; status_text?: string; events?: { at?: string; location?: string | null }[] } | null;
  refund?: { state: "none" | "waiting" | "done"; at?: string | null };
  refund_due_at?: string | null;
  actions?: ReturnActions;
};
export type PickupDates = { available: boolean; dates: string[]; code?: string | null; message?: string | null };
export type ReturnAction = "approve" | "reject" | "reschedule" | "receive" | "refunded";

export const hasWebReturn = (o: { return_request?: { provider?: string } | null } | null | undefined) => o?.return_request?.provider === "website";

const base = (id: string) => `/website-returns/${encodeURIComponent(id)}`;
export const returnsPath = (orderId: string) => `/website-returns?order_id=${encodeURIComponent(orderId)}`;
export const returnPath = (id: string, action: ReturnAction | "pickup-dates") => `${base(id)}/${action}`;
export const photoPath = (id: string, n: number) => `${base(id)}/photos/${n}`;

export const MANUAL = "manual";
export const defaultChoice = (dates: string[], reschedule: boolean) => dates[0] || (reschedule ? "" : MANUAL);
export const pickupBody = (choice: string, reschedule: boolean) =>
  reschedule ? { pickup_date: choice } : choice === MANUAL ? { method: MANUAL } : { method: "hepsijet", pickup_date: choice };

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const local = (iso: unknown) => {
  const s = String(iso || "");
  const t = s ? Date.parse(s.length === 10 ? `${s}T12:00:00Z` : s) : NaN;
  return Number.isFinite(t) ? new Date(t + 3 * 3600000) : null; // Türkiye yıl boyu UTC+3
};
export function formatDay(iso: unknown) {
  const d = local(iso);
  return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${DAYS[d.getUTCDay()]}` : "";
}
export function formatMoment(iso: unknown) {
  const d = local(iso);
  if (!d) return "";
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export const allowedActions = (row: Pick<WebReturn, "actions">, canManage: boolean): ReturnActions => (canManage ? row.actions || {} : {});

export function statusBadge(row: Pick<WebReturn, "status" | "status_text" | "refund">): { label: string; kind: "warning" | "info" | "success" | "neutral" } {
  if (row.refund?.state === "done") return { label: row.status_text, kind: "success" };
  if (row.status === "requested") return { label: "Kararınız bekleniyor", kind: "warning" };
  const kind = row.status === "approved" ? "info" : row.status === "received" ? "success" : "neutral";
  return { label: row.status_text, kind };
}

export function returnRows(row: Partial<WebReturn>): [string, string][] {
  const rows: [string, string][] = [];
  const add = (label: string, v: unknown) => {
    const s = String(v ?? "").trim();
    if (s) rows.push([label, s]);
  };
  add("Talep tarihi", formatMoment(row.created_at));
  add("Neden", row.reason_label);
  add("Kurye günü", formatDay(row.pickup?.date));
  const s = row.shipment;
  if (s) {
    add(s.provider === "hepsijet" ? "İade gönderisi (HepsiJet)" : "İade gönderisi", s.barcode);
    add("Son hareket", [s.status_text, s.events?.[0]?.location, formatMoment(s.events?.[0]?.at)].filter(Boolean).join(" · "));
  }
  add("Ret gerekçesi", row.reject_reason);
  if (row.refund?.state === "done") add("Para iadesi", `Yapıldı, ${formatMoment(row.refund.at)}`);
  else add("Para iadesi son günü", formatDay(row.refund_due_at));
  return rows;
}

// Yazma yanıtındaki güncel talep; kartı çizmeye yetmiyorsa null (çağıran sunucudan yeniden yükler).
export function freshItem(out: { item?: WebReturn | null } | null | undefined, id: string): WebReturn | null {
  const item = out?.item;
  return item && item.id === id && Array.isArray(item.items) ? item : null;
}

export const DONE_TEXT: Record<ReturnAction, string> = {
  approve: "İade onaylandı. Müşteriye e-posta gönderiliyor.",
  reject: "İade reddedildi. Gerekçe müşteriye e-postayla gönderiliyor.",
  reschedule: "Yeni kurye günü kaydedildi.",
  receive: "İade teslim alındı olarak işaretlendi.",
  refunded: "Para iadesi yapıldı olarak işaretlendi.",
};
export const REFUND_NOTE = "Para iadesini, stoğa geri almayı ve fatura işlemini siz yaparsınız. ObiHub bunları kendiliğinden yapmaz.";
export const errorText = (e: { message?: string } | null | undefined) => (e?.message ? e.message : "İşlem yapılamadı. Yeniden deneyin.");
