// T-0139: "Varyant olarak bağla" / özellikleri düzenle (web T-0138 eşdeğeri; sunucu POST /product-groups, /{id}/link).
// Var olan ana ürün seçilir ya da yeni ana ürün adı yazılır; kart için en çok 3 özellik (Renk: Kırmızı…).
// Kart başka ana üründeyse sunucu VARIANT_IN_OTHER_GROUP döner; kullanıcı onaylarsa move ile taşınır.
import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getProductLinks } from "../../src/api-urun-stok";
import { getGroup, listGroups, markVariantChanged, postJson } from "../../src/api-varyant";
import { markCatalogDirty } from "../../src/catalogCache";
import { cleanAttributes, linkRequest, variantError, type Axis } from "../../src/variants";
import { useDebounce } from "../../src/hooks/useDebounce";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { SegmentedControl } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow, SectionTitle } from "../../src/ui/ListRow";
import { SearchField } from "../../src/ui/SearchField";

type Row = { name: string; value: string };
const EMPTY: Row[] = [
  { name: "", value: "" },
  { name: "", value: "" },
  { name: "", value: "" },
];

export default function VariantLinkScreen() {
  const params = useLocalSearchParams<{ id: string; name?: string; groupId?: string }>();
  const productId = String(params.id || "");
  const { token, user } = useAuth();
  const manage = canManage(user, "catalog");
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 300);
  const [groups, setGroups] = useState<{ id: string; name: string; modelCode: string; variantCount: number }[]>([]);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(params.groupId ? { id: String(params.groupId), name: "" } : null);
  const [axes, setAxes] = useState<Axis[]>([]);
  const [newName, setNewName] = useState(String(params.name || ""));
  const [rows, setRows] = useState<Row[]>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Kartın mevcut özellikleri (düzenleme).
  useEffect(() => {
    if (!token || !productId) return;
    getProductLinks(token, productId)
      .then((l) => {
        if (l.variantAttributes.length) setRows([...l.variantAttributes, ...EMPTY].slice(0, 3));
      })
      .catch(() => {});
  }, [token, productId]);

  useEffect(() => {
    if (!token || mode !== "existing") return;
    let alive = true;
    listGroups(token, debounced)
      .then((g) => alive && setGroups(g))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, debounced, mode]);

  // Seçilen ana ürünün eksenleri: boş özellik adları eksen adlarıyla dolar.
  useEffect(() => {
    if (!token || !picked) {
      setAxes([]);
      return;
    }
    getGroup(token, picked.id)
      .then((d) => {
        setAxes(d.group.axes);
        if (!picked.name) setPicked({ id: d.group.id, name: d.group.name });
        setRows((prev) => (prev.every((r) => !r.name && !r.value) ? [...d.group.axes.map((a) => ({ name: a.name, value: "" })), ...EMPTY].slice(0, 3) : prev));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, picked?.id]);

  const attrs = useMemo(() => cleanAttributes(rows), [rows]);

  const submit = async (move = false): Promise<void> => {
    if (!token) return;
    setError("");
    if (!attrs.ok) {
      setError(attrs.error);
      return;
    }
    const req = linkRequest(mode === "existing" && picked ? { groupId: picked.id, productId, attributes: attrs.attributes, move } : { newName, productId, attributes: attrs.attributes, move });
    if (!req || (mode === "existing" && !picked)) {
      setError(mode === "existing" ? "Bir ana ürün seçin." : "Ana ürün adını yazın.");
      return;
    }
    setBusy(true);
    try {
      const body = mode === "new" && move ? { ...req.body, move: true } : req.body;
      await postJson(token, req.path, body);
      markCatalogDirty();
      markVariantChanged();
      toast("Kart ana ürüne bağlandı.", "success");
      router.back();
    } catch (e: any) {
      const err = variantError(e);
      if (err.needsMove && !move) {
        setBusy(false);
        const ok = await confirm({ title: "Kartı taşı", message: `${err.text}\n\nKart eski ana üründen ayrılıp buraya bağlanır.`, confirmLabel: "Taşı ve bağla" });
        if (ok) return submit(true);
        return;
      }
      setError(err.text);
    } finally {
      setBusy(false);
    }
  };

  if (!manage) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Varyant olarak bağla" />
        <Text style={[type.body, { color: colors.textSecondary, margin: spacing.lg }]}>Bu işlem için katalog yönetme yetkisi gerekir.</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={[styles.wrap, { backgroundColor: colors.background }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StackHeader title="Varyant olarak bağla" subtitle={params.name ? String(params.name) : undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
        <View style={styles.block}>
          <SegmentedControl
            value={mode}
            onChange={(v) => setMode(v)}
            options={[
              { value: "existing", label: "Var olan ana ürün" },
              { value: "new", label: "Yeni ana ürün" },
            ]}
          />
        </View>

        {mode === "existing" ? (
          <>
            {picked ? (
              <LineGroup style={styles.block}>
                <ListRow testID="variant-link-picked" title={picked.name || "Ana ürün"} subtitle={axes.length ? `Özellikler: ${axes.map((a) => a.name).join(", ")}` : undefined} trailing={<Text style={[type.caption, { color: colors.primary, fontWeight: "700" }]}>Değiştir</Text>} onPress={() => setPicked(null)} />
              </LineGroup>
            ) : (
              <>
                <SearchField testID="variant-link-search" value={search} onChangeText={setSearch} placeholder="Ana ürün adı veya model kodu" />
                <LineGroup style={styles.block}>
                  {groups.length === 0 ? (
                    <ListRow title="Ana ürün bulunamadı" subtitle="Yeni ana ürün sekmesinden oluşturabilirsiniz." />
                  ) : (
                    groups.map((g, i) => (
                      <ListRow key={g.id} divider={i > 0} testID={`variant-link-group-${g.id}`} title={g.name} subtitle={[g.modelCode && `Model ${g.modelCode}`, `${g.variantCount} varyant`].filter(Boolean).join(" · ")} onPress={() => setPicked({ id: g.id, name: g.name })} />
                    ))
                  )}
                </LineGroup>
              </>
            )}
          </>
        ) : (
          <View style={styles.block}>
            <FormField testID="variant-link-new-name" label="Ana ürün adı" value={newName} onChangeText={setNewName} placeholder="Ör. Basic Tişört" maxLength={200} />
          </View>
        )}

        <SectionTitle title="Bu kartın özellikleri" />
        <View style={[styles.block, { gap: spacing.sm }]}>
          {rows.map((r, i) => (
            <View key={i} style={styles.attrRow}>
              <FormField
                testID={`variant-link-attr-name-${i}`}
                style={{ flex: 1 }}
                label={i === 0 ? "Özellik" : ""}
                value={r.name}
                placeholder={["Renk", "Beden", "Desen"][i]}
                maxLength={40}
                onChangeText={(t) => setRows((p) => p.map((x, j) => (j === i ? { ...x, name: t } : x)))}
              />
              <FormField
                testID={`variant-link-attr-value-${i}`}
                style={{ flex: 1 }}
                label={i === 0 ? "Değer" : ""}
                value={r.value}
                placeholder={["Kırmızı", "M", "Çizgili"][i]}
                maxLength={60}
                onChangeText={(t) => setRows((p) => p.map((x, j) => (j === i ? { ...x, value: t } : x)))}
              />
            </View>
          ))}
          <Text style={[type.caption, { color: colors.textTertiary }]}>En çok 3 özellik. Aynı ana üründe aynı özellikler iki kartta olamaz.</Text>
          {error ? (
            <Text testID="variant-link-error" style={[type.callout, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          <Button testID="variant-link-submit" label={mode === "new" ? "Ana ürün oluştur ve bağla" : "Bağla"} busy={busy} onPress={() => submit(false)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  attrRow: { flexDirection: "row", gap: spacing.sm },
});
