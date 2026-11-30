// Çok kolili etiket bileşenleri (PM 30 Kas). Kurallar: src/parcels.ts. Web: orders/HbParcelControl.jsx, CargoLabelSidebar koli satırı.
import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { request } from "../../api";
import { hbParcelView, parcelBody, parcelErrorText, parcelSavedText, PARCEL_MAX } from "../../parcels";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../theme/tokens";
import { Button } from "../../ui/Button";
import { useFeedback } from "../../ui/Feedback";
import { PressableScale } from "../KPICard";
import { AlertIcon, PackageIcon } from "../Icons";

// − n + seçici (en az 1, en çok `max`). Hızlı art arda dokunuş işlevsel güncellemeyle sayılır.
export function ParcelStepper({ value, onChange, max = PARCEL_MAX, disabled, testID }: { value: number; onChange: (fn: (n: number) => number) => void; max?: number; disabled?: boolean; testID?: string }) {
  const { colors } = useTheme();
  const btn = (label: string, delta: number, off: boolean, a11y: string) => (
    <PressableScale
      testID={`${testID}-${delta > 0 ? "plus" : "minus"}`}
      onPress={off ? undefined : () => onChange((n) => Math.max(1, Math.min(max, n + delta)))}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: off }}
      hitSlop={6}
      style={[styles.stepBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: off ? 0.4 : 1 }]}
    >
      <Text style={[type.headline, { color: colors.textPrimary }]}>{label}</Text>
    </PressableScale>
  );
  return (
    <View style={styles.stepper} testID={testID}>
      {btn("−", -1, Boolean(disabled) || value <= 1, "Koli adedini azalt")}
      <Text style={[type.headline, tabular, styles.stepValue, { color: colors.textPrimary }]} testID={`${testID}-value`} accessibilityLabel={`${value} koli`}>
        {value}
      </Text>
      {btn("+", 1, Boolean(disabled) || value >= max, "Koli adedini artır")}
    </View>
  );
}

// Hepsiburada paketinin koli adedi: HepsiJET / HepsiJET XL'de ObiHub'dan Hepsiburada'ya iletilir; diğer kargoda yönlendirme.
export function HbParcelCard({ token, orderId, canWrite, onSaved }: { token: string; orderId: string; canWrite: boolean; onSaved: (count: number) => void }) {
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [info, setInfo] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    request<any>(`/hepsiburada/orders/${encodeURIComponent(orderId)}/parcels`, { method: "GET" }, token)
      .then((r) => {
        if (!live || !r) return;
        setInfo(r);
        setCount(hbParcelView(r)?.count || 1);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [token, orderId]);

  if (failed) {
    return (
      <Text testID="hb-parcel-unavailable" style={[type.footnote, styles.pad, { color: colors.textTertiary }]}>
        Koli bilgisi şu an alınamadı.
      </Text>
    );
  }
  const v = hbParcelView(info);
  if (!v) return null;

  if (!v.editable) {
    return (
      <View style={[styles.pad, { gap: spacing.xs }]} testID="hb-parcel">
        <View style={styles.head}>
          <PackageIcon size={16} color={colors.textSecondary} />
          <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>{`Koli adedi: ${v.count}`}</Text>
        </View>
        {v.guidance ? <Text style={[type.footnote, { color: colors.textSecondary }]} testID="hb-parcel-guidance">{v.guidance}</Text> : null}
        {v.panelUrl ? (
          <Button testID="hb-parcel-panel" size="sm" variant="secondary" label="Hepsiburada panelini aç" onPress={() => Linking.openURL(v.panelUrl).catch(() => toast("Bağlantı açılamadı.", "error"))} />
        ) : null}
      </View>
    );
  }

  const changed = count !== v.count;
  const save = async () => {
    if (saving || !changed) return;
    setSaving(true);
    try {
      const r = await request<any>(`/hepsiburada/orders/${encodeURIComponent(orderId)}/parcels`, { method: "PUT", body: JSON.stringify(parcelBody(count)) }, token);
      setInfo(r);
      const saved = hbParcelView(r)?.count || count;
      setCount(saved);
      toast(parcelSavedText(r), "success");
      onSaved(saved);
    } catch (e: any) {
      toast(parcelErrorText(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.pad, { gap: spacing.sm }]} testID="hb-parcel">
      {v.suggest ? (
        <View accessibilityRole="alert" style={[styles.warn, { backgroundColor: colors.warningBg }]} testID="hb-parcel-suggest">
          <AlertIcon size={14} color={colors.amber} />
          <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>{v.suggest}</Text>
        </View>
      ) : null}
      <View style={styles.head}>
        <PackageIcon size={16} color={colors.textSecondary} />
        <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>Koli adedi</Text>
        <ParcelStepper testID="hb-parcel-stepper" value={count} onChange={(fn) => setCount(fn)} max={v.max} disabled={saving || !canWrite} />
      </View>
      {canWrite ? (
        <Button testID="hb-parcel-save" size="sm" label="Hepsiburada'ya ilet" busy={saving} disabled={saving || !changed} onPress={save} />
      ) : null}
      <Text style={[type.caption, { color: colors.textTertiary }]}>{v.footer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  warn: { flexDirection: "row", gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, alignItems: "flex-start" },
  stepper: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  stepBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stepValue: { minWidth: 28, textAlign: "center" },
});
