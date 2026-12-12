import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { ChevronRightIcon } from "../components/Icons";
import { PressableScale } from "../components/KPICard";

// T-0144 Design Lab: liste grubu kartsızdır — zemin sayfayla aynı, satırlar ince çizgiyle ayrılır, grubun altında çizgi.
// İçindeki ListRow yatay boşluk almaz (kenar boşluğu grubun marjından gelir; başlıklarla aynı hizada).
const InCard = React.createContext(false);

// T-0145: eski adıyla Card; kartsız ince çizgili grup.
export function LineGroup({ children, style, padded }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { colors } = useTheme();
  // Kartsız grupta içerik sayfa kenar boşluğuna hizalanır: çağıranın yatay iç boşluğu dikeye çevrilir (eski kart stilleri).
  const flat = { ...(StyleSheet.flatten(style) || {}) } as ViewStyle;
  if (flat.padding !== undefined) {
    flat.paddingVertical = flat.paddingVertical ?? flat.padding;
    delete flat.padding;
  }
  delete flat.paddingHorizontal;
  delete flat.paddingLeft;
  delete flat.paddingRight;
  return (
    <InCard.Provider value={true}>
      <View
        style={[
          styles.card,
          { borderBottomColor: colors.border },
          padded && { paddingVertical: spacing.md },
          flat,
        ]}
      >
        {children}
      </View>
    </InCard.Provider>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={[styles.sectionText, { color: colors.textPrimary, flex: 1 }]}>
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
  const flat = React.useContext(InCard);
  const content = (
    <View style={[styles.row, flat && styles.rowFlat]}>
      {/* Grupta ayraç tam genişlik; grup dışında metin sütunundan başlar. */}
      {divider ? <View pointerEvents="none" style={[styles.divider, { left: flat ? 0 : leading ? 60 : spacing.md, backgroundColor: colors.border }]} /> : null}
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.title, { color: destructive ? colors.error : colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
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

// Menü ve liste satırı simgesi (T-0144): zeminsiz nötr çizgi simge. Renk yalnız anlamı varsa (hata, uyarı, seçili) değişir;
// simgenin rengini kutu verir, çağıran ekran vermez.
export function IconTile({ children, tone }: { children: React.ReactNode; tone?: "error" | "warning" | "muted" | "selected" }) {
  const { colors } = useTheme();
  const [bg, fg] =
    tone === "error"
      ? ["transparent", colors.error]
      : tone === "warning"
        ? ["transparent", colors.amber]
        : tone === "selected"
          ? [colors.primary, colors.onPrimary]
          : ["transparent", tone === "muted" ? colors.textSecondary : colors.textPrimary];
  return (
    <View style={[styles.tile, tone === "selected" && { width: 32 }, { backgroundColor: bg }]}>
      {React.isValidElement<{ color?: string }>(children) ? React.cloneElement(children, { color: fg }) : children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: 2,
  },
  sectionText: { fontSize: 18, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, lineHeight: 17, fontWeight: "500", marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 62, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  rowFlat: { paddingHorizontal: 0, gap: 13 },
  divider: { position: "absolute", top: 0, right: 0, height: StyleSheet.hairlineWidth * 2 },
  leading: { alignItems: "center", justifyContent: "center" },
  trailing: { alignItems: "flex-end", justifyContent: "center", gap: 4 },
  tile: { width: 26, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});
