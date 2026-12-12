import { palette } from "../theme/tokens";
import React from "react";
import Svg, { Path, Circle, Rect, Line, G, Defs, LinearGradient, Stop } from "react-native-svg";

type IconProps = { size?: number; color?: string; strokeWidth?: number };

export const HomeIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M3 11.2 12 4l9 7.2V20a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-8.8Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </Svg>
);

export const PlugIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 8.5 5.5 12 8 14.5l-3 3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="m15 9.5 3.5-3.5L21 8.5l-3.5 3.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9 15 15 9m-3 6 5 5m-9-5 4 4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ReceiptIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M6 3.5h9l3 3V21l-2.5-1.5L13.5 21l-2.5-1.5L8.5 21 6 19.5z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path d="M9 9h6M9 12.5h6M9 16h4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const ChartIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 20h16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    <Path d="M7 17v-5M12 17V7M17 17v-9" stroke={color} strokeWidth={strokeWidth + 0.2} strokeLinecap="round" />
    <Path d="m4 12 4-2.5 4 1.8 6-4.3" stroke={color} strokeWidth={strokeWidth - 0.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />
  </Svg>
);

export const TruckIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 7h11v9H3zM14 10h3.6l2.4 2.3V16H14z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Circle cx={7} cy={18} r={1.6} stroke={color} strokeWidth={strokeWidth} />
    <Circle cx={17.5} cy={18} r={1.6} stroke={color} strokeWidth={strokeWidth} />
  </Svg>
);

export const SearchIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={strokeWidth} />
    <Path d="m20 20-3.2-3.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

