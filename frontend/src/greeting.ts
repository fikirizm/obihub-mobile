// Panel selamı: saate göre "Günaydın / İyi günler / İyi akşamlar" + ilk ad. Ad yoksa yalnız selam.
export function greetingWord(hour: number): string {
  if (hour >= 5 && hour < 12) return "Günaydın";
  if (hour >= 12 && hour < 18) return "İyi günler";
  return "İyi akşamlar";
}

export function firstName(fullName?: string | null): string {
  return String(fullName || "").trim().split(/\s+/)[0] || "";
}

export function greeting(hour: number, fullName?: string | null): string {
  const n = firstName(fullName);
  return n ? `${greetingWord(hour)}, ${n}` : greetingWord(hour);
}
