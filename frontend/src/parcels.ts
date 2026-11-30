// Çok kolili etiket (PM 30 Kas; saf modül, birim testi dev/test-parcels.mjs). Sunucu: hb-coklu-koli (21329db33):
// - GET/PUT /hepsiburada/orders/{id}/parcels → {package_number, cargo_company, editable, item_quantity, parcel_count, total_deci,
//   suggest_more, max, guidance?, panel_url?}; PUT {parcel_count}; 400 aralık, 409 kargo HepsiJET/XL değil, 502 HB reddi.
// - GET /hepsiburada/orders/{id}/label → tüm koliler tek PDF (data_base64|data|file_url) ya da {zpl, parcel_count}.
// - GET /orders/{id}/product-label/pdf?parcels=N → çok sayfalı "Koli i/N · sıra etiketi — kargo barkodu yerine geçmez".
// Web: orders/HbParcelControl.jsx, orders/hbLabelResult.js, orders/productLabel.js. Metinlerde "koli".

type O = Record<string, any>;
const clean = (v: unknown) => String(v ?? "").trim();
export const PARCEL_MAX = 50;
export const clampParcels = (n: unknown) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.max(1, Math.min(PARCEL_MAX, v)) : 1;
};
export function defaultParcels(o: O | null | undefined) {
  const v = Number(o?.hb_parcel_count || o?.trendyol_parcel_count || 1);
  return Number.isFinite(v) && v >= 1 ? clampParcels(v) : 1;
}
export function productLabelPath(orderId: string, o: { parcels?: number; variant?: string }) {
  const qs: string[] = [];
  if (o.variant) qs.push(`variant=${encodeURIComponent(o.variant)}`);
  if (Number(o.parcels) > 1) qs.push(`parcels=${clampParcels(o.parcels)}`);
  return `/orders/${encodeURIComponent(orderId)}/product-label/pdf${qs.length ? `?${qs.join("&")}` : ""}`;
}

// Sunucu koli sözleşmesini taşıyorsa sipariş ayrıntısında bu alanlar (null da olsa) bulunur; eski sunucuda koli seçimi gizli.
export const parcelSupported = (o: O | null | undefined) => Boolean(o) && ("hb_parcel_count" in (o as O) || "trendyol_parcel_count" in (o as O));
const PRODUCT_LABEL_CHANNELS = ["trendyol", "n11", "pazarama", "idefix"];
export function showParcelPicker(o: O | null | undefined, channel: string, template: string) {
  if (!parcelSupported(o)) return false;
  if (PRODUCT_LABEL_CHANNELS.includes(channel)) return true;
  return channel === "hepsiburada" && template === "product";
}
export const parcelHint = (n: number) =>
  n > 1 ? `Her koli için bir sayfa basılır (Koli 1/${n} …). Bu bir sıra etiketidir, kargo barkodu yerine geçmez.` : "";

const deci = (n: unknown) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(Number(n) || 0);
export function hbParcelView(info: O | null | undefined) {
  if (!info) return null;
  const qty = Number(info.item_quantity) || 0;
  const url = clean(info.panel_url);
  return {
    editable: Boolean(info.editable),
    count: clampParcels(info.parcel_count || 1),
    max: Math.min(PARCEL_MAX, Number(info.max) || PARCEL_MAX),
    suggest: info.suggest_more
      ? `Bu pakette ${qty} ürün${Number(info.total_deci) ? ` (${deci(info.total_deci)} desi)` : ""} var ama tek koli görünüyor. Birden çok koliye bölecekseniz adedi artırın.`
      : "",
    footer: `${clean(info.cargo_company) || "Kargo"} · etiket her koli için ayrı basılır`,
    guidance: clean(info.guidance),
    panelUrl: /^https:\/\//i.test(url) ? url : "",
  };
}
export const parcelBody = (n: number) => ({ parcel_count: clampParcels(n) });
export const parcelSavedText = (r: O) => `Koli adedi ${clean(r?.parcel_count) || "?"} olarak Hepsiburada'ya iletildi. Etiket her koli için ayrı basılır.`;
const serverText = (e: any) => {
  const msg = clean(e?.message);
  return msg && !/^Sunucu hatası/.test(msg) ? msg : "";
};
export function parcelErrorText(e: any): string {
  const s = Number(e?.status);
  if (s === 400) return serverText(e) || `Koli adedi 1 ile ${PARCEL_MAX} arasında olmalı.`;
  if (s === 502) return serverText(e) || "Hepsiburada koli adedini kabul etmedi; birkaç dakika sonra tekrar deneyin.";
  return serverText(e) || "Koli adedi kaydedilemedi.";
}

// Hepsiburada etiket yanıtı → yazdırma kararı. Çok kolili pakette sessizce tek yerel etikete düşülmez; ZPL mobilde basılamaz.
export type HbLabelDecision =
  | { kind: "url"; url: string }
  | { kind: "pdf"; data: string }
  | { kind: "zpl"; zpl: string; fileName: string; message: string }
  | { kind: "error"; message: string }
  | { kind: "fallback"; message: string };
export function decideHbLabel(result: O | null, error: any, order: O | null | undefined): HbLabelDecision {
  if (!error && result) {
    const url = clean(result.file_url || result.url);
    if (/^https:\/\//i.test(url)) return { kind: "url", url };
    const pdf = clean(result.data_base64 || result.data);
    if (pdf && /^(JVBER|data:application\/pdf)/.test(pdf)) return { kind: "pdf", data: pdf };
    if (result.zpl) {
      const zpl = String(result.zpl);
      const count = Number(result.parcel_count) || (zpl.match(/\^XA/g) || []).length || 1;
      const id = clean(order?.channel_order_id || order?.id || "siparis").replace(/[^\w-]+/g, "");
      return {
        kind: "zpl",
        zpl,
        fileName: `hepsiburada-${id}-etiket.zpl`,
        message: `Hepsiburada etiketi yalnız ZPL olarak verdi (${count} koli). ZPL yazıcı bağlı değil: dosyayı paylaşıp ZPL yazıcınıza gönderin ya da etiketleri Hepsiburada panelinden PDF olarak basın.`,
      };
    }
  }
  const detail = serverText(error);
  if (/koli/i.test(detail)) return { kind: "error", message: detail };
  const parcels = Number(order?.hb_parcel_count) || 1;
  if (parcels > 1) {
    return {
      kind: "error",
      message: `Bu paket ${parcels} koli; Hepsiburada koli etiketleri şu an alınamadı ve yedek etiket tek koli içindir. Etiketleri Hepsiburada panelinden basın ya da birkaç dakika sonra tekrar deneyin.`,
    };
  }
  return { kind: "fallback", message: detail ? `Hepsiburada etiketi yerine ObiHub etiketi yazdırıldı. API hata: ${detail}` : "Hepsiburada etiketi yerine ObiHub etiketi yazdırıldı." };
}
