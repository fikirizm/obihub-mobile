// Web mağazası ürün yorumları (T-0228; saf modül, birim testi dev/test-web-reviews.mjs). Sunucu: routers/website_reviews.py —
// GET /settings/website/reviews?status&page (sayfa 20, `counts` süzgeçten bağımsız), POST /{id}/status {status, expected_revision},
// PUT /{id}/reply {text, expected_revision}. Web: components/website/reviewsModel.js. Onay/ret = yayınla/gizle.

const BASE = "/settings/website/reviews";
export const REPLY_MAX = 1000;
export type ReviewStatus = "pending" | "published" | "hidden";

export const TABS = [
  { id: "pending", label: "Onay bekleyen" },
  { id: "published", label: "Yayında" },
  { id: "hidden", label: "Gizli" },
  { id: "all", label: "Tümü" },
] as const;

export const listPath = (status: string, page: number, productId?: string) =>
  `${BASE}?status=${encodeURIComponent(status)}&page=${page}${productId ? `&product_id=${encodeURIComponent(productId)}` : ""}`;
export const statusPath = (id: string) => `${BASE}/${encodeURIComponent(id)}/status`;
export const replyPath = (id: string) => `${BASE}/${encodeURIComponent(id)}/reply`;

export const statusBody = (status: ReviewStatus, review: any) => ({ status, expected_revision: Number(review?.revision) || 0 });
export const replyBody = (text: string, review: any) => ({ text: text.trim(), expected_revision: Number(review?.revision) || 0 });

const num = (v: unknown) => Number(v) || 0;
export const pendingCount = (data: any) => num(data?.counts?.pending);
export function tabCount(counts: any, id: string) {
  return id === "all" ? num(counts?.pending) + num(counts?.published) + num(counts?.hidden) : num(counts?.[id]);
}

export const STATUS: Record<string, { label: string; kind: "warning" | "success" | "neutral" }> = {
  pending: { label: "Onay bekliyor", kind: "warning" },
  published: { label: "Yayında", kind: "success" },
  hidden: { label: "Gizli", kind: "neutral" },
};

// İlk öğe ana işlem.
const ACTIONS: Record<ReviewStatus, { to: ReviewStatus; label: string }[]> = {
  pending: [{ to: "published", label: "Onayla" }, { to: "hidden", label: "Reddet (gizle)" }],
  published: [{ to: "hidden", label: "Gizle" }, { to: "pending", label: "Onay beklemeye al" }],
  hidden: [{ to: "published", label: "Yayına al" }, { to: "pending", label: "Onay beklemeye al" }],
};
export const statusActions = (status: string) => ACTIONS[status as ReviewStatus] || ACTIONS.pending;
export const DONE: Record<ReviewStatus, string> = { published: "Yorum yayında", hidden: "Yorum gizlendi", pending: "Yorum onay beklemeye alındı" };

export const isConflict = (e: any) => Number(e?.status) === 409;
export function errorText(e: any, fallback: string) {
  if (Number(e?.status) === 403) return "Yorumları yönetme yetkiniz yok.";
  if (Number(e?.status) === 404) return "Yorum bulunamadı. Liste güncellenmiş olabilir.";
  if (isConflict(e)) return "Yorum siz işlem yapmadan önce değişti. Güncel hali yüklendi; kontrol edip yeniden deneyin.";
  return (typeof e?.message === "string" && e.message) || fallback;
}

// 409 sonrası güncel yorum: tek yorum ucu yok; ürününün yorumları sayfa sayfa okunur. Bulunamazsa ya da okunamazsa null.
const FIND_MAX_PAGES = 10;
export async function findReview(get: (path: string) => Promise<any>, review: { id: string; product_id?: string | null }): Promise<any> {
  try {
    for (let page = 1; page <= FIND_MAX_PAGES; page += 1) {
      const data = await get(listPath("all", page, review.product_id || undefined));
      const found = (data?.items || []).find((x: any) => x.id === review.id);
      if (found) return found;
      if (page >= num(data?.pages)) break;
    }
  } catch {
    return null;
  }
  return null;
}
export const CONFLICT_CLOSED = "Yorum siz işlem yapmadan önce değişti. Liste yenilendi; yorumu yeniden açıp kontrol edin.";

export const stars = (rating: unknown) => {
  const r = Math.max(0, Math.min(5, Math.round(num(rating))));
  return "★".repeat(r) + "☆".repeat(5 - r);
};
export function dateText(s: unknown) {
  const d = new Date(String(s || ""));
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
