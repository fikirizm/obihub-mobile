import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Constants from "expo-constants";
import { useAuth } from "../src/auth/AuthProvider";
import { getNeoposSettings } from "../src/api-neopos";
import { getCheckoutSettings, saveCheckoutSettings } from "../src/api-pos-checkout";
import { AUTO_INVOICE_HINT, AUTO_INVOICE_TITLE } from "../src/pos-checkout";
import { getAccountingSettings } from "../src/api";
import { parasutCompanyState, type CompanyState } from "../src/parasut-company";
import { useAppLock } from "../src/security/AppLock";
import { canAccess } from "../src/auth/permissions";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, type } from "../src/theme/tokens";
import { StackHeader } from "../src/ui/Header";
import { SegmentedControl } from "../src/ui/Chip";
import { useFeedback } from "../src/ui/Feedback";
import { Button } from "../src/ui/Button";
import { LineGroup, ListRow, SectionTitle } from "../src/ui/ListRow";

const ROLE_LABELS: Record<string, string> = {
  owner: "Hesap sahibi",
  admin: "Yönetici",
  manager: "Müdür",
  operator: "Operatör",
  accountant: "Muhasebe",
  support: "Destek",
  viewer: "İzleyici",
};

function Value({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Text style={[type.callout, { color: colors.textSecondary, maxWidth: 190 }]} numberOfLines={1}>
      {children}
    </Text>
  );
}

