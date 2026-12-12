// Sipariş adım şeridi (T-0144 Design Lab): numaralı daireler; geçilen ve sıradaki adım marka gradyanlı, bekleyen çerçeveli;
// hata kırmızı. Adımlar arası ince çizgi.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/tokens";
import type { Step } from "../../order-steps";
import { GradientFill } from "../../ui/Gradient";

const STATE_TEXT = { done: "tamamlandı", current: "sırada", todo: "bekliyor", error: "hata" };

export function StepStrip({ steps }: { steps: Step[] }) {
  const { colors, studio } = useTheme();
  if (!steps.length) return null;
  return (
    <View
      testID="order-steps"
      style={styles.row}
      accessible
      accessibilityLabel={`Sipariş adımları: ${steps.map((s) => `${s.label} ${STATE_TEXT[s.state]}${s.note ? `, ${s.note}` : ""}`).join("; ")}`}
    >
      {steps.map((s, i) => {
        const passed = s.state === "done" || s.state === "current";
        const err = s.state === "error";
        return (
          <View key={s.key} testID={`step-${s.key}-${s.state}`} style={styles.step}>
            <View style={styles.dotRow}>
              <View style={[styles.line, { backgroundColor: i === 0 ? "transparent" : colors.border }]} />
              <View style={[styles.dot, { borderColor: err ? colors.error : passed ? "transparent" : colors.border, backgroundColor: err ? colors.errorBg : colors.background }]}>
                {passed && !err ? <GradientFill colors={studio.primaryGrad} radius={13} /> : null}
                <Text style={[styles.num, { color: err ? colors.error : passed ? colors.onPrimary : colors.textSecondary }]}>{i + 1}</Text>
              </View>
              <View style={[styles.line, { backgroundColor: i === steps.length - 1 ? "transparent" : colors.border }]} />
            </View>
            <Text
              style={[styles.label, { color: err ? colors.error : passed ? colors.primary : colors.textSecondary }, s.state === "current" && styles.strong]}
              numberOfLines={1}
            >
              {s.label}
            </Text>
            {s.note ? (
              <Text style={[styles.note, { color: err ? colors.error : colors.textTertiary }]} numberOfLines={1}>
                {s.note}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", marginHorizontal: spacing.sm, marginTop: spacing.md, paddingBottom: spacing.xs },
  step: { flex: 1, alignItems: "center", gap: 4 },
  dotRow: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  num: { fontSize: 12, fontWeight: "700" },
  label: { fontSize: 12.5, fontWeight: "500" },
  strong: { fontWeight: "700" },
  note: { fontSize: 11, lineHeight: 14 },
});
