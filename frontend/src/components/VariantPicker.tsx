// T-0139: varyant seçici — ana ürünün eksenleri (Renk, Beden…) çip olarak; seçim o birleşimin kartını verir.
// O değerle diğer seçimlere uyan kart yoksa en yakın kart seçilir (pickVariant); hiç kart yoksa çip soluk görünür.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { axisOptions, pickVariant, selectionOf, type Axis, type VariantProduct } from "../variants";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { Chip } from "../ui/Chip";

export function VariantPicker({ axes, variants, current, onPick, testID }: { axes: Axis[]; variants: VariantProduct[]; current: VariantProduct | null; onPick: (v: VariantProduct) => void; testID?: string }) {
  const { colors } = useTheme();
  const sel = selectionOf(current, axes);
  const options = axisOptions(axes, variants, sel);
  return (
    <View testID={testID} style={{ gap: spacing.sm }}>
      {options.map((ax) => (
        <View key={ax.name} style={{ gap: 6 }}>
          <Text style={[type.caption, { color: colors.textSecondary, fontWeight: "700" }]}>{ax.name}</Text>
          <View style={styles.values}>
            {ax.values.map((v) => {
              const exists = variants.some((x) => pickVariant([x], {}, ax.name, v.value));
              return (
                <View key={v.value} style={{ opacity: exists ? (v.available || v.selected ? 1 : 0.6) : 0.35 }}>
                  <Chip
                    testID={testID ? `${testID}-${ax.name}-${v.value}` : undefined}
                    label={v.value}
                    selected={v.selected}
                    onPress={
                      exists && !v.selected
                        ? () => {
                            const next = pickVariant(variants, sel, ax.name, v.value);
                            if (next) onPick(next);
                          }
                        : undefined
                    }
                  />
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  values: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
