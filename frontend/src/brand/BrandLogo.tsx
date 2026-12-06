// Resmî ObiHub logosu (işaret + yazı). Açık temada obihub-logo.svg, koyuda obihub-logo-beyaz.svg; çizilmiş/yaklaşık işaret yok.
import React from "react";
import { SvgXml } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";
import { LOGO_VIEWBOX, LOGO_XML, LOGO_XML_WHITE } from "./logo-xml";

export function BrandLogo({ height = 24, onDark }: { height?: number; onDark?: boolean }) {
  const { mode } = useTheme();
  const white = onDark ?? mode === "dark";
  const width = (height * LOGO_VIEWBOX.width) / LOGO_VIEWBOX.height;
  return <SvgXml xml={white ? LOGO_XML_WHITE : LOGO_XML} width={width} height={height} accessibilityLabel="ObiHub" accessibilityRole="image" />;
}
