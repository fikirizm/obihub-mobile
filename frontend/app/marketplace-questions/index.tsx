// Müşteri Soruları (Dalga 1B; web /panel/e-ticaret/musteri-sorulari). Trendyol, Hepsiburada ve İdefix soruları tek listede.
// Sekmeler Cevap bekleyen · Cevaplanan · Tümü; kanal süzgeci, arama, sayfalama ("Daha fazla"), "Şimdi eşitle".
// Menü > Operasyon (kullanıcı kararı 28 Kas): soru destekleyen bağlı kanal + Satışlar yetkisi; rozet bekleyen sayı (menu.tsx).
// Kurallar: src/marketplace-questions.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { badgeView, capsPath, channelOptions, listPath, productTitle, rowMeta, syncIssues, syncPath, syncResult, TABS, tabCount } from "../../src/marketplace-questions";
import { setQuestion, takeQuestionsChanged } from "../../src/question-store";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, InboxIcon } from "../../src/components/Icons";
import { OptionPicker } from "../../src/components/OptionPicker";
import { PlatformLogo } from "../../src/components/PlatformLogo";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Note } from "../../src/components/sms/SmsParts";
import { useDebounce } from "../../src/hooks/useDebounce";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { SearchField } from "../../src/ui/SearchField";

export default function MarketplaceQuestionsScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [tab, setTab] = useState<string>("waiting");
  const [provider, setProvider] = useState("");
  const [search, setSearch] = useState("");
  const q = useDebounce(search.trim(), 300);
  const [data, setData] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [caps, setCaps] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!token) return;
    request<any>(capsPath, { method: "GET" }, token)
      .then((r) => setCaps(Array.isArray(r?.channels) ? r.channels : []))
      .catch(() => setCaps([]));
  }, [token]);

  const load = useCallback(
    async (nextPage = 1) => {
      if (!token) return;
      const my = ++seq.current;
      if (nextPage > 1) setMore(true);
      try {
        const d = await request<any>(listPath({ tab, provider, q, page: nextPage }), { method: "GET" }, token);
        if (my !== seq.current) return;
        const rows = Array.isArray(d?.items) ? d.items : [];
        setData(d);
        setItems((prev) => (nextPage > 1 ? [...prev, ...rows] : rows));
        setPage(nextPage);
        setError("");
      } catch (e: any) {
        if (my !== seq.current) return;
        setError(Number(e?.status) === 403 ? "Müşteri sorularını görme yetkiniz yok." : (typeof e?.message === "string" && e.message) || "Sorular yüklenemedi.");
      } finally {
        if (my === seq.current) {
          setRefreshing(false);
          setMore(false);
        }
      }
    },
    [token, tab, provider, q]
  );
  useEffect(() => {
    setData(null);
    setItems([]);
    load(1);
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      if (takeQuestionsChanged()) load(1);
    }, [load])
  );

  const sync = async () => {
    if (!token || syncing) return;
    setSyncing(true);
    try {
      const r = syncResult(await request<any>(syncPath, { method: "POST", body: "{}" }, token));
      toast(r.text, r.kind);
      await load(1);
    } catch (e: any) {
      toast((typeof e?.message === "string" && e.message) || "Sorular eşitlenemedi.", "error");
    } finally {
      setSyncing(false);
    }
  };

  const sum = data?.summary || {};
  const opts = channelOptions(caps);
  const issues = syncIssues(caps);
  const totalPages = Number(data?.total_pages) || 1;
  const filtered = Boolean(provider || q);

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="questions-screen">
      <StackHeader
        title="Müşteri Soruları"
        subtitle="Pazaryeri soruları"
        right={<Button testID="questions-sync" size="sm" variant="secondary" label={syncing ? "Eşitleniyor…" : "Şimdi eşitle"} busy={syncing} disabled={syncing} onPress={sync} />}
      />
      <ChipRow>
        {TABS.map((t) => (
          <Chip key={t.id} testID={`questions-tab-${t.id}`} label={t.label} count={data ? tabCount(sum, t.id) || undefined : undefined} selected={tab === t.id} onPress={() => setTab(t.id)} />
        ))}
      </ChipRow>
      <View style={styles.filters}>
        <SearchField testID="questions-search" inset={false} value={search} onChangeText={setSearch} placeholder="Soru, ürün ya da sipariş ara" />
        {opts.length > 2 ? (
          <OptionPicker
            testID="questions-channel"
            label="Kanal"
            value={opts.find((o) => o.id === provider) || opts[0]}
            options={opts.filter((o) => !o.disabled)}
            onSelect={(o) => setProvider(o.id)}
          />
        ) : null}
      </View>
      {data === null && !error ? (
        <FormSkeleton fields={4} label="Sorular yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(1);
              }}
              tintColor={colors.primary}
            />
          }
        >
          {issues.map((t) => (
            <Note key={t} tone="warning" testID="questions-sync-issue">
              {t}
            </Note>
          ))}
          {tab === "waiting" && Number(sum.due_soon) > 0 ? (
            <Note tone="error" testID="questions-due-alert">{`${sum.due_soon} sorunun cevap süresi 24 saatten az.`}</Note>
          ) : null}
          {error ? (
            <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Sorular yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={() => load(1)} />
          ) : !items.length ? (
            <EmptyState
              icon={<InboxIcon size={30} color={colors.textTertiary} />}
              title={filtered ? "Bu filtreye uyan soru yok" : tab === "waiting" ? "Cevap bekleyen soru yok" : "Henüz soru yok"}
              description={
                filtered
                  ? "Kanal ya da arama filtresini temizleyip yeniden bakın."
                  : "Pazaryerlerinden gelen müşteri soruları birkaç dakikada bir kendiliğinden buraya düşer. Hemen bakmak için Şimdi eşitle'ye dokunun."
              }
            />
          ) : (
            <LineGroup>
              {items.map((it, i) => {
                const b = badgeView(it);
                return (
                  <ListRow
                    key={it.id}
                    divider={i > 0}
                    testID={`question-${it.id}`}
                    leading={<PlatformLogo provider={String(it.provider || "")} size="sm" />}
                    title={productTitle(it)}
                    subtitle={rowMeta(it)}
                    footer={
                      <Text style={[type.footnote, { color: colors.textSecondary }]} numberOfLines={2}>
                        {String(it.question || "")}
                      </Text>
                    }
                    trailing={b.label ? <StatusBadge label={b.label} kind={b.kind} size="sm" /> : undefined}
                    chevron
                    onPress={() => {
                      setQuestion(it);
                      router.push({ pathname: "/marketplace-questions/[id]" as any, params: { id: it.id } });
                    }}
                  />
                );
              })}
            </LineGroup>
          )}
          {!error && page < totalPages ? (
            more ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
            ) : (
              <Button testID="questions-more" variant="ghost" label="Daha fazla göster" onPress={() => load(page + 1)} />
            )
          ) : null}
          {!error && items.length ? (
            <Text style={[type.caption, { color: colors.textTertiary, textAlign: "center", marginTop: spacing.xs }]}>{`${items.length} / ${Number(data?.total) || items.length} soru`}</Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  filters: { paddingHorizontal: spacing.lg, gap: spacing.sm, marginBottom: spacing.sm },
  list: { padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.sm, paddingBottom: spacing.huge },
});
