// Aynı sipariş için ek kargo barkodu ("2. koli"; kullanıcı isteği 30 Kas, saf modül, birim testi dev/test-cargo-parts.mjs).
// Web: CargoLabelSidebar handleCreateNewBarcode — POST /hepsijet/create-shipment/{id} → {success, barcode, message, in_progress?};
// barkod cargo_barcodes[] sonuna eklenir, cargo_tracking son barkod olur. Her kolinin etiketi kendi barkoduyla alınır
// (/hepsijet/label/{barkod}, /hepsijet/label-with-products/{id}?barcode=…, uzaktan /print-jobs/enqueue/{id}?barcode=…).
// Pazaryerleri kendi kargosunu kullanır, ek koli açılmaz (N11'in "Etiketi hazırla" akışı ayrıdır).

type O = Record<string, any>;
const MARKETPLACE = ["trendyol", "hepsiburada", "n11", "idefix", "pazarama"];
const clean = (v: unknown) => String(v ?? "").trim();
const closed = (o: O) => ["cancelled", "deleted"].includes(clean(o?.status).toLowerCase());

export type PartRow = { barcode: string; title: string; createdAt: string };

function codes(o: O): { barcode: string; created_at?: string }[] {
  const seen = new Set<string>();
  const out: { barcode: string; created_at?: string }[] = [];
  for (const b of Array.isArray(o?.cargo_barcodes) ? o.cargo_barcodes : []) {
    const code = clean(b?.barcode);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push(b?.created_at ? { barcode: code, created_at: String(b.created_at) } : { barcode: code });
  }
  if (!out.length && clean(o?.cargo_tracking)) out.push({ barcode: clean(o.cargo_tracking) });
  return out;
}

export function partRows(o: O, channel: string): PartRow[] {
  if (MARKETPLACE.includes(channel)) return [];
  const list = codes(o);
  return list.map((b, i) => ({ barcode: b.barcode, title: list.length > 1 ? `${i + 1}. koli` : "Takip no", createdAt: String(b.created_at || "") }));
}

// Kullanıcı kararı (30 Kas): ek koli Hepsiburada gibi TEK takip numarasıyla (HepsiJet totalParcels, etiket 1/N…N/N).
// Ayrı takip numaralı yeni gönderi açan "Yeni koli barkodu" bu yüzden kapalı; sunucu koli adedi sözleşmesi gelince
// gönderi oluştururken koli adedi seçimiyle değişecek. Barkod listesi ve barkod başına yazdırma açık kalır.
export const SEPARATE_PART_SHIPMENT = false;

// İlk barkod "Gönderi oluştur" ile açılır; bu düğme yalnız barkodu olan açık siparişe ek koli ekler.
export const canAddPart = (o: O, channel: string) => !closed(o) && partRows(o, channel).length > 0;

export const addPartConfirm = (count: number) => ({
  title: "Yeni koli eklensin mi?",
  message: `Bu sipariş için ${count + 1}. koli barkodu oluşturulacak ve kargoya ayrı gönderilir.`,
  confirmLabel: "Barkod oluştur",
});

export function newPartResult(o: O, r: any, nowIso: string): { kind: "success" | "info" | "error"; text: string; barcode: string; patch: O | null } {
  if (!r?.success) {
    if (r?.in_progress) return { kind: "info", text: clean(r?.message) || "Bu sipariş için barkod oluşturma sürüyor; birazdan yenileyin.", barcode: "", patch: null };
    return { kind: "error", text: clean(r?.message) || "Yeni barkod oluşturulamadı.", barcode: "", patch: null };
  }
  const barcode = clean(r?.barcode);
  if (!barcode) return { kind: "success", text: clean(r?.message) || "Yeni barkod oluşturuldu.", barcode: "", patch: null };
  const prev = codes(o);
  const next = [...prev, { barcode, created_at: nowIso }];
  return { kind: "success", text: `${next.length}. koli barkodu oluşturuldu: ${barcode}`, barcode, patch: { cargo_barcodes: next, cargo_tracking: barcode } };
}

