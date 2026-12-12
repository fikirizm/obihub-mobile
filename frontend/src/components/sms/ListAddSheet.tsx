// "Listeye ekle": filtreyle seçilen kişileri mevcut bir kayıtlı listeye ya da yeni adlı listeye ekler (web SMS > Toplu SMS).
// POST /netgsm/lists {name, members} (yeni) ya da POST /netgsm/lists/{id}/members {members}; sonuç sayıları gösterilir. Kurallar: src/sms-lists.ts.
import React, { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { request } from "../../api";
import { addResultView, listErrorText, listNameProblem, MAX_LISTS, type SmsList, type SmsMember } from "../../sms-lists";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing, type } from "../../theme/tokens";
import { Button, ButtonGroup } from "../../ui/Button";
import { Chip } from "../../ui/Chip";
import { FormField } from "../../ui/FormField";

export function ListAddSheet({
  open,
  token,
  lists,
  members,
  onClose,
  onDone,
}: {
  open: boolean;
  token: string | null;
  lists: SmsList[];
  members: SmsMember[];
  onClose: () => void;
  onDone: (r: { tone: "success" | "info" | "warning"; text: string }) => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [target, setTarget] = useState<string>("new");
  const [name, setName] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    if (!open) return;
    setTarget(lists.length ? lists[0].id : "new");
    setName("");
    setShown(false);
    setError("");
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const isNew = target === "new";
  const nameErr = isNew ? listNameProblem(name) : null;
  const full = lists.length >= MAX_LISTS;

  const save = async () => {
    if (!token || lock.current) return;
    if (isNew && nameErr) return setShown(true);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const r = isNew
        ? await request<any>("/netgsm/lists", { method: "POST", body: JSON.stringify({ name: name.trim(), members }) }, token)
        : await request<any>(`/netgsm/lists/${encodeURIComponent(target)}/members`, { method: "POST", body: JSON.stringify({ members }) }, token);
      const listName = isNew ? name.trim() : lists.find((l) => l.id === target)?.name || "Liste";
      onDone(addResultView(r, String(r?.list?.name || listName)));
      onClose();
    } catch (e: any) {
      setError(listErrorText(e, "Kişiler listeye eklenemedi."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]} onPress={() => !busy && onClose()} accessibilityLabel="Kapat" />
      <View style={styles.end} pointerEvents="box-none">
        <View testID="sms-list-add-sheet" accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + spacing.md }]}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
              Listeye ekle
            </Text>
            <Text style={[type.caption, { color: colors.textSecondary }]}>{`${members.length.toLocaleString("tr-TR")} seçili kişi kayıtlı listeye eklenecek.`}</Text>
          </View>
          <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: spacing.sm }} keyboardShouldPersistTaps="handled">
            <View style={styles.wrap}>
              {lists.map((l) => (
                <Chip key={l.id} testID={`sms-list-target-${l.id}`} label={l.name} count={l.count} selected={target === l.id} onPress={() => setTarget(l.id)} />
              ))}
              {!full ? <Chip testID="sms-list-target-new" label="+ Yeni liste" selected={isNew} onPress={() => setTarget("new")} /> : null}
            </View>
            {full && isNew ? <Text style={[type.caption, { color: colors.amber }]}>{`En çok ${MAX_LISTS} liste oluşturulabilir.`}</Text> : null}
            {isNew ? (
              <FormField testID="sms-list-new-name" label="Liste adı" value={name} onChangeText={setName} placeholder="Örn. İzmir VIP müşteriler" maxLength={80} error={shown ? nameErr || undefined : undefined} />
            ) : null}
            {error ? (
              <Text testID="sms-list-add-error" style={[type.footnote, { color: colors.error }]}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
          <ButtonGroup style={styles.actions}>
            <Button variant="secondary" label="Vazgeç" disabled={busy} onPress={onClose} />
            <Button testID="sms-list-add-save" label={isNew ? "Oluştur ve ekle" : "Ekle"} busy={busy} disabled={!members.length || (isNew && full)} onPress={save} />
          </ButtonGroup>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  end: { flex: 1, justifyContent: "flex-end" },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5 },
  sheet: { borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, padding: spacing.lg, gap: spacing.md },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, marginTop: -spacing.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actions: { flexDirection: "row", gap: spacing.sm },
});
