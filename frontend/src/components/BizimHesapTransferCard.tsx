// Satış faturası > BizimHesap aktarım kartı (BizimHesap Yayın A; web components/sales/BizimHesapTransferCard.jsx).
// Aktarıldı: kimlik, tarih, elle doğrulama, uyarı, "BizimHesap'ta aç". Sonuç belirsiz: açıklama + "BizimHesap'ta oluştu" /
// "BizimHesap'ta oluşmadı, yeniden gönderilebilir" → onay sayfası → POST /local-invoices/{id}/bizimhesap-resolve.
// Kurallar: src/bizimhesap-transfer.ts. firm_id hiçbir yerde gösterilmez.
import React, { useRef, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { request } from "../api";
import { guidProblem, NOT_CREATED_WARNING, RESOLVE_COPY, resolveBody, resolveErrorText, type Outcome, type TransferView } from "../bizimhesap-transfer";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../theme/tokens";
import { Button } from "../ui/Button";
import { FormField } from "../ui/FormField";
import { Card, SectionTitle } from "../ui/ListRow";

function ResolveSheet({
  outcome,
  token,
  invoiceId,
  label,
  onClose,
  onDone,
}: {
  outcome: Outcome;
  token: string;
  invoiceId: string;
  label: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [guid, setGuid] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const copy = RESOLVE_COPY[outcome];
  const created = outcome === "created";
  const guidErr = created ? guidProblem(guid) : null;

  const send = async () => {
    if (lock.current || guidErr) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await request<any>(
        `/local-invoices/${encodeURIComponent(invoiceId)}/bizimhesap-resolve`,
        { method: "POST", body: JSON.stringify(resolveBody(outcome, guid)) },
        token,
      );
      onDone(typeof r?.message === "string" && r.message ? r.message : copy.done);
    } catch (e: any) {
      setError(resolveErrorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => !busy && onClose()} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]} onPress={() => !busy && onClose()} accessibilityLabel="Kapat" />
      <View style={styles.end} pointerEvents="box-none">
        <View
          testID="bh-resolve-sheet"
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={[type.title, { color: colors.textPrimary }]}>
              {copy.title}
            </Text>
            <Text style={[type.caption, { color: colors.textTertiary }]}>{label}</Text>
          </View>
          <Text style={[type.footnote, { color: colors.textSecondary }]}>{copy.body}</Text>
          {created ? (
            <FormField
              testID="bh-resolve-guid"
              label="BizimHesap fatura kimliği (isteğe bağlı)"
              value={guid}
              onChangeText={setGuid}
              placeholder="Biliyorsanız girin; boş bırakabilirsiniz"
              maxLength={128}
              autoCapitalize="none"
              autoCorrect={false}
              error={guidErr || undefined}
            />
          ) : (
            <View testID="bh-resolve-warning" style={[styles.note, { backgroundColor: colors.warningBg }]}>
              <Text style={[type.footnote, { color: colors.textPrimary }]}>{NOT_CREATED_WARNING}</Text>
            </View>
          )}
          {error ? (
            <Text testID="bh-resolve-error" accessibilityRole="alert" style={[type.footnote, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button variant="secondary" label="Vazgeç" disabled={busy} onPress={onClose} style={{ flex: 1 }} />
            <Button
              testID="bh-resolve-confirm"
              label={busy ? "İşaretleniyor…" : copy.confirm}
              variant={created ? "primary" : "destructive"}
              busy={busy}
              disabled={Boolean(guidErr)}
              onPress={send}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function BizimHesapTransferCard({
  view,
  token,
  invoiceId,
  label,
  mayWrite,
  onChanged,
}: {
  view: TransferView;
  token: string | null;
  invoiceId: string;
  label: string;
  mayWrite: boolean;
  onChanged: (message: string) => void;
}) {
  const { colors } = useTheme();
  const [dlg, setDlg] = useState<Outcome | null>(null);
  const ok = !view.uncertain;
  return (
    <View testID="bizimhesap-transfer-card">
      <SectionTitle title="BizimHesap" />
      <Card style={styles.block}>
        <View style={styles.body}>
          <View style={styles.pills}>
            <View testID="bh-state" style={[styles.pill, { backgroundColor: ok ? colors.successBg : colors.warningBg }]}>
              <Text style={[type.caption, { color: ok ? colors.success : colors.amber, fontWeight: "700" }]}>{view.state}</Text>
            </View>
          </View>
          <Text style={[type.footnote, { color: colors.textSecondary }]}>{view.sub}</Text>
          {view.facts.map(([k, v]) => (
            <View key={k} style={styles.fact}>
              <Text style={[type.footnote, { color: colors.textSecondary }]}>{k}</Text>
              <Text
                style={[type.footnote, k === "BizimHesap kimliği" ? tabular : null, { color: colors.textPrimary, flexShrink: 1, textAlign: "right" }]}
                selectable
                numberOfLines={2}
              >
                {v}
              </Text>
            </View>
          ))}
          {view.warning ? (
            <View testID="bh-warning" style={[styles.note, { backgroundColor: colors.warningBg }]}>
              <Text style={[type.footnote, { color: colors.textPrimary }]}>{view.warning}</Text>
            </View>
          ) : null}
          {view.note ? (
            <View testID="bh-uncertain-note" style={[styles.note, { backgroundColor: colors.warningBg }]}>
              <Text style={[type.footnote, { color: colors.textPrimary }]}>{view.note}</Text>
            </View>
          ) : null}
          {view.uncertain && mayWrite && token ? (
            <View style={{ gap: spacing.sm }}>
              <Button testID="bh-created" size="sm" label="BizimHesap'ta oluştu" onPress={() => setDlg("created")} />
              <Button
                testID="bh-not-created"
                size="sm"
                variant="secondary"
                label="BizimHesap'ta oluşmadı, yeniden gönderilebilir"
                onPress={() => setDlg("not_created")}
              />
            </View>
          ) : null}
          {view.url ? (
            <Button
              testID="bh-open"
              size="sm"
              variant="secondary"
              label="BizimHesap'ta aç"
              onPress={() => Linking.openURL(view.url as string).catch(() => {})}
            />
          ) : null}
        </View>
      </Card>
      {dlg && token ? (
        <ResolveSheet
          outcome={dlg}
          token={token}
          invoiceId={invoiceId}
          label={label}
          onClose={() => setDlg(null)}
          onDone={(msg) => {
            setDlg(null);
            onChanged(msg);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: spacing.lg },
  body: { padding: spacing.md, gap: spacing.sm },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  fact: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md },
  note: { borderRadius: radius.md, padding: spacing.sm },
  end: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: spacing.lg, gap: spacing.md },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, marginTop: -spacing.xs },
  actions: { flexDirection: "row", gap: spacing.sm },
});
