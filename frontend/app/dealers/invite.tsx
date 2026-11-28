// Bayi daveti (B2B faz 2 §5.4): e-posta + bayi grubu + cari (mevcut kart araması ya da yeni cari bilgileri) → POST /settings/website/dealers/invites.
// Yanıt {invite, created, linked}: created false = davet zaten bekliyor; linked true = doğrulanmış üye anında bağlandı. Kurallar: src/dealer.ts.
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { getParties, request } from "../../src/api";
import { dealerMessage, groupOptions, inviteBody, inviteProblem, inviteResultText, type InviteForm } from "../../src/dealer";
import { EmptyState } from "../../src/components/EmptyState";
import { CheckIcon, UserIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { OptionPicker } from "../../src/components/OptionPicker";
import { useDebounce } from "../../src/hooks/useDebounce";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField, OptionChips } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { SearchField } from "../../src/ui/SearchField";

const MODES = [
  { value: "existing", label: "Mevcut cari" },
  { value: "new", label: "Yeni cari" },
] as const;
const TAX_KINDS = [
  { value: "vkn", label: "VKN" },
  { value: "tckn", label: "TCKN" },
] as const;

export default function DealerInviteScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [f, setF] = useState<InviteForm>({ email: "", groupId: "", mode: "existing", customerId: "", name: "", taxKind: "vkn", taxNumber: "", taxOffice: "", phone: "" });
  const [groups, setGroups] = useState<any[] | false | null>(null);
  const [q, setQ] = useState("");
  const term = useDebounce(q.trim(), 300);
  const [found, setFound] = useState<any[]>([]);
  const [picked, setPicked] = useState<any>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const set = (patch: Partial<InviteForm>) => setF((x) => ({ ...x, ...patch }));

  useEffect(() => {
    if (!token) return;
    request<any>("/settings/website/dealers/groups", { method: "GET" }, token)
      .then((g) => setGroups(Array.isArray(g?.items) ? g.items : []))
      .catch(() => setGroups(false));
  }, [token]);
  useEffect(() => {
    if (!token || f.mode !== "existing") return;
    let live = true;
    getParties(token, { search: term, role: "customer" })
      .then((r) => live && setFound(r.items.slice(0, 20)))
      .catch(() => live && setFound([]));
    return () => {
      live = false;
    };
  }, [token, term, f.mode]);

  const problem = inviteProblem(f);
  const groupOpts = groupOptions(groups, f.groupId || "", "").map(([id, label]) => ({ id, label }));

  const send = async () => {
    setTried(true);
    setError("");
    if (!token || problem || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const r = await request<any>("/settings/website/dealers/invites", { method: "POST", body: JSON.stringify(inviteBody(f)) }, token);
      toast(inviteResultText(r), r?.created === false ? "info" : "success");
      router.back();
    } catch (e: any) {
      setError(dealerMessage(e, "Davet gönderilemedi."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (!canManage(user, "customers")) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Bayi daveti" />
        <EmptyState icon={<UserIcon size={30} color={colors.textTertiary} />} title="Yetkiniz yok" description="Bayi davet etmek için müşteri yönetimi yetkisi gerekir." />
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="dealer-invite-screen">
      <StackHeader title="Bayi daveti" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <FormField
          testID="dealer-invite-email"
          label="Bayinin e-postası"
          value={f.email}
          onChangeText={(email) => set({ email })}
          placeholder="bayi@firma.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
          error={tried && problem === "Geçerli bir e-posta adresi girin." ? problem : undefined}
        />
        <OptionPicker
          testID="dealer-invite-group"
          label="Bayi grubu"
          value={groupOpts.find((o) => o.id === (f.groupId || "")) || groupOpts[0]}
          options={groupOpts}
          loading={groups === null}
          placeholder="Grup yok"
          onSelect={(o) => set({ groupId: o.id })}
        />
        <Text style={[type.caption, { color: colors.textTertiary, marginTop: -spacing.sm }]}>
          {groups === false ? "Bayi grupları yüklenemedi." : "Yeni cari ya da kendi fiyat listesi olmayan kart için fiyat kaynağı olan bir grup seçin."}
        </Text>

        <Text accessibilityRole="header" style={[type.headline, { color: colors.textPrimary, marginTop: spacing.sm }]}>Cari kartı</Text>
        <OptionChips testIDPrefix="dealer-invite-mode" options={MODES} value={f.mode} onChange={(mode) => set({ mode })} />
        {f.mode === "existing" ? (
          <>
            <SearchField testID="dealer-invite-search" inset={false} value={q} onChangeText={setQ} placeholder="Cari adı, vergi no ara" />
            <View style={{ gap: spacing.xs }}>
              {found.map((c) => {
                const on = f.customerId === String(c.id);
                return (
                  <PressableScale
                    key={c.id}
                    testID={`dealer-invite-cust-${c.id}`}
                    onPress={() => {
                      set({ customerId: String(c.id) });
                      setPicked(c);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.option, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.infoBg : colors.surface }]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      {c.email || c.tax_no ? <Text style={[type.caption, { color: colors.textSecondary }]}>{[c.tax_no, c.email].filter(Boolean).join(" · ")}</Text> : null}
                    </View>
                    {on ? <CheckIcon size={18} color={colors.primary} /> : null}
                  </PressableScale>
                );
              })}
              {!found.length ? <Text style={[type.footnote, { color: colors.textTertiary }]}>Cari bulunamadı.</Text> : null}
            </View>
            {tried && problem === "Davet edilecek cari kartını seçin." ? <Text style={[type.footnote, { color: colors.error }]}>{problem}</Text> : null}
            {picked ? <Text style={[type.caption, { color: colors.textTertiary }]}>{`Seçilen: ${picked.name}`}</Text> : null}
          </>
        ) : (
          <>
            <FormField
              testID="dealer-invite-name"
              label="Cari adı / unvan"
              value={f.name || ""}
              onChangeText={(name) => set({ name })}
              maxLength={200}
              error={tried && problem === "Cari adı 2–200 karakter olmalı." ? problem : undefined}
            />
            <OptionChips testIDPrefix="dealer-invite-taxkind" options={TAX_KINDS} value={(f.taxKind || "vkn") as "vkn" | "tckn"} onChange={(taxKind) => set({ taxKind })} />
            <FormField
              testID="dealer-invite-taxno"
              label={f.taxKind === "tckn" ? "TC kimlik no (isteğe bağlı)" : "Vergi no (isteğe bağlı)"}
              value={f.taxNumber || ""}
              onChangeText={(t) => set({ taxNumber: t.replace(/\D/g, "").slice(0, 11) })}
              keyboardType="number-pad"
              maxLength={11}
              error={tried && problem === "Vergi kimlik numarasını kontrol edin." ? problem : undefined}
            />
            <FormField testID="dealer-invite-taxoffice" label="Vergi dairesi (isteğe bağlı)" value={f.taxOffice || ""} onChangeText={(taxOffice) => set({ taxOffice })} maxLength={120} />
            <FormField testID="dealer-invite-phone" label="Telefon (isteğe bağlı)" value={f.phone || ""} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" maxLength={20} />
          </>
        )}
        {error ? (
          <View testID="dealer-invite-error" accessibilityRole="alert" style={[styles.note, { backgroundColor: colors.errorBg }]}>
            <Text style={[type.footnote, { color: colors.textPrimary }]}>{error}</Text>
          </View>
        ) : null}
        <Button testID="dealer-invite-send" label="Daveti gönder" busy={busy} onPress={send} style={{ marginTop: spacing.sm }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  option: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5 },
  note: { padding: spacing.sm, borderRadius: radius.md },
});
