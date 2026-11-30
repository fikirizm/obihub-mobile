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
  return list.map((b, i) => ({ barcode: b.barcode, title: list.length > 1 ? `${i + 1}. koli` : "Kargo barkodu", createdAt: String(b.created_at || "") }));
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
