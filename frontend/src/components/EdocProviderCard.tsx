// E-belge sağlayıcısı kartı (EDM e-Fatura / Trendyol E-Faturam): durum rozeti, Test ortamı rozeti, resmî numara, ETTN, önceki ETTN'ler,
// notlar; "Durumu yenile" ve (yalnız EDM, başarısız gönderimde) "Yeniden gönder". Kurallar: src/edoc-provider.ts.
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { EdocProviderView, Tone } from "../edoc-provider";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, tabular, type } from "../theme/tokens";
import { Button, ButtonGroup } from "../ui/Button";
import { LineGroup, SectionTitle } from "../ui/ListRow";
import { Notice } from "../ui/Studio";
import { PressableScale } from "./KPICard";

function Pill({ label, tone, testID }: { label: string; tone: Tone | "test"; testID?: string }) {
  const { colors } = useTheme();
  // Zeminsiz rozet (nokta + yazı); anlam rengi noktada ve yazıda.
  const fg = { ok: colors.success, warn: colors.amber, crit: colors.error, neutral: colors.textSecondary, test: colors.amber }[tone];
  return (
    <View testID={testID} style={styles.pill}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[type.caption, { color: fg, fontWeight: "600" }]}>{label}</Text>
    </View>
  );
}

export function EdocProviderCard({ view, busy, onRefresh, onResend }: { view: EdocProviderView; busy: string | null; onRefresh: () => void; onResend?: () => void }) {
  const { colors } = useTheme();
  const [showPrev, setShowPrev] = useState(false);
  return (
    <View testID="edoc-provider-card">
      <SectionTitle title="e-Belge" action={<Text style={[type.caption, { color: colors.textTertiary }]}>{view.provider}</Text>} />
      <LineGroup style={styles.block}>
        <View style={styles.body}>
          <View style={styles.pills}>
            {view.status ? <Pill label={view.status.label} tone={view.status.tone} testID="edoc-provider-status" /> : null}
            {view.testMode ? <Pill label="Test ortamı" tone="test" testID="edoc-test-mode" /> : null}
          </View>
          {view.facts.map(([k, v]) => (
            <View key={k} style={styles.fact}>
              <Text style={[type.footnote, { color: colors.textSecondary }]}>{k}</Text>
              <Text style={[type.footnote, k === "ETTN" ? tabular : null, { color: colors.textPrimary, flexShrink: 1, textAlign: "right" }]} selectable numberOfLines={2}>
                {v}
              </Text>
            </View>
          ))}
          {view.previousEttns.length ? (
            <View testID="edoc-previous-ettns">
              <PressableScale onPress={() => setShowPrev((x) => !x)} accessibilityRole="button" accessibilityState={{ expanded: showPrev }} style={styles.fact}>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>Önceki ETTN'ler</Text>
                <Text style={[type.footnote, { color: colors.primary, fontWeight: "600" }]}>{`${view.previousEttns.length} · ${showPrev ? "Gizle" : "Göster"}`}</Text>
              </PressableScale>
              {showPrev
                ? view.previousEttns.map((e) => (
                    <Text key={e} style={[type.caption, tabular, { color: colors.textTertiary, textAlign: "right" }]} selectable>
                      {e}
                    </Text>
                  ))
                : null}
              {showPrev ? <Text style={[type.caption, { color: colors.textTertiary }]}>Yeniden gönderimde ETTN yenilenir; resmî fatura numarası aynı kalır.</Text> : null}
            </View>
          ) : null}
          {view.notes.map((n) => (
            <Notice key={n.key} testID={`edoc-note-${n.key}`} tone={n.tone === "warn" ? "warn" : "info"} text={n.text} last style={styles.note} />
          ))}
          <ButtonGroup style={styles.actions}>
            <Button testID="edoc-provider-refresh" size="sm" variant="secondary" label="Durumu yenile" busy={busy === "edoc"} disabled={Boolean(busy)} onPress={onRefresh} />
            {view.canResend && onResend ? <Button testID="edoc-provider-resend" size="sm" label="Yeniden gönder" busy={busy === "resend"} disabled={Boolean(busy)} onPress={onResend} /> : null}
          </ButtonGroup>
        </View>
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  body: { paddingVertical: spacing.md, gap: spacing.sm },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  fact: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, minHeight: 28 },
  note: { paddingVertical: spacing.xs },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: 2 },
});
