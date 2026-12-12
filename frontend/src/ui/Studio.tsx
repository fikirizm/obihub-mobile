// T-0144 Design Lab dili — ortak parçalar: büyük tutar, ince çizgili liste satırı, eşit aralıklı sekme + sayaç,
// bölüm başlığı, sayfa başlığı, üçlü rakam şeridi, logo/görsel çerçevesi. Renkler yalnız temadan.
import React from "react";
import { Image, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular } from "../theme/tokens";
import { amountParts, amountScale, fitSize } from "../amount-parts";
import { AlertIcon, ArrowUpRightIcon, ChevronRightIcon, ObiMarkIcon, PackageIcon } from "../components/Icons";
import { splitAmountText } from "../amount-parts";
import { PressableScale } from "../components/KPICard";
import { GradientFill } from "./Gradient";

export const GUTTER = spacing.lg;

// Büyük tutar: ₺ küçük, tam kısım büyük, kuruş küçük ve soluk. 7+ haneli tutar ölçeklenir; gizliyken "•••••".
export function BigAmount({
  value,
  size = 52,
  hidden,
  testID,
  tone,
  currency = "₺",
  maxWidth,
}: {
  value: number | string | null | undefined;
  size?: number;
  // Verilirse yazı bu genişliğe sığacak kadar küçülür (7+ haneli tutar, dar ekran).
  maxWidth?: number;
  hidden?: boolean;
  testID?: string;
  tone?: "bad";
  currency?: string;
}) {
  const { colors } = useTheme();
  const p = amountParts(value);
  const fs = maxWidth ? fitSize(p.whole, size, maxWidth) : Math.round(size * amountScale(p.whole));
  const color = tone === "bad" ? colors.copper : colors.textPrimary;
  const label = hidden ? "Tutar gizli" : `${p.neg ? "eksi " : ""}${p.whole},${p.cents} TL`;
  return (
    <Text
      testID={testID}
      accessibilityLabel={label}
      numberOfLines={1}
      maxFontSizeMultiplier={1.25}
      style={[styles.big, tabular, { fontSize: fs, lineHeight: Math.round(fs * 1.18), letterSpacing: -fs * 0.045, color }]}
    >
      {hidden ? (
        "•••••"
      ) : (
        <>
          <Text style={{ fontSize: Math.round(fs * 0.74), fontWeight: "500", letterSpacing: 0 }}>{`${p.neg ? "−" : ""}${currency} `}</Text>
          {p.whole}
          <Text style={{ fontSize: Math.round(fs * 0.6), fontWeight: "500", color: colors.textSecondary, letterSpacing: -fs * 0.02 }}>{`,${p.cents}`}</Text>
        </>
      )}
    </Text>
  );
}

// Nötr çizgi simge: ink rengi, hafif soluk. Simgenin rengini bu sarmalayıcı verir.
export function LineIcon({ children, tone }: { children: React.ReactElement<{ color?: string; size?: number }>; tone?: "bad" | "warn" | "brand" }) {
  const { colors } = useTheme();
  const color = tone === "bad" ? colors.copper : tone === "warn" ? colors.amber : tone === "brand" ? colors.primary : colors.textPrimary;
  return <View style={{ opacity: tone ? 1 : 0.82 }}>{React.cloneElement(children, { color, size: children.props.size ?? 21 })}</View>;
}

// Kanal logosu / ürün görseli çerçevesi: aynı boyut, beyaz zemin, ince kenar.
export function LogoFrame({ children, size = 40 }: { children: React.ReactNode; size?: number }) {
  const { colors, studio } = useTheme();
  return <View style={[styles.logoFrame, { width: size, height: size, borderRadius: size / 4, backgroundColor: studio.logoFrame, borderColor: colors.border }]}>{children}</View>;
}

// Ürün küçük görseli: görsel yoksa nötr yer tutucu (çizim değil).
export function MerchThumb({ uri, size = 48 }: { uri?: string | null; size?: number }) {
  const { colors, studio } = useTheme();
  return (
    <View style={[styles.merch, { width: size, height: Math.round(size * 1.08), backgroundColor: studio.merch }]} accessibilityElementsHidden importantForAccessibility="no">
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={{ opacity: 0.4 }}>
          <PackageIcon size={Math.round(size * 0.4)} color={colors.textTertiary} strokeWidth={1.6} />
        </View>
      )}
    </View>
  );
}

