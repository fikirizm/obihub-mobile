// Pazaryeri iade talepleri (ENT-1/S3 + Dalga 2A; saf modül, birim testi dev/test-marketplace-returns.mjs). Trendyol, Hepsiburada, İdefix,
// Pazarama iadeleri. Aksiyonlar (onay / ret / İdefix ret talebi / HB ön onay / İdefix ürün ulaştı) pazaryerine gider, geri alınamaz;
// hangi düğmenin görüneceğine sunucu karar verir (row.actions = marketplace_return_actions.capabilities). Stok için: stok KENDİLİĞİNDEN artmaz; "stoğa geri alın" önerisi gösterilir, "Yok say" yalnız öneriyi kapatır.
// Sunucu: routers/marketplace_returns.py (Satış modülü). Web: components/orders/MarketplaceReturnsModal.jsx.

export const FILTERS = [
  { id: "", label: "Tümü" },
  { id: "requested", label: "İade talebi" },
  { id: "approved", label: "Onaylandı" },
  { id: "rejected", label: "Reddedildi" },
];
const STATES = new Set(["requested", "approved", "rejected", "cancelled"]);
const CHANNEL: Record<string, string> = { trendyol: "Trendyol", hepsiburada: "Hepsiburada", idefix: "İdefix", pazarama: "Pazarama" };
const TONE: Record<string, "warning" | "info" | "neutral"> = { requested: "warning", approved: "info", rejected: "neutral", cancelled: "neutral" };

export function returnsPath(state: string) {
  const qs = new URLSearchParams({ limit: "100" });
  if (STATES.has(state)) qs.set("state", state);
  return `/marketplace-returns?${qs.toString()}`;
}
export const syncPath = "/marketplace-returns/sync";
export const dismissPath = (id: string) => `/marketplace-returns/${encodeURIComponent(id)}/dismiss-stock-advice`;

