// T-0139: varyantlı ürün oluştur — basit matris (web T-0138 eşdeğeri; sunucu POST /product-groups + /{id}/generate).
// Ad + en çok 3 özellik (Renk: Kırmızı, Mavi; Beden: S, M) → birleşimler; ortak KDV ve fiyat bir kez, satırda isteğe bağlı
// SKU / barkod / başlangıç stoğu. Her birleşim kendi kartı olur ("Ad — Kırmızı / S"). groupId verilirse var olan ana ürüne
// yalnız yeni birleşimler eklenir. Idempotency-Key başarıya kadar sabit: tekrar denemede kart çoğalmaz; açılan ana ürün
// yeniden açılmaz.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { generateKey, getGroup, postJson } from "../../src/api-varyant";
import { markCatalogDirty } from "../../src/catalogCache";
import {
  axisValues,
  generateBody,
  generateSummary,
  matrixProblem,
  matrixRows,
  newCombinations,
  variantError,
  variantKey,
  variantLabel,
  type Axis,
  type MatrixLine,
  type VariantProduct,
} from "../../src/variants";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField, OptionChips } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, SectionTitle } from "../../src/ui/ListRow";

const VAT_OPTIONS = [
  { value: "0", label: "%0" },
  { value: "1", label: "%1" },
  { value: "10", label: "%10" },
  { value: "20", label: "%20" },
] as const;
type AxisInput = { name: string; values: string };
type LineInput = { sku: string; barcode: string; stock: string };