export default function SettingsScreen() {
  const { user, logout, token } = useAuth();
  // Sunucu ucu yoksa ya da yetki yoksa satır görünmez.
  const [neoposAvailable, setNeoposAvailable] = useState(false);
  const maySettings = canAccess(user, "settings");
  // T-0120: Paraşüt bağlıysa ya da firma seçimi bekliyorsa "Paraşüt firması" satırı.
  const [parasut, setParasut] = useState<CompanyState>({ kind: "none" });
  useEffect(() => {
    if (!token || !maySettings) return;
    getAccountingSettings(token)
      .then((acc) => setParasut(parasutCompanyState(acc)))
      .catch(() => setParasut({ kind: "none" }));
  }, [token, maySettings]);
  useEffect(() => {
    if (!token || !maySettings || Platform.OS !== "android") return;
    getNeoposSettings(token)
      .then(() => setNeoposAvailable(true))
      .catch(() => setNeoposAvailable(false));
  }, [token, maySettings]);
  // T-0130: "POS satışlarını otomatik faturalandır" (firma ayarı, web ile aynı). Uç yoksa satır görünmez.
  const [autoInvoice, setAutoInvoice] = useState<boolean | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  useEffect(() => {
    if (!token || !maySettings) return;
    getCheckoutSettings(token)
      .then((s) => setAutoInvoice(s.autoInvoice))
      .catch(() => setAutoInvoice(null));
  }, [token, maySettings]);
  const { colors, mode, setMode } = useTheme();
  const { confirm, toast } = useFeedback();
  const appLock = useAppLock();

  const toggleAutoInvoice = async (next: boolean) => {
    if (!token || autoBusy) return;
    setAutoBusy(true);
    setAutoInvoice(next);
    try {
      setAutoInvoice((await saveCheckoutSettings(token, next)).autoInvoice);
      toast(next ? "POS satışları otomatik faturalandırılacak." : "Otomatik faturalandırma kapatıldı.", "success");
    } catch (e: any) {
      setAutoInvoice(!next);
      toast(e?.message || "Ayar kaydedilemedi.", "error");
    } finally {
      setAutoBusy(false);
    }
  };

  const onLogout = async () => {
    const ok = await confirm({
      title: "Çıkış yapılsın mı?",
      message: "Hesabınıza tekrar giriş yapmanız gerekir.",
      confirmLabel: "Çıkış yap",
      destructive: true,
    });
    if (ok) await logout();
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="settings-screen">
      <StackHeader title="Ayarlar" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge }}>
        <SectionTitle title="Profil" />
        <LineGroup style={styles.block}>
          <ListRow title="Ad Soyad" trailing={<Value>{user?.full_name || "-"}</Value>} />
          <ListRow divider title="E-posta" trailing={<Value>{user?.email || "-"}</Value>} />
          <ListRow divider title="Firma" trailing={<Value>{user?.company_name || "-"}</Value>} />
          {user?.role ? <ListRow divider title="Rol" trailing={<Value>{ROLE_LABELS[user.role] || user.role}</Value>} /> : null}
        </LineGroup>
        <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Ad ve e-posta web panelinden değiştirilir.</Text>

        {canAccess(user, "settings") ? (
          <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
            <ListRow
              testID="settings-company-profile"
              title="Firma Bilgileri"
              subtitle="Ünvan, vergi bilgileri, adres ve iletişim"
              chevron
              onPress={() => router.push("/company-profile" as any)}
            />
          </LineGroup>
        ) : null}

        {maySettings && parasut.kind !== "none" ? (
          <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
            <ListRow
              testID="settings-parasut-company"
              title="Paraşüt firması"
              subtitle={parasut.subtitle}
              chevron
              onPress={() => router.push("/parasut-company" as any)}
            />
          </LineGroup>
        ) : null}

        {neoposAvailable && Platform.OS === "android" ? (
          <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
            <ListRow
              testID="settings-neopos"
              title="PayTR NeoPOS"
              subtitle="Telefonla temassız kart tahsilatı"
              chevron
              onPress={() => router.push("/neopos-settings" as any)}
            />
          </LineGroup>
        ) : null}

        {maySettings && autoInvoice !== null ? (
          <>
            <SectionTitle title="Satış (POS)" />
            <LineGroup style={styles.block}>
              <ListRow
                testID="settings-auto-invoice"
                title={AUTO_INVOICE_TITLE}
                subtitle={AUTO_INVOICE_HINT}
                trailing={
                  <Switch
                    testID="settings-auto-invoice-switch"
                    accessibilityLabel={AUTO_INVOICE_TITLE}
                    value={autoInvoice}
                    disabled={autoBusy}
                    onValueChange={toggleAutoInvoice}
                    trackColor={{ true: colors.primary, false: colors.border }}
                  />
                }
              />
            </LineGroup>
          </>
        ) : null}

        <SectionTitle title="Görünüm" />
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: "light", label: "Açık" },
            { value: "dark", label: "Koyu" },
          ]}
        />

        <SectionTitle title="Bildirimler" />
        <LineGroup style={styles.block}>
          <ListRow
            testID="settings-notifications"
            title="Bildirimler"
            subtitle="Yeni sipariş, ses, sessiz saatler, kanallar"
            chevron
            onPress={() => router.push("/notification-settings")}
          />
        </LineGroup>

        <SectionTitle title="Güvenlik" />
        <LineGroup style={styles.block}>
          <ListRow
            testID="settings-sessions"
            title="Oturumlar ve cihazlar"
            subtitle="Açık oturumları görün, cihazlardan çıkış yapın"
            chevron
            onPress={() => router.push("/sessions")}
          />
        </LineGroup>
        {appLock.supported ? (
          <>
            <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
              <ListRow
                title="Biyometrik kilit"
                subtitle="Açılışta Face ID veya parmak izi iste"
                trailing={
                  <Switch
                    testID="settings-app-lock"
                    accessibilityLabel="Biyometrik kilit"
                    value={appLock.enabled}
                    onValueChange={async (v) => {
                      const ok = await appLock.setEnabled(v);
                      if (!ok) toast("Kimlik doğrulanamadı, ayar değişmedi.", "error");
                    }}
                    trackColor={{ true: colors.primary, false: colors.border }}
                  />
                }
              />
            </LineGroup>
          </>
        ) : null}

        <SectionTitle title="Uygulama" />
        <LineGroup style={styles.block}>
          <ListRow title="Sürüm" trailing={<Value>{Constants.expoConfig?.version || "-"}</Value>} />
        </LineGroup>

        <Button testID="settings-logout" label="Çıkış yap" variant="secondary" onPress={onLogout} style={{ marginHorizontal: spacing.lg, marginTop: spacing.xl }} />

        {/* App Store 5.1.1(v): hesap ve firma silme talebi en altta (yalnız firma sahibi açar; ekran sahip olmayana açıklama gösterir). */}
        {/* T-0145 PM: yıkıcı işlem en altta "Riskli işlemler" başlığı altında, tehlike tonunda. */}
        <View style={[styles.risky, { borderTopColor: colors.border }]} testID="settings-risky">
          <Text accessibilityRole="header" style={[styles.riskyHead, { color: colors.textSecondary }]}>
            Riskli işlemler
          </Text>
          <Button testID="settings-account-delete" label="Hesabı ve firmayı sil" variant="destructive" size="sm" onPress={() => router.push("/account-delete" as any)} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  note: { marginHorizontal: spacing.lg, marginTop: spacing.xs },
  risky: { marginHorizontal: spacing.lg, marginTop: spacing.xl, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  riskyHead: { fontSize: 13, fontWeight: "700" },
});
