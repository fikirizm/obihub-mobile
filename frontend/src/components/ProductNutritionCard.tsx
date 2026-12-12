// Ürün kartında "Besin değerleri" (PM 30 Kas; web components/catalog/ProductNutritionCard.jsx). Yalnız fiziksel üründe ve
// GET /products/{id}/nutrition supported:true iken görünür (aktif tema bildirir; bugün INGOBIO). Tek sütun girilir, diğeri canlı
// hesaplanır (src/nutrition.ts = web lib/nutrition.js = backend). Düzenleme ürün (katalog) düzenleme yetkisiyle; yoksa salt okunur.
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { request } from "../api";
import { columns, computedText, initialForm, isSub, MAX_ROWS, nutritionPath, payload, saveErrorText, UNITS, validateForm, validValue, type NForm } from "../nutrition";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../theme/tokens";
import { Button } from "../ui/Button";
import { useFeedback } from "../ui/Feedback";
import { FormField, OptionChips } from "../ui/FormField";
import { LineGroup, SectionTitle } from "../ui/ListRow";
import { Note } from "./sms/SmsParts";

export function ProductNutritionCard({ token, productId, canEdit }: { token: string; productId: string; canEdit: boolean }) {
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [data, setData] = useState<any>(null);
  const [f, setF] = useState<NForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    request<any>(nutritionPath(productId), { method: "GET" }, token)
      .then((d) => {
        if (!live) return;
        setData(d);
        setF(initialForm(d));
      })
      .catch(() => live && setData({ supported: false }));
    return () => {
      live = false;
    };
  }, [token, productId]);

  if (!data?.supported || !f) return null;
  const set = (patch: Partial<NForm>) => setF((x) => (x ? { ...x, ...patch } : x));
  const setRow = (i: number, patch: Partial<NForm["rows"][number]>) => setF((x) => (x ? { ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) } : x));
  const cols = columns(f.basis);
  const units: string[] = Array.isArray(data.units) && data.units.length ? data.units : UNITS;

  const save = async (clear: boolean) => {
    setError("");
    if (!clear) {
      const err = validateForm(f);
      if (err) return setError(err);
    } else {
      const ok = await confirm({ title: "Besin tablosu kaldırılsın mı?", message: "Tablo üründen ve web mağazasındaki ürün sayfasından kalkar.", confirmLabel: "Tabloyu kaldır", destructive: true });
      if (!ok) return;
    }
    setSaving(true);
    try {
      const d = await request<any>(nutritionPath(productId), { method: "PUT", body: JSON.stringify(payload(clear ? null : f)) }, token);
      setData(d);
      setF(initialForm(d));
      toast(clear ? "Besin değerleri kaldırıldı" : "Besin değerleri kaydedildi", "success");
    } catch (e: any) {
      setError(saveErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [styles.input, type.body, tabular, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface }];
  return (
    <View testID="product-nutrition">
      <SectionTitle title="Besin değerleri" />
      <LineGroup padded style={styles.block}>
        <Text style={[type.footnote, { color: colors.textSecondary }]}>
          Web mağazasında 100 g ve 1 porsiyon sütunlarıyla gösterilir. Değerleri tek sütun için girin; diğeri kendiliğinden hesaplanır.
        </Text>
        {error ? (
          <View style={{ marginTop: spacing.sm }}>
            <Note tone="error" testID="nutrition-error">{error}</Note>
          </View>
        ) : null}
        <FormField
          testID="nutrition-serving"
          label="Porsiyon gramajı (g)"
          value={f.serving}
          onChangeText={(t) => set({ serving: t })}
          keyboardType="decimal-pad"
          placeholder="ör. 50"
          editable={canEdit}
          style={{ marginTop: spacing.md }}
        />
        <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.sm, marginBottom: 4 }]}>Girdiğim değerler</Text>
        {canEdit ? (
          <OptionChips
            testIDPrefix="nutrition-basis"
            options={[{ value: "serving", label: "1 porsiyon için" }, { value: "100g", label: "100 g için" }] as const}
            value={f.basis}
            onChange={(v) => set({ basis: v })}
          />
        ) : (
          <Text style={[type.body, { color: colors.textPrimary }]}>{f.basis === "serving" ? "1 porsiyon için" : "100 g için"}</Text>
        )}

        <View style={[styles.head, { borderBottomColor: colors.border }]}>
          <Text style={[type.caption, styles.colName, { color: colors.textTertiary }]}>Besin öğesi</Text>
          <Text style={[type.caption, styles.colVal, { color: colors.textTertiary }]}>{cols[0]}</Text>
          <Text style={[type.caption, styles.colVal, { color: colors.textTertiary }]}>{`${cols[1]}*`}</Text>
        </View>
        {f.rows.map((r, i) => (
          <View key={r.key || `c${i}`} style={[styles.row, { borderBottomColor: colors.borderSubtle }]} testID={`nutrition-row-${r.key || `c${i}`}`}>
            <View style={styles.colName}>
              {r.key ? (
                <Text style={[type.callout, { color: isSub(r.key) ? colors.textSecondary : colors.textPrimary }]} numberOfLines={2}>
                  {`${isSub(r.key) ? "– " : ""}${r.label}`}
                  <Text style={[type.caption, { color: colors.textTertiary }]}>{`  ${r.unit}`}</Text>
                </Text>
              ) : (
                <View style={{ gap: 4 }}>
                  <TextInput
                    value={r.label}
                    onChangeText={(t) => setRow(i, { label: t.slice(0, 60) })}
                    placeholder="ör. Magnezyum"
                    placeholderTextColor={colors.textTertiary}
                    editable={canEdit}
                    style={inputStyle}
                    accessibilityLabel={`Satır ${i + 1} adı`}
                  />
                  {canEdit ? (
                    <View style={styles.units}>
                      {units.map((u) => (
                        <Text
                          key={u}
                          onPress={() => setRow(i, { unit: u })}
                          accessibilityRole="button"
                          accessibilityState={{ selected: r.unit === u }}
                          style={[type.caption, styles.unit, { color: r.unit === u ? colors.primary : colors.textSecondary, borderColor: r.unit === u ? colors.primary : colors.border }]}
                        >
                          {u}
                        </Text>
                      ))}
                    </View>
                  ) : (
                    <Text style={[type.caption, { color: colors.textTertiary }]}>{r.unit}</Text>
                  )}
                </View>
              )}
            </View>
            <TextInput
              testID={`nutrition-value-${r.key || `c${i}`}`}
              value={r.value}
              onChangeText={(t) => setRow(i, { value: t })}
              keyboardType="decimal-pad"
              editable={canEdit}
              placeholder="—"
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel={`${r.label || `Satır ${i + 1}`} (${cols[0]})`}
              style={[...inputStyle, styles.colVal, { textAlign: "right", borderColor: String(r.value).trim() && !validValue(r.value) ? colors.error : colors.border }]}
            />
            <Text style={[type.callout, tabular, styles.colVal, { color: colors.textSecondary, textAlign: "right" }]} testID={`nutrition-calc-${r.key || `c${i}`}`}>
              {computedText(r, f)}
            </Text>
            {canEdit && !r.key ? (
              <Text onPress={() => set({ rows: f.rows.filter((_, j) => j !== i) })} accessibilityRole="button" style={[type.caption, { color: colors.error, fontWeight: "700", marginLeft: 6 }]}>
                Sil
              </Text>
            ) : null}
          </View>
        ))}
        <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.xs }]}>* kendiliğinden hesaplanır</Text>
        {canEdit ? (
          <Button
            testID="nutrition-add"
            size="sm"
            variant="ghost"
            label="Satır ekle"
            disabled={f.rows.length >= MAX_ROWS}
            onPress={() => set({ rows: [...f.rows, { label: "", unit: "mg", value: "" }] })}
            style={{ alignSelf: "flex-start", marginTop: spacing.xs }}
          />
        ) : null}
        <FormField
          testID="nutrition-note"
          label="Tablo notu (isteğe bağlı)"
          value={f.note}
          onChangeText={(t) => set({ note: t.slice(0, 300) })}
          placeholder="ör. Kafein içerir."
          editable={canEdit}
          multiline
          hint="Referans alım (8400 kJ / 2000 kcal) ve ±%5 sapma notu tablonun altına kendiliğinden eklenir."
          style={{ marginTop: spacing.sm }}
        />
        {canEdit ? (
          <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
            <Button testID="nutrition-save" label="Besin değerlerini kaydet" busy={saving} disabled={saving} onPress={() => save(false)} />
            {data.nutrition ? <Button testID="nutrition-clear" variant="ghost" size="sm" label="Tabloyu kaldır" disabled={saving} onPress={() => save(true)} /> : null}
          </View>
        ) : null}
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  head: { flexDirection: "row", gap: spacing.xs, marginTop: spacing.md, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  colName: { flex: 1.4, minWidth: 0 },
  colVal: { flex: 1, minWidth: 0 },
  input: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 6 },
  units: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  unit: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
});
