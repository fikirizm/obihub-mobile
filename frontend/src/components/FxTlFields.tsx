// T-0083: dövizli borç/alacağa TL hesaptan ödeme-tahsilat alanları (TL birincil · kur · döviz karşılığı).
// Web: components/money/FxTlFields.jsx. Hesap kuralları: src/fx-pay.ts.
import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { getFxRates } from "../api-finans";
import { amountDot, fxForeign, fxInit, fxRate, fxTl, RATE_FAR_TEXT, rateFarFrom, rateHint, rateOk, rateToTr, type FxState, type RateInfo } from "../fx-pay";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { FormField } from "../ui/FormField";

// `foreign`/`setForeign`: ekranın döviz tutarı metni. `fallbackRate`: TCMB yoksa önerilecek kur (ör. fatura kuru).
export function useFxTl({ active, token, currency, day, foreign, setForeign, fallbackRate = "" }: {
  active: boolean; token: string | null; currency: string; day: string; foreign: string; setForeign: (v: string) => void; fallbackRate?: string;
}) {
  const [state, setState] = useState<FxState>(() => fxInit());
  const [info, setInfo] = useState<RateInfo>(null);
  const live = useRef<FxState>(state);
  live.current = { ...state, foreign };
  const apply = (fn: (s: FxState) => FxState) => {
    const before = live.current.foreign;
    const next = fn(live.current);
    live.current = next;
    setState(next);
    if (next.foreign !== before) setForeign(next.foreign);
  };
  useEffect(() => {
    if (!active || !token || !day) return;
    let on = true;
    const fallback = rateToTr(fallbackRate);
    setInfo(null);
    apply((s) => fxRate(s, s.rate || fallback, true));   // TCMB gelene dek eldeki ya da fatura kuru
    getFxRates(token, day)
      .then((r) => ({ rate: r?.available === false ? "" : rateToTr(r?.rates?.[currency]?.buying), rate_date: r?.rate_date || day }))
      .catch(() => ({ rate: "", rate_date: "" }))
      .then((hit) => {
        if (!on) return;
        setInfo(hit.rate ? hit : { missing: true });
        apply((s) => fxRate(s, hit.rate || fallback, true));
      });
    return () => { on = false; };
  }, [active, token, currency, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const suggested = info?.rate || rateToTr(fallbackRate);
  return {
    currency,
    tl: state.tl,
    rate: state.rate,
    foreign,
    tlDot: amountDot(state.tl),
    rateOk: rateOk(state.rate),
    hint: rateHint(info, suggested),
    rateFar: rateFarFrom(state.rate, suggested),
    onTl: (v: string) => apply((s) => fxTl(s, v)),
    onForeign: (v: string) => apply((s) => fxForeign(s, v)),
    onRate: (v: string) => apply((s) => fxRate(s, v)),
  };
}

export function FxTlFields({ fx, tlLabel = "Alınan TL", tlError, rateError, foreignError, editable = true, testID = "fx" }: {
  fx: ReturnType<typeof useFxTl>; tlLabel?: string; tlError?: string; rateError?: string; foreignError?: string; editable?: boolean; testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID={`${testID}-fields`} style={{ gap: spacing.md }}>
      <FormField testID={`${testID}-tl`} label={tlLabel} suffix="₺" value={fx.tl} onChangeText={fx.onTl} editable={editable} keyboardType="decimal-pad" placeholder="0,00" error={tlError} hint="Hesaba fiilen geçen TL tutarı." />
      <FormField testID={`${testID}-rate`} label={`Kur (1 ${fx.currency} = ₺)`} value={fx.rate} onChangeText={fx.onRate} editable={editable} keyboardType="decimal-pad" placeholder="0,0000" error={rateError} hint={fx.hint} />
      <FormField testID={`${testID}-foreign`} label={`Döviz karşılığı (${fx.currency})`} value={fx.foreign} onChangeText={fx.onForeign} editable={editable} keyboardType="decimal-pad" placeholder="0,00" error={foreignError}
        hint={`Cari/fatura bakiyesinden ${fx.currency} olarak düşülür. Fatura kuruyla karşılığından farkı kur farkı olarak ayrı satıra yazılır.`} />
      {fx.rateFar ? (
        <Text testID={`${testID}-rate-warning`} accessibilityLiveRegion="polite" style={[type.caption, { color: colors.amber }]}>
          {RATE_FAR_TEXT}
        </Text>
      ) : null}
    </View>
  );
}
