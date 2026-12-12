// Depolar arası transfer listesi — GET /stock/transfers (durum, arama, imleç). Web: pages/stock/TransfersPage.jsx.
// Okuma inventory.view; "Yeni" yalnız inventory.manage. Kurallar: src/stock-transfer.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { request } from "../../src/api";
import { errorText, listPath, parasutView, STATUS_FILTERS, statusView } from "../../src/stock-transfer";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing } from "../../src/theme/tokens";
import { formatDate } from "../../src/utils";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { SearchField } from "../../src/ui/SearchField";

export default function StockTransfersScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const mayWrite = canManage(user, "inventory");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<any[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const load = useCallback(
    async (more = false) => {
      if (!token) return;
      const my = ++seq.current;
      try {
        const r = await request<any>(listPath({ status, q, cursor: more ? cursor : null }), { method: "GET" }, token);
        if (my !== seq.current) return;
        const list = Array.isArray(r?.items) ? r.items : [];
        setItems((prev) => (more && prev ? [...prev, ...list] : list));
        setCursor(r?.next_cursor || null);
        setError("");
      } catch (e: any) {
        if (my === seq.current) setError(Number(e?.status) === 403 ? "Transferleri görme yetkiniz yok." : errorText(e));
      } finally {
        setRefreshing(false);
      }
    },
    [token, status, q, cursor]
  );
  useEffect(() => {
    setItems(null);
    const t = setTimeout(() => load(false), q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, status, q]);
  useFocusEffect(
    useCallback(() => {
      if (items) load(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="transfers-screen">
      <StackHeader
        title="Depo transferleri"
        subtitle="Depolar arası stok taşıma"
        right={mayWrite ? <Button testID="transfers-new" size="sm" label="Yeni" onPress={() => router.push("/stock-transfers/new" as any)} /> : undefined}
      />
      <View style={{ marginTop: spacing.sm }}>
        <SearchField value={q} onChangeText={setQ} placeholder="Numara ya da ad ara" />
      </View>
      <ChipRow>
        {STATUS_FILTERS.map((f) => (
          <Chip key={f.id || "all"} testID={`transfers-filter-${f.id || "all"}`} label={f.label} selected={status === f.id} onPress={() => setStatus(f.id)} />
        ))}
      </ChipRow>
      {error ? (
        <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Transferler okunamadı" description={error} actionLabel="Tekrar dene" onAction={() => load(false)} />
      ) : items === null ? (
        <FormSkeleton fields={3} label="Transferler yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load(false))} tintColor={colors.primary} />}
        >
          {!items.length ? (
            <EmptyState
              icon={<PackageIcon size={30} color={colors.textTertiary} />}
              title={status || q ? "Bu süzgeçte transfer yok" : "Henüz transfer yok"}
              description={mayWrite ? "Bir depodan diğerine ürün taşımak için “Yeni” ile transfer fişi oluşturun." : "Depolar arası transfer fişleri burada görünür."}
            />
          ) : null}
          {items.length ? (
            <LineGroup style={styles.block}>
              {items.map((t, i) => {
                const s = statusView(t.status);
                const ps = parasutView(t);
                return (
                  <View key={t.id} testID={`transfer-${t.id}`}>
                    <ListRow
                      divider={i > 0}
                      onPress={() => router.push({ pathname: "/stock-transfers/[id]", params: { id: t.id } } as any)}
                      title={t.name || "Depo transferi"}
                      subtitle={`${t.from_warehouse_name || "Depo"} → ${t.to_warehouse_name || "Depo"}`}
                      meta={[t.number, formatDate(t.date), `${(t.lines || []).length} ürün`, ps?.kind === "error" ? "Paraşüt'e iletilemedi" : ""].filter(Boolean).join(" · ")}
                      trailing={<StatusBadge label={s.label} kind={s.kind} size="sm" />}
                      chevron
                    />
                  </View>
                );
              })}
            </LineGroup>
          ) : null}
          {cursor ? (
            <View style={styles.block}>
              <Button variant="secondary" size="sm" label="Daha fazla" onPress={() => load(true)} />
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
});