export default function VariantNewScreen() {
  const params = useLocalSearchParams<{ groupId?: string }>();
  const { token, user } = useAuth();
  const manage = canManage(user, "catalog");
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [groupId, setGroupId] = useState(String(params.groupId || ""));
  const existingGroup = Boolean(params.groupId);
  const [name, setName] = useState("");
  const [modelCode, setModelCode] = useState("");
  const [vat, setVat] = useState<string>("20");
  const [price, setPrice] = useState("");
  const [axes, setAxes] = useState<AxisInput[]>([
    { name: "Renk", values: "" },
    { name: "Beden", values: "" },
    { name: "", values: "" },
  ]);
  const [existing, setExisting] = useState<VariantProduct[]>([]);
  const [lines, setLines] = useState<Record<string, LineInput>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const idem = useRef(generateKey());

  // Var olan ana ürün: ad ve eksen adları dolar; mevcut birleşimler matristen düşer.
  useEffect(() => {
    if (!token || !existingGroup) return;
    getGroup(token, String(params.groupId))
      .then((d) => {
        setName(d.group.name);
        setModelCode(d.group.modelCode);
        setExisting(d.variants);
        if (d.group.axes.length)
          setAxes([...d.group.axes.map((a) => ({ name: a.name, values: a.values.join(", ") })), { name: "", values: "" }, { name: "", values: "" }].slice(0, 3));
      })
      .catch((e: any) => setError(e?.message || "Ana ürün okunamadı."));
  }, [token, existingGroup, params.groupId]);

  const parsedAxes: Axis[] = useMemo(() => axes.map((a) => ({ name: a.name.trim(), values: axisValues(a.values) })), [axes]);
  const combos = useMemo(() => newCombinations(matrixRows(parsedAxes), existing), [parsedAxes, existing]);
  const rows: MatrixLine[] = combos.map((attributes) => ({ attributes, ...(lines[variantKey(attributes)] || { sku: "", barcode: "", stock: "" }) }));
  const setLine = (key: string, patch: Partial<LineInput>) =>
    setLines((l) => ({ ...l, [key]: { ...(l[key] || { sku: "", barcode: "", stock: "" }), ...patch } }));
  const setAxis = (i: number, patch: Partial<AxisInput>) => setAxes((p) => p.map((a, j) => (j === i ? { ...a, ...patch } : a)));

  const submit = async () => {
    if (!token) return;
    const problem = matrixProblem({ name, vatRate: vat, axes: parsedAxes, rows });
    setError(problem || "");
    if (problem) return;
    setBusy(true);
    try {
      let gid = groupId;
      if (!gid) {
        const body: Record<string, unknown> = { name: name.trim() };
        if (modelCode.trim()) body.model_code = modelCode.trim();
        const g = await postJson<any>(token, "/product-groups", body);
        gid = String(g?.id || "");
        if (!gid) throw { message: "Ana ürün açılamadı. Tekrar deneyin." };
        setGroupId(gid);
        markCatalogDirty();
      }
      const res = await postJson<any>(token, `/product-groups/${encodeURIComponent(gid)}/generate`, generateBody({ vatRate: vat, price }, rows), { "Idempotency-Key": idem.current });
      const s = generateSummary(res);
      markCatalogDirty();
      idem.current = generateKey();
      toast(s.text, s.failed ? "error" : "success");
      router.replace({ pathname: "/products/group/[id]", params: { id: gid } } as any);
    } catch (e: any) {
      setError(variantError(e).text);
    } finally {
      setBusy(false);
    }
  };

  if (!manage) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Varyantlı ürün" />
        <Text style={[type.body, { color: colors.textSecondary, margin: spacing.lg }]}>Bu işlem için katalog yönetme yetkisi gerekir.</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={[styles.wrap, { backgroundColor: colors.background }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StackHeader title={existingGroup ? "Varyant ekle" : "Varyantlı ürün"} subtitle={existingGroup ? name || undefined : undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
        <View style={[styles.block, { gap: spacing.sm }]}>
          {!existingGroup ? (
            <>
              <FormField testID="variant-new-name" label="Ana ürün adı" value={name} onChangeText={setName} placeholder="Ör. Basic Tişört" maxLength={200} editable={!groupId} />
              <FormField testID="variant-new-model" label="Model kodu (isteğe bağlı)" value={modelCode} onChangeText={setModelCode} placeholder="Ör. BT-100" maxLength={64} autoCapitalize="characters" editable={!groupId} />
            </>
          ) : null}
        </View>

        <SectionTitle title="Özellikler" />
        <View style={[styles.block, { gap: spacing.sm }]}>
          {axes.map((a, i) => (
            <View key={i} style={styles.axisRow}>
              <FormField testID={`variant-new-axis-name-${i}`} style={{ flex: 2 }} label={i === 0 ? "Özellik" : ""} value={a.name} placeholder={["Renk", "Beden", "Desen"][i]} maxLength={40} onChangeText={(t) => setAxis(i, { name: t })} />
              <FormField testID={`variant-new-axis-values-${i}`} style={{ flex: 3 }} label={i === 0 ? "Değerler (virgülle)" : ""} value={a.values} placeholder={["Kırmızı, Mavi", "S, M, L", ""][i]} onChangeText={(t) => setAxis(i, { values: t })} />
            </View>
          ))}
        </View>

        <SectionTitle title="Ortak bilgiler" />
        <View style={[styles.block, { gap: spacing.sm }]}>
          <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>KDV</Text>
          <OptionChips testIDPrefix="variant-new-vat" options={VAT_OPTIONS} value={vat} onChange={setVat} />
          <FormField testID="variant-new-price" label="Satış fiyatı (KDV dahil, isteğe bağlı)" value={price} onChangeText={setPrice} placeholder="0,00" keyboardType="decimal-pad" suffix="₺" />
        </View>

        <SectionTitle title={`Varyantlar (${rows.length})`} />
        <View style={[styles.block, { gap: spacing.sm }]}>
          {rows.length === 0 ? (
            <Text style={[type.callout, { color: colors.textTertiary }]}>{existing.length ? "Yeni birleşim yok. Değer ekleyin." : "Özellik değerlerini yazınca birleşimler burada görünür."}</Text>
          ) : (
            rows.map((r) => {
              const key = variantKey(r.attributes);
              return (
                <LineGroup key={key} padded>
                  <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{variantLabel(r.attributes)}</Text>
                  <View style={[styles.axisRow, { marginTop: spacing.xs }]}>
                    <FormField style={{ flex: 1 }} label="SKU" value={r.sku} onChangeText={(t) => setLine(key, { sku: t })} autoCapitalize="characters" />
                    <FormField style={{ flex: 1 }} label="Barkod" value={r.barcode} onChangeText={(t) => setLine(key, { barcode: t })} keyboardType="number-pad" />
                    <FormField style={{ flex: 1 }} label="Stok" value={r.stock} onChangeText={(t) => setLine(key, { stock: t.replace(/\D/g, "") })} keyboardType="number-pad" placeholder="0" />
                  </View>
                </LineGroup>
              );
            })
          )}
          {error ? (
            <Text testID="variant-new-error" style={[type.callout, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          <Button testID="variant-new-submit" label={rows.length ? `${rows.length} varyant oluştur` : "Varyant oluştur"} busy={busy} disabled={!rows.length} onPress={submit} />
          <Text style={[type.caption, { color: colors.textTertiary }]}>Her varyant kendi ürün kartı olur; stok, fiyat ve barkod kartta tutulur.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  axisRow: { flexDirection: "row", gap: spacing.sm },
});
