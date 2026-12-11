import React, { useCallback, useEffect, useRef, useState } from "react";
import { mirrorBadge } from "../../src/mirror";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getLocalInvoices, getLocalInvoiceSummary } from "../../src/api";
import { getUiCapabilities } from "../../src/api-gider";
import { invoiceStatusView, SALES_TABS } from "../../src/invoice-status";
import { isUnsentParam, UNSENT_CHIP } from "../../src/finance-dashboard";
import { useDebounce } from "../../src/hooks/useDebounce";
import { usePagedList } from "../../src/hooks/usePagedList";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate, formatMoney, formatTry } from "../../src/utils";
import { AlertIcon, CheckIcon, FileTextIcon, PlusIcon, ReceiptIcon } from "../../src/components/Icons";
import { FadeInDown, SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { ON_HERO } from "../../src/ui/HeroCard";
import { ListBody } from "../../src/ui/ListBody";
import { IconTile } from "../../src/ui/ListRow";
import { RowCard, StatCard } from "../../src/ui/RowCard";
import { SearchField } from "../../src/ui/SearchField";
import type { LocalInvoice } from "../../src/types";
import { useClassLists } from "../../src/classification-store";
import { ClassFilterBar, ClassFilterSheet } from "../../src/components/ClassFilterSheet";
import { EMPTY_FILTER, classificationQuery, filterCount, filterLabel, nameIndex, type ClassFilter } from "../../src/classification";


// Aşama 4 P5a: tekil özet yalnız TRY; dövizli faturalar `by_currency`'den ayrı satırda (toplanmaz).
function OtherCurrencies({ byCurrency }: { byCurrency?: Record<string, { total_remaining?: number; overdue_amount?: number }> }) {
  const { colors } = useTheme();
  const rows = Object.entries(byCurrency || {}).filter(
    ([c, v]) => c !== "TRY" && c !== "TRL" && (Number(v?.total_remaining || 0) !== 0 || Number(v?.overdue_amount || 0) !== 0)
  );
  if (!rows.length) return null;
  return (
    <View testID="local-invoices-other-currencies" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm, gap: 2 }}>
      {rows.map(([c, v]) => (
        <Text key={c} style={[type.caption, tabular, { color: colors.textSecondary }]} numberOfLines={1}>
          {`${c}: tahsil edilecek ${formatMoney(Number(v?.total_remaining || 0), c)}`}
          {Number(v?.overdue_amount || 0) > 0 ? ` · vadesi geçen ${formatMoney(Number(v?.overdue_amount || 0), c)}` : ""}
        </Text>
      ))}
    </View>
  );
}

