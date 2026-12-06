// Para biçimi yardımcıları (T-0066 / T-0063; web ile aynı): "−₺0,00" görünmez, eksen etiketi "₺1,9K".
// utils.ts yalnız bunları kullanır; saf modül, birim testi dev/test-money-format.mjs.
export function noNegativeZero(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r;
}

export function compactNumber(v: unknown): string {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : 0;
  const a = Math.abs(x);
  const cut = (d: number, s: string) => `${(x / d).toFixed(1).replace(/\.0$/, "").replace(".", ",")}${s}`;
  if (a >= 1_000_000) return cut(1_000_000, "M");
  if (a >= 1_000) return cut(1_000, "K");
  return String(Math.round(x));
}

export function compactTry(v: unknown): string {
  const n = Number(v);
  const x = Number.isFinite(n) ? n : 0;
  const body = compactNumber(Math.abs(x));
  return body === "0" ? "₺0" : `${x < 0 ? "-" : ""}₺${body}`;
}
