import React, { useCallback, useEffect, useState } from "react";
import { FormSkeleton } from "../src/components/Skeleton";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { getPublicPlans, getTrialStatus, getUsageSummary } from "../src/api";
import { currentPlanKey, featureRows, founderBadge, planLabel, plansView, type PlanCard } from "../src/plans-ui";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../src/theme/tokens";
import { formatDate } from "../src/utils";
import { endRow, nextPlanView, planName, renewalNotice, showNextPlan, statusNotes, trialPurchaseRows, usageBars } from "../src/subscription-ui";
import { AlertIcon, CheckIcon, ClockIcon } from "../src/components/Icons";
import { StackHeader } from "../src/ui/Header";
import { Card, ListRow, SectionTitle } from "../src/ui/ListRow";
import type { TrialStatus, UsageSummary } from "../src/types";

const STATUS_LABELS: Record<string, string> = { active: "Etkin", trial: "Deneme", expired: "Süresi doldu", suspended: "Duraklatıldı", cancelled: "İptal edildi" };

// Abonelik yalnızca görüntülenir; uygulama içinde satın alma, fiyat ya da dışarı yönlendiren cümle yok (App Store 3.1.1/3.1.3).
export default function SubscriptionScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const [trial, setTrial] = useState<TrialStatus | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [plans, setPlans] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const [t, u, p] = await Promise.all([getTrialStatus(token).catch(() => null), getUsageSummary(token).catch(() => null), getPublicPlans(token).catch(() => null)]);
    setTrial(t);
    setUsage(u);
    setPlans(p);
    setLoading(false);
    setRefreshing(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const Value = ({ children, tone }: { children: React.ReactNode; tone?: string }) => (
    <Text style={[type.callout, tabular, { color: tone || colors.textSecondary }]}>{children}</Text>
  );
  const days = trial?.days_left;
  // Bitişe 14 gün ya da daha az kalınca yalnız bilgi (ödeme bağlantısı / fiyat yok: App Store kuralı).
  const notice = renewalNotice(trial);
  const bars = usageBars(trial, usage);
  // D2-C: web'de seçilen sonraki dönem paketi (salt okunur).
  const next = showNextPlan(trial) ? nextPlanView((trial as any)?.next_plan) : null;
  // Paket yapısı (29 Kas): ücret incelemesi ve deneme içinde alınan paket; sunucu metni aynen.
  const notes = statusNotes(trial);
  const purchased = trialPurchaseRows(trial?.trial_purchase);
  const end = endRow(trial);
  // Paket kataloğu: salt okuma, fiyatsız (App Store); mevcut paket işaretli.
  const t: any = trial;
  const cards: PlanCard[] = plansView(plans, trial?.is_trial ? "trial" : currentPlanKey(t));
  // Paket yapısı (28 Kas): firmanın etkin hakları ve Kurucu Firma rozeti (fiyat kilidi tarihi/fiyat gösterilmez).
  const rights = featureRows(t?.plan_features);
  const founder = founderBadge(t?.founder);
  const tone = notice?.tone === "error" ? colors.error : notice?.tone === "warning" ? colors.warning : colors.info;
  const toneBg = notice?.tone === "error" ? colors.errorBg : notice?.tone === "warning" ? colors.warningBg : colors.infoBg;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="subscription-screen">
      <StackHeader title="Abonelik" />
      {loading ? (
        <FormSkeleton fields={2} label="Abonelik yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.huge }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
        >
          {notice ? (
            <View testID="renewal-notice" accessibilityRole="alert" style={[styles.notice, { backgroundColor: toneBg, borderColor: colors.borderSubtle }]}>
              {notice.tone === "error" ? <AlertIcon size={18} color={tone} /> : <ClockIcon size={18} color={tone} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{notice.title}</Text>
                <Text style={[type.footnote, { color: colors.textSecondary, marginTop: 2 }]}>{notice.body}</Text>
              </View>
            </View>
          ) : null}
          {notes.map((n) => (
            <View
              key={n.key}
              testID={`status-note-${n.key}`}
              accessibilityRole="text"
              style={[styles.notice, { backgroundColor: n.tone === "warning" ? colors.warningBg : colors.infoBg, borderColor: colors.borderSubtle }]}
            >
              {n.tone === "warning" ? <AlertIcon size={18} color={colors.warning} /> : <CheckIcon size={18} color={colors.info} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{n.title}</Text>
                <Text style={[type.footnote, { color: colors.textSecondary, marginTop: 2 }]}>{n.body}</Text>
              </View>
            </View>
          ))}
          <SectionTitle title="Paket" />
          <Card style={styles.block}>
            <ListRow title="Paket" trailing={<Value>{trial?.is_trial ? "Deneme" : t?.plan_key ? planLabel(t.plan_key) : planName(trial?.plan)}</Value>} />
            {founder ? <ListRow divider title="Üyelik" trailing={<Value tone={colors.primary}>{founder}</Value>} /> : null}
            <ListRow divider title="Durum" trailing={<Value>{STATUS_LABELS[String(trial?.subscription_status)] || trial?.subscription_status || "-"}</Value>} />
            {trial?.expires_at ? <ListRow divider title={end.label} trailing={<Value>{formatDate(trial.expires_at)}</Value>} /> : null}
            {typeof days === "number" ? (
              <ListRow divider title="Kalan süre" trailing={<Value tone={end.urgent ? colors.error : undefined}>{days > 0 ? `${days} gün` : "Süre doldu"}</Value>} />
            ) : null}
            {purchased.map((r) => (
              <ListRow key={r.key} testID={r.key} divider title={r.label} trailing={<Value>{r.value}</Value>} />
            ))}
          </Card>

          {next ? (
            <>
              <SectionTitle title="Sonraki dönem paketi" />
              <Card style={styles.block}>
                <View testID="next-plan" style={styles.nextBody}>
                  <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{next.status}</Text>
                  <Text style={[type.footnote, { color: colors.textSecondary }]}>{next.detail}</Text>
                  {next.overflow.length ? (
                    <View testID="next-plan-overflow" accessibilityRole="alert" style={[styles.overflow, { backgroundColor: colors.warningBg }]}>
                      <Text style={[type.footnote, { color: colors.textPrimary, fontWeight: "700" }]}>Yeni paketin limitlerini aşan kullanımınız var</Text>
                      {next.overflow.map((r) => (
                        <View key={r.key} style={styles.overflowRow}>
                          <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>{r.label}</Text>
                          <Text style={[type.footnote, tabular, { color: colors.textPrimary }]}>{r.text}</Text>
                        </View>
                      ))}
                      {next.note ? <Text style={[type.caption, { color: colors.textSecondary }]}>{next.note}</Text> : null}
                    </View>
                  ) : null}
                </View>
              </Card>
            </>
          ) : null}

          {bars.length ? (
            <>
              <SectionTitle title="Kullanım" />
              <Card style={styles.block}>
                {bars.map((b, i) => {
                  const fill = b.tone === "error" ? colors.error : b.tone === "warning" ? colors.warning : colors.primary;
                  return (
                    <View
                      key={b.key}
                      testID={`usage-${b.key}`}
                      accessible
                      accessibilityLabel={`${b.label}: ${b.used} / ${b.limit}`}
                      style={[styles.bar, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                    >
                      <View style={styles.barHead}>
                        <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{b.label}</Text>
                        <Text style={[type.callout, tabular, { color: b.tone === "error" ? colors.error : colors.textSecondary }]}>
                          {`${b.used.toLocaleString("tr-TR")} / ${b.limit.toLocaleString("tr-TR")}`}
                        </Text>
                      </View>
                      <View style={[styles.track, { backgroundColor: colors.border }]}>
                        <View style={[styles.fill, { width: `${Math.max(b.used > 0 ? 3 : 0, b.ratio * 100)}%`, backgroundColor: fill }]} />
                      </View>
                      {b.tone === "error" ? (
                        <Text style={[type.caption, { color: colors.error, marginTop: 6 }]}>Sınıra ulaşıldı.</Text>
                      ) : null}
                    </View>
                  );
                })}
              </Card>
            </>
          ) : null}

          {rights.length ? (
            <>
              <SectionTitle title="Paketinizdeki haklar" />
              <Card style={styles.block}>
                <View testID="plan-rights" style={styles.planBody}>
                  {rights.map(([k, v]) => (
                    <View key={k} style={styles.limitRow}>
                      <Text style={[type.footnote, { color: colors.textSecondary, flex: 1 }]}>{k}</Text>
                      <Text style={[type.footnote, tabular, { color: v === "Yok" ? colors.textTertiary : colors.textPrimary, fontWeight: "600" }]}>{v}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            </>
          ) : null}

          {cards.length ? (
            <>
              <SectionTitle title="Paketler" />
              <View style={styles.plans}>
                {cards.map((c) => (
                  <Card key={c.key} style={[styles.planCard, c.current && { borderColor: colors.primary, borderWidth: 1.5 }]}>
                    <View testID={`plan-${c.key}`} style={styles.planBody}>
                      <View style={styles.planHead}>
                        <Text style={[type.title, { color: colors.textPrimary, flexShrink: 1 }]}>{c.name}</Text>
                        {c.current ? (
                          <View style={[styles.pill, { backgroundColor: colors.primary }]}>
                            <Text style={[type.caption, { color: colors.onPrimary, fontWeight: "700" }]}>Mevcut paketiniz</Text>
                          </View>
                        ) : c.badge ? (
                          <View style={[styles.pill, { backgroundColor: colors.infoBg }]}>
                            <Text style={[type.caption, { color: colors.info, fontWeight: "700" }]}>{c.badge}</Text>
                          </View>
                        ) : null}
                      </View>
                      {c.description ? <Text style={[type.footnote, { color: colors.textSecondary }]}>{c.description}</Text> : null}
                      {c.limits.map(([k, v]) => (
                        <View key={k} style={styles.limitRow}>
                          <Text style={[type.footnote, { color: colors.textSecondary }]}>{k}</Text>
                          <Text style={[type.footnote, tabular, { color: colors.textPrimary, fontWeight: "600" }]}>{v}</Text>
                        </View>
                      ))}
                      {c.features.length ? (
                        <View style={styles.features}>
                          {c.features.map((f) => (
                            <View key={f.label} style={styles.featureRow}>
                              {f.included ? <CheckIcon size={14} color={colors.success} /> : <Text style={[type.footnote, styles.dash, { color: colors.textTertiary }]}>–</Text>}
                              <Text style={[type.footnote, { color: f.included ? colors.textPrimary : colors.textTertiary, flex: 1 }]}>{f.label}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  </Card>
                ))}
              </View>
            </>
          ) : null}

        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  bar: { paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  barHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  nextBody: { padding: spacing.md, gap: 4 },
  overflow: { marginTop: spacing.sm, padding: spacing.sm, borderRadius: 12, gap: 4 },
  plans: { marginHorizontal: spacing.lg, gap: spacing.sm },
  planCard: { borderWidth: 1, borderColor: "transparent" },
  planBody: { padding: spacing.md, gap: 6 },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  limitRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  features: { marginTop: 4, gap: 4 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dash: { width: 14, textAlign: "center" },
  overflowRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  notice: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: 16, borderWidth: 1 },
});
