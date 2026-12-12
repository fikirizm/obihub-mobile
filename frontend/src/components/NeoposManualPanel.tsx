// NeoPOS anahtarsız mod (T-0123): tutar büyük gösterilir, kasiyer PayTR Mağaza'da çeker, dönüşte onaylar.
// "Ödeme alındı" satışı kart + NeoPOS tahsilat hesabıyla yazar (sunucu); "Vazgeç" satış ekranına döner, kayıt yok.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, ButtonGroup } from "../ui/Button";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { formatTry } from "../utils";
import { NEOPOS_MANUAL_HINT } from "../pos-neopos";

export function NeoposManualPanel({ total, busy, cancelDisabled, onOpen, onReceived, onCancel }: { total: number; busy: boolean; cancelDisabled?: boolean; onOpen: () => void; onReceived: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  return (
    <View testID="pos-neopos-manual" style={[styles.box, { borderColor: colors.border }]}>
      <Text style={[type.footnote, { color: colors.textSecondary }]}>{NEOPOS_MANUAL_HINT}</Text>
      <Text testID="pos-neopos-manual-amount" style={[type.largeTitle, tabular, { color: colors.textPrimary }]} accessibilityLabel={`${NEOPOS_MANUAL_HINT}: ${formatTry(total)}`}>
        {formatTry(total)}
      </Text>
      <Button size="sm" variant="secondary" testID="pos-neopos-manual-open" label="NeoPOS'u aç" disabled={busy} onPress={onOpen} />
      <Text style={[type.caption, { color: colors.textTertiary }]}>Ödeme NeoPOS'ta onaylandıysa "Ödeme alındı"ya dokunun; satış kartla kaydedilir.</Text>
      <ButtonGroup>
        <Button variant="ghost" testID="pos-neopos-manual-cancel" label="Vazgeç" disabled={busy || !!cancelDisabled} onPress={onCancel} />
        <Button testID="pos-neopos-manual-received" label="Ödeme alındı" busy={busy} onPress={onReceived} />
      </ButtonGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2, alignItems: "stretch" },
});
