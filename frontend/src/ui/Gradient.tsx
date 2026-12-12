import React, { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";

// Marka gradyanı dolgusu (T-0144): yalnız ana düğme, seçili sekme çizgisi, eğri ve Obi satırında kullanılır.
// Kapsayıcının köşe yuvarlaması ve kırpması çağırandadır; kimlik her örnekte benzersiz (web'de aynı kimlik çakışır).
export function GradientFill({ colors, radius = 0 }: { colors: string[]; radius?: number }) {
  const id = `g-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const step = colors.length > 1 ? 1 / (colors.length - 1) : 1;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0.35" x2="1" y2="0.65">
            {colors.map((c, i) => (
              <Stop key={i} offset={String(Math.min(1, i * step))} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

// Sayfa üstündeki çok hafif mavi + yeşim ışık (Design Lab .folio / .inside:before). Kaydırmaz; içeriğin arkasında durur.
export function TopTint({ height = 320 }: { height?: number }) {
  const { studio } = useTheme();
  const id = `t-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[styles.tint, { height }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}-a`} cx="14%" cy="23%" rx="94%" ry="73%" fx="14%" fy="23%">
            <Stop offset="0" stopColor={studio.tintBlue} stopOpacity={studio.tintOpacity[0]} />
            <Stop offset="1" stopColor={studio.tintBlue} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${id}-b`} cx="88%" cy="18%" rx="88%" ry="80%" fx="88%" fy="18%">
            <Stop offset="0" stopColor={studio.tintJade} stopOpacity={studio.tintOpacity[1]} />
            <Stop offset="1" stopColor={studio.tintJade} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-a)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-b)`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tint: { position: "absolute", left: 0, right: 0, top: 0 },
});