// İnce çizgili liste satırı: sol simge/logo, başlık + kısa alt açıklama, sağda değer, ok. Satırın altında ince çizgi.
export function LineRow({
  leading,
  title,
  subtitle,
  value,
  valueTone,
  valueSub,
  chevron,
  onPress,
  testID,
  accessibilityLabel,
  last,
  titleLines = 1,
  external,
}: {
  leading?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  value?: string;
  valueTone?: "bad" | "brand" | "dim";
  valueSub?: React.ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  last?: boolean;
  titleLines?: number;
  external?: boolean;
}) {
  const { colors } = useTheme();
  const vColor = valueTone === "bad" ? colors.copper : valueTone === "brand" ? colors.primary : valueTone === "dim" ? colors.textSecondary : colors.textPrimary;
  const body = (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.texts}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={titleLines}>
          {title}
        </Text>
        {subtitle ? (
          typeof subtitle === "string" ? (
            <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : (
            <View style={{ marginTop: 3 }}>{subtitle}</View>
          )
        ) : null}
      </View>
      {value || valueSub ? (
        <View style={styles.valueCol}>
          {value ? (
            <Text style={[styles.value, tabular, { color: vColor }]} numberOfLines={1}>
              {value}
            </Text>
          ) : null}
          {valueSub ? (typeof valueSub === "string" ? <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>{valueSub}</Text> : valueSub) : null}
        </View>
      ) : null}
      {chevron || external ? <ChevronRightIcon size={14} color={colors.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <PressableScale testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel || [title, typeof subtitle === "string" ? subtitle : "", value].filter(Boolean).join(", ")}>
      {body}
    </PressableScale>
  );
}

// Liste kabı: sayfa kenar boşluğu; kart/gölge yok.
export function LineList({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View testID={testID} style={[{ paddingHorizontal: GUTTER }, style]}>
      {children}
    </View>
  );
}

// Bölüm başlığı (18 pt) ve sağda isteğe bağlı kısa eylem/bilgi.
export function SectionHead({ title, right, style }: { title: string; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionHead, style]}>
      <Text accessibilityRole="header" style={[styles.h2, { color: colors.textPrimary }]} numberOfLines={1}>
        {title}
      </Text>
      {typeof right === "string" ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{right}</Text> : right}
    </View>
  );
}

// Eşit aralıklı sekmeler + sayaç; seçili sekmenin altında marka gradyanı çizgisi. 4+ sekmede yatay kaydırılır.
export type TabItem = { key: string; label: string; count?: number | null; testID?: string };
export function UnderlineTabs({ items, value, onChange, style, testID }: { items: TabItem[]; value: string; onChange: (k: string) => void; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { colors, studio } = useTheme();
  const scroll = items.length > 3;
  const tabs = items.map((it) => {
    const on = it.key === value;
    return (
      <PressableScale
        key={it.key}
        testID={it.testID}
        onPress={() => onChange(it.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={it.count != null ? `${it.label}, ${it.count}` : it.label}
        style={[styles.tab, scroll ? styles.tabScroll : styles.tabEqual]}
      >
        <Text numberOfLines={1} style={[styles.tabText, { color: on ? colors.textPrimary : colors.textSecondary, fontWeight: on ? "700" : "600" }]}>
          {it.label}
          {it.count != null ? <Text style={[styles.tabCount, tabular, { color: on ? colors.primary : colors.textTertiary }]}>{`  ${it.count}`}</Text> : null}
        </Text>
        {on ? (
          <View style={[styles.underline, scroll ? styles.underlineFull : styles.underlineInset]}>
            <GradientFill colors={studio.signature} radius={1} />
          </View>
        ) : null}
      </PressableScale>
    );
  });
  return (
    <View testID={testID} accessibilityRole="tablist" style={[styles.tabsWrap, { borderBottomColor: colors.border }, style]}>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 18 }}>
          {tabs}
        </ScrollView>
      ) : (
        <View style={{ flexDirection: "row", paddingHorizontal: GUTTER }}>{tabs}</View>
      )}
    </View>
  );
}