export default function LocalInvoicesScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const mayCreate = canManage(user, "billing");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 350);
  const [view, setView] = useState("");
  // Finans sekmesindeki "Gönderilmemiş fatura" sayacından gelinirse (?unsent=1) liste sayaçla aynı kümeye süzülür.
  const params = useLocalSearchParams<{ unsent?: string }>();
  const [unsentOnly, setUnsentOnly] = useState(isUnsentParam(params.unsent));
  useEffect(() => setUnsentOnly(isUnsentParam(params.unsent)), [params.unsent]);
  const [parasutConnected, setParasutConnected] = useState(false);
  useEffect(() => {
    if (token) getUiCapabilities(token).then((c) => setParasutConnected(c.parasutConnected));
  }, [token]);
  const [summary, setSummary] = useState<{ total_remaining?: number; overdue_amount?: number; by_currency?: Record<string, { total_remaining?: number; overdue_amount?: number }> } | null>(null);

  // B: kategori/etiket filtresi (sunucu: category_id, tags, tag_mode). 403 ya da tanım yoksa çip gösterilmez.
  const [classFilter, setClassFilter] = useState<ClassFilter>(EMPTY_FILTER);
  const [classSheet, setClassSheet] = useState(false);
  const classLists = useClassLists(token, "sales", true);
  const classQueryKey = JSON.stringify(classificationQuery(classFilter));
  const nClass = filterCount(classFilter);
  const fetchPage = useCallback(
    (page: number) => getLocalInvoices(token as string, { page, search: debounced || undefined, view: view || undefined, unsent: unsentOnly, classQuery: JSON.parse(classQueryKey) }),
    [token, debounced, view, unsentOnly, classQueryKey]
  );
  const list = usePagedList<LocalInvoice>(token ? fetchPage : null);

  // Özet yenilenemezse eski tutar gösterilmez; kartlar gizlenir.
  const loadSummary = useCallback(() => {
    if (token) getLocalInvoiceSummary(token).then(setSummary).catch(() => setSummary(null));
  }, [token]);

  // Detayda tahsilat ya da resmileştirme sonrası geri dönüldüğünde özet ve liste tazelenir.
  // Yüklenmiş sayfalar yerinde yenilenir; liste ilk sayfaya düşmez, kaydırma konumu korunur.
  const refreshRef = useRef(list.refreshLoaded);
  refreshRef.current = list.refreshLoaded;
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      loadSummary();
      if (focusedOnce.current) refreshRef.current();
      focusedOnce.current = true;
    }, [loadSummary])
  );

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="local-invoices-screen">
      <StackHeader title="Satış faturaları" subtitle={list.loading ? undefined : `${list.total} fatura`} />
      {summary ? (
        <SafeAnimatedView entering={FadeInDown.duration(380)} style={styles.stats}>
          <StatCard label="Tahsil edilecek" value={formatTry(summary.total_remaining || 0)} />
          <StatCard label="Vadesi geçen" value={formatTry(summary.overdue_amount || 0)} tone={(summary.overdue_amount || 0) > 0 ? "error" : undefined} />
        </SafeAnimatedView>
      ) : null}
      {summary ? <OtherCurrencies byCurrency={summary.by_currency} /> : null}
      {mayCreate ? (
        <View style={styles.actions}>
          <Button
            testID="local-invoices-new"
            label="Yeni fatura oluştur"
            size="sm"
            icon={<PlusIcon size={16} color={ON_HERO.text} />}
            onPress={() => router.push("/local-invoices/new")}
          />
        </View>
      ) : null}
      {unsentOnly ? (
        <View testID="unsent-chip" accessibilityRole="summary" style={[styles.unsent, { backgroundColor: colors.warningBg }]}>
          <Text style={[type.footnote, { color: colors.textPrimary, flex: 1, fontWeight: "600" }]}>{UNSENT_CHIP}</Text>
          <Button
            testID="unsent-chip-clear"
            size="sm"
            variant="ghost"
            label="Temizle"
            onPress={() => {
              setUnsentOnly(false);
              router.setParams({ unsent: undefined });
            }}
          />
        </View>
      ) : null}
      <SearchField testID="local-invoices-search" value={search} onChangeText={setSearch} placeholder="Müşteri veya fatura no ara" />
      <ChipRow>
        {SALES_TABS.map(([key, label]) => (
          <Chip key={key || "all"} testID={`local-invoices-tab-${key || "all"}`} label={label} selected={view === key} onPress={() => setView(key)} />
        ))}
      </ChipRow>
      {!classLists.hidden && (classLists.categories.length || classLists.tags.length || nClass) ? (
        <ClassFilterBar
          testID="local-invoices-class-filter"
          active={nClass > 0}
          label={filterLabel(nameIndex(classLists.categories, classLists.tags), classFilter)}
          onOpen={() => setClassSheet(true)}
          onClear={() => setClassFilter(EMPTY_FILTER)}
        />
      ) : null}
      <ClassFilterSheet open={classSheet} value={classFilter} categories={classLists.categories} tags={classLists.tags} onApply={setClassFilter} onClose={() => setClassSheet(false)} />
      <ListBody
        state={{ ...list, refresh: () => { loadSummary(); list.refresh(); } }}
        icon={<ReceiptIcon size={30} color={colors.primary} />}
        emptyTitle={unsentOnly ? "Gönderilmemiş fatura yok" : "Fatura yok"}
        emptyAction={mayCreate && !debounced && !view && !unsentOnly && !nClass ? { label: "Fatura oluştur", onPress: () => router.push("/local-invoices/new") } : null}
        emptyDescription={mayCreate ? "Bu süzgece uyan satış faturası bulunmuyor. Yukarıdaki düğmeyle yeni fatura oluşturabilirsiniz." : "Bu süzgece uyan satış faturası bulunmuyor."}
        renderItem={(inv) => {
          // İki eksen (web invoiceStatus.js): belge (Taslak/Kesildi/Resmileşti/İptal) + Resmileşmedi (Paraşüt bağlıysa) + tahsilat.
          const st = invoiceStatusView(inv, { parasutConnected });
          const docKey = st.document.key;
          const payKey = st.payment?.key;
          const look =
            payKey === "overdue"
              ? { accent: colors.error, tone: "error" as const, icon: <AlertIcon size={18} color={colors.error} /> }
              : docKey === "draft"
                ? { accent: colors.warning, tone: "warning" as const, icon: <FileTextIcon size={18} color={colors.amber} /> }
                : payKey === "paid"
                  ? { accent: colors.success, tone: undefined, icon: <CheckIcon size={18} color={colors.success} /> }
                  : { accent: undefined, tone: undefined, icon: <ReceiptIcon size={18} color={colors.primary} /> };
          const name = String(inv.document_name || "").trim();
          return (
            <RowCard
              testID={`local-invoice-${inv.id}`}
              accent={look.accent}
              leading={<IconTile tone={look.tone}>{look.icon}</IconTile>}
              title={inv.customer_name || "Müşteri"}
              subtitle={[name || null, `${inv.invoice_number || "Numarasız"} · ${formatDate(inv.issue_date)}`].filter(Boolean).join(" · ")}
              amount={formatMoney(inv.total, inv.currency)}
              badge={
                <View style={styles.badges} testID={`local-invoice-${inv.id}-status`}>
                  <StatusBadge label={st.document.label} kind={st.document.kind} size="sm" />
                  {st.notOfficial ? <StatusBadge label={st.notOfficial.label} kind={st.notOfficial.kind} size="sm" /> : null}
                  {st.payment ? <StatusBadge label={st.payment.label} kind={st.payment.kind} size="sm" /> : null}
                  {mirrorBadge(inv) ? <StatusBadge label="Paraşüt" kind="neutral" size="sm" /> : null}
                  {(inv as any).archive_info?.kind === "deleted" ? <StatusBadge label="Silindi" kind="neutral" size="sm" /> : null}
                </View>
              }
              meta={(inv as any).archive_info?.reason ? `Gerekçe: ${(inv as any).archive_info.reason}` : inv.due_date ? `Vade ${formatDate(inv.due_date)}` : undefined}
              onPress={() => router.push({ pathname: "/local-invoices/[id]", params: { id: inv.id, ...((inv as any).archive_info?.kind === "deleted" ? { deleted: "1" } : {}) } })}
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  actions: { marginHorizontal: spacing.lg, marginBottom: spacing.sm },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 4, justifyContent: "flex-end" },
  stats: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  unsent: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm, paddingLeft: spacing.md, paddingVertical: 4, paddingRight: 4, borderRadius: radius.md },
});
