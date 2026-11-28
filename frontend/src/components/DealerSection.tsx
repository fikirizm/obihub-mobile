// Cari kartı > Web sitesi bayisi (B2B faz 1-2; web PricingFieldsOS DealerFields + DealerGroupField). Anahtar açıkken doğrulanmış web
// üyeleri (GET /customers/website-members, en çok 50) ve bayi grupları (GET /settings/website/dealers/groups) okunur; okunamazsa kayıtlı
// seçim adıyla korunur. Kurallar: src/dealer.ts.
import React, { useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { request } from "../api";
import { DEALER_HINT, dealerWarning, GROUP_HINT, groupOptions, memberLabel, orderMembers } from "../dealer";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type } from "../theme/tokens";
import { OptionPicker } from "./OptionPicker";

export type DealerState = {
  on: boolean;
  memberId: string;
  memberEmail: string;
  groupId: string;
  groupName: string;
};

export function DealerSection({
  token,
  value,
  onChange,
  cardEmail,
  priceListId,
}: {
  token: string | null;
  value: DealerState;
  onChange: (v: DealerState) => void;
  cardEmail: string;
  priceListId: string;
}) {
  const { colors } = useTheme();
  const [members, setMembers] = useState<any[] | false | null>(null);
  const [groups, setGroups] = useState<any[] | false | null>(null);
  useEffect(() => {
    if (!token || !value.on) return;
    let live = true;
    request<any>("/customers/website-members?q=&limit=50", { method: "GET" }, token)
      .then((r) => live && setMembers(Array.isArray(r?.items) ? r.items : []))
      .catch(() => live && setMembers(false));
    request<any>("/settings/website/dealers/groups", { method: "GET" }, token)
      .then((r) => live && setGroups(Array.isArray(r?.items) ? r.items : []))
      .catch(() => live && setGroups(false));
    return () => {
      live = false;
    };
  }, [token, value.on]);

  const rows = orderMembers(Array.isArray(members) ? members : [], cardEmail);
  const memberOpts = rows.map((x) => ({ id: x.id, label: memberLabel(x) }));
  if (value.memberId && !rows.some((x) => x.id === value.memberId)) memberOpts.push({ id: value.memberId, label: value.memberEmail || "Kayıtlı web üyesi" });
  const memberSel = memberOpts.find((o) => o.id === value.memberId) || null;
  const memberHint =
    members === false
      ? "Web üyeleri yüklenemedi; kayıtlı seçim korunur."
      : members && !rows.length
        ? "Doğrulanmış web üyesi bulunamadı. Üye mağazada kayıt olup e-postasını doğrulamalıdır."
        : "Yalnız e-postası doğrulanmış web üyeleri listelenir.";
  const groupOpts = groupOptions(groups, value.groupId, value.groupName).map(([id, label]) => ({ id, label }));
  const groupSel = groupOpts.find((o) => o.id === value.groupId) || groupOpts[0];
  const warn = dealerWarning(value.on, priceListId, value.groupId);

  return (
    <View style={styles.wrap} testID="dealer-section">
      <View style={styles.switchRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Web sitesi bayisi</Text>
          <Text style={[type.caption, { color: colors.textSecondary, marginTop: 2 }]}>{DEALER_HINT}</Text>
        </View>
        <Switch
          testID="dealer-toggle"
          accessibilityLabel="Web sitesi bayisi"
          value={value.on}
          onValueChange={(on) => onChange({ ...value, on })}
          trackColor={{ true: colors.primary, false: colors.border }}
        />
      </View>
      {warn ? (
        <View testID="dealer-warning" accessibilityRole="alert" style={[styles.note, { backgroundColor: colors.warningBg }]}>
          <Text style={[type.footnote, { color: colors.textPrimary }]}>{warn}</Text>
        </View>
      ) : null}
      {value.on ? (
        <>
          <OptionPicker
            testID="dealer-member"
            label="Web üyesi"
            value={memberSel}
            options={memberOpts}
            loading={members === null}
            placeholder="Üye seçin"
            onSelect={(o) => {
              const picked = rows.find((x) => x.id === o.id);
              onChange({ ...value, memberId: o.id, memberEmail: picked?.email || value.memberEmail });
            }}
          />
          <Text style={[type.caption, { color: colors.textTertiary, marginTop: -spacing.sm }]}>{memberHint}</Text>
          <OptionPicker
            testID="dealer-group"
            label="Bayi grubu (isteğe bağlı)"
            value={groupSel}
            options={groupOpts}
            loading={groups === null}
            placeholder="Grup yok"
            onSelect={(o) => onChange({ ...value, groupId: o.id, groupName: o.id ? o.label : "" })}
          />
          <Text style={[type.caption, { color: colors.textTertiary, marginTop: -spacing.sm }]}>
            {groups === false ? "Bayi grupları yüklenemedi; kayıtlı seçim korunur." : GROUP_HINT}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  note: { borderRadius: radius.md, padding: spacing.sm },
});
