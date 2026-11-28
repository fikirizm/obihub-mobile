// Bayi başvurusu (B2B faz 2 §5.3): başvuru bilgileri, cari seçimi (öneriler ya da yeni cari), bayi grubu, Onayla / Reddet.
// Varsayılan seçim güvenlik kuralıyla (src/dealer defaultChoice): üyenin kartı ya da e-postası birebir eşleşen kart; yoksa yeni cari.
import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { request } from "../../src/api";
import {
  approveBody,
  choiceWarning,
  dealerMessage,
  defaultChoice,
  groupOptions,
  newAllowed,
  rejectProblem,
  suggestionLabel,
  type Choice,
  type Suggestion,
} from "../../src/dealer";
import { EmptyState } from "../../src/components/EmptyState";
import { CheckIcon, UserIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { OptionPicker } from "../../src/components/OptionPicker";
import { FormSkeleton } from "../../src/components/Skeleton";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { Card, ListRow, SectionTitle } from "../../src/ui/ListRow";

const BASE = "/settings/website/dealers";

export default function DealerApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [app, setApp] = useState<any>(null);
  const [failed, setFailed] = useState("");
  const [groups, setGroups] = useState<any[] | false | null>(null);
  const [choice, setChoice] = useState<Choice>({ mode: "new", customerId: "", groupId: "" });
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const mayManage = canManage(user, "customers");

  useEffect(() => {
    if (!token || !id) return;
    let live = true;
    request<any>(`${BASE}/applications/${encodeURIComponent(id)}`, { method: "GET" }, token)
      .then((a) => {
        if (!live) return;
        setApp(a);
        setChoice(defaultChoice(a, a?.suggestions || []));
      })
      .catch((e) => live && setFailed(dealerMessage(e, "Başvuru okunamadı.")));
    request<any>(`${BASE}/groups`, { method: "GET" }, token)
      .then((g) => live && setGroups(Array.isArray(g?.items) ? g.items : []))
      .catch(() => live && setGroups(false));
    return () => {
      live = false;
    };
  }, [token, id]);

  const suggestions: Suggestion[] = Array.isArray(app?.suggestions) ? app.suggestions : [];
  const sel = choice.mode === "existing" ? suggestions.find((x) => x.customer_id === choice.customerId) : null;
  const warn = choiceWarning(app, sel, choice.groupId);
  const groupOpts = groupOptions(groups, choice.groupId, "").map(([gid, label]) => ({ id: gid, label }));
  const decided = app && app.status !== "pending";

  const act = async (kind: "approve" | "reject") => {
    if (!token || !app || lock.current) return;
    setError("");
    if (kind === "reject") {
      const p = rejectProblem(reason);
      if (p) return setError(p);
      if (!(await confirm({ title: "Başvuru reddedilsin mi?", message: `${app.company_title || app.member_email}\nBaşvurana ret e-postası gönderilir.`, confirmLabel: "Reddet", destructive: true })))
        return;
    } else if (
      !(await confirm({
        title: "Başvuru onaylansın mı?",
        message: `${app.company_title || app.member_email}\n${choice.mode === "new" ? "Başvuru bilgileriyle yeni cari açılır." : `Mevcut cari: ${sel?.name || ""}`}`,
        confirmLabel: "Onayla",
      }))
    )
      return;
    lock.current = true;
    setBusy(kind);
    try {
      const body = kind === "approve" ? approveBody(choice) : { reason: reason.trim() };
      await request<any>(`${BASE}/applications/${encodeURIComponent(app.id)}/${kind}`, { method: "POST", body: JSON.stringify(body) }, token);
      toast(kind === "approve" ? "Başvuru onaylandı; bayi hesabı açıldı." : "Başvuru reddedildi.", "success");
      router.back();
    } catch (e: any) {
      setError(dealerMessage(e, kind === "approve" ? "Başvuru onaylanamadı." : "Başvuru reddedilemedi.", { approval: true }));
    } finally {
      lock.current = false;
      setBusy("");
    }
  };

  if (failed) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Bayi başvurusu" />
        <EmptyState icon={<UserIcon size={30} color={colors.error} />} title="Başvuru açılamadı" description={failed} />
      </View>
    );
  }
  if (!app) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Bayi başvurusu" />
        <FormSkeleton fields={4} label="Başvuru yükleniyor" />
      </View>
    );
  }

  const Option = ({ testID, title, sub, note, selected, disabled, onPress }: any) => (
    <PressableScale
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={[
        styles.option,
        { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.infoBg : colors.surface, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {sub ? <Text style={[type.caption, { color: colors.textSecondary }]}>{sub}</Text> : null}
        {note ? <Text style={[type.caption, { color: colors.textTertiary }]}>{note}</Text> : null}
      </View>
      {selected ? <CheckIcon size={18} color={colors.primary} /> : null}
    </PressableScale>
  );

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="dealer-application-screen">
      <StackHeader title="Bayi başvurusu" subtitle={app.company_title || undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge }} keyboardShouldPersistTaps="handled">
        <SectionTitle title="Başvuru" />
        <Card style={styles.block}>
          <ListRow title="Firma" trailing={<Text style={[type.callout, { color: colors.textSecondary, flexShrink: 1 }]}>{app.company_title || "-"}</Text>} />
          <ListRow divider title="Web üyesi" subtitle={[app.member_email, app.member_name].filter(Boolean).join(" · ")} />
          {app.tax_number ? <ListRow divider title={app.tax_kind === "tckn" ? "TCKN" : "VKN"} subtitle={[app.tax_number, app.tax_office].filter(Boolean).join(" · ")} /> : null}
          {app.contact_name || app.phone ? <ListRow divider title="İletişim" subtitle={[app.contact_name, app.phone].filter(Boolean).join(" · ")} /> : null}
          {app.note ? <ListRow divider title="Not" subtitle={app.note} /> : null}
        </Card>

        {decided ? (
          <Text style={[type.footnote, styles.block, { color: colors.textSecondary, marginTop: spacing.md }]}>Bu başvuru zaten sonuçlandırıldı.</Text>
        ) : (
          <>
            <SectionTitle title="Cari kartı" />
            <View style={styles.options}>
              {suggestions.map((x) => (
                <Option
                  key={x.customer_id}
                  testID={`dealer-sugg-${x.customer_id}`}
                  title={x.name || "Cari"}
                  sub={[suggestionLabel(x), x.tax_no, x.email].filter(Boolean).join(" · ")}
                  note={x.price_list_name ? `Fiyat listesi: ${x.price_list_name}${x.price_list_currency && x.price_list_currency !== "TRY" ? ` (${x.price_list_currency})` : ""}` : undefined}
                  selected={choice.mode === "existing" && choice.customerId === x.customer_id}
                  disabled={x.bound_to_other_member}
                  onPress={() => setChoice({ mode: "existing", customerId: x.customer_id, groupId: String(x.website_dealer_group_id || choice.groupId || "") })}
                />
              ))}
              <Option
                testID="dealer-sugg-new"
                title="Başvuru bilgileriyle yeni cari aç"
                sub={newAllowed(suggestions) ? "Fiyat kaynağı olan bir bayi grubu seçin." : "Bu üyenin mevcut bayi kartı var; yeni cari açılamaz."}
                selected={choice.mode === "new"}
                disabled={!newAllowed(suggestions)}
                onPress={() => setChoice({ ...choice, mode: "new", customerId: "" })}
              />
            </View>
            <View style={styles.block}>
              <OptionPicker
                testID="dealer-app-group"
                label="Bayi grubu"
                value={groupOpts.find((o) => o.id === choice.groupId) || groupOpts[0]}
                options={groupOpts}
                loading={groups === null}
                placeholder="Grup yok"
                onSelect={(o) => setChoice({ ...choice, groupId: o.id })}
              />
            </View>
            {warn ? (
              <View testID="dealer-app-warning" style={[styles.note, { backgroundColor: colors.warningBg }]}>
                <Text style={[type.footnote, { color: colors.textPrimary }]}>{warn}</Text>
              </View>
            ) : null}
            {rejecting ? (
              <View style={[styles.block, { marginTop: spacing.md }]}>
                <FormField testID="dealer-reject-reason" label="Ret gerekçesi (isteğe bağlı)" value={reason} onChangeText={setReason} placeholder="Başvurana e-postayla iletilir" multiline maxLength={500} />
              </View>
            ) : null}
            {error ? (
              <Text testID="dealer-app-error" accessibilityRole="alert" style={[type.footnote, styles.block, { color: colors.error, marginTop: spacing.md }]}>
                {error}
              </Text>
            ) : null}
            {mayManage ? (
              <View style={[styles.actions, styles.block]}>
                {rejecting ? (
                  <>
                    <Button variant="secondary" label="Vazgeç" disabled={Boolean(busy)} onPress={() => setRejecting(false)} style={{ flex: 1 }} />
                    <Button testID="dealer-reject-confirm" variant="destructive" label="Reddet" busy={busy === "reject"} disabled={Boolean(busy)} onPress={() => act("reject")} style={{ flex: 1 }} />
                  </>
                ) : (
                  <>
                    <Button testID="dealer-reject" variant="secondary" label="Reddet" disabled={Boolean(busy)} onPress={() => setRejecting(true)} style={{ flex: 1 }} />
                    <Button testID="dealer-approve" label="Onayla" busy={busy === "approve"} disabled={Boolean(busy)} onPress={() => act("approve")} style={{ flex: 1 }} />
                  </>
                )}
              </View>
            ) : (
              <Text style={[type.footnote, styles.block, { color: colors.textSecondary, marginTop: spacing.md }]}>Bayi onaylama yetkiniz yok.</Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  options: { marginHorizontal: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  option: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5 },
  note: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.sm, borderRadius: radius.md },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
});
