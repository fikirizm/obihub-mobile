// Kendi kargomuzda (Woo / web; HepsiJet ya da Yurtiçi) barkod ve koli (saf modül, birim testi dev/test-cargo-parts.mjs).
// Kullanıcı kararları (30 Kas): ilk gönderi N koli tek takip numarası; "Yeni barkod oluştur" kalır ve kendi koli adediyle AYRI gönderi açar;
// her barkoda koli eklenebilir/değiştirilebilir (o gönderi iptal edilip yeni adetle yeniden açılır, YENİ takip numarası).
// Sunucu (kendi-kargo-koli f7feeef08):
// - POST /hepsijet/create-shipment/{id} {total_parcels 1–20, new_shipment?} → {success, barcode, total_parcels, message};
//   açık gönderi varken new_shipment yoksa {success:false, code:"SHIPMENT_EXISTS"}; Yurtiçi'de ayrı gönderi {code:"NEW_SHIPMENT_UNSUPPORTED"}.
// - POST /orders/{id}/shipment/parcels {barcode, total_parcels} → {success, barcode (yeni), total_parcels, replaced_barcode};
//   404 barkod yok, 409 iptal edilemedi / işlem sürüyor / kargoya verilmiş, 502 iptal oldu ama yeni açılamadı, 400 aralık / açık gönderi yok.
// - cargo_barcodes[] = {barcode, created_at, total_parcels (yoksa 1)}; sipariş total_parcels = açık barkodların toplamı.
// Etiket barkodun kendi koli adedi kadar sayfa basılır (/hepsijet/label/{barkod}, label-with-products ?barcode=). Pazaryerlerinde yok.

type O = Record<string, any>;
const MARKETPLACE = ["trendyol", "hepsiburada", "n11", "idefix", "pazarama"];
const clean = (v: unknown) => String(v ?? "").trim();
const closed = (o: O) => ["cancelled", "deleted"].includes(clean(o?.status).toLowerCase());
export const OWN_CARGO_PARCEL_MAX = 20;
const clampN = (n: unknown) => Math.max(1, Math.min(OWN_CARGO_PARCEL_MAX, Math.round(Number(n) || 1)));

// Sunucu canlıda (0fc2500c7, PM 30 Kas). Ayrıca sipariş ayrıntısında total_parcels anahtarı aranır (eski sunucuda gizli).
export const OWN_CARGO_PARCELS_ENABLED = true;

type Code = { barcode: string; created_at?: string; total_parcels: number };
function codes(o: O): Code[] {
  const seen = new Set<string>();
  const out: Code[] = [];
  for (const b of Array.isArray(o?.cargo_barcodes) ? o.cargo_barcodes : []) {
    const code = clean(b?.barcode);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const row: Code = { barcode: code, total_parcels: clampN(b?.total_parcels) };
    if (b?.created_at) row.created_at = String(b.created_at);
    out.push(row);
  }
  if (!out.length && clean(o?.cargo_tracking)) out.push({ barcode: clean(o.cargo_tracking), total_parcels: clampN(o?.total_parcels) });
  return out;
}

export type PartRow = { barcode: string; title: string; createdAt: string; parcels: number };
// withParcels: koli sözleşmesi açıkken satırlar "1. barkod" + koli adedi; kapalıyken eski adlar ("1. koli").
export function partRows(o: O, channel: string, withParcels = false): PartRow[] {
  if (MARKETPLACE.includes(channel)) return [];
  const list = codes(o);
  return list.map((b, i) => ({
    barcode: b.barcode,
    title: list.length > 1 ? `${i + 1}. ${withParcels ? "barkod" : "koli"}` : "Takip no",
    createdAt: String(b.created_at || ""),
    parcels: b.total_parcels,
  }));
}
export function parcelSummary(o: O, channel: string) {
  const rows = partRows(o, channel, true);
  if (!rows.length) return "";
  const total = rows.reduce((a, r) => a + r.parcels, 0);
  return rows.length === 1 ? `${total} koli · tek takip numarası` : `${total} koli · ${rows.length} barkod`;
}

