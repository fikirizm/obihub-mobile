// Panel'deki "Obi'ye Sor" kartı (kullanıcı kararı 29 Kas: Panel kartı + Menü girişi; sekmeler değişmez).
// GET /obi/status okunamazsa (destek modülü kapalı ya da yetki yok) kart gizlenir. Dokununca yeni sohbet (/obi/new).
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../auth/AuthProvider";
import { request } from "../api";
import { statusPath, statusView } from "../obi";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { ArrowUpIcon, SparkleIcon } from "./Icons";
import { PressableScale } from "./KPICard";

export function ObiCard() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const [view, setView] = useState<ReturnType<typeof statusView> | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let alive = true;
      request<any>(statusPath, { method: "GET" }, token)
        .then((s) => alive && setView(statusView(s)))
        .catch(() => alive && setView(null));
      return () => {
        alive = false;
      };
    }, [token])
  );

  if (!view) return null;
  // Panel'de örnek cümlesiz tek satırlık giriş: dokununca yeni sohbet (/obi/new).
  return (
    <PressableScale
      testID="dash-obi"
      accessibilityRole="button"
      accessibilityLabel="Obi'ye sor, takıldığınız yerde yardım alın"
      onPress={() => router.push("/obi/new" as any)}
      style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}
    >
      <SparkleIcon size={20} color={colors.primary} />
      <Text style={[type.body, styles.placeholder, { color: colors.textTertiary }]}>Obi'ye sor</Text>
      <View style={[styles.send, { backgroundColor: colors.primary }]}>
        <ArrowUpIcon size={18} color={colors.onPrimary} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm, minHeight: 52, paddingLeft: spacing.md, paddingRight: 6, borderRadius: 16, borderWidth: 1 },
  placeholder: { flex: 1 },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
