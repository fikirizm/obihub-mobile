// Pazaryeri Hakedişleri (Dalga 2B, SALT OKUNUR; web /panel/finans/pazaryeri-hakedisleri). Komisyon, kargo, iade kesintileri,
// net hakediş, ödemeler ve ObiHub siparişleriyle mutabakat. Muhasebe kaydı oluşturmaz.
// Finans sekmesi > İşlemler (kullanıcı kararı 28 Kas): billing.* ya da reports.view + bağlı pazaryeri kanalı ((tabs)/finance.tsx).
// Kurallar ve para biçimi: src/marketplace-finance.ts (tutarlar sunucudan ondalık metin; para birimleri toplanmaz).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import {
  balanceCards,
  upcomingNotes,
  upcomingRows,
  capNotes,
  capsPath,
  soonProviders,
  withoutSoon,
  dayText,
  financeChannels,
  financeIssues,
  jobDone,
  jobPath,
  jobResult,
  lineView,
  linesPath,
  payoutView,
  POLL_MS,
  PRESETS,
  presetRange,
  reconFilters,
  reconPath,
  reconView,
  startText,
  summaryPath,
  summaryRows,
  syncBody,
  syncPath,
  TABS,
  unsupportedOf,
  type Range,
} from "../../src/marketplace-finance";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, ClockIcon, InboxIcon } from "../../src/components/Icons";
import { OptionPicker } from "../../src/components/OptionPicker";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Note } from "../../src/components/sms/SmsParts";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup } from "../../src/ui/ListRow";

const registryPath = "/integrations/capabilities";
const errText = (e: any, fb: string) => (typeof e?.message === "string" && e.message.trim()) || fb;

