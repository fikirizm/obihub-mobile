// T-0083: fatura tahsilatında TL hesap seçilince açılan alt sayfa (alınan TL · kur · döviz karşılığı).
import React, { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { amountDot } from "../fx-pay";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { Button } from "../ui/Button";
import { FxTlFields, useFxTl } from "./FxTlFields";

export type FxSheetRequest = { token: string; currency: string; day: string; foreign: string; remaining: number; done: (r: { amount: string; tl: string } | null) => void };

export function FxTlSheet({ request }: { request: FxSheetRequest }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [foreign, setForeign] = useState(request.foreign);
  const [tried, setTried] = useState(false);
  const fx = useFxTl({ active: true, token: request.token, currency: request.currency, day: request.day, foreign, setForeign });
  const amount = amountDot(foreign);
  const over = amount !== null && Number(amount) > request.remaining + 0.004;
  const submit = () => {
    setTried(true);
    if (!fx.tlDot || !fx.rateOk || !amount || over) return;
    request.done({ amount, tl: fx.tlDot });
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={() => request.done(null)}>
      <KeyboardAvoidingView style={[styles.overlay, { backgroundColor: colors.overlay }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View testID="fx-sheet" style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Alınan TL</Text>
          <Text style={[type.footnote, { color: colors.textSecondary }]}>Bu tahsilat Paraşüt'e işlenmez.</Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
            <FxTlFields fx={fx}
              tlError={tried && !fx.tlDot ? "Hesaba geçen TL tutarını girin (ör. 3.450,00)." : undefined}
              rateError={tried && !fx.rateOk ? "Kuru girin (ör. 36,5000)." : undefined}
              foreignError={over ? "Tutar kalan borçtan büyük olamaz." : tried && !amount ? "Geçerli bir tutar girin." : undefined} />
            <Button testID="fx-sheet-submit" label="Devam" onPress={submit} />
            <Button testID="fx-sheet-cancel" variant="ghost" label="Vazgeç" onPress={() => request.done(null)} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  title: { fontSize: 18, fontWeight: "700", letterSpacing: -0.5 },
  sheet: { maxHeight: "90%", gap: spacing.sm, padding: spacing.lg, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero },
});
