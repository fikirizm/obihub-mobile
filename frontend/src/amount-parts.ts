// Büyük tutar tipografisi (T-0144; saf modül, birim testi dev/test-amount-parts.mjs).
// Tam kısım büyük, kuruş küçük ve soluk yazılır; 7+ haneli tutar satıra sığsın diye ölçek verilir.
// Intl'e bağlı değildir: cihazdan bağımsız olarak "1.773.095" ve "50" üretir.

export function amountParts(value: unknown): { neg: boolean; whole: string; cents: string } {
  const n = Number(value);
  const kurus = Number.isFinite(n) ? Math.round(Math.abs(n) * 100) : 0;
  const whole = Math.floor(kurus / 100);
  const cents = String(kurus % 100).padStart(2, "0");
  return { neg: Number.isFinite(n) && n < 0 && kurus > 0, whole: String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, "."), cents };
}

// Tam kısmın karakter sayısına göre yazı ölçeği: 6 karaktere kadar (ör. "52.428") tam boy, uzadıkça küçülür (en az %50).
export function amountScale(whole: string, base = 6.4): number {
  const len = Math.max(1, String(whole || "").length);
  return Math.max(0.5, Math.min(1, base / len));
}

// Verilen genişliğe (pt) sığan yazı boyu: rakam ≈ 0,56 em, nokta ≈ 0,28 em; "₺ " ve ",00" küçük yazıyla ≈ 1,45 em.
// Taban boyu aşmaz, 20 pt'nin altına inmez (çok dar ekranda satır yine tek satırda kalır).
export function fitSize(whole: string, base: number, maxWidth: number): number {
  const w = String(whole || "");
  const digits = w.replace(/\D/g, "").length;
  const dots = w.length - digits;
  const em = 0.56 * digits + 0.28 * dots + 1.45;
  return Math.max(20, Math.min(base, Math.floor(maxWidth / em)));
}

// T-0145: biçimlenmiş tutar metnini ("₺1.234,56", "-₺5,00", "$12,00", "1.250,00 USD", "12") büyük tutar
// tipografisi için böler. Tutar biçiminde olmayan metinde tüm parçalar boş döner (çağıran düz yazar).
export function splitAmountText(text: string): { pre: string; whole: string; cents: string; post: string } {
  const m = /^\s*([-−]?)\s*([^\d\s,.\-−]{0,4})\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*([A-Za-z₺$€£]{0,4})\s*$/.exec(String(text ?? ""));
  if (!m) return { pre: "", whole: "", cents: "", post: "" };
  return { pre: `${m[1] ? "−" : ""}${m[2]}`, whole: m[3], cents: m[4] || "", post: m[5] || "" };
}
