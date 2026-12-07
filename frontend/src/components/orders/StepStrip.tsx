// Sipariş adım şeridi: tamamlanan dolu nokta, sıradaki halkalı, bekleyen soluk; hata kırmızı.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing, type } from "../../theme/tokens";
import type { Step } from "../../order-steps";
import { Card } from "../../ui/ListRow";

const STATE_TEXT = { done: "tamamlandı", current: "sırada", todo: "bekliyor", error: "hata" };

export function StepStrip({ steps }: { steps: Step[] }) {
  const { colors } = useTheme();
  if (!steps.length) return null;
  const line = (on: boolean) => (on ? colors.primary : colors.border);
  return (
    <Card style={styles.card}>
      <View
        testID="order-steps"
        style={styles.row}
        accessible
        accessibilityLabel={`Sipariş adımları: ${steps.map((s) => `${s.label} ${STATE_TEXT[s.state]}${s.note ? `, ${s.note}` : ""}`).join("; ")}`}
      >
        {steps.map((s, i) => {
          const done = s.state === "done";
          const mark = s.state === "error" ? colors.error : done || s.state === "current" ? colors.primary : colors.border;
          return (
            <View key={s.key} testID={`step-${s.key}-${s.state}`} style={styles.step}>
              <View style={styles.dotRow}>
                <View style={[styles.line, { backgroundColor: i === 0 ? "transparent" : line(done || s.state === "current") }]} />
                <View style={[styles.halo, s.state === "current" && { backgroundColor: colors.primarySoft }]}>
                  <View style={[styles.dot, { borderColor: mark, backgroundColor: done ? mark : colors.surface }]} />
                </View>
                <View style={[styles.line, { backgroundColor: i === steps.length - 1 ? "transparent" : line(done && steps[i + 1].state !== "todo") }]} />
              </View>
              <Text
                style={[type.caption, { color: s.state === "error" ? colors.error : s.state === "current" ? colors.textPrimary : colors.textTertiary }, s.state === "current" && styles.strong]}
                numberOfLines={1}
              >
                {s.label}
              </Text>
              {s.note ? (
                <Text style={[styles.note, { color: s.state === "error" ? colors.error : colors.textTertiary }]} numberOfLines={1}>
                  {s.note}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md },
  row: { flexDirection: "row", alignItems: "flex-start", paddingVertical: spacing.sm, paddingHorizontal: spacing.xxs },
  step: { flex: 1, alignItems: "center", gap: 2 },
  dotRow: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  line: { flex: 1, height: 2 },
  halo: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  strong: { fontWeight: "700" },
  note: { fontSize: 11, lineHeight: 14 },
});
