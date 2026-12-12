// T-0139: "Bu kartlar aynı ürünün varyantları olabilir" önerileri (web T-0138 eşdeğeri; sunucu GET /product-groups/suggestions).
// Öneri hiçbir şey yazmaz; kullanıcı kartları seçip onaylar → yeni ana ürün (POST /product-groups) ya da var olana bağla (/link).
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getSuggestions, postJson } from "../../src/api-varyant";
import { markCatalogDirty } from "../../src/catalogCache";
import { acceptSuggestion, attributesText, attrsOf, suggestionSource, variantError } from "../../src/variants";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { EmptyState } from "../../src/components/EmptyState";
import { CheckIcon, SparkleIcon } from "../../src/components/Icons";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, IconTile, ListRow } from "../../src/ui/ListRow";

export default function VariantSuggestionsScreen() {
  const { token, user } = useAuth();
  const manage = canManage(user, "catalog");
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [excluded, setExcluded] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setItems(await getSuggestions(token));
      setError("");
    } catch (e: any) {
      setError(e?.message || "Öneriler okunamadı.");
    } finally {
      setRefreshing(false);
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = (sid: string, pid: string) =>
    setExcluded((x) => {
      const cur = x[sid] || [];
      return { ...x, [sid]: cur.includes(pid) ? cur.filter((i) => i !== pid) : [...cur, pid] };
    });

  const accept = async (s: any) => {
    if (!token) return;
    const req = acceptSuggestion(s, { exclude: excluded[s.id] });
    if (!req) {
      toast("En az bir kart seçin.", "error");
      return;
    }
    setBusy(s.id);
    try {
      await postJson(token, req.path, req.body);
      markCatalogDirty();
      toast(s.target_group_id ? "Kartlar ana ürüne bağlandı." : "Ana ürün oluşturuldu.", "success");
      setItems((list) => (list || []).filter((x) => x.id !== s.id));
    } catch (e: any) {
      toast(variantError(e).text, "error");
    } finally {
      setBusy("");
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="variant-suggestions-screen">
      <StackHeader title="Varyant önerileri" subtitle="Aynı ürünün varyantları olabilecek kartlar" />
      {items === null && !error ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: spacing.huge }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
        >
          {error || !items?.length ? (
            <EmptyState
              icon={<SparkleIcon size={30} color={error ? colors.error : colors.primary} />}
              title={error ? "Öneriler okunamadı" : "Öneri yok"}
              description={error || "Kanal model kodu, WooCommerce üst ürünü ya da benzer adla eşleşen bağsız kart bulunamadı."}
              actionLabel={error ? "Tekrar dene" : undefined}
              onAction={error ? load : undefined}
            />
          ) : (
            items.map((s) => {
              const off = excluded[s.id] || [];
              const count = (s.products || []).length - off.length;
              return (
                <View key={s.id} style={styles.block}>
                  <Text style={[type.headline, { color: colors.textPrimary }]}>{s.target_group_id ? `${s.target_group_name || s.name} ana ürününe ekle` : s.name}</Text>
                  <Text style={[type.caption, { color: colors.textTertiary, marginTop: 2, marginBottom: spacing.xs }]}>{suggestionSource(s)}</Text>
                  <LineGroup>
                    {(s.products || []).map((p: any, i: number) => {
                      const on = !off.includes(p.id);
                      const attrs = attrsOf(p.attributes);
                      return (
                        <ListRow
                          key={p.id}
                          divider={i > 0}
                          testID={`suggestion-${s.id}-${p.id}`}
                          leading={<IconTile tone={on ? "selected" : "muted"}>{on ? <CheckIcon size={16} /> : <View />}</IconTile>}
                          title={p.name}
                          subtitle={attrs.length ? attributesText(attrs) : p.variant_text || "Özellik tahmini yok"}
                          meta={[p.sku && `SKU ${p.sku}`, p.barcode].filter(Boolean).join(" · ") || undefined}
                          accessibilityLabel={`${p.name}, ${on ? "seçili" : "seçili değil"}`}
                          onPress={manage ? () => toggle(s.id, p.id) : undefined}
                        />
                      );
                    })}
                  </LineGroup>
                  {manage ? (
                    <Button
                      testID={`suggestion-accept-${s.id}`}
                      style={{ marginTop: spacing.sm }}
                      label={s.target_group_id ? `${count} kartı bağla` : `${count} kartla ana ürün oluştur`}
                      busy={busy === s.id}
                      disabled={!!busy || count < 1}
                      onPress={() => accept(s)}
                    />
                  ) : null}
                </View>
              );
            })
          )}
          {items?.length ? (
            <Text style={[type.caption, { color: colors.textTertiary, marginHorizontal: spacing.lg, marginTop: spacing.lg }]}>
              Özellikler kanal verisinden tahmin edilir; bağladıktan sonra ürün kartında “Özellikleri düzenle” ile düzeltebilirsiniz.
            </Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg, marginTop: spacing.lg },
});
