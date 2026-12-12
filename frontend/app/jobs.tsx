import React, { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { getSyncJobs, retrySyncJobs } from "../src/api";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, type } from "../src/theme/tokens";
import { FadeInDown } from "react-native-reanimated";
import { AlertIcon, CheckIcon, RefreshIcon } from "../src/components/Icons";
import { SafeAnimatedView } from "../src/components/SafeAnimatedView";
import { EmptyState } from "../src/components/EmptyState";
import { StatusBadge } from "../src/components/StatusBadge";
import { Button } from "../src/ui/Button";
import { Chip, ChipRow } from "../src/ui/Chip";
import { useFeedback } from "../src/ui/Feedback";
import { RowsSkeleton } from "../src/components/Skeleton";
import { SummaryHead } from "../src/ui/Studio";
import { StackHeader } from "../src/ui/Header";
import { IconTile } from "../src/ui/ListRow";
import type { SyncJob } from "../src/types";

type Filter = "all" | "failed" | "success";

function when(ts?: string) {
  const d = ts ? new Date(ts) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
}

export default function JobsScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [filter, setFilter] = useState<Filter>("failed");
  const [jobs, setJobs] = useState<SyncJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        const res = await getSyncJobs(token, { status: filter === "all" ? undefined : filter });
        setJobs(res.items);
        setError(null);
      } catch (e: any) {
        setError(e?.message || "İşler yüklenemedi.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, filter]
  );

  useEffect(() => {
    load();
  }, [load]);

  const retry = async (job: SyncJob) => {
    if (!token) return;
    setRetryingId(job.id);
    try {
      const res = await retrySyncJobs(token, [job.id]);
      if ((res?.success_count ?? 0) > 0) toast("İş yeniden çalıştırıldı", "success");
      else toast("İş yeniden denendi ama başarısız oldu.", "error");
      await load(true);
    } catch (e: any) {
      toast(e?.message || "Yeniden denenemedi.", "error");
    } finally {
      setRetryingId(null);
    }
  };

  const failedCount = jobs.filter((j) => j.status !== "success").length;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="jobs-screen">
      <StackHeader title="Senkron işleri" subtitle="Son 25 kayıt" />
      <ChipRow>
        <Chip label="Başarısız" selected={filter === "failed"} onPress={() => setFilter("failed")} testID="jobs-filter-failed" />
        <Chip label="Başarılı" selected={filter === "success"} onPress={() => setFilter("success")} />
        <Chip label="Tümü" selected={filter === "all"} onPress={() => setFilter("all")} />
      </ChipRow>
      {loading ? (
        <RowsSkeleton rows={4} label="İşler yükleniyor" />
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={(j) => j.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={colors.primary} />}
          ListHeaderComponent={
            filter === "all" && jobs.length > 0 ? (
              <SafeAnimatedView entering={FadeInDown.duration(380)} style={{ marginBottom: spacing.sm }}>
                <SummaryHead
                  style={{ marginHorizontal: 0 }}
                  testID="jobs-summary"
                  label="Son senkron işleri"
                  value={String(jobs.length)}
                  facts={[
                    { label: "Başarısız", value: String(failedCount), tone: failedCount > 0 ? "bad" : undefined },
                    { label: "Başarılı", value: String(jobs.length - failedCount), tone: "good" },
                  ]}
                />
              </SafeAnimatedView>
            ) : null
          }
          renderItem={({ item, index }) => {
            const ok = item.status === "success";
            const tone = ok ? colors.success : colors.error;
            // Sunucu, ürünü bulunamayan ve iletisi olmayan kayıtlarda "-" yer tutucusu döndürür; veri sayılmaz.
            const real = (v?: string) => (v && v.trim() !== "-" ? v.trim() : "");
            const title = real(item.product_name) || (item.sku ? `SKU ${item.sku}` : "Silinmiş ürün");
            const message = real(item.message);
            const card = (
              <View style={[styles.card, { borderTopColor: colors.border }, index === 0 && { borderTopWidth: 0 }]}>
                <View style={styles.cardHead}>
                  <IconTile tone={ok ? undefined : "error"}>
                    {ok ? <CheckIcon size={18} color={tone} /> : <AlertIcon size={18} color={tone} />}
                  </IconTile>
                  <View style={styles.cardBody}>
                    <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
                      {title}
                    </Text>
                    <Text style={[type.caption, { color: colors.textTertiary, marginTop: 2 }]} numberOfLines={2}>
                      {[item.integration_name || item.provider_label || item.provider, when(item.timestamp)].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <StatusBadge label={ok ? "Başarılı" : "Başarısız"} kind={ok ? "success" : "error"} size="sm" />
                </View>
                {message ? (
                  <View style={[styles.message, { borderLeftColor: ok ? colors.border : colors.error }]}>
                    <Text style={[type.footnote, { color: colors.textSecondary }]}>{message}</Text>
                  </View>
                ) : null}
                {!ok && item.retryable ? (
                  <Button
                    testID={`job-retry-${item.id}`}
                    label="Yeniden dene"
                    variant="secondary"
                    size="sm"
                    icon={<RefreshIcon size={16} color={colors.textPrimary} />}
                    busy={retryingId === item.id}
                    disabled={Boolean(retryingId)}
                    onPress={() => retry(item)}
                    style={{ marginTop: spacing.sm, alignSelf: "flex-start" }}
                  />
                ) : null}
              </View>
            );
            return index < 8 ? (
              <SafeAnimatedView entering={FadeInDown.delay(60 + index * 35).duration(320)}>{card}</SafeAnimatedView>
            ) : (
              card
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={
                error ? (
                  <AlertIcon size={30} color={colors.error} />
                ) : filter === "failed" ? (
                  <CheckIcon size={30} color={colors.success} />
                ) : (
                  <RefreshIcon size={30} color={colors.primary} />
                )
              }
              title={error ? "İşler yüklenemedi" : filter === "failed" ? "Başarısız iş yok" : "Kayıt yok"}
              description={error || (filter === "failed" ? "Son kayıtlarda başarısız ürün eşitleme işi görünmüyor." : "Ürün eşitleme işleri burada listelenir.")}
              actionLabel={error ? "Tekrar dene" : undefined}
              onAction={error ? () => load() : undefined}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.huge },
  card: { paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 13 },
  cardBody: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  message: { marginTop: spacing.sm, marginLeft: 39, borderLeftWidth: 2, paddingLeft: spacing.sm, paddingVertical: 2 },
});
