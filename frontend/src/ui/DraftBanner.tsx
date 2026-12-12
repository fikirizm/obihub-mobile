// KABUK-2: "Kaydedilmemiş bir taslağınız var · <zaman> · Devam et · At" şeridi (web formDraft taslak bandı).
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { formatDraftTime } from "../form-draft";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { ClockIcon } from "../components/Icons";
import { Button, ButtonGroup } from "./Button";

export function DraftBanner({ at, onRestore, onDiscard, style }: { at: number; onRestore: () => void; onDiscard: () => void; style?: any }) {
  const { colors } = useTheme();
  return (
    <View testID="draft-banner" accessibilityRole="alert" style={[styles.box, { borderBottomColor: colors.border }, style]}>
      <View style={styles.head}>
        <ClockIcon size={19} color={colors.primary} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Kaydedilmemiş bir taslağınız var</Text>
          <Text style={[type.caption, { color: colors.textSecondary }]}>{`Son düzenleme ${formatDraftTime(at)}`}</Text>
        </View>
      </View>
      <ButtonGroup style={styles.actions}>
        <Button testID="draft-restore" size="sm" label="Devam et" onPress={onRestore} />
        <Button testID="draft-discard" size="sm" variant="secondary" label="At" onPress={onDiscard} />
      </ButtonGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  // T-0145: zeminsiz şerit, sayfa kenar boşluğunda; altında ince çizgi.
  box: { marginHorizontal: spacing.lg, marginBottom: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  actions: { flexDirection: "row", gap: spacing.sm },
});
