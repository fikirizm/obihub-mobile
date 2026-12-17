// T-0227: ürün medyası (görsel + kısa video) saf kuralları; web productMediaModel.js ile aynı. Test: dev/test-product-media.mjs
// Görsel sırası/ana görsel PATCH /products/{id}; videonun yeri PUT /products/{id}/media/order.

export const MAX_VIDEOS = 3;
export const VIDEO_MAX_BYTES = 15 * 1024 * 1024;
const VIDEO_MAX_MS = 20_500; // sunucu 20 sn + 0,5 pay

export type ProductVideo = { id: string; src: string; poster: string; position: number };
export type MediaItem =
  | { type: "image"; src: string; main: boolean }
  | { type: "video"; src: string; poster: string; videoId: string };

export function mediaItems(images: string[], imageUrl: string, videos: ProductVideo[]): MediaItem[] {
  const ordered = [...new Set([imageUrl, ...images].filter(Boolean))];
  const out: MediaItem[] = ordered.map((src, i) => ({ type: "image", src, main: i === 0 }));
  [...videos]
    .sort((a, b) => a.position - b.position)
    .forEach((v) => out.splice(Math.min(Math.max(v.position, 0), out.length), 0, { type: "video", src: v.src, poster: v.poster, videoId: v.id }));
  return out;
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list.slice();
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

// Görsel, görseller arasında başa alınır; videolar bulundukları sırada kalır.
export function makeMain(items: MediaItem[], index: number): MediaItem[] {
  const it = items[index];
  if (!it || it.type !== "image") return items.slice();
  const images = [it, ...items.filter((m, i) => m.type === "image" && i !== index)];
  let k = 0;
  return items.map((m) => (m.type === "video" ? m : images[k++]));
}

export function reorderPlan(before: MediaItem[], after: MediaItem[]) {
  const imgs = (l: MediaItem[]) => l.filter((m) => m.type === "image").map((m) => m.src);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  const next = imgs(after);
  const patch = same(imgs(before), next) ? null : { images: next, image_url: next[0] || "" };
  const moved = !same(before.map((m) => m.src), after.map((m) => m.src));
  const order = moved && after.some((m) => m.type === "video") ? after.map((m) => m.src) : null;
  return { patch, order };
}

// Görsel PATCH'i dış adresi R2'ye taşıyabilir: sıraya sunucunun güncel görsel adresleri yazılır.
export function orderFor(after: MediaItem[], serverImages: string[]): string[] {
  let k = 0;
  return after.map((m) => (m.type === "video" ? m.src : serverImages[k++] ?? m.src));
}

type Picked = { uri?: string; fileName?: string | null; mimeType?: string | null; fileSize?: number | null; duration?: number | null };

export function videoMime(a: Picked): string {
  const t = String(a.mimeType || "").toLowerCase();
  if (t) return t;
  const n = String(a.fileName || a.uri || "").toLowerCase();
  return n.endsWith(".webm") ? "video/webm" : n.endsWith(".mov") ? "video/quicktime" : "video/mp4";
}

// Boş dize: yüklenebilir. Metinler web/sunucu ile aynı.
export function videoProblem(a: Picked, videoCount: number): string {
  if (!["video/mp4", "video/webm"].includes(videoMime(a))) return "Bu video türü desteklenmiyor: MP4 (H.264) ya da WebM yükleyin.";
  if ((a.fileSize || 0) > VIDEO_MAX_BYTES) return "Video 15 MB sınırını aşıyor.";
  if ((a.duration || 0) > VIDEO_MAX_MS) return "Video en çok 20 saniye olabilir; kısaltıp yeniden yükleyin.";
  if (videoCount >= MAX_VIDEOS) return `Bir ürüne en çok ${MAX_VIDEOS} video eklenebilir.`;
  return "";
}
