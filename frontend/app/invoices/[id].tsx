import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { FadeInDown } from "react-native-reanimated";
import { useLocalSearchParams } from "expo-router";
import { printOrShare, shareFile } from "../../src/pdf";
import * as FileSystem from "expo-file-system/legacy";
import { useAuth } from "../../src/auth/AuthProvider";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../src/theme/tokens";
import { downloadInvoicePdf, getInvoiceDetail, officializeInvoice } from "../../src/api";
import { formatDate, formatTry } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { StatusBadge } from "../../src/components/StatusBadge";
import { BagIcon, CheckIcon, DownloadIcon, HomeIcon, PackageIcon, ReceiptIcon, ShareIcon, TagIcon } from "../../src/components/Icons";
import { SafeAnimatedView } from "../../src/components/SafeAnimatedView";
import { NetworkErrorBanner } from "../../src/components/NetworkErrorBanner";
import { saveCache, loadCache } from "../../src/offlineCache";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../../src/ui/ListRow";
import { BigAmount } from "../../src/ui/Studio";
import type { Invoice } from "../../src/types";

export default function InvoiceDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const invoiceId = String(params.id || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [officialBusy, setOfficialBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !invoiceId) return;
    const cacheKey = `invoice_detail_${invoiceId}`;
    setLoading(true);
    const cached = await loadCache<Invoice>(cacheKey);
    if (cached) {
      setInvoice(cached);
      setIsOffline(true);
      setLoading(false);
    }
    try {
      const inv = await getInvoiceDetail(token, invoiceId);
      setInvoice(inv);
      setLoadError(null);
      setIsOffline(false);
      await saveCache(cacheKey, inv);
    } catch (e: any) {
      // Sunucuya ulaşılamazsa önbellekteki kayıt gösterilmeye devam eder; kayıt yoksa hata gösterilir.
      setLoadError(e?.message || "Fatura yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [token, invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  // T-0144: PDF yazdırma penceresini, Paylaş doğrudan paylaşım penceresini açar (aynı PDF).
  const handleDownload = async (mode: "print" | "share" = "print") => {
    if (!token || !invoice) return;
    setPdfBusy(true);
    try {
      const r = await downloadInvoicePdf(token, invoice.id);
      const data = r?.data_base64 || r?.data || "";
      if (!data) {
        toast("Bu fatura için PDF verisi alınamadı.", "error");
        return;
      }
      const path = `${FileSystem.cacheDirectory}invoice-${invoice.id}.pdf`;
      await FileSystem.writeAsStringAsync(path, data, { encoding: FileSystem.EncodingType.Base64 });
      if (mode === "share") {
        if (!(await shareFile(path, "application/pdf"))) toast("Bu cihazda paylaşım kullanılamıyor.", "error");
      } else await printOrShare(path);
    } catch (e: any) {
      toast(e?.message || "PDF açılamadı.", "error");
    } finally {
      setPdfBusy(false);
    }
  };

  const handleOfficialize = async () => {
    if (!token || !invoice) return;
    const ok = await confirm({
      title: "Fatura resmileştirilsin mi?",
      message: "Fatura Paraşüt üzerinden e-belge olarak gönderilir. Bu işlem geri alınamaz.",
      confirmLabel: "Resmileştir",
    });
    if (!ok) return;
    setOfficialBusy(true);
    try {
      await officializeInvoice(token, invoice.id);
      toast("Fatura resmileştirildi.", "success");
      await load();
    } catch (e: any) {
      toast(e?.message || "Resmileştirme başarısız.", "error");
    } finally {
      setOfficialBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Fatura" />
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Fatura yükleniyor" style={{ paddingTop: spacing.xs }}>
          <View style={[styles.block, styles.skelHero, { backgroundColor: colors.border }]} />
          <View style={styles.actions}>
            <View style={[styles.skelButton, { backgroundColor: colors.border }]} />
            <View style={[styles.skelButton, { backgroundColor: colors.border }]} />
          </View>
          <View style={[styles.skelTitle, { backgroundColor: colors.border }]} />
          <LineGroup style={styles.block}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.fieldRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <View style={[styles.skelTile, { backgroundColor: colors.border }]} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <View style={[styles.skelLine, { width: "32%", backgroundColor: colors.border }]} />
                  <View style={[styles.skelLine, { width: "68%", backgroundColor: colors.border }]} />
                </View>
              </View>
            ))}
          </LineGroup>
        </View>
      </View>
    );
  }

  if (!invoice) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Fatura" />
        <EmptyState
          icon={<ReceiptIcon size={30} color={colors.textTertiary} />}
          title={loadError ? "Fatura yüklenemedi" : "Fatura bulunamadı"}
          description={loadError || "Fatura silinmiş olabilir."}
          actionLabel={loadError ? "Tekrar dene" : undefined}
          onAction={loadError ? () => load() : undefined}
        />
      </View>
    );
  }

  const isOfficial = invoice.can_officialize === false;
  const total = invoice.display_gross_total || invoice.gross_total || invoice.net_total || 0;
  const lines = invoice.details || [];
  const contactName = invoice.contact_name || invoice.contact?.name || "-";
  const source = invoice.platform ? `${invoice.platform} · Paraşüt` : "Paraşüt";
  const hasVat = invoice.total_vat !== undefined && invoice.total_vat !== null && invoice.total_vat !== "";

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]}>
      <StackHeader title="Entegre fatura" />
      <NetworkErrorBanner visible={isOffline} offline />

      <ScrollView contentContainerStyle={{ paddingTop: spacing.xs, paddingBottom: spacing.huge }}>
        {/* T-0144 Design Lab: no · kaynak · durum; büyük tutar; cari; düzenleme/vade; PDF · Paylaş; kalemler. */}
        <View style={styles.head} testID="invoice-head">
          <Text style={[styles.headNo, { color: colors.textPrimary }]} numberOfLines={1}>
            {`${invoice.invoice_no || "Fatura"} · ${source}`}
          </Text>
          <Text testID="invoice-status" style={[styles.headStatus, { color: isOfficial ? colors.success : colors.amber }]}>{isOfficial ? "Resmileşti" : "Beklemede"}</Text>
        </View>
        <View style={styles.block} testID="invoice-total" accessible accessibilityLabel={`Genel toplam ${formatTry(total)}`}>
          <BigAmount value={total} size={44} />
        </View>
        <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
          <ListRow
            testID="invoice-contact"
            title={contactName}
            subtitle={[invoice.contact?.tax_office, invoice.tax_number || invoice.contact?.tax_number].filter(Boolean).join(" · ") || "Cari bilgisi"}
          />
        </LineGroup>
        <View style={[styles.block, styles.dates]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>Düzenleme</Text>
            <Text style={[styles.dateValue, tabular, { color: colors.textPrimary }]}>{formatDate(invoice.issue_date)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>Vade</Text>
            <Text style={[styles.dateValue, tabular, { color: colors.textPrimary }]}>{formatDate(invoice.due_date)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>KDV</Text>
            <Text style={[styles.dateValue, tabular, { color: colors.textPrimary }]}>{hasVat ? formatTry(invoice.total_vat as string | number) : "-"}</Text>
          </View>
        </View>

        <SafeAnimatedView entering={FadeInDown.delay(70).duration(380)}>
          <ButtonGroup style={styles.actions}>
            <Button testID="download-pdf" variant="secondary" size="sm" label="PDF" icon={<DownloadIcon size={16} color={colors.textPrimary} />} busy={pdfBusy} onPress={() => handleDownload("print")} />
            <Button testID="share-pdf" variant="secondary" size="sm" label="Paylaş" icon={<ShareIcon size={16} color={colors.textPrimary} />} disabled={pdfBusy} onPress={() => handleDownload("share")} />
          </ButtonGroup>
        </SafeAnimatedView>

        <SafeAnimatedView entering={FadeInDown.delay(140).duration(380)}>
          <SectionTitle title="Müşteri bilgileri" />
          <LineGroup style={styles.block}>
            <Field icon={<BagIcon size={18} />} label="Sipariş no" value={invoice.order_no || "-"} />
            <Field divider icon={<HomeIcon size={18} />} label="Adres" value={invoice.billing_address || invoice.contact?.address || "-"} multiline />
            <Field divider icon={<TagIcon size={18} />} label="Şehir/ilçe" value={`${invoice.contact?.district || "-"} / ${invoice.contact?.city || "-"}`} />
          </LineGroup>
        </SafeAnimatedView>

        <SafeAnimatedView entering={FadeInDown.delay(210).duration(380)}>
          <SectionTitle
            title="Fatura kalemleri"
            action={
              lines.length > 0 ? (
                <Text style={[type.footnote, tabular, { color: colors.textTertiary }]}>{lines.length} kalem</Text>
              ) : undefined
            }
          />
          <LineGroup style={styles.block}>
            {lines.length === 0 ? (
              <View style={styles.emptyRow}>
                <IconTile>
                  <PackageIcon size={18} color={colors.textTertiary} />
                </IconTile>
                <Text style={[type.footnote, { color: colors.textTertiary, flex: 1 }]}>Satır detayı yok.</Text>
              </View>
            ) : (
              lines.map((d: any, idx: number) => (
                <View
                  key={`${d.id || "line"}-${idx}`}
                  style={[styles.lineRow, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>
                      {d.product_name || "-"}
                    </Text>
                    <Text style={[type.caption, tabular, { color: colors.textTertiary, marginTop: 2 }]} numberOfLines={1}>
                      {`${d.quantity ?? 1} adet · ${formatTry(d.unit_price ?? 0)} · KDV %${d.vat_rate ?? 0}`}
                    </Text>
                  </View>
                  <Text
                    style={[type.callout, tabular, styles.lineAmount, { color: colors.textPrimary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatTry(d.net_total ?? d.unit_price ?? 0)}
                  </Text>
                </View>
              ))
            )}
            <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
              <Text style={[type.callout, { color: colors.textSecondary, flex: 1 }]} numberOfLines={1}>
                Genel toplam
              </Text>
              <Text
                style={[type.headline, tabular, styles.totalAmount, { color: colors.textPrimary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatTry(total)}
              </Text>
            </View>
          </LineGroup>
        </SafeAnimatedView>
        {/* Ana düğme duruma göre: resmileştirilmemiş ve resmileştirilebilir fatura → Resmileştir; aksi hâlde ana düğme yok.
            Paraşüt kaydı ödeme/kalan bilgisi taşımadığından tahsilat bu ekranda gösterilmez. */}
        {!isOfficial && invoice.can_officialize !== false ? (
          <View style={[styles.block, { marginTop: spacing.lg }]}>
            <Button testID="officialize" label="Resmileştir" icon={<CheckIcon size={18} color={colors.onPrimary} />} busy={officialBusy} onPress={handleOfficialize} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

// Etiket üstte, değer altta: uzun adres ve unvanlar dar ekranda kesilmeden sığar.
function Field({
  label,
  value,
  multiline,
  divider,
  icon,
  numeric,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  divider?: boolean;
  icon: React.ReactNode;
  numeric?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fieldRow, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
      <IconTile>{icon}</IconTile>
      <View style={styles.fieldText}>
        <Text style={[type.caption, { color: colors.textTertiary }]}>{label}</Text>
        <Text style={[type.callout, numeric && tabular, { color: colors.textPrimary }]} numberOfLines={multiline ? 4 : 2} selectable>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: 4 },
  headNo: { flex: 1, fontSize: 14, fontWeight: "700" },
  headStatus: { fontSize: 13, fontWeight: "700" },
  dates: { flexDirection: "row", gap: spacing.sm, paddingVertical: 14 },
  dateLabel: { fontSize: 12.5, fontWeight: "500" },
  dateValue: { fontSize: 14, fontWeight: "700", marginTop: 4 },
  actions: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: 2 },
  fieldRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm },
  fieldText: { flex: 1, minWidth: 0, gap: spacing.xxs },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  lineRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm },
  lineAmount: { maxWidth: "38%", textAlign: "right" },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  totalAmount: { maxWidth: "60%", textAlign: "right" },
  skelHero: { height: 232, borderRadius: radius.xxl },
  skelButton: { flex: 1, height: 48, borderRadius: radius.md },
  skelTitle: { width: 140, height: 18, borderRadius: radius.xs, marginHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm },
  skelTile: { width: 36, height: 36, borderRadius: 10 },
  skelLine: { height: 12, borderRadius: radius.xs },
});