function claimDate(v: unknown) {
  const d = new Date(String(v || ""));
  if (Number.isNaN(d.getTime())) return "";
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export type ReturnView = {
  id: string;
  title: string;
  sub: string;
  lines: string[];
  stateLabel: string;
  tone: "warning" | "info" | "neutral";
  advice: { message: string; dismissable: boolean } | null;
};
export function rowView(r: any): ReturnView {
  const adv = r?.stock_advice || {};
  const advState = String(adv.state || "");
  const message = String(adv.message || "");
  return {
    id: String(r?.id || ""),
    title: `Sipariş ${r?.order_number || "—"}`,
    sub: [CHANNEL[r?.provider] || r?.provider || "Pazaryeri", claimDate(r?.claimed_at), r?.reason].filter(Boolean).join(" · "),
    lines: (Array.isArray(r?.lines) ? r.lines : []).map((l: any) => `${l?.name || l?.sku || l?.barcode || "Ürün"} × ${l?.quantity ?? 1}`),
    stateLabel: String(r?.state_label || ""),
    tone: TONE[r?.state] || "neutral",
    advice:
      advState === "suggested"
        ? { message, dismissable: true }
        : (advState === "already_restored" || advState === "order_not_found") && message
          ? { message, dismissable: false }
          : null,
  };
}

export function afterDismiss(data: any, id: string) {
  if (!data) return data;
  let closed = 0;
  const items = (Array.isArray(data.items) ? data.items : []).map((x: any) => {
    if (x?.id !== id) return x;
    if (x?.stock_advice?.state === "suggested") closed = 1;
    return { ...x, stock_advice: { ...(x.stock_advice || {}), state: "dismissed" } };
  });
  const need = Math.max(0, Number(data?.summary?.stock_action_needed || 0) - closed);
  return { ...data, items, summary: { ...(data.summary || {}), stock_action_needed: need } };
}

export function syncResult(out: any): { text: string; kind: "success" | "info" | "error" } {
  if (Array.isArray(out?.errors) && out.errors.length) return { text: "Bazı mağazaların iadeleri okunamadı; hesabınızda iade (claims) izni olmayabilir.", kind: "error" };
  const fresh = Number(out?.new) || 0;
  return fresh ? { text: `${fresh} yeni iade talebi okundu.`, kind: "success" } : { text: "Yeni iade talebi yok.", kind: "info" };
}
export const alertText = (n: number) => (n > 0 ? `${n} iade için stoğa geri alma kararı bekliyor.` : "");

// ── Dalga 2A: iade aksiyonları ──────────────────────────────────────────────────────────────────────────────────────
export type ReturnMode = "approve" | "reject" | "preapprove" | "delivered";
export type ActionView = {
  support: string;
  note: string;
  done: string;
  pending: string;
  error: string;
  blocked: string;
  hint: string;
  rejectMode: "direct" | "request";
  buttons: { mode: ReturnMode; label: string; primary: boolean }[];
};
const UNKNOWN_TEXT = "İşlem gönderildi, sonucu pazaryerinden doğrulanıyor.";
const ACTION_FALLBACK = "İşlem pazaryerine gönderilemedi. Biraz sonra yeniden deneyin.";
const DONE_TEXT: Record<string, string> = {
  approve: "Onay pazaryerine gönderildi.",
  reject: "Ret pazaryerine gönderildi.",
  decline_request: "Ret talebi İdefix'e gönderildi; kararı İdefix verecek.",
};

export function actionView(row: any): ActionView {
  const a = row?.actions && typeof row.actions === "object" ? row.actions : {};
  const provider = String(row?.provider || "");
  const support = String(a.support || "");
  const rejectMode = a.reject_mode === "request" ? "request" : "direct";
  const base: ActionView = { support: "", note: "", done: "", pending: "", error: "", blocked: "", hint: "", rejectMode, buttons: [] };
  if (support && support !== "supported") return { ...base, support: support === "unverified" ? "API doğrulanmadı" : "API desteklemiyor", note: String(a.note || "") };
  const buttons: ActionView["buttons"] = [];
  if (a.delivered) buttons.push({ mode: "delivered", label: "Ürün bana ulaştı", primary: false });
  if (a.preapprove) buttons.push({ mode: "preapprove", label: "Ön onay ver", primary: false });
  if (a.reject) buttons.push({ mode: "reject", label: rejectMode === "request" ? "Ret talebi gönder" : "Reddet", primary: false });
  if (a.approve) buttons.push({ mode: "approve", label: "Onayla", primary: true });
  const doneKey = String(a.done || "");
  return {
    ...base,
    done: doneKey === "reject" && provider === "trendyol" ? "Ret talebi Trendyol'a gönderildi; kararı Trendyol verecek." : DONE_TEXT[doneKey] || "",
    pending: a.pending ? "İşlem pazaryerine gönderiliyor…" : "",
    error: String(a.last_error || ""),
    blocked: String(a.blocked_reason || ""),
    hint: rejectMode === "request" && buttons.length ? String(a.reject_hint || "") : "",
    buttons,
  };
}

export function confirmCopy(mode: ReturnMode, rejectMode?: string): { title: string; message: string; confirmLabel: string; destructive: boolean } {
  if (mode === "approve")
    return { title: "İade onaylansın mı?", message: "Onay pazaryerine gönderilir ve geri alınamaz. Müşteriye para iadesini pazaryeri yapar.", confirmLabel: "Onayla ve gönder", destructive: false };
  if (mode === "reject" && rejectMode === "request")
    return { title: "Ret talebi gönderilsin mi?", message: "Ret talebi İdefix'e gönderilir ve geri alınamaz. Kararı İdefix verir.", confirmLabel: "Ret talebini gönder", destructive: true };
  if (mode === "reject")
    return { title: "İade reddedilsin mi?", message: "Ret pazaryerine gönderilir ve geri alınamaz; pazaryeri itiraz sürecini başlatır.", confirmLabel: "Reddi gönder", destructive: true };
  if (mode === "preapprove")
    return { title: "Ön onay verilsin mi?", message: "Hepsiburada'ya \"ürün bana gelsin, inceleyeyim\" yanıtı gider ve geri alınamaz. Ürün size ulaşınca onay ya da ret verirsiniz.", confirmLabel: "Ön onayı gönder", destructive: false };
  return { title: "Ürün size ulaştı mı?", message: "İade ürününün size ulaştığı İdefix'e bildirilir ve geri alınamaz. Ardından onay ya da ret talebi verebilirsiniz.", confirmLabel: "Bildir", destructive: false };
}

export const actionPath = (id: string, mode: ReturnMode) => `/marketplace-returns/${encodeURIComponent(id)}/${mode}`;
export const reasonsPath = (provider: string, id: string) => `/marketplace-returns/reject-reasons?${new URLSearchParams({ provider, return_id: id }).toString()}`;

export type RejectReason = { id: string; label: string; file_required?: boolean };
export const reasonLabel = (r: RejectReason) => (r?.file_required ? `${r.label} (fotoğraf zorunlu)` : String(r?.label || ""));
export function rejectProblem(reasons: RejectReason[], reasonId: string, fileCount: number) {
  const r = (reasons || []).find((x) => x.id === reasonId);
  if (!r) return "Ret nedeni seçin.";
  if (r.file_required && fileCount < 1) return "Bu ret nedeni için fotoğraf ya da belge eklemelisiniz.";
  return "";
}

export function actionResult(out: any, mode: ReturnMode, provider: string, rejectMode?: string): { text: string; kind: "success" | "info" } {
  if (out?.item?.action?.state === "unknown") return { text: UNKNOWN_TEXT, kind: "info" };
  if (mode === "reject" && rejectMode === "request") return { text: "Ret talebi İdefix'e gönderildi.", kind: "success" };
  if (mode === "reject" && provider === "trendyol") return { text: "Ret talebi Trendyol'a gönderildi.", kind: "success" };
  return { text: "İşlem pazaryerine gönderildi.", kind: "success" };
}
// Sunucu hataları Türkçe (HB ön onay sürerken 409 dahil); metin yoksa yedek.
export const actionErrorText = (e: any) => (typeof e?.message === "string" && e.message.trim() ? e.message.trim() : ACTION_FALLBACK);

export function replaceRow(data: any, item: any) {
  if (!data || !item?.id) return data;
  return { ...data, items: (Array.isArray(data.items) ? data.items : []).map((x: any) => (x?.id === item.id ? { ...x, ...item } : x)) };
}