// Sekme ekranlarının büyük başlığı (ör. Siparişler, Finans, Menü); sağda tek eylem.
export function PageTitle({ title, action, sub }: { title: string; action?: React.ReactNode; sub?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.pageTitle}>
      <View style={styles.pageTitleRow}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.h1, { color: colors.textPrimary }]}>
          {title}
        </Text>
        {action ? <View style={{ marginLeft: "auto" }}>{action}</View> : null}
      </View>
      {sub ? <Text style={[styles.meta, { color: colors.textSecondary, marginTop: 4 }]}>{sub}</Text> : null}
    </View>
  );
}

// Üçlü (ya da ikili) rakam şeridi: üstte ve altta ince çizgi; etiket küçük, değer büyük.
// onPress verilen hücre dokunulabilir; hint altında altı çizili kısa ipucu (ör. "Düzenle").
export type Figure = { label: string; value: string; tone?: "bad" | "brand" | "warn"; testID?: string; onPress?: () => void; hint?: string };
export function Figures({ items, style }: { items: Figure[]; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.figures, { borderColor: colors.border }, style]}>
      {items.map((f, i) => {
        const cell = (
          <>
            <Text style={[styles.figLabel, { color: colors.textSecondary }]} numberOfLines={2}>
              {f.label}
            </Text>
            <Text
              style={[
                styles.figValue,
                tabular,
                { fontSize: items.length >= 3 ? 18 : 22, color: f.tone === "bad" ? colors.copper : f.tone === "brand" ? colors.primary : f.tone === "warn" ? colors.amber : colors.textPrimary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {f.value}
            </Text>
            {f.hint ? <Text style={[styles.figHint, { color: colors.primary }]}>{f.hint}</Text> : null}
          </>
        );
        return f.onPress ? (
          <PressableScale key={`${f.label}-${i}`} style={styles.figure} testID={f.testID} onPress={f.onPress} accessibilityRole="button" accessibilityLabel={`${f.label}: ${f.value}${f.hint ? `, ${f.hint}` : ""}`}>
            {cell}
          </PressableScale>
        ) : (
          <View key={`${f.label}-${i}`} style={styles.figure} testID={f.testID} accessible accessibilityLabel={`${f.label}: ${f.value}`}>
            {cell}
          </View>
        );
      })}
    </View>
  );
}

// Biçimlenmiş tutar metni ("₺1.234,56", "$12,00", "-₺5,00") büyük tutar tipografisinde: simge küçük, tam kısım büyük,
// kuruş küçük ve soluk. Tutar olmayan metin (ör. "12") aynı büyüklükte düz yazılır.
export function BigText({ text, size = 40, tone, testID }: { text: string; size?: number; tone?: "bad" | "brand"; testID?: string }) {
  const { colors } = useTheme();
  const p = splitAmountText(text);
  const fs = Math.round(size * amountScale(p.whole || text));
  const color = tone === "bad" ? colors.copper : tone === "brand" ? colors.primary : colors.textPrimary;
  return (
    <Text
      testID={testID}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      maxFontSizeMultiplier={1.25}
      style={[styles.big, tabular, { fontSize: fs, lineHeight: Math.round(fs * 1.18), letterSpacing: -fs * 0.045, color }]}
    >
      {p.whole ? (
        <>
          {p.pre ? <Text style={{ fontSize: Math.round(fs * 0.74), fontWeight: "500", letterSpacing: 0 }}>{`${p.pre} `}</Text> : null}
          {p.whole}
          {p.cents ? <Text style={{ fontSize: Math.round(fs * 0.6), fontWeight: "500", color: colors.textSecondary }}>{`,${p.cents}`}</Text> : null}
          {p.post ? <Text style={{ fontSize: Math.round(fs * 0.6), fontWeight: "500", color: colors.textSecondary }}>{` ${p.post}`}</Text> : null}
        </>
      ) : (
        text
      )}
    </Text>
  );
}

// Liste/form ekranlarının düz özet başlığı (eski koyu özet kartının yerine): etiket, büyük tutar, altında rakam şeridi.
export type HeadFact = { label: string; value: string; tone?: "good" | "warn" | "bad" };
const factTone = (t?: HeadFact["tone"]): Figure["tone"] => (t === "good" ? "brand" : t);
export function SummaryHead({
  label,
  value,
  facts = [],
  footer,
  style,
  testID,
  tone,
}: {
  label: string;
  value: string;
  facts?: HeadFact[];
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  tone?: "bad" | "brand";
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[styles.head, style]}
      accessible
      accessibilityLabel={[`${label} ${value}`, ...facts.map((f) => `${f.label} ${f.value}`)].join(", ")}
    >
      <Text style={[styles.headLabel, { color: colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
      <BigText text={value} tone={tone} />
      {facts.length ? <Figures style={{ marginTop: 12 }} items={facts.map((f) => ({ label: f.label, value: f.value, tone: factTone(f.tone) }))} /> : null}
      {footer ? <View style={{ marginTop: 10 }}>{footer}</View> : null}
    </View>
  );
}

// Detay ekranlarının düz başlığı (eski koyu detay kartının yerine): solda logo/görsel, üst satır (no · kaynak), başlık,
// alt bilgi, durum; büyük ana değer; altında rakam şeridi (dokunulabilir hücre destekli).
export function DetailHead({
  leading,
  eyebrow,
  title,
  subtitle,
  badge,
  badgeBelow = false,
  value,
  valueLabel,
  valueTone,
  stats,
  children,
  style,
  testID,
  onHeadPress,
  headHint,
  headTestID,
}: {
  leading?: React.ReactNode;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  badgeBelow?: boolean;
  value?: string;
  valueLabel?: string;
  valueTone?: "bad" | "brand";
  stats?: (Omit<Figure, "tone"> & { tone?: Figure["tone"] | "good" })[];
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onHeadPress?: () => void;
  headHint?: string;
  headTestID?: string;
}) {
  const { colors } = useTheme();
  const head = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.texts}>
        {eyebrow ? (
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]} numberOfLines={1}>
            {eyebrow}
          </Text>
        ) : null}
        <Text accessibilityRole="header" style={[styles.detailTitle, { color: colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2} selectable={!onHeadPress}>
            {subtitle}
          </Text>
        ) : null}
        {headHint ? (
          <Text style={[styles.sub, { color: colors.primary, fontWeight: "700" }]} numberOfLines={1}>
            {`${headHint} ›`}
          </Text>
        ) : null}
      </View>
      {badge && !badgeBelow ? <View style={{ alignSelf: "flex-start" }}>{badge}</View> : null}
    </>
  );
  return (
    <View testID={testID} style={[styles.head, style]}>
      {onHeadPress ? (
        <PressableScale testID={headTestID} onPress={onHeadPress} accessibilityRole="button" accessibilityLabel={`${title}${headHint ? `, ${headHint}` : ""}`} style={styles.headRow}>
          {head}
        </PressableScale>
      ) : (
        <View style={styles.headRow}>{head}</View>
      )}
      {badge && badgeBelow ? <View style={{ marginTop: 8 }}>{badge}</View> : null}
      {value ? (
        <View style={{ marginTop: 14 }}>
          {valueLabel ? <Text style={[styles.headLabel, { color: colors.textSecondary }]}>{valueLabel}</Text> : null}
          <BigText text={value} tone={valueTone} />
        </View>
      ) : null}
      {stats && stats.length ? <Figures style={{ marginTop: 14 }} items={stats.map((f) => ({ ...f, tone: f.tone === "good" ? ("brand" as const) : f.tone }))} /> : null}
      {children}
    </View>
  );
}

