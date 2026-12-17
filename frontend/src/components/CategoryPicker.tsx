// T-0229 / T-0167: gider kategorisi yazılabilir seçim: yaz, süz; yoksa ekle (POST /classification/categories:ensure; aynı ad iki kez açılmaz).
import React, { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { request } from "../api";
import { pickCategories } from "../category-pick";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { Chip, ChipRow } from "../ui/Chip";
import { FormField } from "../ui/FormField";

export type PickCategory = { id: string | null; name: string };

export function CategoryPicker({
  token,
  categories,
  selected,
  onSelect,
  onAdded,
  canCreate,
  testPrefix,
}: {
  token: string;
  categories: PickCategory[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onAdded: (c: PickCategory) => void;
  canCreate: boolean;
  testPrefix: string;
}) {
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const op = useRef(false);
  const { matches, create } = pickCategories(categories, query);

  const pick = (id: string | null) => {
    setQuery("");
    setError("");
    onSelect(id);
  };
  const add = async (name: string) => {
    if (op.current) return;
    op.current = true;
    setBusy(true);
    setError("");
    try {
      const item = await request<any>("/classification/categories:ensure", { method: "POST", body: JSON.stringify({ kind: "expense", name }) }, token);
      if (!item?.id) throw new Error("");
      const next = { id: String(item.id), name: String(item.name || name) };
      if (!categories.some((c) => c.id === next.id)) onAdded(next);
      pick(next.id);
    } catch (e: any) {
      setError(e?.message && !/^Sunucu hatası/.test(e.message) && e.message !== e.code ? e.message : "Kategori eklenemedi. Lütfen tekrar deneyin.");
    } finally {
      op.current = false;
      setBusy(false);
    }
  };

  return (
    <View>
      {canCreate || categories.length > 6 ? (
        <View style={styles.search}>
          <FormField
            testID={`${testPrefix}-search`}
            label={canCreate ? "Kategori ara ya da yeni yaz" : "Kategori ara"}
            value={query}
            onChangeText={setQuery}
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={() => (create && canCreate ? add(create) : query.trim() && matches.length === 1 ? pick(matches[0].id) : undefined)}
          />
        </View>
      ) : null}
      <ChipRow>
        {matches.map((c) => (
          <Chip key={c.id || "none"} testID={`${testPrefix}-${c.id || (testPrefix === "cat" ? "none" : "system")}`} label={c.name} selected={(selected || null) === c.id} onPress={() => pick(c.id)} />
        ))}
        {create && canCreate ? <Chip testID={`${testPrefix}-create`} label={busy ? "Ekleniyor…" : `+ “${create}” kategorisini ekle`} selected={false} onPress={() => add(create)} /> : null}
      </ChipRow>
      {!matches.length && !(create && canCreate) ? <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Eşleşen kategori yok.</Text> : null}
      {error ? <Text style={[type.caption, styles.note, { color: colors.error }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: spacing.lg, marginBottom: spacing.xs },
  note: { paddingHorizontal: spacing.lg },
});
