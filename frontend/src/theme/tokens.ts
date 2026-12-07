// ObiHub premium design tokens
// Aligned with /app/design_guidelines.json

export const palette = {
  light: {
    background: "#F2F2F7",
    backgroundElevated: "#EBEBF0",
    surface: "#FFFFFF",
    surfaceMuted: "#F7F7FA",
    surfaceElevated: "#FFFFFF",
    border: "#DCDCE2",
    borderSubtle: "#E8E8ED",
    textPrimary: "#1D1D1F",
    textSecondary: "#515156",
    textTertiary: "#6E6E73",
    primary: "#067779",
    primaryHover: "#056C6E",
    primarySoft: "#E2F7F7",
    primaryStrong: "#056C6E",
    success: "#18783A",
    successBg: "#F0FDF4",
    warning: "#F59E0B",
    warningBg: "#FEF3C7",
    error: "#C4372B",
    errorBg: "#FEF2F2",
    info: "#067779",
    infoBg: "#E2F7F7",
    hepsijet: "#F97316",
    hepsijetSoft: "#FFF7ED",
    trendyol: "#FF671B",
    trendyolSoft: "#FFF1E8",
    hepsiburada: "#FF6000",
    hepsiburadaSoft: "#FFEFE0",
    n11: "#4F46E5",
    n11Soft: "#EEF2FF",
    woo: "#7F54B3",
    wooSoft: "#F4EEFB",
    heroGradientStart: "#13213A",
    heroGradientEnd: "#0B1424",
    heroAccent: "#21C6C7",
    violet: "#7C3AED",
    violetSoft: "#F3EEFF",
    emerald: "#059669",
    emeraldSoft: "#ECFDF5",
    amber: "#D97706",
    amberSoft: "#FFF7E6",
    chartGrid: "#E8E8ED",
    onPrimary: "#FFFFFF",
    accentGlow: "#21C6C7",
    successSolid: "#18783A",
    overlay: "rgba(11, 17, 32, 0.55)",
    // Gruplu liste ve ikincil düğme zemini (prototip --fill).
    fill: "rgba(118,118,128,0.12)",
    // Koyu/renkli dolgu üstündeki beyaz yazı (yıkıcı düğme, rozet, kaydırma eylemi).
    onSolid: "#FFFFFF",
    destructive: "#C4372B",
  },
  dark: {
    background: "#000000",
    backgroundElevated: "#0A0A0C",
    surface: "#1C1C1E",
    surfaceMuted: "#141416",
    surfaceElevated: "#2C2C2E",
    border: "#38383C",
    borderSubtle: "#2A2A2D",
    textPrimary: "#F5F5F7",
    textSecondary: "#A1A1A6",
    textTertiary: "#8E8E93",
    primary: "#21C6C7",
    primaryHover: "#46D8D8",
    primarySoft: "#0E2B33",
    primaryStrong: "#46D8D8",
    success: "#5CC46E",
    successBg: "#052E1B",
    warning: "#FBBF24",
    warningBg: "#3F2A0A",
    error: "#FF6B5E",
    errorBg: "#3B0F11",
    info: "#21C6C7",
    infoBg: "#0E2B33",
    hepsijet: "#FB923C",
    hepsijetSoft: "#3D1E08",
    trendyol: "#FF8A4C",
    trendyolSoft: "#3A1B0B",
    hepsiburada: "#FF7A2A",
    hepsiburadaSoft: "#3A1907",
    n11: "#818CF8",
    n11Soft: "#1E1B4B",
    woo: "#A78BFA",
    wooSoft: "#1F1635",
    heroGradientStart: "#162238",
    heroGradientEnd: "#0C1320",
    heroAccent: "#21C6C7",
    violet: "#8B5CF6",
    violetSoft: "#231A45",
    emerald: "#10B981",
    emeraldSoft: "#06281E",
    amber: "#F59E0B",
    amberSoft: "#3A2706",
    chartGrid: "#2A2A2D",
    onPrimary: "#060E1C",
    accentGlow: "#21C6C7",
    successSolid: "#18783A",
    overlay: "rgba(0, 0, 0, 0.65)",
    fill: "rgba(118,118,128,0.24)",
    onSolid: "#FFFFFF",
    destructive: "#C4372B",
  },
};

export type Palette = typeof palette.light;

export const spacing = {
  none: 0,
  px: 1,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 56,
};

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  pill: 9999,
  // Prototip köşeleri: gruplu liste 14, imza yüzeyi 22.
  group: 14,
  hero: 22,
};

// İmza yüzeyi her iki temada koyudur; üstündeki renkler temadan bağımsızdır.
export const onHero = {
  text: "#FFFFFF",
  soft: "rgba(255,255,255,0.72)",
  faint: "rgba(255,255,255,0.14)",
  live: "#21C6C7",
  ink: "#0B1424",
  warn: "#FCD34D",
  bad: "#FCA5A5",
};

export const fontSize = {
  xs: 11,
  sm: 13,
  base: 15,
  md: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
  hero: 36,
  display: 44,
};

export const fontWeight = {
  regular: "400" as const,
  medium: "500" as const,
  semibold: "600" as const,
  bold: "700" as const,
  heavy: "800" as const,
};

export const shadow = {
  light: {
    none: {},
    sm: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 2,
    },
    md: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 6,
    },
    lg: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.12,
      shadowRadius: 28,
      elevation: 10,
    },
    primary: {
      shadowColor: "#067779",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 18,
      elevation: 8,
    },
  },
  dark: {
    none: {},
    sm: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 6,
      elevation: 2,
    },
    md: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.5,
      shadowRadius: 18,
      elevation: 6,
    },
    lg: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.6,
      shadowRadius: 32,
      elevation: 12,
    },
    primary: {
      shadowColor: "#21C6C7",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.4,
      shadowRadius: 20,
      elevation: 8,
    },
  },
};

export type ThemeMode = "light" | "dark";

// Metin ölçeği. En küçük yazı 12 punto; para tutarları `tabular` ile eş genişlikli rakam kullanır.
// Logodaki lacivert → turkuaz → yeşil (sekme rozeti, e-posta ve bildirim daireleri).
export const brand = { navy: "#1F4E97", teal: "#02AAAC", green: "#2FB089", glow: "#0EA5B7" };
// Kamera görüntüsü zemini ve renkli yüzey üstündeki soluk beyaz.
export const cameraBg = "#000000";
export const onSolidSoft = "rgba(255,255,255,0.18)";
// Android bildirim ışığı.
export const notificationLight = "#22C55E";

// SVG yazıları web'de yazı ailesi verilmezse tırnaklı (serif) çizilir; cihazda sistem yazı tipi kullanılır.
export const svgFontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const type = {
  largeTitle: { fontSize: 30, lineHeight: 36, fontWeight: "700" as const, letterSpacing: -0.8 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700" as const, letterSpacing: -0.5 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" as const, letterSpacing: -0.3 },
  // Gruplu liste satır başlığı (iOS 17 pt).
  rowTitle: { fontSize: 17, lineHeight: 22, fontWeight: "400" as const, letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 21, fontWeight: "400" as const },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: "600" as const },
  callout: { fontSize: 14, lineHeight: 19, fontWeight: "500" as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: "400" as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const },
};

export const tabular = { fontVariant: ["tabular-nums" as const] };

// Dokunma hedefi alt sınırı (Apple HIG).
export const hitTarget = 44;
