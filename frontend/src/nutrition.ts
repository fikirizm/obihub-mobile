// Ürün besin değerleri (PM 30 Kas; saf modül, birim testi dev/test-nutrition.mjs). Sözleşme: docs/pm/tasarim/urun-besin-degerleri-sozlesme.md.
// Hesap web lib/nutrition.js ve backend product_nutrition.other_column ile birebir aynı (ortak vektörler dev/fixtures/nutritionVectors.json).
// Kayan nokta yok: değer 1000, porsiyon 100 ile ölçeklenmiş tamsayı (BigInt). ROUND_HALF_UP, Türkçe virgül, sondaki sıfırlar atılır.
// Uç: GET/PUT /products/{id}/nutrition. Kart yalnız supported:true iken görünür (aktif tema bildirir; bugün INGOBIO).

type O = Record<string, any>;
const VALUE = /^\d{1,9}([.,]\d{1,3})?$/;
const SERVING = /^\d{1,9}([.,]\d{1,2})?$/;
const B = (n: number | string) => BigInt(n);

function scaled(text: string, places: number): bigint {
  const [whole, frac = ""] = String(text).trim().replace(",", ".").split(".");
  return BigInt(whole + frac.padEnd(places, "0"));
}
export const validValue = (text: unknown) => VALUE.test(String(text ?? "").trim());
export function validServing(text: unknown) {
  const t = String(text ?? "").trim();
  if (!SERVING.test(t)) return false;
  const s = scaled(t, 2);
  return s > B(0) && s <= B(500000);
}
function formatScaled(r: bigint, places: number) {
  const unit = B(10) ** B(places);
  const whole = r / unit;
  const frac = (r % unit).toString().padStart(places, "0").replace(/0+$/, "");
  return frac ? `${whole},${frac}` : `${whole}`;
}
const isEnergy = (u?: string) => u === "kcal" || u === "kJ";
// Hesaplanan sütunun ondalığı: girilen değerin (sondaki sıfırlar atılmış) ondalık sayısı + 1, en çok 3; enerjide en çok 1.
export function precision(value: string, unit?: string) {
  const frac = (String(value).trim().replace(",", ".").split(".")[1] || "").replace(/0+$/, "");
  return Math.min(isEnergy(unit) ? 1 : 3, frac.length + 1);
}
// "serving": 100 g = değer × 100 / porsiyon; "100g": porsiyon = değer × porsiyon / 100. Kütle birimlerinde sıfır olmayan sonuç 0'a
// yuvarlanıyorsa ilk anlamlı basamağa kadar ondalık artar (en çok 3); 3'te de 0 ise "<0,001". Enerji en çok 1 ondalık.
export function otherColumn(value: string, servingG: string, basis: string, measure?: string): string {
  const v = scaled(value, 3);
  const s = scaled(servingG, 2);
  const at = (p: number) => {
    const unit = B(10) ** B(p);
    return basis === "serving" ? (B(2) * v * B(10) * unit + s) / (B(2) * s) : (B(2) * v * s * unit + B(10000000)) / B(20000000);
  };
  let p = precision(value, measure);
  let r = at(p);
  if (!isEnergy(measure)) {
    while (r === B(0) && v !== B(0) && p < 3) {
      p += 1;
      r = at(p);
    }
    if (r === B(0) && v !== B(0)) return "<0,001";
  }
  return formatScaled(r, p);
}
export function formatEntered(value: unknown) {
  const [whole, frac = ""] = String(value ?? "").trim().replace(",", ".").split(".");
  const f = frac.replace(/0+$/, "");
  return `${BigInt(whole || "0")}${f ? "," + f : ""}`;
}

// --- Kart / form ---
export const MAX_ROWS = 30;
export const UNITS = ["g", "mg", "µg", "kcal", "kJ"];
const SUB = new Set(["saturated_fat", "sugars"]);
export const isSub = (key?: string) => Boolean(key) && SUB.has(String(key));
export const nutritionPath = (productId: string) => `/products/${encodeURIComponent(productId)}/nutrition`;
export type NRow = { key?: string; label: string; unit: string; value: string };
export type NForm = { serving: string; basis: "serving" | "100g"; rows: NRow[]; note: string };

export function initialForm(data: O | null | undefined): NForm {
  const saved = data?.nutrition;
  const savedRows: O[] = Array.isArray(saved?.rows) ? saved.rows : [];
  const byKey = new Map(savedRows.filter((r) => r?.key).map((r) => [String(r.key), r]));
  const standard: NRow[] = (Array.isArray(data?.standard_rows) ? data!.standard_rows : []).map((s: O) => ({
    key: String(s.key),
    label: String(s.label || ""),
    unit: String(s.unit || ""),
    value: byKey.has(String(s.key)) ? formatEntered(byKey.get(String(s.key))!.value) : "",
  }));
  const custom: NRow[] = savedRows.filter((r) => !r?.key).map((r) => ({ label: String(r.label || ""), unit: String(r.unit || "mg"), value: formatEntered(r.value) }));
  return { serving: saved ? formatEntered(saved.serving_g) : "", basis: saved?.basis === "100g" ? "100g" : "serving", rows: [...standard, ...custom], note: String(saved?.note || "") };
}
export const columns = (basis: string) => (basis === "serving" ? ["1 porsiyon", "100 g"] : ["100 g", "1 porsiyon"]);
export function computedText(r: NRow, f: NForm) {
  if (!String(r.value).trim()) return "";
  return validServing(f.serving) && validValue(r.value) ? otherColumn(r.value.trim(), f.serving.trim(), f.basis, r.unit) : "—";
}
const filledRows = (f: NForm) => f.rows.filter((r) => String(r.value).trim() !== "");
export function validateForm(f: NForm): string {
  if (!validServing(f.serving)) return "Porsiyon gramajını 0'dan büyük ve en çok 5000 g olarak girin.";
  const filled = filledRows(f);
  if (!filled.length) return "En az bir besin değeri girin.";
  const bad = filled.find((r) => !validValue(r.value) || !String(r.label || "").trim());
  if (bad) return `${String(bad.label || "").trim() || "Yeni satır"}: değeri 0 ya da daha büyük bir sayı olarak girin (en çok 3 ondalık).`;
  return "";
}
// Boş bırakılan standart satır gönderilmez; serbest satır ad + birim + değer; silme yalnız açık null.
export function payload(f: NForm | null) {
  if (!f) return { nutrition: null };
  return {
    nutrition: {
      serving_g: f.serving.trim(),
      basis: f.basis,
      note: f.note.trim(),
      rows: filledRows(f).map((r) => (r.key ? { key: r.key, value: r.value.trim() } : { label: r.label.trim(), unit: r.unit, value: r.value.trim() })),
    },
  };
}
export function saveErrorText(e: any) {
  const msg = String(e?.message ?? "").trim();
  return msg && !/^Sunucu hatası/.test(msg) ? msg : "Besin değerleri kaydedilemedi.";
}
