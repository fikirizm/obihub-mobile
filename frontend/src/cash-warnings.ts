// Kasa uyarıları (T-0049): karar sunucudadır (opening_missing, negative_cash). Paraşüt aynalı ve arşivli hesap hariç.
export type WarnAccount = {
  name: string; balance?: number; currency?: string; archived?: boolean; read_only?: boolean; source_kind?: string;
  opening_missing?: boolean; negative_cash?: boolean;
};
export type CashWarning = { key: "opening" | "negative"; title: string; text: string };

const mirrored = (a: WarnAccount) => a.source_kind === "parasut" || (a.read_only === true && a.source_kind !== "obihub");

export function cashWarnings(accounts: WarnAccount[], money: (v: number, currency?: string) => string): CashWarning[] {
  const own = accounts.filter((a) => !mirrored(a) && a.archived !== true);
  const opening = own.filter((a) => a.opening_missing === true);
  const negative = own.filter((a) => a.negative_cash === true);
  const out: CashWarning[] = [];
  if (opening.length)
    out.push({ key: "opening", title: `${opening.length} hesapta açılış bakiyesi girilmemiş`,
      text: `${opening.map((a) => a.name).join(", ")}. Bakiye yalnız ObiHub'a girilen hareketlerden hesaplanıyor; geçişteki bakiyeyi web panelinden açılış olarak girin.` });
  if (negative.length)
    out.push({ key: "negative", title: "Nakit kasa eksiye düştü",
      text: `${negative.map((a) => `${a.name} (${money(Number(a.balance || 0), a.currency)})`).join(", ")}. Kasada eksi bakiye olamaz; açılış bakiyesini ya da kayıt dışı kalan girişleri kontrol edin.` });
  return out;
}
