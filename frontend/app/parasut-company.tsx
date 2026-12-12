// T-0120: Paraşüt firması seçimi / değiştirme (web Ayarlar > Muhasebe Programı, ParasutCompanyPicker eşdeğeri).
// Seçim bekleyen bağlantıda firma seçilir; bağlıda değiştirilir. Veri varken sunucu 409 ile onay ister, kayıt silinmez.
// Yetki: görme settings görüntüleme; seçim settings yönetimi; veri varken değişim sunucunun can_change kararı.
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { canAccess, canManage } from "../src/auth/permissions";
import { request } from "../src/api";
import { CONFIRM_DETAIL, NO_PERMISSION, PENDING_TEXT, canSubmit, companyOptions, parasutCompanyState, selectError, type CompaniesResponse, type CompanyState } from "../src/parasut-company";
import { useTheme } from "../src/theme/ThemeProvider";
import { radius, spacing, type } from "../src/theme/tokens";
import { Button } from "../src/ui/Button";
import { useFeedback } from "../src/ui/Feedback";
import { StackHeader } from "../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../src/ui/ListRow";

export default function ParasutCompanyScreen() {
  const { token, user } = useAuth();
  const canView = canAccess(user, "settings");
  const canEdit = canManage(user, "settings");
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [conn, setConn] = useState<CompanyState | null>(null);
  const [data, setData] = useState<CompaniesResponse | null>(null);
  const [error, setError] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !canView) return;
    setError("");
    try {
      const state = parasutCompanyState(await request<any>("/settings/accounting", { method: "GET" }, token));
      setConn(state);
      if (state.kind === "none") return;
      setData(await request<CompaniesResponse>("/parasut/companies", { method: "GET" }, token));
    } catch (e: any) {
      setError(e?.message || "Paraşüt firmaları şu an alınamadı.");
    }
  }, [token, canView]);
  useEffect(() => {
    load();
  }, [load]);

  const pending = conn?.kind === "pending";
  const currentId = conn?.kind === "connected" ? conn.companyId : "";

  const send = async (companyId: string, confirmed: boolean): Promise<void> => {
    if (!token) return;
    setBusy(true);
    try {
      const r = await request<any>("/parasut/companies/select", { method: "POST", body: JSON.stringify({ company_id: companyId, confirm: confirmed }) }, token);
      toast(r?.message || "Paraşüt firması seçildi", "success");
      setValue("");
      await load();
    } catch (e: any) {
      const res = selectError(e);
      if (res.confirm && !confirmed) {
        setBusy(false);
        const ok = await confirm({ title: "Paraşüt firmasını değiştir", message: `${res.message}\n\n${CONFIRM_DETAIL}`, confirmLabel: "Evet, firmayı değiştir" });
        if (ok) return send(companyId, true);
        return;
      }
      toast(res.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const options = companyOptions(data, currentId);
  const blocked = !pending && data?.can_change === false;
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="parasut-company-screen">
      <StackHeader title="Paraşüt firması" subtitle="ObiHub'ın çalışacağı Paraşüt firması" />
      <ScrollView contentContainerStyle={styles.pad}>
        {!canView ? (
          <Text style={[type.body, { color: colors.textSecondary }]}>Muhasebe programı ayarlarını görme yetkiniz yok.</Text>
        ) : error ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={[type.footnote, { color: colors.error }]} accessibilityRole="alert">
              {error}
            </Text>
            <Button testID="parasut-company-retry" label="Tekrar dene" variant="secondary" onPress={load} />
          </View>
        ) : conn === null ? (
          <Text style={[type.callout, { color: colors.textSecondary }]}>Paraşüt firmaları yükleniyor…</Text>
        ) : conn.kind === "none" ? (
          <Text style={[type.body, { color: colors.textSecondary }]}>Paraşüt bağlı değil. Bağlantı web panelinde Ayarlar &gt; Muhasebe Programı'ndan kurulur.</Text>
        ) : (
          <>
            {/* Zeminsiz not: anlam rengi yalnız sol çizgide. */}
            <View style={[styles.note, { borderLeftColor: pending ? colors.amber : colors.primary }]}>
              <Text style={[type.footnote, { color: colors.textPrimary }]}>{pending ? PENDING_TEXT : conn.subtitle}</Text>
            </View>
            {blocked ? (
              <Text style={[type.footnote, { color: colors.warning }]} accessibilityRole="alert">
                {NO_PERMISSION}
              </Text>
            ) : null}
            <SectionTitle title="Paraşüt firmaları" />
            {data === null ? (
              <Text style={[type.callout, { color: colors.textSecondary }]}>Paraşüt firmaları yükleniyor…</Text>
            ) : !options.length ? (
              <Text style={[type.callout, { color: colors.textSecondary }]}>Paraşüt hesabınızda erişebildiğiniz firma bulunamadı. Paraşüt'teki yetkinizi kontrol edin.</Text>
            ) : (
              <LineGroup>
                {options.map((o, k) => {
                  const picked = value ? value === o.id : o.current;
                  return (
                    <ListRow
                      key={o.id}
                      testID={`parasut-company-${o.id}`}
                      divider={k > 0}
                      title={o.title}
                      subtitle={o.hint}
                      trailing={picked ? <Text style={[type.bodyStrong, { color: colors.primary }]}>✓</Text> : undefined}
                      onPress={canEdit && !busy ? () => setValue(o.id) : undefined}
                      accessibilityLabel={`${o.title}, ${o.hint}${picked ? ", seçili" : ""}`}
                    />
                  );
                })}
              </LineGroup>
            )}
            {canEdit ? (
              <Button testID="parasut-company-submit" label="Bu firmayla devam et" busy={busy} disabled={busy || !canSubmit({ pending, value, currentId, data })} onPress={() => send(value, false)} />
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  note: { borderLeftWidth: 2, paddingLeft: spacing.sm, paddingVertical: 2 },
});