// Kurallar: supported (koli seçimi), newShipment ("Yeni barkod (ayrı gönderi)"; Yurtiçi'de yok), changeParcels (barkod satırında koli).
export function ownCargoRules(o: O | null | undefined, channel: string, enabled = OWN_CARGO_PARCELS_ENABLED) {
  const supported = enabled && Boolean(o) && "total_parcels" in (o as O) && !MARKETPLACE.includes(channel);
  const open = supported && !closed(o as O) && partRows(o as O, channel).length > 0;
  return {
    supported,
    newShipment: open && clean((o as O)?.cargo_provider).toLowerCase() !== "yurtici",
    changeParcels: open,
  };
}
export const ownCargoSupported = (o: O | null | undefined, channel: string) => ownCargoRules(o, channel).supported;

// Bekleyen koli adedi (PM 30 Kas, yayın 14): koli değişiminde yeniden açma düşerse (502) istenen adet cargo_pending_parcels'ta bekler
// (GET /orders/{id} ve liste satırı; 1–20 ya da alan yok). Başarılı gönderide ve CLOSED_ORDER'da silinir, barkod silmede korunur.
const pending = (o: O | null | undefined) => {
  const n = Math.round(Number(o?.cargo_pending_parcels));
  return n >= 1 && n <= OWN_CARGO_PARCEL_MAX ? n : 0;
};
// "Barkod oluştur" (açık barkod yok) sayacı: bekleyen adet, yoksa siparişin total_parcels'ı, yoksa 1.
export function firstParcels(o: O | null | undefined) {
  if (pending(o)) return pending(o);
  const t = Math.round(Number(o?.total_parcels));
  return t >= 1 && t <= OWN_CARGO_PARCEL_MAX ? t : 1;
}
// "Yeni barkod (ayrı gönderi)" (başka açık barkod var) sayacı: bekleyen adet, yoksa 1.
export const newShipmentStart = (o: O | null | undefined) => pending(o) || 1;
// Koli değişiminde 502 (eski iptal oldu, yenisi açılamadı): iptal edilen barkod listeden kalkar, istenen adet bekler.
export function after502(o: O, barcode: string, requested: number) {
  const left = codes(o).filter((b) => b.barcode !== clean(barcode)).map((b) => (b.created_at ? { barcode: b.barcode, created_at: b.created_at, total_parcels: b.total_parcels } : { barcode: b.barcode, total_parcels: b.total_parcels }));
  return { cargo_barcodes: left, cargo_tracking: left.length ? left[left.length - 1].barcode : "", cargo_pending_parcels: clampN(requested) };
}
export const shipmentBody = (n: number, newShipment = false) => (newShipment ? { total_parcels: clampN(n), new_shipment: true } : { total_parcels: clampN(n) });
export const createConfirmText = (n: number) =>
  n > 1
    ? `Sipariş için kargo firmasında ${n} kolili tek gönderi açılır; tüm koliler aynı takip numarasını taşır.`
    : "Sipariş için kargo firmasında gönderi açılır ve barkod üretilir.";
export const newShipmentConfirm = (n: number) => ({
  title: "Ayrı gönderi açılsın mı?",
  message: n > 1 ? `Bu sipariş için ${n} kolili ayrı bir gönderi açılır; ayrı bir takip numarası oluşur.` : "Bu sipariş için ayrı bir gönderi açılır; ayrı bir takip numarası oluşur.",
  confirmLabel: "Barkod oluştur",
});

export function createShipmentResult(r: any): { kind: "success" | "info" | "error"; text: string } {
  if (r?.success) {
    const bc = clean(r?.barcode);
    const n = Number(r?.total_parcels) || 1;
    return { kind: "success", text: bc ? `Gönderi oluşturuldu: ${bc}${n > 1 ? ` (${n} koli)` : ""}` : clean(r?.message) || "Gönderi oluşturuldu" };
  }
  if (r?.code === "SHIPMENT_EXISTS") return { kind: "info", text: clean(r?.message) || `Bu siparişin açık gönderisi zaten var (${clean(r?.barcode)}).` };
  if (r?.code === "CLOSED_ORDER") return { kind: "error", text: clean(r?.message) || "İptal edilmiş, silinmiş ya da iade edilmiş siparişe kargo gönderisi açılamaz." };
  if (r?.code === "NEW_SHIPMENT_UNSUPPORTED") return { kind: "info", text: clean(r?.message) || "Bu kargo firmasında ayrı gönderi açılamıyor; koli adedini mevcut gönderide değiştirin." };
  if (r?.in_progress) return { kind: "info", text: clean(r?.message) || "Bu sipariş için kargo oluşturma sürüyor." };
  return { kind: "error", text: clean(r?.message) || "Gönderi oluşturulamadı." };
}

