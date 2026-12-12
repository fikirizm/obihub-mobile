// Alttan açılan sade pencere (T-0144 Design Lab dialog): başlık + kapat, içerik ince çizgili satırlar.
import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";
import { spacing } from "../theme/tokens";
import { CloseIcon } from "../components/Icons";
import { PressableScale } from "../components/KPICard";

export function Sheet({ visible, title, sub, onClose, children, testID }: { visible: boolean; title: string; sub?: string; onClose: () => void; children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel="Kapat" accessibilityRole="button" />
        <View testID={testID} style={[styles.panel, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            <PressableScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close} testID={testID ? `${testID}-close` : undefined}>
              <CloseIcon size={20} color={colors.textPrimary} />
            </PressableScale>
          </View>
          {sub ? <Text style={[styles.sub, { color: colors.textSecondary }]}>{sub}</Text> : null}
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingHorizontal: spacing.lg }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  panel: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 6, maxWidth: 560, width: "100%", alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: spacing.lg, paddingRight: spacing.sm, minHeight: 52 },
  title: { fontSize: 18, fontWeight: "700", letterSpacing: -0.5, flex: 1 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  sub: { fontSize: 13, paddingHorizontal: spacing.lg, marginBottom: 4 },
});
