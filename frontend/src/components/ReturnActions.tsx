// Pazaryeri iade aksiyonları (Dalga 2A): onay / ret / İdefix ret talebi / HB ön onay / İdefix "ürün bana ulaştı".
// Düğmeleri sunucu belirler (row.actions). Her aksiyon geri alınamaz: onay penceresi + kilit (çift dokunuş koruması).
// Ret: neden (GET /marketplace-returns/reject-reasons), açıklama, Trendyol'da fotoğraf (en çok 5, dosya başına 5 MB). Kurallar: src/marketplace-returns.ts.
import React, { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { request } from "../api";
import {
  actionErrorText,
  actionPath,
  actionResult,
  actionView,
  confirmCopy,
  reasonLabel,
  reasonsPath,
  rejectProblem,
  type RejectReason,
  type ReturnMode,
} from "../marketplace-returns";
import { useTheme } from "../theme/ThemeProvider";
import { spacing, type } from "../theme/tokens";
import { Button, ButtonGroup } from "../ui/Button";
import { useFeedback } from "../ui/Feedback";
import { FormField } from "../ui/FormField";
import { Notice } from "../ui/Studio";
import { OptionPicker } from "./OptionPicker";

type Photo = { uri: string; name: string; type: string };
const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;

export function ReturnActions({ row, token, canAct, onUpdated }: { row: any; token: string | null; canAct: boolean; onUpdated: (item: any) => void }) {
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const v = actionView(row);
  const [rejecting, setRejecting] = useState(false);
  const [reasons, setReasons] = useState<RejectReason[] | null>(null);
  const [reasonsError, setReasonsError] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [desc, setDesc] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const id = String(row?.id || "");
  const provider = String(row?.provider || "");

  const openReject = async () => {
    setRejecting(true);
    setTried(false);
    setReasonId("");
    setDesc("");
    setPhotos([]);
    if (reasons?.length || !token) return;
    setReasonsError("");
    try {
      const out = await request<any>(reasonsPath(provider, id), { method: "GET" }, token);
      const list: RejectReason[] = Array.isArray(out?.reasons) ? out.reasons : [];
      setReasons(list);
      if (!list.length) setReasonsError("Ret nedenleri alınamadı. Biraz sonra yeniden deneyin.");
    } catch {
      setReasons([]);
      setReasonsError("Ret nedenleri alınamadı. Biraz sonra yeniden deneyin.");
    }
  };

  const addPhotos = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return toast("İzin verilmedi. Ayarlar'dan izin verebilirsiniz.", "error");
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsMultipleSelection: true, selectionLimit: MAX_FILES - photos.length });
      if (res.canceled || !res.assets?.length) return;
      const picked: Photo[] = [];
      for (const a of res.assets) {
        if ((a.fileSize || 0) > MAX_BYTES) {
          toast("5 MB'tan büyük fotoğraf eklenmedi.", "error");
          continue;
        }
        const mt = String(a.mimeType || "").toLowerCase();
        const mime = mt === "image/png" ? "image/png" : "image/jpeg";
        picked.push({ uri: a.uri, type: mime, name: a.fileName && /\.(jpe?g|png)$/i.test(a.fileName) ? a.fileName : `iade-${Date.now()}-${picked.length}.${mime === "image/png" ? "png" : "jpg"}` });
      }
      setPhotos((p) => [...p, ...picked].slice(0, MAX_FILES));
    } catch {
      toast("Fotoğraf seçilemedi.", "error");
    }
  };

  const run = async (mode: ReturnMode) => {
    if (!token || lock.current) return;
    if (mode === "reject") {
      setTried(true);
      if (rejectProblem(reasons || [], reasonId, photos.length)) return;
    }
    const c = confirmCopy(mode, v.rejectMode);
    lock.current = true;
    try {
      if (!(await confirm({ title: c.title, message: c.message, confirmLabel: c.confirmLabel, destructive: c.destructive }))) return;
      setBusy(true);
      let body: any = "{}";
      if (mode === "reject") {
        const form = new FormData();
        form.append("reason_id", reasonId);
        form.append("description", desc.trim());
        photos.forEach((p) => form.append("files", p as any));
        body = form;
      }
      const out = await request<any>(actionPath(id, mode), { method: "POST", body }, token);
      const r = actionResult(out, mode, provider, v.rejectMode);
      toast(r.text, r.kind);
      setRejecting(false);
      if (out?.item) onUpdated(out.item);
    } catch (e: any) {
      toast(actionErrorText(e), "error");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (v.support) {
    return (
      <Notice
        testID={`return-support-${id}`}
        tone="info"
        last
        style={styles.note}
        text={
          <Text style={[type.footnote, { color: colors.textSecondary }]}>
            <Text style={{ fontWeight: "700" }}>{v.support}. </Text>
            {v.note}
          </Text>
        }
      />
    );
  }
  const reason = (reasons || []).find((x) => x.id === reasonId);
  const problem = tried ? rejectProblem(reasons || [], reasonId, photos.length) : "";
  const reasonOpts = (reasons || []).map((r) => ({ id: r.id, label: reasonLabel(r) }));
  return (
    <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
      {v.done ? <Text style={[type.footnote, { color: colors.success }]} testID={`return-done-${id}`}>{`✓ ${v.done}`}</Text> : null}
      {v.pending ? <Text style={[type.footnote, { color: colors.textSecondary }]}>{v.pending}</Text> : null}
      {v.error ? (
        <Text style={[type.footnote, { color: colors.error }]} accessibilityRole="alert">
          {v.error}
        </Text>
      ) : null}
      {v.blocked ? <Text style={[type.footnote, { color: colors.textTertiary }]}>{v.blocked}</Text> : null}
      {v.hint ? <Text style={[type.footnote, { color: colors.textTertiary }]}>{v.hint}</Text> : null}
      {canAct && v.buttons.length && !rejecting ? (
        <ButtonGroup style={styles.actions}>
          {v.buttons.map((b) => (
            <Button
              key={b.mode}
              testID={`return-${b.mode}-${id}`}
              size="sm"
              variant={b.primary ? "primary" : "secondary"}
              label={b.label}
              busy={busy && b.mode !== "reject"}
              disabled={busy}
              onPress={() => (b.mode === "reject" ? openReject() : run(b.mode))}
            />
          ))}
        </ButtonGroup>
      ) : null}
      {rejecting ? (
        <View style={[styles.panel, { borderColor: colors.border }]} testID={`return-reject-panel-${id}`}>
          <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{v.rejectMode === "request" ? "Ret talebi" : "İadeyi reddet"}</Text>
          {reasonsError ? <Text style={[type.footnote, { color: colors.error }]}>{reasonsError}</Text> : null}
          <OptionPicker
            testID={`return-reason-${id}`}
            label="Ret nedeni"
            required
            value={reasonOpts.find((o) => o.id === reasonId) || null}
            options={reasonOpts}
            loading={reasons === null}
            placeholder="Neden seçin"
            onSelect={(o) => setReasonId(o.id)}
          />
          <FormField
            testID={`return-desc-${id}`}
            label="Açıklama (isteğe bağlı)"
            value={desc}
            onChangeText={setDesc}
            placeholder="Pazaryeri incelemesinde görünür"
            multiline
            maxLength={500}
          />
          {provider === "trendyol" ? (
            <View style={{ gap: spacing.xs }}>
              <Button
                testID={`return-photos-${id}`}
                size="sm"
                variant="secondary"
                label={photos.length ? `Fotoğraf (${photos.length}/${MAX_FILES}) · ekle` : reason?.file_required ? "Fotoğraf ekle (zorunlu)" : "Fotoğraf ekle"}
                disabled={busy || photos.length >= MAX_FILES}
                onPress={addPhotos}
              />
              {photos.length ? (
                <Button testID={`return-photos-clear-${id}`} size="sm" variant="ghost" label="Fotoğrafları kaldır" disabled={busy} onPress={() => setPhotos([])} />
              ) : null}
            </View>
          ) : null}
          {provider === "idefix" ? <Text style={[type.caption, { color: colors.textTertiary }]}>Fotoğraf eklemeniz gerekiyorsa ret talebini İdefix panelinden tamamlayın.</Text> : null}
          {problem ? (
            <Text style={[type.footnote, { color: colors.error }]} accessibilityRole="alert" testID={`return-reject-problem-${id}`}>
              {problem}
            </Text>
          ) : null}
          <ButtonGroup style={styles.actions}>
            <Button size="sm" variant="ghost" label="Vazgeç" disabled={busy} onPress={() => setRejecting(false)} />
            <Button
              testID={`return-reject-submit-${id}`}
              size="sm"
              variant="destructive"
              label={v.rejectMode === "request" ? "Ret talebini gönder" : "Reddi gönder"}
              busy={busy}
              disabled={busy || reasons === null}
              onPress={() => run("reject")}
            />
          </ButtonGroup>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingVertical: spacing.sm, marginTop: spacing.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: "flex-end", marginTop: spacing.xs },
  panel: { borderTopWidth: StyleSheet.hairlineWidth * 2, paddingTop: spacing.md, gap: spacing.sm, marginTop: spacing.xs },
});