// "Yeni barkod (ayrı gönderi)" sonucu: barkod kendi koli adediyle listeye eklenir.
export function newShipmentResult(o: O, r: any, nowIso: string): { kind: "success" | "info" | "error"; text: string; barcode: string; patch: O | null } {
  const bc = clean(r?.barcode);
  if (!r?.success || !bc) {
    const base = createShipmentResult(r);
    return { kind: r?.success ? "success" : base.kind, text: base.text, barcode: "", patch: null };
  }
  const n = clampN(r?.total_parcels);
  return {
    kind: "success",
    text: `Ayrı gönderi açıldı: ${bc}${n > 1 ? ` (${n} koli)` : ""}`,
    barcode: bc,
    patch: { cargo_barcodes: [...codes(o).map(({ barcode, created_at, total_parcels }) => (created_at ? { barcode, created_at, total_parcels } : { barcode, total_parcels })), { barcode: bc, created_at: nowIso, total_parcels: n }], cargo_tracking: bc },
  };
}

export const changeParcelsPath = (orderId: string) => `/orders/${encodeURIComponent(orderId)}/shipment/parcels`;
export const changeParcelsBody = (barcode: string, n: number) => ({ barcode: clean(barcode), total_parcels: clampN(n) });
export const changeParcelsConfirm = (barcode: string, n: number) => ({
  title: `Koli adedi ${n} olsun mu?`,
  message: `${barcode} gönderisi iptal edilip ${n} koliyle yeniden açılır; yeni takip numarası oluşur (${barcode} geçersiz olur, etiketleri yeniden basın). Kargo teslim aldıysa yapılamaz.`,
  confirmLabel: "Gönderiyi yeniden aç",
});
export function changeParcelsResult(o: O, oldBarcode: string, r: any): { kind: "success" | "error"; text: string; patch: O | null } {
  // Yalnız açık başarıda yerel kayıt güncellenir; beklenmeyen yanıtta eski bilgi korunur ve sunucudan yenilenir.
  const bc = clean(r?.barcode);
  if (r?.success !== true || !bc) return { kind: "error", text: clean(r?.message) || "Koli adedi değiştirilemedi.", patch: null };
  const n = clampN(r?.total_parcels);
  const replaced = clean(r?.replaced_barcode) || clean(oldBarcode);
  const list = codes(o).map((b) => (b.barcode === replaced ? { barcode: bc, total_parcels: n } : b.created_at ? { barcode: b.barcode, created_at: b.created_at, total_parcels: b.total_parcels } : { barcode: b.barcode, total_parcels: b.total_parcels }));
  return {
    kind: "success",
    text: `Koli adedi ${n}: gönderi yeniden açıldı (yeni takip no ${bc}). Etiketleri yeniden basın.`,
    patch: { cargo_barcodes: list, cargo_tracking: bc },
  };
}
export function changeParcelsError(e: any): string {
  const msg = clean(e?.message);
  const server = msg && !/^Sunucu hatası/.test(msg) ? msg : "";
  const s = Number(e?.status);
  if (s === 404) return server || "Bu barkod siparişte bulunamadı; sayfayı yenileyin.";
  if (s === 409) return server || "Gönderi iptal edilemedi; kargo teslim almış ya da başka bir kargo işlemi sürüyor olabilir. Eski gönderi korunur.";
  if (s === 502) return server || "Eski gönderi iptal edildi ama yeni gönderi açılamadı. Sayfayı yenileyip yeni barkod oluşturun.";
  return server || "Koli adedi değiştirilemedi.";
}
