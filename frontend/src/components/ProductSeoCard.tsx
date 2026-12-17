// T-0229 / T-0168: ürünün arama motoru alanları, salt görüntüleme (düzenleme web panelinde). Okunamazsa kart görünmez.
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { request } from "../api";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { LineGroup, SectionTitle } from "../ui/ListRow";

export function ProductSeoCard({ token, productId }: { token: string; productId: string }) {
  const { colors } = useTheme();
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    let live = true;
    request<any>(`/settings/website/seo/products/${encodeURIComponent(productId)}`, { method: "GET" }, token)
      .then((v) => live && setD(v))
      .catch(() => live && setD(null));
    return () => {
      live = false;
    };
  }, [token, productId]);
  const rows = [
    ["Sayfa başlığı", d?.preview?.title || d?.meta_title],
    ["Açıklama", d?.preview?.description || d?.meta_description],
    ["Adres", d?.preview?.url || d?.path],
    ["Görsel alt metni", d?.image_alt],
  ].filter(([, v]) => typeof v === "string" && v.trim());
  if (!rows.length) return null;
  return (
    <View testID="product-seo">
      <SectionTitle title="Arama motoru" />
      <LineGroup padded style={styles.block}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={[type.caption, { color: colors.textTertiary }]}>{label}</Text>
            <Text selectable style={[type.footnote, { color: colors.textPrimary }]}>{value}</Text>
          </View>
        ))}
        <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.sm }]}>Bu alanlar web panelinden düzenlenir.</Text>
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  row: { paddingVertical: spacing.xs },
});
