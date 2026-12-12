// Cari kartı "Aldığı ürünler" (T-0066 / T-0062): GET /customers/{id}/purchased-items; ürün bazında özet + kalemler, dönem süzgeci, satırdan belgeye.
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { request } from "../api";
import { todayIso } from "../finance";
import { itemSubtitle, itemTarget, parsePurchased, periodFrom, purchasedPath, type Purchased } from "../purchased-items";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { formatDate, formatMoney } from "../utils";
import { Button } from "../ui/Button";
import { Chip, ChipRow } from "../ui/Chip";
import { LineGroup, ListRow, SectionTitle } from "../ui/ListRow";

const PERIODS: [string, string][] = [["all", "Tümü"], ["30", "30 gün"], ["90", "90 gün"], ["365", "1 yıl"]];
const PAGE = 50;

export function PurchasedItems({ token, customerId }: { token: string; customerId: string }) {
  const { colors } = useTheme();
  const [period, setPeriod] = useState("90");
  const [data, setData] = useState<Purchased | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);

  const load = useCallback(
    async (page: number) => {
      try {
        const d = parsePurchased(await request<any>(purchasedPath(customerId, { page, perPage: PAGE, dateFrom: periodFrom(period, todayIso()) }), { method: "GET" }, token));
        setFailed(false);
        setData((prev) => (page > 1 && prev ? { ...d, items: [...prev.items, ...d.items], summary: prev.summary } : d));
      } catch {
        setFailed(true);
      }
    },
    [token, customerId, period]
  );
  useEffect(() => {
    setData(null);
    load(1);
  }, [load]);

  // Yetki yok ya da uç yok: bölüm görünmez (cari kartının geri kalanı etkilenmez).
  if (failed && !data) return null;
  const items = data?.items || [];
  return (
    <View testID="purchased-items">
      <SectionTitle title="Aldığı ürünler" />
      <ChipRow>
        {PERIODS.map(([k, l]) => (
          <Chip key={k} testID={`purchased-period-${k}`} label={l} selected={period === k} onPress={() => setPeriod(k)} />
        ))}
      </ChipRow>
      {data && items.length === 0 ? (
        <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Bu dönemde aldığı ürün yok.</Text>
      ) : null}
      {data && data.summary.length > 0 ? (
        <LineGroup style={[styles.block, { marginTop: spacing.sm }]}>
          {data.summary.map((s, i) => (
            <ListRow
              key={`${s.product_id || s.name}-${s.currency}-${i}`}
              testID={`purchased-summary-${i}`}
              divider={i > 0}
              title={s.name || "Ürün"}
              subtitle={`${s.quantity} adet · ${s.line_count} kalem${s.last_date ? ` · son ${formatDate(s.last_date)}` : ""}`}
              trailing={<Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{formatMoney(s.total, s.currency)}</Text>}
              onPress={s.product_id ? () => router.push({ pathname: "/products/[id]", params: { id: s.product_id as string } }) : undefined}
            />
          ))}
        </LineGroup>
      ) : null}
      {items.length > 0 ? (
        <>
          <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Tutarlar KDV dahildir.</Text>
          <LineGroup style={[styles.block, { marginTop: spacing.xs }]}>
            {items.map((it, i) => {
              const target = itemTarget(it);
              return (
                <ListRow
                  key={`${it.source_id}-${i}`}
                  testID={`purchased-item-${i}`}
                  divider={i > 0}
                  title={it.name || "Ürün"}
                  subtitle={itemSubtitle(it, (v, c) => formatMoney(v, c), formatDate)}
                  trailing={<Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{formatMoney(it.line_total, it.currency)}</Text>}
                  onPress={target ? () => router.push({ pathname: target.pathname as any, params: target.params }) : undefined}
                />
              );
            })}
          </LineGroup>
        </>
      ) : null}
      {data?.truncated ? (
        <Text style={[type.caption, styles.note, { color: colors.textTertiary }]}>Çok fazla kayıt var; liste en yeni kayıtlarla sınırlandı. Dönemi daraltın.</Text>
      ) : null}
      {data && items.length < data.total ? (
        <View style={styles.block}>
          <Button
            testID="purchased-more"
            variant="secondary"
            label={`Daha fazla (${data.total - items.length})`}
            busy={more}
            onPress={async () => {
              setMore(true);
              await load(Math.floor(items.length / PAGE) + 1);
              setMore(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  note: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
});