// Liste satırındaki ayrıntı oku (›).
export const ChevronRightIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2.2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m9 5 7 7-7 7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ChevronLeftIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2.2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m15 5-7 7 7 7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ArrowRightIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 12h14m-5-5 5 5-5 5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ArrowUpIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2.2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 19V5m0 0-6 6m6-6 6 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ArrowLeftIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M19 12H5m5-5-5 5 5 5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const RefreshIcon = ({ size = 18, color = palette.light.onSolid, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3.5 12a8.5 8.5 0 0 1 14.6-6L21 9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M21 4v5h-5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20.5 12A8.5 8.5 0 0 1 5.9 18L3 15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M3 20v-5h5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const PrinterIcon = ({ size = 22, color = palette.light.onSolid, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M7 9V4h10v5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Rect x={4} y={9} width={16} height={8} rx={2} stroke={color} strokeWidth={strokeWidth} />
    <Rect x={7} y={14} width={10} height={6} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
    <Circle cx={17} cy={12} r={1} fill={color} />
  </Svg>
);

export const CloudIcon = ({ size = 22, color = palette.light.onSolid, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M7 18a4 4 0 0 1-.5-7.97 6 6 0 0 1 11.69 1.31A4 4 0 0 1 17 18Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <Path d="M12 12v6m0 0-2-2m2 2 2-2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const DownloadIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 4v12m0 0-4-4m4 4 4-4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M5 20h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const CheckIcon = ({ size = 18, color = palette.light.success, strokeWidth = 2.4 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 12.5 9.7 17 19 7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const ClockIcon = ({ size = 18, color = palette.light.warning, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
    <Path d="M12 7v5l3.2 1.9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const TrendUpIcon = ({ size = 16, color = palette.light.success, strokeWidth = 2.4 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m4 17 6-6 4 4 7-8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M14 7h7v7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const TrendDownIcon = ({ size = 16, color = palette.light.error, strokeWidth = 2.4 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m4 7 6 6 4-4 7 8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M14 17h7v-7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const SunIcon = ({ size = 20, color = palette.light.warning, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={4.5} stroke={color} strokeWidth={strokeWidth} />
    <Path
      d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </Svg>
);

export const MoonIcon = ({ size = 20, color = palette.light.textTertiary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M21 13.4A8.5 8.5 0 0 1 10.6 3a8.5 8.5 0 1 0 10.4 10.4Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </Svg>
);

export const LogoutIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M16 8l4 4-4 4M20 12H10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const BellIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M8 17h8l-1.2-1.8a6.2 6.2 0 0 1-1-3.4V10a3.8 3.8 0 1 0-7.6 0v1.8a6.2 6.2 0 0 1-1 3.4L8 17Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
    <Path d="M10.2 18.2a1.8 1.8 0 0 0 3.6 0" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const PackageIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M4 7l8 4 8-4M12 11v10M8 5l8 4" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
  </Svg>
);

export const ZapIcon = ({ size = 18, color = palette.light.warning, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" fill="none" />
  </Svg>
);

export const WalletIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M21 11h-4.5a2.5 2.5 0 1 0 0 5H21" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={16.5} cy={13.5} r={1} fill={color} />
  </Svg>
);

export const InboxIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 13.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4.5l-3.5-7A2 2 0 0 0 14.7 5H9.3a2 2 0 0 0-1.8 1.5z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M4 13.5h5l1 2h4l1-2h5" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
  </Svg>
);

export const FilterIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 5h16l-6 8v6l-4-2v-4Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
  </Svg>
);

export const PlusIcon = ({ size = 20, color = palette.light.onSolid, strokeWidth = 2.4 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const CloseIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6l12 12M18 6 6 18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const TrashIcon = ({ size = 18, color = palette.light.error, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 7h16M10 4h4m-7 3 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M10 11v6M14 11v6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const TagIcon = ({ size = 18, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m4 13 9-9 7 .5.5 7-9 9z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Circle cx={15.5} cy={8.5} r={1.4} stroke={color} strokeWidth={strokeWidth} />
  </Svg>
);

export const SparkleIcon = ({ size = 16, color = palette.light.accentGlow, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3v4M12 17v4M3 12h4M17 12h4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    <Path d="M12 8a4 4 0 0 0 4 4 4 4 0 0 0-4 4 4 4 0 0 0-4-4 4 4 0 0 0 4-4Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
  </Svg>
);

export const FileTextIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const LinkIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const MailIcon = ({ size = 20, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M22 6l-10 7L2 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export { Svg, Path, Circle, Rect, Line, G };

export const MenuIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3.5" y="3.5" width="7" height="7" rx="2" stroke={color} strokeWidth={strokeWidth} />
    <Rect x="13.5" y="3.5" width="7" height="7" rx="2" stroke={color} strokeWidth={strokeWidth} />
    <Rect x="3.5" y="13.5" width="7" height="7" rx="2" stroke={color} strokeWidth={strokeWidth} />
    <Rect x="13.5" y="13.5" width="7" height="7" rx="2" stroke={color} strokeWidth={strokeWidth} />
  </Svg>
);

export const BagIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 8h14l-1 12H6L5 8Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M9 8V7a3 3 0 0 1 6 0v1" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const SettingsIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={strokeWidth} />
    <Path
      d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </Svg>
);

export const AlertIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 4 3 19.5h18L12 4Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Path d="M12 10v4.5M12 17v.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const UserIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={strokeWidth} />
    <Path d="M4.5 20.5c1-3.6 4-5.5 7.5-5.5s6.500 1.900 7.500 5.500" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const PhoneIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M5 4h3.5l1.8 4.4-2.3 1.4a11 11 0 0 0 6.2 6.2l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </Svg>
);

export const MapPinIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    <Circle cx={12} cy={10} r={2.3} stroke={color} strokeWidth={strokeWidth} />
  </Svg>
);

export const BarcodeIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 6v12M7.5 6v12M11 6v12M14 6v12M17 6v12M20 6v12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

export const CopyIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={8.5} y={8.5} width={11.5} height={11.5} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
    <Path d="M15.5 5.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

// T-0144 Design Lab çizgi simgeleri (24 pt ızgara, yuvarlak uç; nötr renk çağırandan).
const strokeProps = (color: string, strokeWidth: number) => ({ stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" });

export const EyeIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.8 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M2.1 12.3a1 1 0 0 1 0-.6 10.7 10.7 0 0 1 19.8 0 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-19.8 0" {...strokeProps(color, strokeWidth)} />
    <Circle cx={12} cy={12} r={3} {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const EyeOffIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.8 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M10.7 5.1a10.7 10.7 0 0 1 11.2 6.6 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.3-4.3M17.5 17.5a10.7 10.7 0 0 1-15.4-5.2 1 1 0 0 1 0-.6 10.7 10.7 0 0 1 4.4-5.1M2 2l20 20" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ScanLineIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const HandCoinsIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17M7 21l1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.8-2.9l-4.2 3.9M2 16l6 6" {...strokeProps(color, strokeWidth)} />
    <Circle cx={16} cy={9} r={2.9} {...strokeProps(color, strokeWidth)} />
    <Circle cx={6} cy={5} r={3} {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ArrowUpRightIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M7 7h10v10M7 17 17 7" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ArrowDownRightIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m7 7 10 10M17 7v10H7" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ArrowDownLeftIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M17 7 7 17M17 17H7V7" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ArrowsLeftRightIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ChevronDownIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 2 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="m6 9 6 6 6-6" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ShareIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={18} cy={5} r={3} {...strokeProps(color, strokeWidth)} />
    <Circle cx={6} cy={12} r={3} {...strokeProps(color, strokeWidth)} />
    <Circle cx={18} cy={19} r={3} {...strokeProps(color, strokeWidth)} />
    <Path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const SlidersIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

export const ClipboardListIcon = ({ size = 24, color = palette.light.textPrimary, strokeWidth = 1.9 }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={5} y={4} width={14} height={17} rx={2} {...strokeProps(color, strokeWidth)} />
    <Path d="M9 9h6M9 13h6M9 17h3" {...strokeProps(color, strokeWidth)} />
  </Svg>
);

// Obi işareti: konuşma balonu + onay; çizgisi marka gradyanıyla (renkler temadan, studio.obiText).
// Gradyan kimliği her örnekte benzersiz: web'de yığındaki önceki ekranla aynı kimlik çakışıp çizgiyi görünmez yapar.
export function ObiMarkIcon({ size = 22, colors, strokeWidth = 2.1 }: { size?: number; colors: string[]; id?: string; strokeWidth?: number }) {
  const id = `obi-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0.3">
          <Stop offset="0" stopColor={colors[0]} />
          <Stop offset="1" stopColor={colors[colors.length - 1]} />
        </LinearGradient>
      </Defs>
      <Path d="M3 5.5Q3 3 5.5 3H18Q21 3 21 6V15Q21 18 18 18H11L6 21V18Q3 18 3 15Z M8 9L11.5 12.5L16 8" stroke={`url(#${id})`} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}
