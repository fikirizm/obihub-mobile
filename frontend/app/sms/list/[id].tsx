// Kayıtlı SMS alıcı listesi yönetimi (25 Kas NetGSM listeleri): üyeler + arama, seçilenleri çıkar (onaylı), yeniden adlandır, sil (onaylı).
// GET /netgsm/lists/{id} → özet + members; POST /{id}/members/remove {phones}; PATCH /{id} {name}; DELETE /{id}. Kurallar: src/sms-lists.ts.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../../src/auth/AuthProvider";
import { request } from "../../../src/api";
import { filterMembers, listErrorText, listNameProblem, listSub, type SmsMember } from "../../../src/sms-lists";
import { useTheme } from "../../../src/theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../../../src/theme/tokens";
import { CheckIcon } from "../../../src/components/Icons";
import { PressableScale } from "../../../src/components/KPICard";
import { EmptyState } from "../../../src/components/EmptyState";
import { Button } from "../../../src/ui/Button";
import { useFeedback } from "../../../src/ui/Feedback";
import { FormField } from "../../../src/ui/FormField";
import { StackHeader } from "../../../src/ui/Header";
import { SearchField } from "../../../src/ui/SearchField";

type Detail = { id: string; name: string; count: number; updated_at?: string; members: SmsMember[] };

export default function SmsListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listId = String(id || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"" | "remove" | "rename" | "delete">("");

  const load = useCallback(async () => {
    if (!token || !listId) return;
    try {
      const r = await request<any>(`/netgsm/lists/${encodeURIComponent(listId)}`, { method: "GET" }, token);
      setD({ id: String(r?.id || listId), name: String(r?.name || "Liste"), count: Number(r?.count) || 0, updated_at: r?.updated_at, members: Array.isArray(r?.members) ? r.members : [] });
      setError("");
    } catch (e: any) {
      setError(listErrorText(e, "Liste yüklenemedi."));
    }
  }, [token, listId]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => (d ? filterMembers(d.members, query) : []), [d, query]);
  const toggle = (phone: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(phone)) n.delete(phone);
      else n.add(phone);
      return n;
    });

  const removePicked = async () => {
    if (!token || !d || !picked.size || busy) return;
    const ok = await confirm({ title: "Seçilenler listeden çıkarılsın mı?", message: `${picked.size} kişi "${d.name}" listesinden çıkarılacak. Kişilerin kendisi silinmez.`, confirmLabel: "Çıkar", destructive: true });
    if (!ok) return;
    setBusy("remove");
    try {
      const r = await request<any>(`/netgsm/lists/${encodeURIComponent(d.id)}/members/remove`, { method: "POST", body: JSON.stringify({ phones: Array.from(picked) }) }, token);
      toast(`${Number(r?.removed) || picked.size} kişi listeden çıkarıldı.`, "success");
      setPicked(new Set());
      await load();
    } catch (e: any) {
      toast(listErrorText(e, "Kişiler çıkarılamadı."), "error");
    } finally {
      setBusy("");
    }
  };

  const rename = async () => {
    if (!token || !d || busy) return;
    const problem = listNameProblem(name);
    if (problem) return toast(problem, "error");
    setBusy("rename");
    try {
      await request<any>(`/netgsm/lists/${encodeURIComponent(d.id)}`, { method: "PATCH", body: JSON.stringify({ name: name.trim() }) }, token);
      toast("Liste adı güncellendi.", "success");
      setRenaming(false);
      await load();
    } catch (e: any) {
      toast(listErrorText(e, "Liste adı değiştirilemedi."), "error");
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!token || !d || busy) return;
    const ok = await confirm({ title: "Liste silinsin mi?", message: `"${d.name}" listesi (${d.count} kişi) silinecek. Kişilerin kendisi ve geçmiş gönderimler silinmez. Bu işlem geri alınamaz.`, confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    setBusy("delete");
    try {
      await request<any>(`/netgsm/lists/${encodeURIComponent(d.id)}`, { method: "DELETE" }, token);
      toast("Liste silindi.", "success");
      router.back();
    } catch (e: any) {
      toast(listErrorText(e, "Liste silinemedi."), "error");
      setBusy("");
    }
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="sms-list-screen">
      <StackHeader title={d?.name || "Kayıtlı liste"} subtitle={d ? listSub(d) : undefined} />
      {!d && !error ? <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} /> : null}
      {error && !d ? <EmptyState icon={<CheckIcon size={30} color={colors.textTertiary} />} title="Liste açılamadı" description={error} /> : null}
      {d ? (
        <FlatList
          data={shown}
          keyExtractor={(m) => m.phone}
          contentContainerStyle={{ paddingBottom: spacing.huge }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
              <View style={[styles.block, styles.actions]}>
                {renaming ? (
                  <>
                    <FormField testID="sms-list-rename-input" label="Yeni ad" value={name} onChangeText={setName} maxLength={80} style={{ flex: 1 }} />
                    <View style={{ gap: 6, justifyContent: "flex-end" }}>
                      <Button testID="sms-list-rename-save" size="sm" label="Kaydet" busy={busy === "rename"} onPress={rename} />
                      <Button size="sm" variant="ghost" label="Vazgeç" onPress={() => setRenaming(false)} />
                    </View>
                  </>
                ) : (
                  <>
                    <Button testID="sms-list-rename" size="sm" variant="secondary" label="Yeniden adlandır" onPress={() => (setName(d.name), setRenaming(true))} style={{ flex: 1 }} />
                    <Button testID="sms-list-delete" size="sm" variant="ghost" label="Listeyi sil" busy={busy === "delete"} onPress={remove} style={{ flex: 1 }} />
                  </>
                )}
              </View>
              <SearchField testID="sms-list-search" value={query} onChangeText={setQuery} placeholder="Ad ya da numara ara" />
              {picked.size ? (
                <View style={[styles.block, styles.selbar]}>
                  <Text style={[type.bodyStrong, tabular, { color: colors.textPrimary }]}>{`${picked.size} kişi seçildi`}</Text>
                  <Button testID="sms-list-remove" size="sm" variant="secondary" label="Listeden çıkar" busy={busy === "remove"} onPress={removePicked} />
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon={<CheckIcon size={30} color={colors.textTertiary} />}
              title={d.members.length ? "Aramaya uyan kişi yok" : "Liste boş"}
              description={d.members.length ? "Farklı bir ad ya da numara deneyin." : "Toplu SMS'te kişileri filtreleyip seçin, sonra “Listeye ekle” deyin."}
            />
          }
          renderItem={({ item, index }) => {
            const on = picked.has(item.phone);
            return (
              // Tek kart görünümü: satırlar ayrı kart değil, ilk/son satır köşeli (bildirimler listesiyle aynı).
              <View style={[styles.block, styles.item, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }, index === 0 && styles.first, index === shown.length - 1 && styles.last]}>
                <PressableScale
                  testID={`sms-list-member-${index}`}
                  onPress={() => toggle(item.phone)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${item.name || "İsimsiz"} ${item.phone}`}
                  style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                >
                  <View style={[styles.box, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }]}>{on ? <CheckIcon size={14} color={colors.onPrimary} /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.body, { color: colors.textPrimary }]} numberOfLines={1}>{item.name || "İsimsiz"}</Text>
                    <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{item.phone}</Text>
                  </View>
                </PressableScale>
              </View>
            );
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  actions: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  selbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  item: { borderLeftWidth: 1, borderRightWidth: 1, overflow: "hidden" },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 56 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
