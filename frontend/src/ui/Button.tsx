import React from "react";
import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { haptic } from "../haptics";
import { PressableScale } from "../components/KPICard";
import { GradientFill } from "./Gradient";

// Hiyerarşi (T-0144 Design Lab): birincil (marka gradyanı, ekranda bir) · ikincil (ince çerçeve, koyu yazı) · metin · tehlike (kırmızı tonlu).
// İki yükseklik: tek başına eylem 48 (md); grup ve satır içi eylem 44 (sm). Yan yana düğmeler ButtonGroup'a konur.
type Variant = "primary" | "secondary" | "ghost" | "destructive";

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  busy,
  disabled,
  size = "md",
  style,
  testID,
  accessibilityLabel,
  selected,
}: {
  accessibilityLabel?: string;
  /** Seçenek grubunda geçerli olan (ör. sipariş durumu): turkuaz tonlu zemin ve çerçeve. */
  selected?: boolean;
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: React.ReactNode;
  busy?: boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors, studio } = useTheme();
  const gradient = variant === "primary" && !selected;
  const bg = selected
    ? colors.primarySoft
    : variant === "primary" ? colors.primary : variant === "destructive" ? colors.errorBg : "transparent";
  const fg = selected
    ? colors.primaryStrong
    : variant === "destructive" ? colors.error : variant === "primary" ? colors.onPrimary : variant === "secondary" ? colors.textPrimary : colors.primary;
  return (
    <PressableScale
      testID={testID}
      onPress={
        onPress
          ? () => {
              // Birincil ve yıkıcı eylemlerde hafif dokunuş; sonuç bildirimi (toast) kendi titreşimini verir.
              if (variant === "primary" || variant === "destructive") haptic.tap();
              onPress();
            }
          : undefined
      }
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy), selected: Boolean(selected) }}
      style={[
        styles.base,
        // Büyük yazı (Dinamik Yazı) metni kesmesin: yükseklik alt sınırdır, metin büyüdükçe düğme uzar.
        { backgroundColor: bg, minHeight: size === "sm" ? 44 : 48, paddingVertical: size === "sm" ? 3 : 5 },
        selected && { borderWidth: 1, borderColor: colors.primary },
        variant === "secondary" && !selected && { borderWidth: 1, borderColor: colors.border },
        (disabled || busy) && gradient && { opacity: 0.55 },
        style,
      ]}
    >
      {gradient ? <GradientFill colors={studio.primaryGrad} radius={radius.md} /> : null}
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {/* Tehlike düğmesinde simge yazıyla aynı renk: açık kırmızı zeminde beyaz simge kaybolmaz. */}
          {icon ? <View style={styles.icon}>{variant === "destructive" && React.isValidElement<{ color?: string }>(icon) ? React.cloneElement(icon, { color: fg }) : icon}</View> : null}
          {/* Dar düğmede uzun etiket taşmaz: daralır ve en çok iki satıra ortalı sarılır (düğme uzar). */}
          <Text style={[size === "sm" ? type.callout : type.headline, { color: fg, fontWeight: "600", flexShrink: 1, textAlign: "center" }]} numberOfLines={2}>
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

// Yan yana eylemlerin tek kabı: eşit genişlik ve yükseklik, aynı aralık. Satırda ikişer; tek kalan tam genişlik.
// Üç ve daha çok eylemde birincil tam genişlikte en üste, tehlikeli olanlar sona gider (keepOrder: seçenek listesi).
// Düğmenin kendi boyut/yerleşim stili burada geçersizdir; metin düğmesi grupta ikincile döner.
type GroupChild = React.ReactElement<React.ComponentProps<typeof Button>>;

const flatten = (children: React.ReactNode): GroupChild[] =>
  React.Children.toArray(children).flatMap((c) =>
    !React.isValidElement<{ children?: React.ReactNode }>(c) ? [] : c.type === React.Fragment ? flatten(c.props.children) : [c as unknown as GroupChild],
  );

// compact: liste satırının altındaki eylemler (Düzenle / Sil) büyümez, sağa yaslanır.
export function ButtonGroup({ children, style, keepOrder, compact, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; keepOrder?: boolean; compact?: boolean; testID?: string }) {
  let items = flatten(children);
  if (!items.length) return null;
  const size = items.every((c) => c.props.size === "sm") ? "sm" : "md";
  const ranked = !keepOrder && items.length > 2;
  const rank = (c: GroupChild) => (c.props.variant === undefined || c.props.variant === "primary" ? 0 : c.props.variant === "destructive" ? 2 : 1);
  if (ranked) items = [...items].sort((a, b) => rank(a) - rank(b));
  return (
    <View testID={testID} style={[style, styles.group, compact && styles.groupCompact]}>
      {items.map((c, i) => (
        <View key={c.key ?? i} style={compact ? styles.cellCompact : [styles.cell, ranked && rank(c) === 0 && styles.cellFull]}>
          {React.cloneElement(c, { size, style: styles.fill, variant: c.props.variant === "ghost" ? "secondary" : c.props.variant })}
        </View>
      ))}
    </View>
  );
}

// Başlıktaki yuvarlak birincil eylem (ör. "+").
export function IconButton({ icon: Icon, onPress, label, size = 40, testID }: { icon: React.ComponentType<{ size?: number; color?: string }>; onPress: () => void; label: string; size?: number; testID?: string }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={size < 44 ? 4 : undefined}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary }}
    >
      <Icon size={20} color={colors.onPrimary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, maxWidth: "100%" },
  group: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", justifyContent: "flex-start", gap: spacing.xs },
  cell: { flexGrow: 1, flexBasis: "45%", minWidth: 0 },
  cellFull: { flexBasis: "100%" },
  groupCompact: { justifyContent: "flex-end" },
  cellCompact: { minWidth: 104 },
  icon: { flexShrink: 0 },
  fill: { flexGrow: 1, alignSelf: "stretch", paddingHorizontal: spacing.xs },
});