// Uyarı/bilgi satırı (eski dolu sarı/kırmızı kutunun yerine): solda anlam renginde çizgi simge, başlık ve açıklama;
// zemin düz, altında ince çizgi. action: altında küçük bağlantı/düğme.
export function Notice({
  tone = "warn",
  title,
  text,
  icon,
  action,
  testID,
  style,
  last,
}: {
  tone?: "warn" | "bad" | "info" | "good";
  title?: string;
  text?: React.ReactNode;
  icon?: React.ReactElement<{ color?: string; size?: number }>;
  action?: React.ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  last?: boolean;
}) {
  const { colors } = useTheme();
  const color = tone === "bad" ? colors.copper : tone === "warn" ? colors.amber : tone === "good" ? colors.success : colors.primary;
  return (
    <View testID={testID} accessibilityRole={tone === "bad" || tone === "warn" ? "alert" : undefined} style={[styles.notice, !last && { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border }, style]}>
      <View style={{ paddingTop: 1 }}>{React.cloneElement(icon ?? <AlertIcon />, { color, size: 19 })}</View>
      <View style={styles.texts}>
        {title ? <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text> : null}
        {text ? typeof text === "string" ? <Text style={[styles.sub, { color: colors.textSecondary }]}>{text}</Text> : text : null}
        {action ? <View style={{ marginTop: 8, alignItems: "flex-start" }}>{action}</View> : null}
      </View>
    </View>
  );
}

