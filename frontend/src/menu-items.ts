// Menü düzeni (saf modül; birim testi dev/test-menu-items.mjs). T-0142 madde 7: üstte arama (tüm öğeler), "Sık kullanılanlar"
// (son açılan 4, cihazda), gruplar Ticaret / Ürün ve lojistik / Finans ve belgeler / İletişim ve sistem. Görünürlük (yetki,
// modül) ekranda hesaplanır; buraya yalnız görünür öğeler gelir.

export type MenuGroupKey = "trade" | "product" | "finance" | "system";
export const MENU_GROUPS: { key: MenuGroupKey; title: string }[] = [
  { key: "trade", title: "Ticaret" },
  { key: "product", title: "Ürün ve lojistik" },
  { key: "finance", title: "Finans ve belgeler" },
  { key: "system", title: "İletişim ve sistem" },
];
export type MenuEntry = { key: string; title: string; subtitle?: string; group: MenuGroupKey };

export const RECENT_MAX = 4;
export const RECENT_KEY = "menu_recent_v1";

export function groupMenu<T extends MenuEntry>(items: T[]) {
  return MENU_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length > 0);
}

// Türkçe harfler katlanır: "URUN" ve "urun" "Ürün"ü bulur.
const fold = (s: string) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c] as string)
    .replace(/i̇/g, "i")
    .trim();

export function searchMenu<T extends MenuEntry>(items: T[], q: string): T[] {
  const needle = fold(q);
  if (!needle) return items;
  return items.filter((i) => fold(`${i.title} ${i.subtitle || ""}`).includes(needle));
}

export function pushRecent(prev: string[] | null | undefined, key: string): string[] {
  return [key, ...(Array.isArray(prev) ? prev : []).filter((k) => k !== key)].slice(0, RECENT_MAX);
}

export function favorites<T extends MenuEntry>(recent: string[] | null | undefined, visible: T[]): T[] {
  const byKey = new Map(visible.map((i) => [i.key, i]));
  return (Array.isArray(recent) ? recent : []).map((k) => byKey.get(k)).filter((x): x is T => Boolean(x)).slice(0, RECENT_MAX);
}
