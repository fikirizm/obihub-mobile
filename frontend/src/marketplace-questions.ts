// Pazaryeri Müşteri Soruları (Dalga 1B; saf modül, birim testi dev/test-marketplace-questions.mjs).
// Sunucu: routers/marketplace_questions.py — GET /marketplace-questions (status/provider/q/page/limit, summary),
// GET /marketplace-questions/capabilities, POST /marketplace-questions/sync, POST /marketplace-questions/{id}/answer {text}.
// Web: pages/MarketplaceQuestionsPage.jsx. Kural: yanıt düğmesi yalnız `can_answer === true`; `status_label` olduğu gibi yazılır
// (yeni "unknown" = "Durum doğrulanamadı" dahil).

export const LIMIT = 20;
export const TABS = [
  { id: "waiting", label: "Cevap bekleyen" },
  { id: "answered", label: "Cevaplanan" },
  { id: "all", label: "Tümü" },
] as const;
export type QTab = (typeof TABS)[number]["id"];
const STATUS_FILTER = new Set(["waiting", "answered"]);
const DEFAULT_MAX = 2000;

export function listPath({ tab, provider, q, page }: { tab: string; provider?: string; q?: string; page: number }) {
  const p = new URLSearchParams();
  if (STATUS_FILTER.has(tab)) p.set("status", tab);
  if (provider) p.set("provider", provider);
  if (q && q.trim()) p.set("q", q.trim());
  p.set("page", String(page));
  p.set("limit", String(LIMIT));
  return `/marketplace-questions?${p.toString()}`;
}
export const answerPath = (id: string) => `/marketplace-questions/${encodeURIComponent(id)}/answer`;
export const capsPath = "/marketplace-questions/capabilities";
export const syncPath = "/marketplace-questions/sync";

const num = (v: unknown) => Number(v) || 0;
export function tabCount(summary: any, id: string) {
  if (id === "all") return num(summary?.total);
  if (id === "waiting") return num(summary?.waiting) + num(summary?.verifying);
  return num(summary?.[id]);
}
// Menü rozeti için (bağlandığında): cevap bekleyen + onay bekleyen.
export const pendingCount = (summary: any) => num(summary?.waiting) + num(summary?.verifying);

export function remainingText(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined) return "";
  if (seconds < 0) return "Süre doldu";
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))} dk kaldı`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} sa kaldı`;
  return `${Math.floor(seconds / 86400)} gün kaldı`;
}

type Kind = "success" | "warning" | "error" | "info" | "neutral";
const STATUS_KIND: Record<string, Kind> = { verifying: "info", answered: "success", rejected: "error", expired: "neutral" };
export function badgeView(q: any): { label: string; kind: Kind } {
  if (q?.status === "waiting") {
    const s = q.remaining_seconds;
    const text = remainingText(typeof s === "number" ? s : null);
    if (!text) return { label: "Cevap bekliyor", kind: "warning" };
    return { label: text, kind: s < 86400 ? "error" : "warning" };
  }
  return { label: String(q?.status_label || q?.status || ""), kind: STATUS_KIND[q?.status] || "neutral" };
}

export const canAnswer = (q: any) => q?.can_answer === true;

export function rulesText(rules: any) {
  const min = num(rules?.min);
  const max = num(rules?.max);
  if (min > 1 && max) return `en az ${min}, en çok ${max} karakter`;
  return max ? `en çok ${max} karakter` : "";
}
export const answerMax = (q: any) => num(q?.rules?.max) || DEFAULT_MAX;
export function answerProblem(text: string, q: any) {
  const len = String(text || "").trim().length;
  const label = q?.provider_label ? `${q.provider_label} cevabı` : "Cevap";
  if (!len) return "Cevap boş olamaz.";
  const min = num(q?.rules?.min);
  if (min > 1 && len < min) return `${label} en az ${min} karakter olmalı.`;
  const max = answerMax(q);
  if (len > max) return `${label} en çok ${max} karakter olabilir.`;
  return "";
}

