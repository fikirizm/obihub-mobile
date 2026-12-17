// T-0229 / T-0167: yazılabilir gider kategorisi (web CategorySelect kuralı): yazdıkça süzülür (Türkçe harf katlamalı),
// aynı adlı kategori yoksa "+ “X” kategorisini ekle". Aynı ad büyük/küçük harf farkıyla ikinci kez açılmaz (sunucu da denetler).
const clean = (v: string) => String(v ?? "").trim().replace(/\s+/g, " ");
const exactKey = (v: string) => clean(v).toLocaleLowerCase("tr").normalize("NFC");
const foldTr = (v: string) => exactKey(v).replace(/ı/g, "i").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

export function pickCategories<T extends { name: string }>(items: T[], query: string): { matches: T[]; create: string | null } {
  const q = clean(query);
  if (!q) return { matches: items, create: null };
  const key = exactKey(q);
  return { matches: items.filter((c) => foldTr(c.name).includes(foldTr(q))), create: items.some((c) => exactKey(c.name) === key) ? null : q };
}
