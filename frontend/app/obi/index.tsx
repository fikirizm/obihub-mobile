// "Obi'ye Sor" geçmişi — GET /obi/conversations (90 gün saklanır), silme DELETE /obi/conversations/{id}. Yeni sohbet /obi/new.
// Web: pages/ObiAskPage.jsx (sol sütun). Kurallar: src/obi.ts.
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { convPath, historyRow, listPath } from "../../src/obi";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing } from "../../src/theme/tokens";
import { formatDate } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, MailIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";

export default function ObiHistoryScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await request<any>(listPath, { method: "GET" }, token);
      setItems(Array.isArray(r?.items) ? r.items : []);
      setError("");
    } catch (e: any) {
      setError(e?.message || "Sohbet geçmişi yüklenemedi.");
    } finally {
      setRefreshing(false);
    }
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const remove = async (id: string, title: string) => {
    if (!token) return;
    const ok = await confirm({ title: "Sohbet silinsin mi?", message: `“${title}” sohbeti kalıcı olarak silinir.`, confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    try {
      await request<any>(convPath(id), { method: "DELETE" }, token);
      setItems((prev) => (prev || []).filter((c) => c.id !== id));
      toast("Sohbet silindi.", "success");
    } catch (e: any) {
      toast(e?.message || "Sohbet silinemedi.", "error");
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="obi-history-screen">
      <StackHeader title="Obi sohbetleri" subtitle="90 gün saklanır" right={<Button testID="obi-new" size="sm" label="Yeni sohbet" onPress={() => router.push("/obi/new" as any)} />} />
      {error ? (
        <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Geçmiş yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={load} />
      ) : items === null ? (
        <FormSkeleton fields={3} label="Sohbetler yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.primary} />}
        >
          {!items.length ? (
            <EmptyState
              icon={<MailIcon size={30} color={colors.textTertiary} />}
              title="Henüz sohbet yok"
              description="Obi'ye ObiHub'da takıldığınız her şeyi sorabilirsiniz."
              actionLabel="Yeni sohbet"
              onAction={() => router.push("/obi/new" as any)}
            />
          ) : null}
          {items.length ? (
            <LineGroup style={styles.block}>
              {items.map((c, i) => {
                const v = historyRow(c);
                return (
                  <View key={c.id} testID={`obi-conv-${c.id}`}>
                    <ListRow
                      divider={i > 0}
                      chevron
                      onPress={() => router.push({ pathname: "/obi/[id]", params: { id: c.id } } as any)}
                      title={v.title}
                      subtitle={v.preview || undefined}
                      meta={[formatDate(c.updated_at), v.escalated ? "Destek talebine aktarıldı" : ""].filter(Boolean).join(" · ")}
                      footer={<Button size="sm" variant="ghost" label="Sil" onPress={() => remove(c.id, v.title)} style={{ alignSelf: "flex-start" }} />}
                    />
                  </View>
                );
              })}
            </LineGroup>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg } });
