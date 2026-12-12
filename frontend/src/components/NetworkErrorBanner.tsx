import React from "react";
import { StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { ZapIcon } from "./Icons";

type Props = {
  visible: boolean;
  message?: string;
  offline?: boolean;
};

export function NetworkErrorBanner({ visible, message, offline }: Props) {
  const { colors } = useTheme();
  if (!visible) return null;
  // T-0145: zeminsiz şerit — anlam rengi simge ve yazıda, altında ince çizgi.
  const fg = offline ? colors.amber : colors.error;
  const defaultMsg = offline
    ? "Çevrimdışısınız, önbellekteki veriler gösteriliyor."
    : "Bağlantı hatası, veriler güncellenemiyor.";
  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      exiting={FadeOutUp.duration(200)}
      accessibilityRole="alert"
      style={[styles.banner, { borderBottomColor: colors.border }]}
    >
      <ZapIcon size={14} color={fg} />
      <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
        {message || defaultMsg}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    marginHorizontal: spacing.lg,
    marginBottom: 6,
  },
  text: { ...type.caption, fontWeight: "600", flex: 1, minWidth: 0 },
});
