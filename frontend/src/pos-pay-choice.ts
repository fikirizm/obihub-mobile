// T-0147 (A): Hızlı satış ödeme sekmeleri. "NeoPOS" yalnız arayüz seçimidir: satışı taslaktan sunucu yazar (openCheckout akışı);
// "Kart" başka bir POS cihazıyla alınmış kart ödemesini kaydeder (POST /pos/sales). Ana düğme tutar yazmaz; tutar alt çubukta "Toplam".
import type { PaymentType } from "./api-pos";
import type { NeoposMode } from "./pos-neopos";

export type PayChoice = PaymentType | "neopos";

export const CARD_OTHER_POS_NOTE = "Başka bir POS cihazıyla alınan kart ödemesini kaydeder.";

export function neoposAvailable(mode: NeoposMode): boolean {
  return mode === "bridge" || mode === "manual";
}

export function payChoices(neopos: boolean): { value: PayChoice; label: string }[] {
  return [
    { value: "nakit", label: "Nakit" },
    { value: "kart", label: "Kart" },
    ...(neopos ? [{ value: "neopos" as const, label: "NeoPOS" }] : []),
    { value: "karma", label: "Nakit + Kart" },
    { value: "acik_hesap", label: "Açık hesap" },
  ];
}

// NeoPOS kapanırsa (ayar/oturum değişti) seçili sekme geçersiz kalmasın.
export function keepChoice(choice: PayChoice, neopos: boolean): PayChoice {
  return choice === "neopos" && !neopos ? "nakit" : choice;
}

const LABELS: Record<PayChoice, string> = {
  nakit: "Nakit al",
  kart: "Kartla al",
  karma: "Nakit + kart al",
  acik_hesap: "Açık hesaba yaz",
  neopos: "Ödeme al",
};

export function chargeLabel(choice: PayChoice, o: { uncertain?: boolean; test?: boolean } = {}): string {
  if (o.uncertain) return "Aynı ödemeyi yeniden gönder";
  return `${choice === "neopos" && o.test ? "TEST · " : ""}${LABELS[choice]}`;
}

export function neoposNote(mode: NeoposMode): string {
  return mode === "manual"
    ? "Önce müşteri bilgisi alınır. PayTR Mağaza açılır; tutarı NeoPOS'ta girip kartı okutun."
    : "Önce müşteri bilgisi alınır. PayTR NeoPOS açılır (PayTR ve NeoPOS kurulu, NFC açık olmalı); para PayTR bakiyenize geçer.";
}
