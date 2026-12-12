// T-0139: ürün kartında "Ana ürün" bölümü (web T-0138 eşdeğeri). Bağlıysa: ana ürün, varyant seçici (diğer varyantın
// kartına geçer), özellikleri düzenle, bağı çöz. Bağsızsa: "Varyant olarak bağla". Yazma catalog.manage ister.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { getGroup, rememberVariant, unlinkProduct } from "../api-varyant";
import { markCatalogDirty } from "../catalogCache";
import { variantError, variantLabel, type GroupInfo, type VariantProduct } from "../variants";
import { spacing } from "../theme/tokens";
import { useFeedback } from "../ui/Feedback";
import { LineGroup, ListRow, SectionTitle } from "../ui/ListRow";
import { VariantPicker } from "./VariantPicker";

export function VariantSection({
  token,
  productId,
  productName,
  groupId,
  attributes,
  manage,
  onChanged,
}: {
  token: string;
  productId: string;
  productName: string;
  groupId: string;
  attributes: { name: string; value: string }[];
  manage: boolean;
  onChanged: () => void;
}) {
  const { toast, confirm } = useFeedback();
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [variants, setVariants] = useState<VariantProduct[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setVariants([]);
      return;
    }
    let alive = true;
    getGroup(token, groupId)
      .then((d) => {
        if (!alive) return;
        setGroup(d.group);
        setVariants(d.variants);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, groupId]);

  const linkScreen = () =>
    router.push({ pathname: "/products/variant-link", params: { id: productId, name: productName, groupId: groupId || undefined } } as any);

  if (!groupId) {
    if (!manage) return null;
    return (
      <>
        <SectionTitle title="Varyant" />
        <LineGroup style={{ marginHorizontal: spacing.lg }}>
          <ListRow testID="product-variant-link" chevron title="Varyant olarak bağla" subtitle="Bu kartı bir ana ürünün varyantı yapın (ör. Renk, Beden)." onPress={linkScreen} />
        </LineGroup>
      </>
    );
  }

  const current = variants.find((v) => v.id === productId) || null;
  const unlink = async () => {
    const ok = await confirm({
      title: "Ana ürün bağını çöz",
      message: "Kart silinmez; ana üründen ayrılır ve varyant özellikleri kalkar.",
      confirmLabel: "Bağı çöz",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await unlinkProduct(token, groupId, productId);
      markCatalogDirty();
      toast("Kart ana üründen ayrıldı.", "success");
      onChanged();
    } catch (e: any) {
      toast(variantError(e).text, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionTitle title="Ana ürün" />
      <LineGroup style={{ marginHorizontal: spacing.lg }}>
        <ListRow
          testID="product-variant-group"
          chevron
          title={group?.name || "Ana ürün"}
          subtitle={[variantLabel(attributes) && `Bu kart: ${variantLabel(attributes)}`, group && `${group.variantCount} varyant · toplam ${group.stockTotal} adet`].filter(Boolean).join(" · ") || undefined}
          onPress={() => router.push({ pathname: "/products/group/[id]", params: { id: groupId } } as any)}
        />
        {group && group.axes.length && variants.length > 1 ? (
          <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
            <VariantPicker
              testID="product-variant-picker"
              axes={group.axes}
              variants={variants}
              current={current}
              onPick={(v) => {
                if (v.id === productId) return;
                rememberVariant(v);
                router.replace({ pathname: "/products/[id]", params: { id: v.id } });
              }}
            />
          </View>
        ) : null}
        {manage ? <ListRow divider testID="product-variant-edit" chevron title="Özellikleri düzenle" onPress={linkScreen} /> : null}
        {manage ? <ListRow divider destructive testID="product-variant-unlink" title={busy ? "Çözülüyor…" : "Ana ürün bağını çöz"} onPress={busy ? undefined : unlink} /> : null}
      </LineGroup>
    </>
  );
}
