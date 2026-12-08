import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { PressableScale } from "../components/KPICard";
import { haptic } from "../haptics";

// Filtre şeridi içindeki seçenek sekme gibi görünür (web Siparişler ile aynı); şerit dışında çerçeveli seçenek.
const InRow = React.createContext(false);

export function Chip({
  label,
  selected,
  onPress,
  count,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  count?: number;
  testID?: string;
}) {
  const { colors, shadows } = useTheme();
  const inRow = React.useContext(InRow);
  const look = inRow
    ? [styles.tab, selected && [{ backgroundColor: colors.surface, borderColor: colors.border }, shadows.sm]]
    : [{ backgroundColor: selected ? colors.primarySoft : colors.surface, borderColor: selected ? colors.primary : colors.border }];
  const ink = selected ? (inRow ? colors.textPrimary : colors.primary) : colors.textSecondary;
  return (
    <PressableScale
      testID={testID}
      onPress={
        onPress
          ? () => {
              if (!selected) haptic.select();
              onPress();
            }
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      hitSlop={4}
      style={[styles.chip, ...look]}
    >
      <Text style={[type.callout, { color: ink, fontWeight: "600" }]}>{label}</Text>
      {typeof count === "number" ? (
        <Text style={[type.caption, styles.count, { color: selected ? colors.primary : colors.textTertiary, backgroundColor: selected ? colors.primarySoft : "transparent" }]}>{count}</Text>
      ) : null}
    </PressableScale>
  );
}

// multi: birden çok seçilebilen satır. Tek seçenek (açma/kapama) da sekme değildir: şeritsiz, turkuaz seçili görünür.
export function ChipRow({ children, multi }: { children: React.ReactNode; multi?: boolean }) {
  const { colors } = useTheme();
  const plain = multi || React.Children.toArray(children).length < 2;
  if (plain)
    return (
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plainRow}>
          {children}
        </ScrollView>
      </View>
    );
  return (
    <View style={styles.rowWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.tray, { backgroundColor: colors.backgroundElevated }]} contentContainerStyle={styles.row}>
        <InRow.Provider value>{children}</InRow.Provider>
      </ScrollView>
    </View>
  );
}

// İki-üç seçenekli görünüm değiştirici.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors, shadows } = useTheme();
  return (
    <View style={[styles.segWrap, { backgroundColor: colors.backgroundElevated }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <PressableScale
            key={o.value}
            testID={`segment-${o.value}`}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            hitSlop={4}
            style={[styles.seg, active && [{ backgroundColor: colors.surface }, shadows.sm]]}
          >
            <Text style={[type.callout, { color: active ? colors.textPrimary : colors.textSecondary, fontWeight: active ? "600" : "500" }]}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
  },
  tab: { borderColor: "transparent", justifyContent: "center", flexGrow: 1 },
  count: { fontVariant: ["tabular-nums"], paddingHorizontal: 5, borderRadius: 4, overflow: "hidden" },
  plainRow: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  rowWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  tray: { flexGrow: 0, borderRadius: 10 },
  row: { flexGrow: 1, gap: 2, padding: 3 },
  segWrap: { flexDirection: "row", borderRadius: 12, padding: 3, marginHorizontal: spacing.lg },
  seg: { flex: 1, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
