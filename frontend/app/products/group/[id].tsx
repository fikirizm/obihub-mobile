// T-0139: Ana ürün ekranı (web T-0138 eşdeğeri; sunucu GET/DELETE /product-groups/{id}).
// Toplam stok ve fiyat aralığı sunucudan; varyant seçimi eksen çipleriyle; her varyant kendi ürün kartını açar.
// Yönetim (catalog.manage): varyant ekle (matris), ana ürünü kaldır (kartlar silinmez, yalnız bağ çözülür).
import React, { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../../src/auth/AuthProvider";
import { canManage } from "../../../src/auth/permissions";
import { request } from "../../../src/api";
import { getGroup, rememberVariant } from "../../../src/api-varyant";
import { markCatalogDirty } from "../../../src/catalogCache";
import { priceRange, variantError, type GroupInfo, type VariantProduct } from "../../../src/variants";
import { useTheme } from "../../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../../src/theme/tokens";
import { formatTry } from "../../../src/utils";
import { EmptyState } from "../../../src/components/EmptyState";
import { PackageIcon } from "../../../src/components/Icons";
import { VariantPicker } from "../../../src/components/VariantPicker";
import { Button, ButtonGroup } from "../../../src/ui/Button";
import { useFeedback } from "../../../src/ui/Feedback";
import { SummaryLine } from "../../../src/ui/FormField";
import { StackHeader } from "../../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../../src/ui/ListRow";

export default function ProductGroupScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = String(rawId || "");
  const { token, user } = useAuth();
  const manage = canManage(user, "catalog");
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [variants, setVariants] = useState<VariantProduct[]>([]);
  const [current, setCurrent] = useState<VariantProduct | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      const d = await getGroup(token, id);
      setGroup(d.group);
      setVariants(d.variants);
      setCurrent((c) => d.variants.find((v) => v.id === c?.id) || d.variants[0] || null);
      setError("");
    } catch (e: any) {
      setError(e?.message || "Ana ürün okunamadı.");
    } finally {
      setRefreshing(false);
    }
  }, [token, id]);
  // Matris ya da ürün ekranından dönünce güncel varyantlar okunur.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openProduct = (v: VariantProduct) => {
    rememberVariant(v);
    router.push({ pathname: "/products/[id]", params: { id: v.id } });
  };

  const remove = async () => {
    if (!token || !group) return;
    const ok = await confirm({
      title: "Ana ürünü kaldır",
      message: `"${group.name}" kaldırılır. ${group.variantCount} varyant kartı silinmez; yalnız ana ürün bağı ve özellikleri kalkar.`,
      confirmLabel: "Ana ürünü kaldır",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await request<any>(`/product-groups/${encodeURIComponent(group.id)}`, { method: "DELETE" }, token);
      markCatalogDirty();
      toast("Ana ürün kaldırıldı; kartlar duruyor.", "success");
      router.back();
    } catch (e: any) {
      toast(variantError(e).text, "error");
    } finally {
      setBusy(false);
    }
  };

  if (!group) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Ana ürün" />
        {error ? (
          <EmptyState icon={<PackageIcon size={30} color={colors.error} />} title="Ana ürün okunamadı" description={error} actionLabel="Tekrar dene" onAction={load} />
        ) : (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
        )}
      </View>
    );
  }

  const price = priceRange(group.priceMin, group.priceMax, formatTry);
  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="product-group-screen">
      <StackHeader title="Ana ürün" subtitle={group.name} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.huge }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
      >
        <LineGroup padded style={styles.block}>
          <Text style={[type.headline, { color: colors.textPrimary }]} selectable>
            {group.name}
          </Text>
          {group.modelCode ? <Text style={[type.caption, tabular, { color: colors.textTertiary, marginTop: 2 }]} selectable>{`Model kodu ${group.modelCode}`}</Text> : null}
          <View style={{ marginTop: spacing.sm, gap: 4 }}>
            <SummaryLine label="Toplam stok" value={`${group.stockTotal} adet`} strong />
            <SummaryLine label="Varyant" value={String(group.variantCount)} />
            {price ? <SummaryLine label="Fiyat" value={price} /> : null}
          </View>
        </LineGroup>

        {group.axes.length && variants.length ? (
          <>
            <SectionTitle title="Varyant seç" />
            <LineGroup padded style={styles.block}>
              <VariantPicker testID="group-picker" axes={group.axes} variants={variants} current={current} onPick={setCurrent} />
              {current ? (
                <View style={{ marginTop: spacing.md }}>
                  <SummaryLine label={current.label || current.displayName} value={formatTry(current.price)} strong />
                  <SummaryLine label="Stok" value={current.stock <= 0 ? "Stok yok" : `${current.stock} adet`} color={current.stock <= 0 ? colors.error : undefined} />
                  {current.sku || current.barcode ? <SummaryLine label="Kod" value={[current.sku, current.barcode].filter(Boolean).join(" · ")} /> : null}
                  <Button testID="group-open-current" style={{ marginTop: spacing.sm }} size="sm" variant="secondary" label="Ürün kartını aç" onPress={() => openProduct(current)} />
                </View>
              ) : null}
            </LineGroup>
          </>
        ) : null}

        <SectionTitle title={`Varyantlar (${variants.length})`} />
        <LineGroup style={styles.block}>
          {variants.length === 0 ? (
            <ListRow title="Bu ana üründe kart yok" subtitle={manage ? "Varyant ekleyin ya da ürün kartından bağlayın." : undefined} />
          ) : (
            variants.map((v, i) => (
              <ListRow
                key={v.id}
                divider={i > 0}
                chevron
                testID={`group-variant-${v.id}`}
                title={v.label || v.displayName}
                subtitle={[v.sku && `SKU ${v.sku}`, v.barcode].filter(Boolean).join(" · ") || "Kod yok"}
                trailing={
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[type.callout, tabular, { color: colors.textPrimary, fontWeight: "700" }]}>{formatTry(v.price)}</Text>
                    <Text style={[type.caption, tabular, { color: v.stock <= 0 ? colors.error : colors.textSecondary }]}>{v.stock <= 0 ? "Stok yok" : `${v.stock} adet`}</Text>
                  </View>
                }
                onPress={() => openProduct(v)}
              />
            ))
          )}
        </LineGroup>

        {manage ? (
          <View style={[styles.block, { marginTop: spacing.lg }]}>
            <ButtonGroup>
              <Button testID="group-add-variants" label="Varyant ekle" onPress={() => router.push({ pathname: "/products/variant-new", params: { groupId: group.id } } as any)} />
              <Button testID="group-delete" variant="destructive" label="Ana ürünü kaldır" busy={busy} onPress={remove} />
            </ButtonGroup>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
});
