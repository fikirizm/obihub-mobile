// Panel'deki "Obi'ye Sor" kartı (kullanıcı kararı 29 Kas: Panel kartı + Menü girişi; sekmeler değişmez).
// GET /obi/status okunamazsa (destek modülü kapalı ya da yetki yok) kart gizlenir. Dokununca yeni sohbet (/obi/new).
import React, { useCallback, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../auth/AuthProvider";
import { request } from "../api";
import { statusPath, statusView } from "../obi";
import { spacing, type } from "../theme/tokens";
import { ArrowRightIcon } from "./Icons";
import { PressableScale } from "./KPICard";
import { HeroCard } from "../ui/HeroCard";

const OBI = require("../../assets/obihub/obi-gosteren.png");

export function ObiCard() {
  const { token } = useAuth();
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
  return (
    <PressableScale
      testID="dash-obi"
      accessibilityRole="button"
      accessibilityLabel="Obi'ye Sor, takıldığınız yerde yardım alın"
      onPress={() => router.push("/obi/new" as any)}
      style={styles.wrap}
    >
      <HeroCard tone="blue">
        <View style={styles.card}>
        <View style={styles.text}>
          <Text style={[type.caption, styles.eyebrow]}>YAPAY ZEKÂ DESTEK</Text>
          <Text style={[type.title, { color: "#FFFFFF" }]}>Obi'ye Sor</Text>
          <Text style={[type.footnote, { color: "rgba(255,255,255,0.86)" }]}>
            Takıldığınız yerde adım adım yol gösterir. Çözemezse destek ekibine aktarır.
          </Text>
          <View style={styles.cta}>
            <Text style={[type.callout, { color: "#FFFFFF", fontWeight: "700" }]}>Sohbet başlat</Text>
            <ArrowRightIcon size={14} color="#FFFFFF" />
          </View>
        </View>
        <Image source={OBI} style={styles.obi} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
      </HeroCard>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // HeroCard kendi yatay boşluğunu ve iç boşluğunu verir; görsel alt kenara otursun diye iç boşluk burada geri alınır.
  wrap: { marginTop: spacing.md },
  card: { flexDirection: "row", alignItems: "flex-end", margin: -spacing.lg, paddingLeft: spacing.lg, paddingTop: spacing.lg, minHeight: 168 },
  text: { flex: 1, gap: 4, paddingBottom: spacing.lg },
  eyebrow: { color: "rgba(255,255,255,0.75)", fontWeight: "700", letterSpacing: 0.8 },
  cta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm },
  obi: { width: 96, height: 158, marginRight: spacing.sm, marginBottom: -4 },
});
