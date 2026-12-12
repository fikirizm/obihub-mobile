// Stok geçmişi — GET /stock/history (depo, hareket türü grubu, dönem, ürün araması, imleçli "Daha fazla"). Web: pages/stock/StockHistoryPage.jsx.
// Parametre: ?product_id=&product_name= (ürün detayından), ?warehouse_id= . Okuma yetkisi inventory.view. Kurallar: src/stock-history.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/auth/AuthProvider";
import { request } from "../src/api";
import { searchable, searchPath } from "../src/stock-transfer";
import { docLink, errorText, filterRange, historyPath, partyOptions, PERIODS, rowView, TYPE_FILTERS } from "../src/stock-history";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../src/theme/tokens";
import { EmptyState } from "../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../src/components/Icons";
import { OptionPicker } from "../src/components/OptionPicker";
import { FormSkeleton } from "../src/components/Skeleton";
import { StatusBadge } from "../src/components/StatusBadge";
import { Button } from "../src/ui/Button";
import { Chip, ChipRow } from "../src/ui/Chip";
import { FormField } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";
import { LineGroup } from "../src/ui/ListRow";
import { SearchField } from "../src/ui/SearchField";

export default function StockHistoryScreen() {
  const p = useLocalSearchParams<{ product_id?: string; product_name?: string; warehouse_id?: string }>();
  const { token } = useAuth();
  const { colors } = useTheme();
  const [productId, setProductId] = useState(String(p.product_id || ""));
  const [productName, setProductName] = useState(String(p.product_name || ""));
  const [matches, setMatches] = useState<any[]>([]);
  const [partyId, setPartyId] = useState("");
  const [parties, setParties] = useState(() => partyOptions(null));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [warehouseId, setWarehouseId] = useState(String(p.warehouse_id || ""));
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [kind, setKind] = useState("");
  const [period, setPeriod] = useState("30");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!token) return;
    request<any>("/warehouses?include_archived=0&with_totals=0", { method: "GET" }, token)
      .then((r) => setWarehouses((Array.isArray(r?.items) ? r.items : []).filter((w: any) => !w.archived)))
      .catch(() => setWarehouses([]));
  }, [token]);

  // Cari listesi okunamazsa (modül kapalı) süzgeç gizlenir.
  useEffect(() => {
    if (!token) return;
    request<any>("/accounting/read-model/parties?per_page=100", { method: "GET" }, token)
      .then((r) => setParties(partyOptions(r)))
      .catch(() => setParties(partyOptions(null)));
  }, [token]);

  // Aramaya uyan ürünler; birine dokunulunca geçmiş yalnız o ürüne süzülür.
  useEffect(() => {
    const term = q.trim();
    setMatches([]);
    if (!token || productId || term.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      request<any>(searchPath(term, ""), { method: "GET" }, token)
        .then((r) => live && setMatches(searchable(r?.items).slice(0, 5)))
        .catch(() => {});
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [token, q, productId]);

  const range = filterRange(period, from, to);
  const load = useCallback(
    async (next: string | null = null) => {
      if (!token) return;
      const my = ++seq.current;
      if (next) setMore(true);
      try {
        const r = await request<any>(
          historyPath({ productId, warehouseId, type: kind, partyId, dateFrom: range.from, dateTo: range.to, q: productId ? "" : q, cursor: next }),
          { method: "GET" },
          token
        );
        if (my !== seq.current) return;
        const list = Array.isArray(r?.items) ? r.items : [];
        setItems((prev) => (next && prev ? [...prev, ...list] : list));
        setCursor(r?.next_cursor || null);
        setError("");
      } catch (e: any) {
        if (my === seq.current) setError(errorText(e));
      } finally {
        if (my === seq.current) {
          setMore(false);
          setRefreshing(false);
        }
      }
    },
    [token, productId, warehouseId, kind, partyId, range.from, range.to, q]
  );
  useEffect(() => {
    setItems(null);
    const t = setTimeout(() => load(null), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const filtered = Boolean(kind || warehouseId || partyId || q || range.from || range.to);
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="stock-history-screen">
      <StackHeader title="Stok geçmişi" subtitle={productId ? "Tek ürün" : "Tüm ürünler"} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load(null))} tintColor={colors.primary} />}
      >
        {productId ? (
          <ChipRow>
            <Chip testID="history-product-clear" label={`${productName || "Seçili ürün"}  ×`} selected onPress={() => setProductId("")} />
          </ChipRow>
        ) : (
          <View style={{ marginTop: spacing.sm }}>
            <SearchField testID="history-search" value={q} onChangeText={setQ} placeholder="Ürün adı, stok kodu ya da barkod" />
            {matches.length ? (
              <LineGroup style={[styles.block, { marginTop: spacing.xs }]}>
                {matches.map((m) => (
                  <Pressable
                    key={m.id}
                    testID={`history-product-${m.id}`}
                    accessibilityRole="button"
                    onPress={() => (setProductName(String(m.name || "")), setProductId(String(m.id)), setQ(""))}
                    style={styles.match}
                  >
                    <Text style={[type.body, { color: colors.textPrimary }]} numberOfLines={1}>{m.name}</Text>
                    <Text style={[type.caption, { color: colors.textTertiary }]} numberOfLines={1}>
                      {[m.sku, m.barcode].filter(Boolean).join(" · ") || "Yalnız bu ürünün hareketleri"}
                    </Text>
                  </Pressable>
                ))}
              </LineGroup>
            ) : null}
          </View>
        )}
        <ChipRow>
          {TYPE_FILTERS.map((f) => (
            <Chip key={f.id || "all"} testID={`history-type-${f.id || "all"}`} label={f.label} selected={kind === f.id} onPress={() => setKind(f.id)} />
          ))}
        </ChipRow>
        <ChipRow>
          {PERIODS.map((f) => (
            <Chip key={f.id} testID={`history-period-${f.id}`} label={f.label} selected={period === f.id} onPress={() => setPeriod(f.id)} />
          ))}
        </ChipRow>
        {period === "custom" ? (
          <View style={[styles.block, styles.dates]}>
            <FormField testID="history-from" style={{ flex: 1 }} label="Başlangıç" value={from} onChangeText={setFrom} placeholder="YYYY-AA-GG" keyboardType="numbers-and-punctuation" maxLength={10} />
            <FormField testID="history-to" style={{ flex: 1 }} label="Bitiş" value={to} onChangeText={setTo} placeholder="YYYY-AA-GG" keyboardType="numbers-and-punctuation" maxLength={10} />
          </View>
        ) : null}
        {parties.length > 1 ? (
          <View style={styles.block}>
            <OptionPicker testID="history-party" label="Cari" value={parties.find((o) => o.id === partyId) || null} options={parties} placeholder="Tüm cariler" onSelect={(o) => setPartyId(o.id)} />
          </View>
        ) : null}
        {warehouses.length > 1 ? (
          <ChipRow>
            <Chip testID="history-wh-all" label="Tüm depolar" selected={!warehouseId} onPress={() => setWarehouseId("")} />
            {warehouses.map((w) => (
              <Chip key={w.id} testID={`history-wh-${w.id}`} label={w.name} selected={warehouseId === w.id} onPress={() => setWarehouseId(w.id)} />
            ))}
          </ChipRow>
        ) : null}

        {error ? (
          <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Stok geçmişi okunamadı" description={error} actionLabel="Tekrar dene" onAction={() => load(null)} />
        ) : items === null ? (
          <FormSkeleton fields={4} label="Stok geçmişi yükleniyor" />
        ) : !items.length ? (
          <EmptyState
            icon={<PackageIcon size={30} color={colors.textTertiary} />}
            title={filtered ? "Bu süzgeçte hareket yok" : "Henüz stok hareketi yok"}
            description={filtered ? "Dönemi genişletin ya da süzgeçleri kaldırın." : "Satış, alış, sayım ve transferler burada listelenir."}
          />
        ) : (
          items.map((r) => {
            const v = rowView(r);
            const doc = docLink(r.document);
            return (
              <LineGroup key={r.id} style={styles.block}>
                <View style={styles.row} testID={`history-row-${r.id}`}>
                  <View style={styles.top}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>{v.title}</Text>
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{v.when}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Text style={[type.headline, tabular, { color: v.tone === "success" ? colors.success : v.tone === "error" ? colors.error : colors.textPrimary }]}>{v.qty}</Text>
                      <StatusBadge label={v.label} kind={v.tone} size="sm" />
                    </View>
                  </View>
                  {v.meta ? <Text style={[type.caption, { color: colors.textSecondary }]}>{v.meta}</Text> : null}
                  {v.note ? <Text style={[type.caption, { color: colors.textTertiary }]}>{v.note}</Text> : null}
                  {doc ? (
                    doc.pathname ? (
                      <Text
                        testID={`history-doc-${r.id}`}
                        accessibilityRole="link"
                        onPress={() => router.push({ pathname: doc.pathname, params: { id: doc.id } } as any)}
                        style={[type.caption, { color: colors.primary, fontWeight: "600" }]}
                      >
                        {`Belge: ${doc.label}`}
                      </Text>
                    ) : (
                      <Text style={[type.caption, { color: colors.textTertiary }]}>{`Belge: ${doc.label}`}</Text>
                    )
                  ) : null}
                </View>
              </LineGroup>
            );
          })
        )}
        {cursor && items?.length && !error ? (
          <View style={[styles.block, { marginTop: spacing.xs }]}>
            <Button testID="history-more" variant="secondary" size="sm" label="Daha fazla" busy={more} onPress={() => load(cursor)} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  row: { paddingVertical: spacing.md, gap: 4 },
  match: { paddingVertical: spacing.sm, minHeight: 48, justifyContent: "center" },
  dates: { flexDirection: "row", gap: spacing.sm },
  top: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
});
