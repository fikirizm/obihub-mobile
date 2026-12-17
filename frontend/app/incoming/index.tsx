// Gelen e-faturalar — kalıcı gelen kutusu (D-17; web IncomingEInvoicesPage + IncomingInvoicesOS + IncomingWorkflow).
// Görünümler (İşlenmemiş / Arşivlenmiş / Reddedilen / Tümü, sayılarıyla), sunucu araması ve sıralaması; satırda KDV dahil tutar,
// belge durumu (onay bekleyende kalan gün), tür, içeri alma durumu ve kabul/red yanıt notu. "Seç" kipinde toplu arşiv (yalnız ObiHub)
// ve en çok 20 belge PDF/XML zip. Kabul et / Reddet faturanın İçeri Al ekranındadır (onay penceresiyle, geri alınamaz).
// Gelen kutusu kapalıysa (ui-capabilities.inbox_read yok ya da 404) eski sağlayıcı listesine düşülür.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useAuth } from "../../src/auth/AuthProvider";
import { getIncomingInvoicePdf, getIncomingInvoices, resolveIncomingSource } from "../../src/api";
import { NO_SOURCE_TEXT, REQUIRED_TEXT, SOURCE_LABELS, unsupportedText, type Unsupported } from "../../src/incoming-source";
import { archiveInbox, downloadInbox, getIncomingInbox, getUiCapabilities, InboxUnavailable, type InboxMeta } from "../../src/api-gider";
import { getQuickImportCapability } from "../../src/api-iceri-al";
import { acceptGate } from "../../src/api-iceri-al";
import { archiveText, DEFAULT_VIEW, downloadProblem, downloadText, MAX_DOWNLOAD, responseNote, SORT_OPTIONS, VIEW_OPTIONS, viewLabel } from "../../src/inbox-ui";
import { canManage } from "../../src/auth/permissions";
import { router, useFocusEffect } from "expo-router";
import { useDebounce } from "../../src/hooks/useDebounce";
import { usePagedList } from "../../src/hooks/usePagedList";
import { openBase64Pdf } from "../../src/pdf";
import { HtmlDocumentModal } from "../../src/components/HtmlDocumentModal";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { formatDate, formatMoney } from "../../src/utils";
import type { StatusKind } from "../../src/utils";
import { CheckIcon, InboxIcon } from "../../src/components/Icons";
import { EmptyState } from "../../src/components/EmptyState";
import { OrderCardSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { ListBody } from "../../src/ui/ListBody";
import { emptyCopy, emptyKind } from "../../src/empty-kind";
import { IconTile, LineGroup, ListRow } from "../../src/ui/ListRow";
import { Notice } from "../../src/ui/Studio";
import { SearchField } from "../../src/ui/SearchField";
import type { IncomingInvoice, IncomingSource } from "../../src/types";


const IMPORT_STATUS: Record<string, { label: string; kind: StatusKind }> = {
  none: { label: "İşlenmedi", kind: "warning" },
  in_progress: { label: "İşleniyor", kind: "info" },
  applied: { label: "İçeri alındı", kind: "success" },
  needs_review: { label: "İnceleme bekliyor", kind: "warning" },
  reversed: { label: "Geri alındı", kind: "neutral" },
};

export default function IncomingInvoicesScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [resolving, setResolving] = useState(true);
  const [source, setSource] = useState<IncomingSource | null>(null);
  const [required, setRequired] = useState(false);
  const [unsupported, setUnsupported] = useState<Unsupported | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [htmlDoc, setHtmlDoc] = useState<string | null>(null);
  const [importOn, setImportOn] = useState(false);
  const [bulkImportOn, setBulkImportOn] = useState(false);
  const mayWrite = canManage(user, "billing");
  useEffect(() => {
    if (!token || !source) return;
    let live = true;
    getQuickImportCapability(token, source).then((c) => {
      if (!live) return;
      setImportOn(Boolean(c) && mayWrite);
      setBulkImportOn(c?.confirm === true && mayWrite);
    });
    return () => {
      live = false;
    };
  }, [token, source, mayWrite]);
  // ui-capabilities.inbox_read açıksa kalıcı gelen kutusu; uç 404 dönerse eski sağlayıcı listesine düşülür.
  const inboxOn = useRef(false);
  const [inboxServed, setInboxServed] = useState(false);
  const [view, setView] = useState(DEFAULT_VIEW);
  const [sort, setSort] = useState("-issue_date");
  const [search, setSearch] = useState("");
  const q = useDebounce(search.trim(), 350);
  const [meta, setMeta] = useState<InboxMeta | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState("");

  useEffect(() => {
    if (!token) return;
    Promise.all([resolveIncomingSource(token), getUiCapabilities(token)])
      .then(([r, caps]) => {
        inboxOn.current = caps.inboxRead === true;
        setSource(r.source);
        setRequired(r.required);
        setUnsupported(r.unsupported);
      })
      .catch(() => undefined)
      .finally(() => setResolving(false));
  }, [token]);

  const fetchPage = useCallback(
    async (page: number) => {
      const src = source as IncomingSource;
      if (inboxOn.current) {
        try {
          const res = await getIncomingInbox(token as string, src, page, { q, view, sort, onMeta: setMeta });
          setInboxServed(true);
          return res;
        } catch (e) {
          if (!(e instanceof InboxUnavailable)) throw e;
          inboxOn.current = false;
        }
      }
      setInboxServed(false);
      return getIncomingInvoices(token as string, src, page);
    },
    [token, source, q, view, sort]
  );
  const list = usePagedList<IncomingInvoice>(token && source ? fetchPage : null);
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) list.refreshLoaded();
      focusedOnce.current = true;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );
  useEffect(() => {
    setSelected([]);
  }, [view, q, source]);
  // T-0142 madde 6: süzgeç sonucu boş (Filtreleri temizle) ile kaynakta hiç fatura yok ayrımı; kaynak yoksa ayrı ekran, hata ListBody'de.
  const incomingEmpty = emptyCopy("incoming", emptyKind({ filtersActive: Boolean(q) || (inboxServed && view !== "all") }));
  const hasPdf = Boolean(source);
  const caps = meta?.capabilities || {};
  const canArchive = inboxServed && mayWrite && caps.archive !== false;
  const canDownload = inboxServed && caps.download !== false && source === "parasut";

  // T-0086: toplu içeri alma yalnız kalıcı gelen kutusunda ve onay yetkisi açıkken (web ile aynı koşul).
  const canBulkImport = inboxServed && bulkImportOn;
  const bulkImport = (keys: string[]) =>
    router.push({ pathname: "/incoming/bulk", params: { provider: source as string, ...(keys.length ? { keys: JSON.stringify(keys) } : q ? { q } : {}) } } as any);

  const openPdf = async (inv: IncomingInvoice) => {
    if (!token || !source || pdfBusyId) return;
    setPdfBusyId(inv.id);
    try {
      const view = await getIncomingInvoicePdf(token, source, inv.pdf_id || inv.id);
      if (!view) throw new Error("Fatura görüntüsü alınamadı.");
      if (view.kind === "html") setHtmlDoc(view.html);
      else await openBase64Pdf(view.data, `gelen-fatura-${inv.invoice_no || inv.id}`);
    } catch (e: any) {
      toast(e?.message || "Fatura açılamadı.", "error");
    } finally {
      setPdfBusyId(null);
    }
  };

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const endSelect = () => {
    setSelecting(false);
    setSelected([]);
  };
  const archived = view === "archived";
  const doArchive = async () => {
    if (!token || !source || bulkBusy || !selected.length) return;
    setBulkBusy("archive");
    try {
      const res = await archiveInbox(token, source, selected, !archived);
      toast(archiveText(Array.isArray(res?.updated) ? res.updated.length : selected.length, !archived), "success");
      endSelect();
      list.refresh();
    } catch (e: any) {
      toast(e?.message || "Arşiv işlemi yapılamadı.", "error");
    } finally {
      setBulkBusy("");
    }
  };
  const doDownload = async (format: "pdf" | "xml") => {
    if (!token || !source || bulkBusy) return;
    const problem = downloadProblem(selected.length);
    if (problem) return toast(problem, "error");
    setBulkBusy(format);
    try {
      const res = await downloadInbox(token, source, selected, format);
      // Zip cihaza yazılır ve paylaşım penceresiyle (Dosyalar'a kaydet, e-posta…) verilir. Web önizlemesinde dosya sistemi yoktur.
      if (Platform.OS !== "web") {
        const path = `${FileSystem.cacheDirectory}gelen-e-faturalar-${format}.zip`;
        await FileSystem.writeAsStringAsync(path, res.base64, { encoding: FileSystem.EncodingType.Base64 });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: "application/zip", dialogTitle: "Gelen e-faturalar" });
      }
      toast(downloadText(res.count, res.missing, format), res.missing > 0 ? "info" : "success");
    } catch (e: any) {
      toast(e?.message || "Belgeler indirilemedi.", "error");
    } finally {
      setBulkBusy("");
    }
  };

  const openRow = (inv: IncomingInvoice) => {
    const key = String(inv.import_status || "none");
    // Kabul/red bekleyen ticari fatura İçeri Al ekranında yanıtlanır; içeri alma kapalı olsa da açılır.
    if (importOn || (inv.can_respond && mayWrite && caps.respond !== false)) {
      router.push({
        pathname: "/incoming/[id]",
        params: {
          id: inv.id,
          provider: source as string,
          status: key,
          reimportable: inv.import_reimportable ? "1" : "0",
          title: [inv.sender_name, inv.invoice_no].filter(Boolean).join(" · "),
          pdf: inv.pdf_id || inv.id,
          respond: inv.can_respond && caps.respond !== false ? "1" : "0",
          elsewhere: inv.importedElsewhere ? "1" : "0",
          block: inv.importBlock?.code || "",
          blockDetail: inv.importBlock?.detail || "",
        },
      });
    } else if (hasPdf && Platform.OS !== "web") openPdf(inv);
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="incoming-screen">
      <StackHeader
        title="Gelen e-faturalar"
        subtitle={source ? SOURCE_LABELS[source] : undefined}
        right={
          inboxServed && (canArchive || canDownload || canBulkImport) ? (
            <Button testID="incoming-select" size="sm" variant={selecting ? "secondary" : "ghost"} label={selecting ? "Bitti" : "Seç"} onPress={() => (selecting ? endSelect() : setSelecting(true))} />
          ) : undefined
        }
      />
      {resolving ? (
        <View style={styles.skeleton} accessibilityLabel="Gelen faturalar yükleniyor">
          {[0, 1, 2, 3, 4].map((i) => (
            <OrderCardSkeleton key={i} />
          ))}
        </View>
      ) : !source ? (
        <EmptyState
          icon={<InboxIcon size={30} color={colors.amber} />}
          title={required ? "Gelen e-Fatura kaynağı seçilmeli" : unsupported ? `${SOURCE_LABELS[unsupported]} gelen e-fatura kaynağı değil` : "Gelen fatura kaynağı yok"}
          description={required ? REQUIRED_TEXT : unsupported ? unsupportedText(unsupported) : NO_SOURCE_TEXT}
        />
      ) : (
        <>
          {inboxServed || inboxOn.current ? (
            <>
              <ChipRow>
                {VIEW_OPTIONS.map(([v]) => (
                  <Chip key={v} testID={`incoming-view-${v}`} label={viewLabel(v, meta?.viewCounts)} selected={view === v} onPress={() => setView(v)} />
                ))}
              </ChipRow>
              <SearchField testID="incoming-search" value={search} onChangeText={setSearch} placeholder="Fatura no, tedarikçi, VKN ara" />
              <ChipRow>
                {SORT_OPTIONS.map(([v, l]) => (
                  <Chip key={v} testID={`incoming-sort-${v}`} label={l} selected={sort === v} onPress={() => setSort(v)} />
                ))}
              </ChipRow>
            </>
          ) : null}
          {selecting ? (
            <View testID="incoming-bulk" style={[styles.bulk, { borderColor: colors.border }]}>
              <Text style={[type.callout, { color: colors.textPrimary, fontWeight: "700" }]}>{selected.length ? `${selected.length} belge seçildi` : "Belgeleri seçin"}</Text>
              <ButtonGroup style={styles.bulkRow}>
                {canBulkImport ? <Button testID="incoming-bulk-import" size="sm" label="İçeri al" disabled={!selected.length || Boolean(bulkBusy)} onPress={() => bulkImport(selected)} /> : null}
                {canArchive ? (
                  <Button
                    testID="incoming-archive"
                    size="sm"
                    variant="secondary"
                    label={archived ? "Arşivden çıkar" : "Arşivle"}
                    busy={bulkBusy === "archive"}
                    disabled={!selected.length || Boolean(bulkBusy)}
                    onPress={doArchive}
                  />
                ) : null}
                {canDownload ? (
                  <>
                    <Button testID="incoming-download-pdf" size="sm" variant="secondary" label="PDF indir" busy={bulkBusy === "pdf"} disabled={!selected.length || selected.length > MAX_DOWNLOAD || Boolean(bulkBusy)} onPress={() => doDownload("pdf")} />
                    <Button testID="incoming-download-xml" size="sm" variant="secondary" label="XML indir" busy={bulkBusy === "xml"} disabled={!selected.length || selected.length > MAX_DOWNLOAD || Boolean(bulkBusy)} onPress={() => doDownload("xml")} />
                  </>
                ) : null}
              </ButtonGroup>
              <Text style={[type.caption, { color: selected.length > MAX_DOWNLOAD ? colors.error : colors.textTertiary }]}>
                {selected.length > MAX_DOWNLOAD ? `İndirme için en çok ${MAX_DOWNLOAD} belge seçin.` : "Arşiv yalnız ObiHub görünümünü değiştirir; Paraşüt'e yazılmaz."}
              </Text>
            </View>
          ) : null}
          {canBulkImport && !selecting && view === "unprocessed" ? (
            <Button testID="incoming-bulk-all" size="sm" variant="secondary" label="Toplu içeri al" onPress={() => bulkImport([])} style={{ alignSelf: "flex-start", marginHorizontal: spacing.lg, marginBottom: spacing.xs }} />
          ) : null}
          <ListBody
            state={list}
            icon={<InboxIcon size={30} color={colors.amber} />}
            emptyTitle={incomingEmpty.title}
            emptyDescription={incomingEmpty.description}
            errorTitle={emptyCopy("incoming", "sync_error").title}
            emptyAction={incomingEmpty.action === "clear" ? { label: incomingEmpty.actionLabel || "Filtreleri temizle", onPress: () => { setView("all"); setSearch(""); } } : null}
            header={
              !selecting ? (
                <Notice
                  style={styles.note}
                  tone="info"
                  icon={<InboxIcon />}
                  text={importOn ? "Faturayı gidere işlemek (İçeri Al), kabul/red ya da görüntülemek için satıra dokunun." : "Faturayı gidere işleme (İçeri Al) web panelinden yapılır."}
                />
              ) : undefined
            }
            renderItem={(inv) => {
              const key = String(inv.import_status || "none");
              const imp = IMPORT_STATUS[key] || IMPORT_STATUS.none;
              // İçeri Al 2: onay bekleyen ticari fatura önce kabul edilir (import_block); not satırda söylenir.
              const gate = acceptGate(inv.importBlock?.code);
              const note = (inv.inbox_row ? responseNote(inv.response_request || null) : null) || (gate ? gate.title : null);
              const on = selected.includes(inv.id);
              return (
                <LineGroup>
                <ListRow
                  testID={`incoming-${inv.id}`}
                  leading={
                    selecting ? (
                      <View style={[styles.check, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.surface }]}>
                        {on ? <CheckIcon size={14} color={colors.onPrimary} /> : null}
                      </View>
                    ) : (
                      <IconTile>
                        <InboxIcon size={18} />
                      </IconTile>
                    )
                  }
                  title={inv.sender_name || "Gönderen"}
                  subtitle={[inv.invoice_no, formatDate(inv.issue_date), inv.type_label].filter(Boolean).join(" · ")}
                  meta={pdfBusyId === inv.id ? "Fatura açılıyor…" : note || (inv.sender_tax_no ? `VKN ${inv.sender_tax_no}` : undefined)}
                  trailing={
                    <View style={styles.badges}>
                      <Text style={[styles.amount, tabular, { color: colors.textPrimary }]} numberOfLines={1}>
                        {formatMoney(inv.gross_total, inv.currency)}
                      </Text>
                      {inv.statusText ? <StatusBadge label={inv.statusText} kind={inv.statusKind || "neutral"} size="sm" /> : null}
                      <StatusBadge label={inv.importLabel || imp.label} kind={inv.importedElsewhere || key === "applied" ? "success" : imp.kind} size="sm" />
                    </View>
                  }
                  onPress={selecting ? () => toggle(inv.id) : importOn || inv.can_respond || (hasPdf && Platform.OS !== "web") ? () => openRow(inv) : undefined}
                />
                </LineGroup>
              );
            }}
          />
        </>
      )}
      <HtmlDocumentModal html={htmlDoc} onClose={() => setHtmlDoc(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  skeleton: { padding: spacing.lg, gap: spacing.sm },
  note: { marginBottom: spacing.xs },
  badges: { alignItems: "flex-end", gap: 4, maxWidth: 170 },
  amount: { fontSize: 14, fontWeight: "700", letterSpacing: -0.2 },
  bulk: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth * 2, gap: spacing.xs },
  bulkRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  check: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
