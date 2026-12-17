// T-0146: mağazanın "Etiketi yazdır" ile basılacak etiket türü (web LabelTemplateCard). Seçim anında kaydedilir:
// PUT /integrations/{id}/settings { label_template }. Kayıt yalnız integrations.manage (yetkisizde salt okuma).
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { request } from "../../api";
import { useAuth } from "../../auth/AuthProvider";
import { canManage } from "../../auth/permissions";
import { labelSettingOptions } from "../../label-options";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing, type } from "../../theme/tokens";
import { Chip, ChipRow } from "../../ui/Chip";
import { useFeedback } from "../../ui/Feedback";
import { LineGroup, SectionTitle } from "../../ui/ListRow";

export function LabelTemplateCard({ integration, onSaved }: { integration: any; onSaved?: () => void }) {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [value, setValue] = useState<string>(integration?.label_template || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(integration?.label_template || ""), [integration?.id, integration?.label_template]);

  const options = labelSettingOptions(integration);
  if (!options.length) return null;
  const canEdit = canManage(user, "integrations");

  const change = async (next: string) => {
    if (!token || busy || !canEdit || next === value) return;
    const previous = value;
    setValue(next);
    setBusy(true);
    try {
      await request<any>(`/integrations/${encodeURIComponent(integration.id)}/settings`, { method: "PUT", body: JSON.stringify({ label_template: next }) }, token);
      toast("Kargo etiketi seçimi kaydedildi.", "success");
      onSaved?.();
    } catch (e: any) {
      setValue(previous);
      toast(e?.message || "Kargo etiketi seçimi kaydedilemedi.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="integration-label-template">
      <SectionTitle title="Kargo etiketi" />
      <LineGroup style={styles.block}>
        <View style={styles.body}>
          <Text style={[type.caption, { color: colors.textTertiary }]}>Bu mağazanın siparişlerinde "Etiketi yazdır" ile basılacak tür.</Text>
          <View style={{ marginHorizontal: -spacing.lg }}>
            <ChipRow>
              {options.map((o) => (
                <Chip key={o.value} testID={`label-template-${o.value}`} label={o.label} selected={value === o.value} onPress={() => change(o.value)} />
              ))}
            </ChipRow>
          </View>
        </View>
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  body: { paddingVertical: spacing.md, gap: spacing.sm },
});
