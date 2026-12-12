// Web Bayileri (B2B faz 2; web /panel/musteriler/web-bayileri). Sekmeler: Başvurular (bekleyen sayısı rozet) · Bayiler · Davetler.
// Uçlar /settings/website/dealers/{summary,applications,cards,invites,groups}; askıya al / sürdür / grup değiştir PUT /customers/{id}.
// can_read_people false ise kişisel veri listeleri gösterilmez. Grup düzenleme web'de. Kurallar: src/dealer.ts.
// NOT (28 Kas 2026): menüye bağlanmadı; yeri kullanıcı kararını bekliyor (PM önerisi Menü > Müşteriler altı).
import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { canManage } from "../../src/auth/permissions";
import { request } from "../../src/api";
import { cardStatus, dealerMessage, inviteStatus, pendingBadge } from "../../src/dealer";
import { EmptyState } from "../../src/components/EmptyState";
import { UserIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { Chip, ChipRow } from "../../src/ui/Chip";
import { useFeedback } from "../../src/ui/Feedback";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";

type Tab = "applications" | "cards" | "invites";
const BASE = "/settings/website/dealers";
const fmtDate = (s: unknown) => {
  const t = Date.parse(String(s || ""));
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 3 * 3600 * 1000);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
};

export default function DealersScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm, choose } = useFeedback();
  const [tab, setTab] = useState<Tab>("applications");
  const [summary, setSummary] = useState<any>(null);
  const [rows, setRows] = useState<any[] | null>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const mayManage = canManage(user, "customers");

  const load = useCallback(async () => {
    if (!token) return;
    setError("");
    try {
      const s = await request<any>(`${BASE}/summary`, { method: "GET" }, token);
      setSummary(s);
      request<any>(`${BASE}/groups`, { method: "GET" }, token)
        .then((g) => setGroups(Array.isArray(g?.items) ? g.items : []))
        .catch(() => setGroups([]));
      if (s?.can_read_people === false) return setRows([]);
      const path = tab === "applications" ? `${BASE}/applications?status=pending` : tab === "cards" ? `${BASE}/cards?status=all` : `${BASE}/invites?status=all`;
      const r = await request<any>(path, { method: "GET" }, token);
      setRows(Array.isArray(r?.items) ? r.items : []);
    } catch (e: any) {
      setRows([]);
      setError(dealerMessage(e, "Bayi bilgileri okunamadı."));
    } finally {
      setRefreshing(false);
    }
  }, [token, tab]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const cardAction = async (c: any) => {
    if (!token || !mayManage || busy) return;
    const act = await choose({
      title: c.name || "Bayi",
      options: [
        { value: c.status === "suspended" ? "resume" : "suspend", label: c.status === "suspended" ? "Bayiliği sürdür" : "Bayiliği askıya al" },
        { value: "group", label: "Grubu değiştir" },
      ],
    });
    if (!act) return;
    let patch: Record<string, unknown> | null = null;
    if (act === "group") {
      const g = await choose({
        title: "Bayi grubu",
        options: [{ value: "__none", label: "Grup yok" }, ...groups.filter((x) => x?.id).map((x) => ({ value: String(x.id), label: x.active === false ? `${x.name} (pasif)` : String(x.name) }))],
      });
      if (!g) return;
      patch = { website_dealer_group_id: g === "__none" ? "" : g };
    } else {
      const suspend = act === "suspend";
      const ok = await confirm({
        title: suspend ? "Bayilik askıya alınsın mı?" : "Bayilik sürdürülsün mü?",
        message: suspend ? `${c.name}: bayi fiyatları ve bayi siparişi kapanır; üye bağlantısı korunur.` : `${c.name}: bayi fiyatları yeniden açılır.`,
        confirmLabel: suspend ? "Askıya al" : "Sürdür",
        destructive: suspend,
      });
      if (!ok) return;
      patch = { website_dealer: !suspend };
    }
    setBusy(c.customer_id);
    try {
      await request<any>(`/customers/${encodeURIComponent(c.customer_id)}`, { method: "PUT", body: JSON.stringify(patch) }, token);
      toast("Bayi kartı güncellendi.", "success");
      load();
    } catch (e: any) {
      toast(dealerMessage(e, "Bayi kartı güncellenemedi."), "error");
    } finally {
      setBusy("");
    }
  };

  const inviteAction = async (iv: any) => {
    if (!token || !mayManage || busy || iv.status !== "pending") return;
    const act = await choose({
      title: iv.email,
      options: [
        { value: "resend", label: "Daveti yeniden gönder" },
        { value: "cancel", label: "Daveti iptal et" },
      ],
    });
    if (!act) return;
    if (act === "cancel" && !(await confirm({ title: "Davet iptal edilsin mi?", message: iv.email, confirmLabel: "İptal et", destructive: true }))) return;
    setBusy(iv.id);
    try {
      await request<any>(`${BASE}/invites/${encodeURIComponent(iv.id)}/${act}`, { method: "POST", body: "{}" }, token);
      toast(act === "cancel" ? "Davet iptal edildi." : "Davet yeniden gönderildi.", "success");
      load();
    } catch (e: any) {
      toast(dealerMessage(e, "İşlem tamamlanamadı."), "error");
    } finally {
      setBusy("");
    }
  };

  const pending = pendingBadge(summary);
  const people = summary?.can_read_people !== false;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="dealers-screen">
      <StackHeader
        title="Web Bayileri"
        subtitle={summary ? `${summary.dealers ?? 0} bayi · ${summary.groups ?? 0} grup` : undefined}
        right={
          mayManage && summary?.can_manage_dealers !== false ? (
            <Button testID="dealers-invite" size="sm" variant="ghost" label="Davet et" onPress={() => router.push({ pathname: "/dealers/invite" as any })} />
          ) : undefined
        }
      />
      <ChipRow>
        <Chip testID="dealers-tab-applications" label="Başvurular" count={pending || undefined} selected={tab === "applications"} onPress={() => setTab("applications")} />
        <Chip testID="dealers-tab-cards" label="Bayiler" selected={tab === "cards"} onPress={() => setTab("cards")} />
        <Chip testID="dealers-tab-invites" label="Davetler" selected={tab === "invites"} onPress={() => setTab("invites")} />
      </ChipRow>
      {rows === null ? (
        <FormSkeleton fields={4} label="Bayiler yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {error ? (
            <EmptyState icon={<UserIcon size={30} color={colors.error} />} title="Bayi bilgileri okunamadı" description={error} actionLabel="Tekrar dene" onAction={load} />
          ) : !people ? (
            <EmptyState
              icon={<UserIcon size={30} color={colors.textTertiary} />}
              title="Bayi listeleri gizli"
              description="Başvuru, davet ve bayi listeleri kişisel veri içerir; görmek için Müşteriler ya da Ayarlar yönetim yetkisi gerekir."
            />
          ) : !rows.length ? (
            <EmptyState
              icon={<UserIcon size={30} color={colors.textTertiary} />}
              title={tab === "applications" ? "Bekleyen başvuru yok" : tab === "cards" ? "Henüz bayi yok" : "Henüz davet yok"}
              description={
                tab === "applications"
                  ? "Mağazanızdan gelen bayi başvuruları burada onaylanır."
                  : tab === "cards"
                    ? "Başvuru onaylayarak ya da davet göndererek bayi ekleyin."
                    : "Davet et ile bayi davet edebilirsiniz."
              }
            />
          ) : tab === "applications" ? (
            <LineGroup>
              {rows.map((a, i) => (
                <View key={a.id} testID={`dealer-app-${a.id}`}>
                  <ListRow
                    divider={i > 0}
                    chevron
                    title={a.company_title || a.member_name || "Başvuru"}
                    subtitle={[a.member_email, a.tax_number ? `${String(a.tax_kind || "").toUpperCase()} ${a.tax_number}` : ""].filter(Boolean).join(" · ")}
                    meta={fmtDate(a.created_at)}
                    trailing={<StatusBadge label="İnceleme bekliyor" kind="warning" size="sm" />}
                    onPress={() => router.push({ pathname: "/dealers/[id]" as any, params: { id: a.id } })}
                  />
                </View>
              ))}
            </LineGroup>
          ) : tab === "cards" ? (
            <LineGroup>
              {rows.map((c, i) => {
                const st = cardStatus(c);
                return (
                  <View key={c.customer_id} testID={`dealer-card-${c.customer_id}`}>
                    <ListRow
                      divider={i > 0}
                      chevron={mayManage}
                      title={c.name || "Bayi"}
                      subtitle={[c.member_email, c.group_name ? `${c.group_name}${c.group_active === false ? " (pasif)" : ""}` : "Grup yok"].filter(Boolean).join(" · ")}
                      meta={busy === c.customer_id ? "Güncelleniyor…" : c.price_list_name ? `Liste: ${c.price_list_name}` : undefined}
                      trailing={<StatusBadge label={st.label} kind={st.kind} size="sm" />}
                      onPress={mayManage ? () => cardAction(c) : undefined}
                    />
                  </View>
                );
              })}
            </LineGroup>
          ) : (
            <LineGroup>
              {rows.map((iv, i) => {
                const st = inviteStatus(iv.status);
                return (
                  <View key={iv.id} testID={`dealer-invite-${iv.id}`}>
                    <ListRow
                      divider={i > 0}
                      chevron={mayManage && iv.status === "pending"}
                      title={iv.email}
                      subtitle={[iv.customer_name, iv.group_name].filter(Boolean).join(" · ")}
                      meta={busy === iv.id ? "İşleniyor…" : iv.status === "pending" && iv.expires_at ? `Son geçerlilik ${fmtDate(iv.expires_at)}` : fmtDate(iv.created_at)}
                      trailing={<StatusBadge label={st.label} kind={st.kind} size="sm" />}
                      onPress={mayManage && iv.status === "pending" ? () => inviteAction(iv) : undefined}
                    />
                  </View>
                );
              })}
            </LineGroup>
          )}
          {tab === "cards" && rows.length ? (
            <Text style={[type.caption, { color: colors.textTertiary, marginTop: spacing.sm }]}>Bayi gruplarının fiyat ve indirim ayarları web panelindedir.</Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.sm, paddingBottom: spacing.huge },
});
