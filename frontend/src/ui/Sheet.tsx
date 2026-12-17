// Alttan açılan sade pencere (T-0144 Design Lab dialog): başlık + kapat, içerik ince çizgili satırlar.
import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";
import { spacing } from "../theme/tokens";
import { CloseIcon } from "../components/Icons";
import { PressableScale } from "../components/KPICard";
import { Button } from "./Button";

export function Sheet({ visible, title, sub, onClose, children, testID }: { visible: boolean; title: string; sub?: string; onClose: () => void; children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* iOS: alandaki klavye pencereyi örtmesin (T-0228 yanıt alanı). */}
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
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
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 520 }} contentContainerStyle={{ paddingHorizontal: spacing.lg }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
  acts: { gap: spacing.sm, paddingTop: spacing.md },
  risky: { gap: spacing.sm, marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  riskyHead: { fontSize: 13, fontWeight: "700" },
});

// T-0145: liste satırının işlem penceresi (satıra dokununca açılır). Üstte isteğe bağlı ayrıntı, ardından çerçeveli
// işlemler; silme gibi geri dönüşü zor işlemler en altta "Riskli işlemler" başlığı altında (T-0142 kuralı).
export type SheetAction = { key: string; label: string; onPress: () => void; testID?: string; busy?: boolean; disabled?: boolean };
export function ActionSheet({
  visible,
  title,
  sub,
  onClose,
  actions = [],
  risky = [],
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  sub?: string;
  onClose: () => void;
  actions?: SheetAction[];
  risky?: SheetAction[];
  children?: React.ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  // iOS'ta kapanan pencerenin üstüne yeni pencere (onay) açılamaz: işlem kapanış animasyonundan sonra çalışır.
  const run = (a: SheetAction) => () => {
    onClose();
    setTimeout(a.onPress, 350);
  };
  return (
    <Sheet visible={visible} title={title} sub={sub} onClose={onClose} testID={testID}>
      {children}
      {actions.length ? (
        <View style={styles.acts}>
          {actions.map((a) => (
            <Button key={a.key} testID={a.testID} variant="secondary" label={a.label} busy={a.busy} disabled={a.disabled} onPress={run(a)} />
          ))}
        </View>
      ) : null}
      {risky.length ? (
        <View style={[styles.risky, { borderTopColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.riskyHead, { color: colors.textSecondary }]}>
            Riskli işlemler
          </Text>
          {risky.map((a) => (
            <Button key={a.key} testID={a.testID} variant="destructive" label={a.label} busy={a.busy} disabled={a.disabled} onPress={run(a)} />
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}
