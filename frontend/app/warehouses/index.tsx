// Depolar (salt okunur) — GET /warehouses?with_totals=1; Paraşüt depoları modunda /settings/warehouse-source/mapping.
// Web: pages/stock/WarehousesPage.jsx. Depo açma/düzenleme/arşiv/varsayılan ve Paraşüt eşleştirmesi web'de. Kurallar: src/warehouses.ts.
import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { listPath, MAPPING_PATH, parasutNotes, parasutRows, rowView, SOURCE_PATH, sourceMode, summary, errorText } from "../../src/warehouses";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing } from "../../src/theme/tokens";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, PackageIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Note } from "../../src/components/sms/SmsParts";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { Figures } from "../../src/ui/Studio";

const Badges = ({ list }: { list: { label: string; kind: any }[] }) =>
  list.length ? (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      {list.map((b) => (
        <StatusBadge key={b.label} label={b.label} kind={b.kind} size="sm" />
      ))}
    </View>
  ) : null;

export default function WarehousesScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const [archived, setArchived] = useState(false);
  const [mode, setMode] = useState<"parasut" | "mapped" | "obihub" | null>(null);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      // Depo kaynağı okunamazsa ObiHub depoları gösterilir (salt okunur; yanlış yönetim riski yok).
      const src = await request<any>(SOURCE_PATH, { method: "GET" }, token).catch(() => null);
      const md = sourceMode(src);
      const r = await request<any>(md === "parasut" ? MAPPING_PATH : listPath(archived), { method: "GET" }, token);
      setMode(md);
      setData(r);
      setError("");
    } catch (e: any) {
      setError(errorText(e));
    } finally {
      setRefreshing(false);
    }
  }, [token, archived]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  const sum = summary(items);
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="warehouses-screen">
      <StackHeader title="Depolar" subtitle={mode === "parasut" ? "Paraşüt depoları · salt okunur" : "Depo depo stok"} />
      {error && !data ? (
        <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Depolar yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={load} />
      ) : !data || !mode ? (
        <FormSkeleton fields={3} label="Depolar yükleniyor" />
      ) : mode === "parasut" ? (
        <ScrollView
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.primary} />}
        >
          <View style={styles.block}>
            <Note tone="info" testID="wh-parasut-note">Depo kaynağı Paraşüt depoları: depolar Paraşüt'ten okunur, burada değiştirilmez.</Note>
          </View>
          {parasutNotes(data).map((t) => (
            <View key={t} style={styles.block}>
              <Note tone="warning">{t}</Note>
            </View>
          ))}
          {parasutRows(data).length ? (
            <LineGroup style={styles.block}>
              {parasutRows(data).map((w, i) => (
                <View key={w.id} testID={`wh-parasut-${w.id}`}>
                  <ListRow divider={i > 0} title={w.title} subtitle="Paraşüt'ten okunur" footer={<Badges list={w.badges} />} />
                </View>
              ))}
            </LineGroup>
          ) : (
            <EmptyState icon={<PackageIcon size={30} color={colors.textTertiary} />} title="Paraşüt'te depo bulunamadı" description="Paraşüt hesabınıza bir depo eklendiğinde burada görünür." />
          )}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.huge, gap: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (setRefreshing(true), load())} tintColor={colors.primary} />}
        >
          <Figures
            style={styles.block}
            items={[
              { label: "Depo", value: sum.count },
              { label: "Toplam adet", value: sum.quantity },
              { label: "Eksi stoklu", value: String(sum.negative), tone: sum.negative > 0 ? "bad" : undefined },
            ]}
          />
          {data?.split?.status === "pending" ? (
            <View style={styles.block}>
              <Note tone="info">Mevcut stoklar "Ana depo"ya taşınıyor; çok depolu işlemler geçiş bitince açılır.</Note>
            </View>
          ) : null}
          <ChipRow>
            <Chip testID="wh-active" label="Etkin depolar" selected={!archived} onPress={() => setArchived(false)} />
            <Chip testID="wh-archived" label="Arşivdekiler dahil" selected={archived} onPress={() => setArchived(true)} />
          </ChipRow>
          {!items.length ? (
            <EmptyState icon={<PackageIcon size={30} color={colors.textTertiary} />} title="Henüz depo yok" description="Depolar web panelinde Stok > Depolar'dan açılır." />
          ) : (
            <LineGroup style={styles.block}>
              {items.map((w, i) => {
                const v = rowView(w, mode === "mapped");
                return (
                  <ListRow
                    key={w.id}
                    divider={i > 0}
                    testID={`wh-${w.id}`}
                    title={v.title}
                    subtitle={v.subtitle}
                    meta={v.meta || undefined}
                    footer={<Badges list={v.badges} />}
                    chevron
                    onPress={() => router.push({ pathname: "/warehouses/[id]", params: { id: w.id, name: v.title } } as any)}
                  />
                );
              })}
            </LineGroup>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 }, block: { marginHorizontal: spacing.lg } });