export default function MarketplaceFinanceScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [preset, setPreset] = useState("30");
  const [range, setRange] = useState<Range>(() => presetRange("30"));
  const [provider, setProvider] = useState("");
  const [tab, setTab] = useState<string>("lines");
  const [recon, setRecon] = useState("");
  const [caps, setCaps] = useState<any[]>([]);
  const [registry, setRegistry] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [summaryError, setSummaryError] = useState("");
  const [list, setList] = useState<{ items: any[]; page: number; totalPages: number; summary?: any; rules?: any } | null>(null);
  const [listError, setListError] = useState("");
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [nonce, setNonce] = useState(0);
  const alive = useRef(true);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  useEffect(
    () => () => {
      alive.current = false;
      if (poll.current) clearTimeout(poll.current);
    },
    []
  );

  const loadCaps = useCallback(() => {
    if (!token) return;
    request<any>(capsPath, { method: "GET" }, token)
      .then((r) => alive.current && setCaps(Array.isArray(r?.channels) ? r.channels : []))
      .catch(() => {});
    // Yetenek kaydı (HB hakedişi "yakında" vb.); okunamazsa yalnız finans kanal satırına bakılır.
    request<any>(registryPath, { method: "GET" }, token)
      .then((r) => alive.current && setRegistry(r))
      .catch(() => {});
  }, [token]);
  useEffect(loadCaps, [loadCaps]);
  const soon = soonProviders(caps, registry);
  const unsupported = unsupportedOf(caps, provider, soon);
  const blocked = Boolean(unsupported);

  useEffect(() => {
    if (!token || blocked) return;
    let on = true;
    setSummaryError("");
    request<any>(summaryPath(range, provider), { method: "GET" }, token)
      .then((d) => on && setSummary(d))
      .catch((e) => on && (setSummary(null), setSummaryError(errText(e, "Özet yüklenemedi."))))
      .finally(() => on && setRefreshing(false));
    return () => {
      on = false;
    };
  }, [token, range, provider, nonce, blocked]);

  const loadList = useCallback(
    async (page = 1) => {
      if (!token || tab === "payouts") return;
      const my = ++seq.current;
      if (page > 1) setMore(true);
      try {
        const d = await request<any>(tab === "lines" ? linesPath(range, provider, page) : reconPath(range, provider, recon, page), { method: "GET" }, token);
        if (my !== seq.current) return;
        const rows = Array.isArray(d?.items) ? d.items : [];
        setList((prev) => ({ items: page > 1 && prev ? [...prev.items, ...rows] : rows, page, totalPages: Number(d?.total_pages) || 1, summary: d?.summary, rules: d?.rules }));
        setListError("");
      } catch (e: any) {
        if (my !== seq.current) return;
        setList({ items: [], page: 1, totalPages: 1 });
        setListError(errText(e, tab === "lines" ? "Hareketler yüklenemedi." : "Mutabakat yüklenemedi."));
      } finally {
        if (my === seq.current) setMore(false);
      }
    },
    [token, tab, range, provider, recon]
  );
  useEffect(() => {
    if (blocked) return;
    setList(null);
    loadList(1);
  }, [loadList, nonce, blocked]);

  const watch = useCallback(
    (jobId: string) => {
      if (!token) return;
      request<any>(jobPath(jobId), { method: "GET" }, token)
        .then((job) => {
          if (!alive.current) return;
          if (!jobDone(job)) {
            poll.current = setTimeout(() => watch(jobId), POLL_MS);
            return;
          }
          setSyncing(false);
          const r = jobResult(job);
          toast(r.text, r.kind);
          setNonce((n) => n + 1);
          loadCaps();
        })
        .catch((e) => {
          if (!alive.current) return;
          setSyncing(false);
          toast(errText(e, "Eşitleme durumu okunamadı."), "error");
        });
    },
    [token, toast, loadCaps]
  );
  const sync = async () => {
    if (!token || syncing) return;
    setSyncing(true);
    try {
      const r = await request<any>(syncPath, { method: "POST", body: JSON.stringify(syncBody(range, provider)) }, token);
      if (!r?.job_id) {
        setSyncing(false);
        return toast(startText(r), "info");
      }
      watch(String(r.job_id));
    } catch (e: any) {
      setSyncing(false);
      toast(errText(e, "Hakediş eşitlemesi başlatılamadı."), "error");
    }
  };

  const channels = financeChannels(caps, soon);
  const issues = financeIssues(caps, soon);
  const notes = provider ? [] : capNotes(caps, soon);
  const selectedPartial = caps.find((c) => c?.provider === provider && c?.status === "partial");
  const totals: any[] = Array.isArray(summary?.totals) ? summary.totals : [];
  const payouts: any[] = withoutSoon(summary?.payouts, soon);
  const rows: any[] = list ? withoutSoon(list.items, soon) : [];
  // 29 Kas: dönemden bağımsız güncel bakiye (hesap + para birimi başına) ve Trendyol gelecek ödemeleri.
  const balances = balanceCards(summary?.channels, soon);
  const upcoming = upcomingRows(summary?.channels, soon);
  const upNotes = upcomingNotes(summary?.channels, soon);

  const Amounts = ({ rows, main, negative }: { rows: [string, string][]; main?: [string, string]; negative?: boolean }) => (
    <View style={styles.amounts}>
      {rows.map(([l, v]) => (
        <View key={l} style={styles.amount}>
          <Text style={[type.caption, { color: colors.textTertiary }]}>{l}</Text>
          <Text style={[type.footnote, { color: colors.textSecondary }]}>{v}</Text>
        </View>
      ))}
      {main ? (
        <View style={styles.amount}>
          <Text style={[type.caption, { color: colors.textTertiary }]}>{main[0]}</Text>
          <Text style={[type.bodyStrong, { color: negative ? colors.error : colors.textPrimary }]}>{main[1]}</Text>
        </View>
      ) : null}
    </View>
  );

  const renderList = () => {
    if (tab === "payouts") {
      if (!summary) return summaryError ? null : <FormSkeleton fields={2} label="Ödemeler yükleniyor" />;
      const future = upcoming.length ? (
        <>
          <Text style={[type.headline, { color: colors.textPrimary }]} testID="finance-upcoming-title">
            Gelecek ödemeler
          </Text>
          {upNotes.map((t) => (
            <Text key={t} style={[type.caption, { color: colors.textSecondary }]} testID="finance-upcoming-note">
              {t}
            </Text>
          ))}
          {upcoming.map((u) => (
            <LineGroup key={u.key} style={styles.row}>
              <View style={styles.top} testID="finance-upcoming">
                <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]} numberOfLines={2}>
                  {u.title}
                </Text>
                <StatusBadge label="Bekleniyor" kind="warning" size="sm" />
              </View>
              <Text style={[type.caption, { color: colors.textTertiary }]}>{`${u.when} · ${u.meta}`}</Text>
              <Amounts rows={[]} main={["Tutar", u.amount]} negative={u.negative} />
            </LineGroup>
          ))}
        </>
      ) : null;
      if (!payouts.length)
        return (
          <>
            {future}
            <EmptyState icon={<InboxIcon size={30} color={colors.textTertiary} />} title="Bu dönemde ödeme yok" description="Trendyol ödeme emirleri ve Hepsiburada'nın ödendi kayıtları burada görünür. İdefix ödeme bilgisi vermiyor." />
          </>
        );
      const past = payouts.map((p, i) => {
        const v = payoutView(p);
        return (
          <LineGroup key={`${p.provider}-${p.source}-${p.ref}-${p.currency}-${i}`} style={styles.row}>
            <View style={styles.top} testID="finance-payout">
              <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]} numberOfLines={2}>
                {v.title}
              </Text>
              <StatusBadge label="Ödendi" kind="success" size="sm" />
            </View>
            <Text style={[type.caption, { color: colors.textTertiary }]}>{v.meta}</Text>
            <Amounts rows={[]} main={["Tutar", v.amount]} />
          </LineGroup>
        );
      });
      return (
        <>
          {future}
          {future ? (
            <Text style={[type.headline, { color: colors.textPrimary, marginTop: spacing.sm }]} testID="finance-past-title">
              Geçmiş ödemeler
            </Text>
          ) : null}
          {past}
        </>
      );
    }
    if (list === null) return <FormSkeleton fields={3} label="Yükleniyor" />;
    if (listError) return <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title={tab === "lines" ? "Hareketler yüklenemedi" : "Mutabakat yüklenemedi"} description={listError} actionLabel="Tekrar dene" onAction={() => loadList(1)} />;
    if (!rows.length)
      return tab === "lines" ? (
        <EmptyState icon={<InboxIcon size={30} color={colors.textTertiary} />} title="Bu dönemde hakediş hareketi yok" description="Kayıtlar pazaryerinde teslimattan sonra oluşur. Yeni kayıtlar için Şimdi eşitle'ye dokunun." />
      ) : (
        <EmptyState
          icon={<InboxIcon size={30} color={colors.textTertiary} />}
          title={recon ? "Bu durumda sipariş yok" : "Karşılaştırılacak kayıt yok"}
          description="Mutabakat, pazaryeri hakediş kayıtlarını ObiHub'daki siparişlerle sipariş numarası üzerinden karşılaştırır."
        />
      );
    return rows.map((it, i) => {
      const v = tab === "lines" ? lineView(it) : reconView(it);
      const lv = tab === "lines" ? (v as ReturnType<typeof lineView>) : null;
      return (
        <LineGroup key={`${it.id || it.order_number}-${it.status || ""}-${i}`} style={styles.row}>
          <View style={styles.top} testID={tab === "lines" ? "finance-line" : "finance-recon-row"}>
            <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]} numberOfLines={2}>
              {v.title}
            </Text>
            {v.badge.label ? <StatusBadge label={v.badge.label} kind={v.badge.kind} size="sm" /> : null}
          </View>
          {v.meta ? <Text style={[type.caption, { color: colors.textTertiary }]}>{v.meta}</Text> : null}
          <Amounts rows={v.amounts} main={lv?.main} negative={lv?.negative} />
        </LineGroup>
      );
    });
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="finance-marketplace-screen">
      <StackHeader
        title="Hakedişler"
        subtitle={`${dayText(range.from)} – ${dayText(range.to)}`}
        right={blocked ? undefined : <Button testID="finance-sync" size="sm" variant="secondary" label={syncing ? "Eşitleniyor…" : "Şimdi eşitle"} busy={syncing} disabled={syncing} onPress={sync} />}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.huge }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              setNonce((n) => n + 1);
              loadCaps();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <ChipRow>
          {PRESETS.map((p) => (
            <Chip
              key={p.id}
              testID={`finance-period-${p.id}`}
              label={p.label}
              selected={preset === p.id}
              onPress={() => {
                setPreset(p.id);
                setRange(presetRange(p.id));
              }}
            />
          ))}
        </ChipRow>
        <View style={styles.block}>
          {channels.length > 2 ? (
            <OptionPicker testID="finance-channel" label="Kanal" value={channels.find((o) => o.id === provider) || channels[0]} options={channels} onSelect={(o) => setProvider(o.id)} />
          ) : null}
          <Text style={[type.caption, { color: colors.textTertiary }]}>Bu ekran yalnız okur; muhasebe kaydı oluşturmaz.</Text>
          {issues.map((t) => (
            <Note key={t} tone="warning" testID="finance-sync-issue">
              {t}
            </Note>
          ))}
        </View>

        {unsupported ? (
          <EmptyState
            icon={unsupported.soon ? <ClockIcon size={30} color={colors.primary} /> : <AlertIcon size={30} color={colors.textTertiary} />}
            title={unsupported.title}
            description={unsupported.note}
          />
        ) : (
          <>
            <View style={[styles.block, { marginBottom: spacing.sm }]}>
              {summaryError ? <Note tone="error">{summaryError}</Note> : null}
              {!summary && !summaryError ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} /> : null}
              {balances.length ? (
                <LineGroup style={styles.figs}>
                  <Text style={[type.caption, { color: colors.textTertiary, width: "100%" }]}>Güncel bakiye (dönemden bağımsız)</Text>
                  {balances.map((b) => (
                    <View key={b.key} style={[styles.fig, balances.length === 1 && { width: "100%" }]} testID={`finance-balance-${b.key}`}>
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{b.label}</Text>
                      <Text style={[type.headline, { color: b.stale ? colors.textPrimary : colors.success }]}>{b.value}</Text>
                      {b.hint ? <Text style={[type.caption, { color: b.stale ? colors.warning : colors.textTertiary }]}>{b.hint}</Text> : null}
                    </View>
                  ))}
                </LineGroup>
              ) : null}
              {summary && !totals.length ? <Text style={[type.footnote, { color: colors.textSecondary }]}>Bu dönemde hakediş özeti yok.</Text> : null}
              {totals.map((t) => (
                <LineGroup key={t.currency} style={styles.figs}>
                  {totals.length > 1 ? <Text style={[type.caption, { color: colors.textTertiary, width: "100%" }]} testID={`finance-summary-${t.currency}`}>{t.currency}</Text> : null}
                  {summaryRows(t).map((f) => (
                    <View key={f.label} style={styles.fig}>
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{f.label}</Text>
                      <Text style={[f.tone === "ok" ? type.headline : type.bodyStrong, { color: f.tone === "ok" ? colors.success : f.tone === "neg" ? colors.textSecondary : colors.textPrimary }]}>{f.value}</Text>
                      {f.hint ? <Text style={[type.caption, { color: colors.textTertiary }]}>{f.hint}</Text> : null}
                    </View>
                  ))}
                </LineGroup>
              ))}
              {notes.map((t) => (
                <Text key={t} style={[type.caption, { color: colors.textSecondary }]} testID="finance-cap-note">
                  {t}
                </Text>
              ))}
              {selectedPartial?.note ? <Text style={[type.caption, { color: colors.textSecondary }]}>{selectedPartial.note}</Text> : null}
            </View>

            <ChipRow>
              {TABS.map((t) => (
                <Chip key={t.id} testID={`finance-tab-${t.id}`} label={t.label} selected={tab === t.id} onPress={() => setTab(t.id)} />
              ))}
            </ChipRow>
            {tab === "recon" ? (
              <>
                <ChipRow>
                  {reconFilters(list?.summary).map((f) => (
                    <Chip key={f.id || "all"} testID={`finance-recon-${f.id || "all"}`} label={f.label} count={f.count || undefined} selected={recon === f.id} onPress={() => setRecon(f.id)} />
                  ))}
                </ChipRow>
                {list?.rules?.missing_after_days ? (
                  <Text style={[type.caption, styles.block, { color: colors.textTertiary }]}>{`Hakediş gelmedi: teslim edilmiş ve ${list.rules.missing_after_days} günü geçmiş, pazaryerinde hakediş kaydı olmayan siparişler.`}</Text>
                ) : null}
              </>
            ) : null}
            <View style={[styles.block, { gap: spacing.sm, marginTop: spacing.sm }]}>
              {renderList()}
              {tab !== "payouts" && list && !listError && list.page < list.totalPages ? (
                more ? <ActivityIndicator color={colors.primary} /> : <Button testID="finance-more" variant="ghost" label="Daha fazla göster" onPress={() => loadList(list.page + 1)} />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg, gap: spacing.sm },
  figs: { flexDirection: "row", flexWrap: "wrap", padding: spacing.md, rowGap: spacing.md },
  fig: { width: "50%", paddingRight: spacing.sm, gap: 2 },
  row: { padding: spacing.md, gap: 4 },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  amounts: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.xs, justifyContent: "flex-end" },
  amount: { alignItems: "flex-end", gap: 1 },
});