// Gradyan yazılı Obi satırı (ana sayfa, iç ekranlar): solda Obi işareti, başlık + tek cümle, sağda ok.
export function ObiLine({ title = "Obi’ye sor", line, onPress, testID }: { title?: string; line: string; onPress: () => void; testID?: string }) {
  const { colors, studio } = useTheme();
  return (
    <PressableScale testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${line}`}>
      <View style={styles.row}>
        <View style={styles.leading}>
          <ObiMarkIcon colors={studio.obiText} size={21} />
        </View>
        <View style={styles.texts}>
          <Text style={[styles.title, { color: colors.primary, fontWeight: "800" }]}>{title}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2}>
            {line}
          </Text>
        </View>
        <ArrowUpRightIcon size={16} color={colors.textTertiary} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  big: { fontWeight: "600", includeFontPadding: false },
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 64, paddingVertical: 12 },
  leading: { alignItems: "center", justifyContent: "center", minWidth: 22 },
  texts: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: "500", marginTop: 2 },
  valueCol: { alignItems: "flex-end", maxWidth: "46%", gap: 2 },
  value: { fontSize: 14, fontWeight: "700", letterSpacing: -0.2 },
  logoFrame: { alignItems: "center", justifyContent: "center", borderWidth: 1, overflow: "hidden", padding: 4 },
  merch: { borderRadius: 9, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, marginTop: 24, marginBottom: 4 },
  h2: { fontSize: 18, fontWeight: "700", letterSpacing: -0.5, flexShrink: 1 },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.9, flexShrink: 1 },
  meta: { fontSize: 12.5, fontWeight: "500" },
  tabsWrap: { borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  tab: { minHeight: 46, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  tabEqual: { flex: 1 },
  tabScroll: {},
  tabText: { fontSize: 13.5, letterSpacing: -0.2 },
  tabCount: { fontSize: 12, fontWeight: "600" },
  underline: { position: "absolute", bottom: -1, height: 2, overflow: "hidden", borderRadius: 1 },
  underlineInset: { left: "12%", right: "12%" },
  underlineFull: { left: 0, right: 0 },
  pageTitle: { paddingHorizontal: GUTTER, marginTop: 4, marginBottom: 12 },
  pageTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48 },
  figures: { flexDirection: "row", gap: 8, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  figure: { flex: 1, justifyContent: "space-between", minWidth: 0 },
  figLabel: { fontSize: 12, fontWeight: "600" },
  figValue: { fontSize: 22, fontWeight: "700", marginTop: 6, letterSpacing: -0.5 },
  figHint: { fontSize: 12, fontWeight: "700", marginTop: 3 },
  head: { marginHorizontal: GUTTER, marginTop: 4 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 13 },
  headLabel: { fontSize: 13, fontWeight: "600", marginBottom: 2 },
  eyebrow: { fontSize: 12.5, fontWeight: "700", marginBottom: 2 },
  detailTitle: { fontSize: 22, lineHeight: 28, fontWeight: "700", letterSpacing: -0.7 },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 13, paddingVertical: 14 },
});
