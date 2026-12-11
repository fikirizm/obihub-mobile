// Finans ana ekranı nakit başlığı (saf modül; birim testi dev/test-finance-cash.mjs). T-0142 madde 3.
// Kaynak Kasa ve bankalar ekranıyla aynı: GET /finance/accounts totals_by_currency (kasa-ui currencyTotals) + /finance/fx-rates
// (TCMB alış, rate_date). TL toplamı büyük; dövizler ayrı satır, toplanmaz; "≈ toplam TL" yalnız tüm kurlar varken (fx.approxTryTotal).
import { approxTryTotal, type Rates } from "./fx";

type Line = { currency: string; amount: number };

const trDate = (iso?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};

export function cashHeadline(totals: Line[] | null | undefined, fallbackTry: number, rates: Rates, rateDate?: string | null) {
  const lines = Array.isArray(totals) ? totals : null;
  const tryAmount = lines ? lines.find((l) => l.currency === "TRY")?.amount ?? 0 : Number(fallbackTry || 0);
  const foreign = lines ? lines.filter((l) => l.currency !== "TRY" && Math.abs(l.amount) > 0.004) : [];
  const ap = foreign.length ? approxTryTotal(lines as Line[], rates) : null;
  const date = trDate(rateDate);
  return {
    label: foreign.length ? "Kasa ve banka · TL hesaplar" : "Kasa ve banka toplamı",
    tryAmount,
    foreign,
    approx: ap ? { amount: ap.amount, note: date ? `TCMB alış kuru · ${date}` : "TCMB alış kuru" } : null,
    missingRateNote: foreign.length && !ap ? "Döviz bakiyeleri TL toplamına katılmadı (kur alınamadı)." : null,
  };
}
