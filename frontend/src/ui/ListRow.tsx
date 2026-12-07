import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { ChevronRightIcon } from "../components/Icons";
import { PressableScale } from "../components/KPICard";

// Gruplu liste kabı: ilişkili satırları tek yüzeyde toplar; kenarlık ve gölge yok.
export function Card({ children, style, padded }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface },
        padded && { padding: spacing.md },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[type.title, { color: colors.textPrimary, flex: 1 }]}>
        {title}
      </Text>
      {action}
    </View>
  );
}

export function ListRow({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  chevron,
  onPress,
  divider,
  destructive,
  testID,
  accessibilityLabel,
  footer,
}: {
  // Metin sütununun altında ek satır (ör. kategori/etiket çipleri).
  footer?: React.ReactNode;
  leading?: React.ReactNode;
  title: string;
  subtitle?: string;
  meta?: string;
  trailing?: React.ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  divider?: boolean;
  destructive?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={styles.row}>
      {/* Ayraç metin sütunundan başlar (prototip). */}
      {divider ? <View pointerEvents="none" style={[styles.divider, { left: leading ? 60 : spacing.md, backgroundColor: colors.border }]} /> : null}
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.rowTitle, { color: destructive ? colors.error : colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.footnote, { color: colors.textSecondary, marginTop: 1 }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text style={[type.caption, { color: colors.textTertiary, marginTop: 2 }]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        {footer ? <View style={{ marginTop: 6 }}>{footer}</View> : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      {chevron ? <ChevronRightIcon size={14} color={colors.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || [title, subtitle].filter(Boolean).join(", ")}
    >
      {content}
    </PressableScale>
  );
}

// Menü ve liste satırı simge kutusu: tek tonlu. Renk yalnız anlamı varsa (hata, uyarı, seçili) değişir;
// simgenin rengini kutu verir, çağıran ekran vermez.
export function IconTile({ children, tone }: { children: React.ReactNode; tone?: "error" | "warning" | "muted" | "selected" }) {
  const { colors } = useTheme();
  const [bg, fg] =
    tone === "error"
      ? [colors.errorBg, colors.error]
      : tone === "warning"
        ? [colors.warningBg, colors.amber]
        : tone === "selected"
          ? [colors.primary, colors.onPrimary]
          : [colors.fill, tone === "muted" ? colors.textSecondary : colors.primary];
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      {React.isValidElement<{ color?: string }>(children) ? React.cloneElement(children, { color: fg }) : children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.group, overflow: "hidden" },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  divider: { position: "absolute", top: 0, right: 0, height: StyleSheet.hairlineWidth },
  leading: { alignItems: "center", justifyContent: "center" },
  trailing: { alignItems: "flex-end", justifyContent: "center", gap: 4 },
  tile: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});
