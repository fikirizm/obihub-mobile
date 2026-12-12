// Finans raporları → Ürün satışları (T-0086; web Raporlar › Ürün Satışları). Dönem, ürün/kategori kırılımı, kanal süzgeci;
// adet, net ciro, KDV, maliyet, kâr. Salt okuma; hesap sunucudadır. Kurallar: src/product-sales.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useAuth } from "../../src/auth/AuthProvider";
import { canAccess } from "../../src/auth/permissions";
import { request } from "../../src/api";
import { money, pickCurrency, presetRange } from "../../src/finance-reports";
import { channelOptions, costNote, FOOTNOTE, productsCsv, productsPath, reportNotes } from "../../src/product-sales";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, ChartIcon } from "../../src/components/Icons";
import { CurrencyChips, FigureHero, InfoNote, RangeBar } from "../../src/components/reports/ReportParts";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField, OptionChips } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";

const LIMIT = 50;

export default function ProductSalesReportScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [range, setRange] = useState(() => presetRange("month"));
  const [group, setGroup] = useState<"product" | "category">("product");
  const [channel, setChannel] = useState("");
  const [category, setCategory] = useState({ id: "", name: "" });
  const [known, setKnown] = useState<string[]>([]);
  const [currency, setCurrency] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(LIMIT);
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; data: any; message: string }>({ status: "loading", data: null, message: "" });
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!token) return;
    const my = ++seq.current;
    setState((s) => ({ ...s, status: "loading" }));
    try {
      const data = await request<any>(productsPath({ ...range, group, channel, category: category.id }), { method: "GET" }, token);
      if (my !== seq.current) return;
      setState({ status: "ready", data, message: "" });
      if (Array.isArray(data?.channels)) setKnown((prev) => (channel ? [...new Set([...prev, ...data.channels])] : data.channels));
    } catch (e: any) {
      if (my === seq.current)
        setState({ status: "error", data: null, message: e?.status === 403 ? "Bu raporu görmek için yetkiniz yok." : e?.status === 422 ? "Seçilen dönem geçersiz. Tarihleri kontrol edin." : "Rapor şu anda okunamadı. Biraz sonra yeniden deneyin." });
    } finally {
      if (my === seq.current) setRefreshing(false);
    }
  }, [token, range, group, channel, category.id]);
  useEffect(() => {
    setLimit(LIMIT);
    load();
  }, [load]);

  const data = state.data;
  const cur = pickCurrency<any>(data?.currencies, currency);
  const code = cur?.currency || "TRY";
  const byProduct = group === "product";
  const q = search.trim().toLocaleLowerCase("tr-TR");
  const all: any[] = Array.isArray(cur?.rows) ? cur.rows : [];
  const rows = q ? all.filter((r) => `${r.name || ""} ${r.category_name || ""}`.toLocaleLowerCase("tr-TR").includes(q)) : all;
  const t = cur?.totals || {};
  const channels = channelOptions(known, channel);

  const open = (r: any) => {
    if (byProduct) return r.product_id && canAccess(user, "catalog") ? () => router.push({ pathname: "/products/[id]", params: { id: String(r.product_id) } } as any) : undefined;
    return r.category_id
      ? () => {
          setCategory({ id: String(r.category_id), name: String(r.name || "") });
          setSearch("");
          setGroup("product");
        }
      : undefined;
  };

  const shareCsv = async () => {
    if (Platform.OS === "web") return toast("CSV paylaşımı telefonda çalışır.", "info");
    try {
      const path = `${FileSystem.cacheDirectory}urun-satislari-${code}-${range.from}-${range.to}.csv`;
      await FileSystem.writeAsStringAsync(path, productsCsv(data, cur), { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: "text/csv", dialogTitle: "Ürün satışları", UTI: "public.comma-separated-values-text" });
    } catch {
      toast("Dosya hazırlanamadı. Yeniden deneyin.", "error");
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="report-products">
      <StackHeader title="Ürün satışları" subtitle="Ürün ve kategori bazında ciro ve kâr" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.primary} />}
      >
        <View style={[styles.block, { gap: spacing.sm }]}>
          <RangeBar from={range.from} to={range.to} onChange={setRange} />
          <OptionChips testIDPrefix="ps-group" options={[{ value: "product", label: "Ürün" }, { value: "category", label: "Kategori" }]} value={group} onChange={(g) => (setSearch(""), setCategory({ id: "", name: "" }), setGroup(g as any))} />
          {channels.length > 1 ? <OptionChips testIDPrefix="ps-channel" options={channels.map(([value, label]) => ({ value, label }))} value={channel} onChange={setChannel} /> : null}
          {category.id ? <Button testID="ps-category-clear" size="sm" variant="secondary" label={`Kategori: ${category.name || "Seçili"} · kaldır`} onPress={() => setCategory({ id: "", name: "" })} style={{ alignSelf: "flex-start" }} /> : null}
        </View>

        {state.status === "loading" ? <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} /> : null}
        {state.status === "error" ? <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Ürün satışları yüklenemedi" description={state.message} actionLabel="Tekrar dene" onAction={load} /> : null}
        {state.status === "ready" && !cur ? <EmptyState icon={<ChartIcon size={30} color={colors.textTertiary} />} title="Bu dönemde ürün satışı yok" description="Başka bir dönem ya da kanal seçebilirsiniz." /> : null}

        {state.status === "ready" && cur ? (
          <>
            {data.currencies.length > 1 ? (
              <View style={styles.block}>
                <CurrencyChips list={data.currencies} value={code} onChange={setCurrency} />
              </View>
            ) : null}
            <View style={styles.block}>
              <FigureHero
                testID="ps-figs"
                title="Net ciro (KDV hariç)"
                value={money(t.net, code)}
                hint={`Brüt ${money(t.gross, code)}`}
                cells={[
                  { label: "Satılan adet", value: String(t.quantity ?? "0") },
                  { label: byProduct ? "Ürün" : "Kategori", value: String(all.length) },
                  { label: "Maliyet", value: money(t.cost, code) },
                  { label: t.margin_pct == null ? "Kâr" : `Kâr · marj %${String(t.margin_pct).replace(".", ",")}`, value: money(t.profit, code) },
                ]}
              />
            </View>
            {reportNotes(data, cur, (v) => money(v, code)).map((n) => (
              <View key={n.text} style={styles.block}>
                <InfoNote tone={n.tone}>{n.text}</InfoNote>
              </View>
            ))}
            {all.length > 8 ? <FormField testID="ps-search" style={styles.block} label="Raporda ara" value={search} onChangeText={setSearch} placeholder={byProduct ? "Ürün ya da kategori" : "Kategori"} /> : null}
            <LineGroup style={styles.block}>
              {rows.length ? (
                rows.slice(0, limit).map((r, i) => {
                  const note = costNote(r);
                  const profit = r.profit == null ? "Maliyet yok" : `Kâr ${money(r.profit, code)}${note ? ` (${note})` : ""}`;
                  return (
                    <ListRow
                      key={r.key}
                      testID="ps-row"
                      divider={i > 0}
                      title={r.name}
                      subtitle={`${r.quantity} adet · KDV ${money(r.vat, code)}\n${profit}`}
                      trailing={<Text style={[type.bodyStrong, tabular, { color: String(r.net).startsWith("-") ? colors.copper : colors.textPrimary }]}>{money(r.net, code)}</Text>}
                      chevron={Boolean(open(r))}
                      onPress={open(r)}
                    />
                  );
                })
              ) : (
                <Text style={[type.footnote, { color: colors.textTertiary, paddingVertical: spacing.md }]}>Eşleşen satır yok.</Text>
              )}
            </LineGroup>
            <ButtonGroup style={[styles.block, styles.actions]}>
              {rows.length > limit ? <Button size="sm" variant="ghost" label={`Daha fazla göster (${rows.length - limit})`} onPress={() => setLimit((n) => n + LIMIT)} /> : null}
              <Button testID="ps-csv" size="sm" variant="secondary" label="CSV paylaş" onPress={shareCsv} />
            </ButtonGroup>
            <Text style={[type.caption, styles.block, { color: colors.textTertiary, marginTop: spacing.sm }]}>{FOOTNOTE}</Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg }, actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm } });
