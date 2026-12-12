// T-0130: barkodlu satış ekranında "Ödeme bekleyen satışlar" (temassız tahsilat taslakları). Tek dokunuşla yeniden ödeme;
// müşteri bilgisi taslakta, yeniden girilmez. Silme onaylıdır; ödemesi süren taslak sunucuda silinmez (409).
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { type CheckoutDraft, draftStatusText } from "../pos-checkout";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { formatTry } from "../utils";
import { Button, ButtonGroup } from "../ui/Button";
import { LineGroup, SectionTitle } from "../ui/ListRow";

export function CheckoutDrafts({
  drafts,
  busyId,
  disabled,
  payLabel,
  onPay,
  onDelete,
}: {
  drafts: CheckoutDraft[];
  busyId: string;
  disabled: boolean;
  payLabel: string;
  onPay: (d: CheckoutDraft) => void;
  onDelete: (d: CheckoutDraft) => void;
}) {
  const { colors } = useTheme();
  if (!drafts.length) return null;
  return (
    <View testID="pos-drafts">
      <SectionTitle title="Ödeme bekleyen satışlar" action={<Text style={[type.caption, { color: colors.textTertiary }]}>{`${drafts.length} taslak`}</Text>} />
      <LineGroup style={styles.card}>
        {drafts.map((d, i) => {
          const failed = d.lastPayment?.status === "failed";
          return (
            <View key={d.id} testID={`pos-draft-${d.id}`} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border }]}>
              <View style={styles.top}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>{d.customerName}</Text>
                  <Text style={[type.caption, { color: failed ? colors.error : colors.textTertiary }]} numberOfLines={2}>
                    {`${d.itemCount} kalem · ${draftStatusText(d)}`}
                  </Text>
                </View>
                <Text style={[type.headline, tabular, { color: colors.textPrimary }]}>{formatTry(d.total)}</Text>
              </View>
              <ButtonGroup compact>
                <Button size="sm" variant="ghost" testID={`pos-draft-delete-${d.id}`} label="Sil" disabled={disabled || !!busyId} onPress={() => onDelete(d)} />
                <Button size="sm" testID={`pos-draft-pay-${d.id}`} label={payLabel} busy={busyId === d.id} disabled={disabled || (!!busyId && busyId !== d.id)} onPress={() => onPay(d)} />
              </ButtonGroup>
            </View>
          );
        })}
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg },
  row: { paddingVertical: spacing.md, gap: spacing.sm },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
});