export function answerResult(r: any): { text: string; kind: "success" | "info" } {
  if (r?.status === "verifying") return { text: "Cevap gönderildi, pazaryeri onayı bekleniyor.", kind: "info" };
  return { text: "Cevabınız pazaryerine gönderildi.", kind: "success" };
}
export function answerError(e: any): { text: string; reload: boolean } {
  const text = typeof e?.message === "string" && e.message.trim() ? e.message.trim() : "Cevap gönderilemedi. Birkaç dakika sonra yeniden deneyin.";
  return { text, reload: e?.code === "QUESTION_NOT_WAITING" || e?.code === "QUESTION_VERIFYING" };
}

export function syncResult(r: any): { text: string; kind: "success" | "info" | "error" } {
  if (Array.isArray(r?.errors) && r.errors.length) return { text: String(r.errors[0]?.message || "Bazı kanalların soruları okunamadı."), kind: "error" };
  if (!num(r?.stores)) return { text: "Soru çekilebilecek bağlı pazaryeri yok.", kind: "info" };
  return { text: num(r?.new) ? `${num(r.new)} yeni soru geldi.` : "Sorular güncel.", kind: "success" };
}

export type ChannelOption = { id: string; label: string; disabled?: boolean };
export function channelOptions(caps: any[]): ChannelOption[] {
  const list = Array.isArray(caps) ? caps : [];
  const anyConnected = list.some((c) => c?.connected);
  const rows = list
    .filter((c) => (anyConnected ? c?.connected : c?.enabled))
    .map((c) =>
      c.enabled
        ? { id: String(c.provider), label: String(c.label || c.provider) }
        : { id: String(c.provider), label: `${c.label || c.provider} — ${c.status === "unsupported" ? "Pazaryeri API'si desteklemiyor" : "Henüz desteklenmiyor"}`, disabled: true }
    );
  return [{ id: "", label: "Tüm kanallar" }, ...rows];
}
export const syncIssues = (caps: any[]) =>
  (Array.isArray(caps) ? caps : []).filter((c) => c?.connected && c?.enabled && c?.sync_error).map((c) => `${c.label || c.provider}: ${c.sync_error}`);

function day(v: unknown) {
  const t = Date.parse(String(v || ""));
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600 * 1000);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}
export const dayText = day;
export function productTitle(q: any) {
  if (q?.product?.name) return String(q.product.name);
  if (q?.kind === "order") return `Sipariş ${q?.order_number || ""}`.trim();
  return "Ürün sorusu";
}
export function rowMeta(q: any) {
  return [q?.customer_name, day(q?.created_at), q?.answer?.source === "obihub" && q?.answer?.by ? `Cevaplayan: ${q.answer.by}` : ""].filter(Boolean).join(" · ");
}
export function answerMeta(a: any) {
  if (!a) return "";
  const src = a.source === "obihub" ? `ObiHub'dan${a.by ? ` · ${a.by}` : ""}` : "Pazaryeri panelinden";
  return [src, day(a.at), a.pending ? "onay bekleniyor" : ""].filter(Boolean).join(" · ");
}
export const safeUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v.trim()) ? v.trim() : "");

// Menü > Operasyon (kullanıcı kararı 28 Kas): yalnız soru destekleyen (enabled) ve bağlı bir pazaryeri kanalı olan firmada
// görünür (GET /marketplace-questions/capabilities); okunamazsa gizli. Rozet: cevap bekleyen + onay bekleyen; süresi 24 saatten
// az kalan varsa acil (kırmızı). Web: useNavVisibility.js fetchQuestionCounts.
export function questionsMenu(caps: any, summary: any): { visible: boolean; count: number; urgent: boolean } {
  const visible = (Array.isArray(caps?.channels) ? caps.channels : []).some((c: any) => c?.connected && c?.enabled);
  if (!visible) return { visible: false, count: 0, urgent: false };
  return { visible, count: pendingCount(summary), urgent: num(summary?.due_soon) > 0 };
}
export const badgeText = (n: number) => (n > 99 ? "99+" : String(n));
// Menü rozeti için tek kayıtlık okuma (yalnız summary kullanılır).
export const countsPath = "/marketplace-questions?status=waiting&limit=1";
