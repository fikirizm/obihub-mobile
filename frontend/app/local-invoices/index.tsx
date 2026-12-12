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
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate, formatMoney, formatTry } from "../../src/utils";
import { AlertIcon, CheckIcon, FileTextIcon, PlusIcon, ReceiptIcon } from "../../src/components/Icons";
import { FadeInDown, SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { ListBody } from "../../src/ui/ListBody";
import { IconTile } from "../../src/ui/ListRow";
import { LineRow, SummaryHead } from "../../src/ui/Studio";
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
          <SummaryHead
            label="Tahsil edilecek"
            value={formatTry(summary.total_remaining || 0)}
            facts={[{ label: "Vadesi geçen", value: formatTry(summary.overdue_amount || 0), tone: (summary.overdue_amount || 0) > 0 ? "bad" : undefined }]}
          />
        </SafeAnimatedView>
      ) : null}
      {summary ? <OtherCurrencies byCurrency={summary.by_currency} /> : null}
      {mayCreate ? (
        <View style={styles.actions}>
          <Button
            testID="local-invoices-new"
            label="Yeni fatura oluştur"
            size="sm"
            icon={<PlusIcon size={16} color={colors.onPrimary} />}
            onPress={() => router.push("/local-invoices/new")}
          />
        </View>
      ) : null}
      {unsentOnly ? (
        <View testID="unsent-chip" accessibilityRole="summary" style={[styles.unsent, { borderColor: colors.border }]}>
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
          // Simge nötr; anlam rengi yalnız gecikme (hata) ve taslakta (uyarı).
          const look =
            payKey === "overdue"
              ? { tone: "error" as const, icon: <AlertIcon size={18} /> }
              : docKey === "draft"
                ? { tone: "warning" as const, icon: <FileTextIcon size={18} /> }
                : payKey === "paid"
                  ? { tone: undefined, icon: <CheckIcon size={18} /> }
                  : { tone: undefined, icon: <ReceiptIcon size={18} /> };
          const name = String(inv.document_name || "").trim();
          const subtitle = [name || null, `${inv.invoice_number || "Numarasız"} · ${formatDate(inv.issue_date)}`].filter(Boolean).join(" · ");
          const meta = (inv as any).archive_info?.reason ? `Gerekçe: ${(inv as any).archive_info.reason}` : inv.due_date ? `Vade ${formatDate(inv.due_date)}` : undefined;
          const amount = formatMoney(inv.total, inv.currency);
          return (
            <LineRow
              testID={`local-invoice-${inv.id}`}
              leading={<IconTile tone={look.tone}>{look.icon}</IconTile>}
              title={inv.customer_name || "Müşteri"}
              accessibilityLabel={[inv.customer_name || "Müşteri", subtitle, amount].join(", ")}
              subtitle={
                <View>
                  <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {subtitle}
                  </Text>
                  {meta ? (
                    <Text style={[type.caption, { color: colors.textTertiary, marginTop: 2 }]} numberOfLines={1}>
                      {meta}
                    </Text>
                  ) : null}
                </View>
              }
              value={amount}
              valueSub={
                <View style={styles.badges} testID={`local-invoice-${inv.id}-status`}>
                  <StatusBadge label={st.document.label} kind={st.document.kind} size="sm" />
                  {st.notOfficial ? <StatusBadge label={st.notOfficial.label} kind={st.notOfficial.kind} size="sm" /> : null}
                  {st.payment ? <StatusBadge label={st.payment.label} kind={st.payment.kind} size="sm" /> : null}
                  {mirrorBadge(inv) ? <StatusBadge label="Paraşüt" kind="neutral" size="sm" /> : null}
                  {(inv as any).archive_info?.kind === "deleted" ? <StatusBadge label="Silindi" kind="neutral" size="sm" /> : null}
                </View>
              }
              chevron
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
  stats: { marginBottom: spacing.md },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: "500" },
  unsent: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth * 2, borderBottomWidth: StyleSheet.hairlineWidth * 2 },
});