// --- Kendi kargomuzda koli adedi (PM 30 Kas; sunucu kendi-kargo-koli 11e104db4; web CargoLabelSidebar own-cargo) ---
// Tek gönderi, aynı takip numarasıyla N koli. POST /hepsijet/create-shipment/{id} {total_parcels 1–20} (Yurtiçi bağlıysa aynı uç
// Yurtiçi'ye) → {success, barcode, total_parcels, message} | {success:false, code:"SHIPMENT_EXISTS", barcode, message}.
// Açılmış gönderide POST /orders/{id}/shipment/parcels {total_parcels} → eski gönderi iptal, yeni adetle yeniden açılır (yeni takip no);
// 409 iptal edilemedi (eski korunur), 502 iptal oldu ama yeni açılamadı, 400 açık gönderi yok / aralık.
export const OWN_CARGO_PARCEL_MAX = 20;
// PM 30 Kas: sözleşme değişiyor (kullanıcı kararı: "Yeni barkod" kalır ve koli alır; koli adedi barkod bazlı, cargo_barcodes[]
// {barcode, total_parcels, status}). Yeni sözleşme gelene kadar bu sipariş düzeyi akış kesin kapalı (sunucu alanı gelse de açılmaz).
export const OWN_CARGO_PARCELS_ENABLED = false;
export const ownCargoSupported = (o: O | null | undefined, channel: string) =>
  OWN_CARGO_PARCELS_ENABLED && Boolean(o) && "total_parcels" in (o as O) && !MARKETPLACE.includes(channel);
export function ownParcels(o: O | null | undefined) {
  const n = Math.round(Number(o?.total_parcels) || 1);
  return Math.max(1, Math.min(OWN_CARGO_PARCEL_MAX, n));
}
export const parcelInfo = (o: O | null | undefined) => `${ownParcels(o)} koli · tek takip numarası`;
export const shipmentBody = (n: number) => ({ total_parcels: Math.max(1, Math.min(OWN_CARGO_PARCEL_MAX, Math.round(Number(n) || 1))) });
export const createConfirmText = (n: number) =>
  n > 1
    ? `Sipariş için kargo firmasında ${n} kolili tek gönderi açılır; tüm koliler aynı takip numarasını taşır.`
    : "Sipariş için kargo firmasında gönderi açılır ve barkod üretilir.";
export function createShipmentResult(r: any): { kind: "success" | "info" | "error"; text: string } {
  if (r?.success) {
    const bc = clean(r?.barcode);
    const n = Number(r?.total_parcels) || 1;
    return { kind: "success", text: bc ? `Gönderi oluşturuldu: ${bc}${n > 1 ? ` (${n} koli)` : ""}` : clean(r?.message) || "Gönderi oluşturuldu" };
  }
  if (r?.code === "SHIPMENT_EXISTS") return { kind: "info", text: clean(r?.message) || `Bu siparişin açık gönderisi zaten var (${clean(r?.barcode)}).` };
  if (r?.in_progress) return { kind: "info", text: clean(r?.message) || "Bu sipariş için kargo oluşturma sürüyor." };
  return { kind: "error", text: clean(r?.message) || "Gönderi oluşturulamadı." };
}
export const changeParcelsPath = (orderId: string) => `/orders/${encodeURIComponent(orderId)}/shipment/parcels`;
export const changeParcelsConfirm = (n: number) => ({
  title: `Koli adedi ${n} olsun mu?`,
  message: `Mevcut gönderi iptal edilip ${n} koliyle yeniden açılır; yeni takip numarası oluşur. Kargo teslim aldıysa yapılamaz.`,
  confirmLabel: "Gönderiyi yeniden aç",
});
export function changeParcelsResult(r: any): { kind: "success" | "error"; text: string; patch: O | null } {
  // Yalnız açık başarıda yerel kayıt güncellenir; beklenmeyen yanıtta eski gönderi bilgisi korunur ve sunucudan yenilenir.
  if (r?.success !== true || !clean(r?.barcode)) return { kind: "error", text: clean(r?.message) || "Koli adedi değiştirilemedi.", patch: null };
  const bc = clean(r?.barcode);
  const n = Number(r?.total_parcels) || 1;
  return {
    kind: "success",
    text: `Koli adedi ${n}: gönderi yeniden açıldı (yeni takip no ${bc}).`,
    patch: { cargo_barcodes: [{ barcode: bc }], cargo_tracking: bc, total_parcels: n },
  };
}
export function changeParcelsError(e: any): string {
  const msg = clean(e?.message);
  const server = msg && !/^Sunucu hatası/.test(msg) ? msg : "";
  const s = Number(e?.status);
  if (s === 409) return server || "Gönderi iptal edilemedi; kargo teslim almış olabilir. Eski gönderi korunur.";
  if (s === 502) return server || "Eski gönderi iptal edildi ama yeni gönderi açılamadı. \"Gönderi oluştur\" ile yeniden açın.";
  return server || "Koli adedi değiştirilemedi.";
}
