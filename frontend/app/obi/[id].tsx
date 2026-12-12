// "Obi'ye Sor" sohbeti — id "new" yeni sohbet, diğerleri GET /obi/conversations/{id}. Mesaj POST /obi/chat (düz yanıt; akış yok).
// Obi çözemezse / hak biterse destek talebine aktarma: POST /{id}/ticket-draft → düzenlenebilir taslak → POST /{id}/ticket.
// Kullanıcı kararı 29 Kas: Panel kartı + Menü girişi; sekmeler değişmez. Web: components/obi/ObiChat.jsx. Kurallar: src/obi.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import {
  applyReply,
  articleTitles,
  canSend,
  chatBody,
  chatPath,
  convPath,
  draftForm,
  draftPath,
  errorView,
  loadedView,
  mobileLabel,
  mobileRoute,
  recordLinks,
  segments,
  statusPath,
  statusView,
  ticketBody,
  ticketPath,
  validateDraft,
  type DraftForm,
  type ObiMessage,
} from "../../src/obi";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, type } from "../../src/theme/tokens";
import { PressableScale } from "../../src/components/KPICard";
import { Note } from "../../src/components/sms/SmsParts";
import { Button, ButtonGroup } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup } from "../../src/ui/ListRow";

const AVATAR = require("../../assets/obihub/obi-3b-yuz.png");
const HERO = require("../../assets/obihub/obi-3b-selam.png");
const VERSION = String(Constants.expoConfig?.version || "");

export default function ObiChatScreen() {
  const param = String(useLocalSearchParams<{ id: string }>().id || "new");
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState(() => statusView(null));
  const [convId, setConvId] = useState<string | null>(param === "new" ? null : param);
  const [messages, setMessages] = useState<ObiMessage[]>([]);
  const [loading, setLoading] = useState(param !== "new");
  const [loadError, setLoadError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [turnsLeft, setTurnsLeft] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [suggest, setSuggest] = useState("");
  const [note, setNote] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [ticket, setTicket] = useState<{ code: string; id: string } | null>(null);
  const [draft, setDraft] = useState<DraftForm | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState("");
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!token) return;
    request<any>(statusPath, { method: "GET" }, token)
      .then((s) => setStatus(statusView(s)))
      .catch(() => {});
  }, [token]);

  const load = useCallback(async () => {
    if (!token || !convId) return;
    setLoading(true);
    try {
      const v = loadedView(await request<any>(convPath(convId), { method: "GET" }, token));
      setMessages(v.messages);
      setTurnsLeft(v.turnsLeft);
      setLocked(v.locked);
      setSuggest(v.suggest);
      setTicket(v.ticket);
      setLoadError("");
    } catch (e: any) {
      setLoadError(Number(e?.status) === 404 ? "Sohbet bulunamadı ya da süresi doldu." : e?.message || "Sohbet yüklenemedi.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  useEffect(() => {
    if (param !== "new") load();
  }, [param, load]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const h = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(h);
  }, [cooldown]);

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!token || sending || locked || cooldown > 0 || !canSend(text, status.maxChars, turnsLeft)) return;
    setSending(true);
    setNote("");
    setInput("");
    setMessages((m) => [...m, { id: `pending-${Date.now()}`, role: "user", content: text, pending: true }]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const r = await request<any>(chatPath, { method: "POST", body: JSON.stringify(chatBody(text, convId, VERSION)) }, token);
      const v = applyReply(messages, r);
      setMessages(v.messages);
      if (v.conversationId) setConvId(v.conversationId);
      setTurnsLeft(v.turnsLeft);
      setLocked(v.locked);
      setSuggest(v.suggest || (v.locked ? "Bu sohbette mesaj hakkı doldu." : ""));
      request<any>(statusPath, { method: "GET" }, token).then((st) => setStatus(statusView(st))).catch(() => {});
    } catch (e: any) {
      const v = errorView(e);
      setMessages((m) => m.filter((x) => !x.pending));
      if (v.keepInput) setInput(text);
      setNote(v.text);
      if (v.locked) setLocked(true);
      if (v.suggest) setSuggest(v.suggest);
      if (v.cooldown) setCooldown(v.cooldown);
    } finally {
      setSending(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    }
  };

  const openDraft = async () => {
    if (!token || !convId || draftBusy) return;
    setDraftBusy(true);
    setDraftError("");
    try {
      setDraft(draftForm(await request<any>(draftPath(convId), { method: "POST", body: "{}" }, token)));
    } catch {
      // Taslak alınamazsa boş form: kullanıcı kendisi yazar (konuşma yine talebe eklenir).
      setDraft(draftForm(null));
    } finally {
      setDraftBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    }
  };
  const submitTicket = async () => {
    if (!token || !convId || !draft || draftBusy) return;
    const err = validateDraft(draft);
    if (err) return setDraftError(err);
    setDraftBusy(true);
    try {
      const r = await request<any>(ticketPath(convId), { method: "POST", body: JSON.stringify(ticketBody(draft, VERSION)) }, token);
      setTicket({ code: String(r?.ticket_code || ""), id: String(r?.ticket_id || "") });
      setDraft(null);
      setSuggest("");
      toast("Destek talebiniz oluşturuldu.", "success");
    } catch (e: any) {
      if (e?.code === "obi_ticket_exists") {
        setTicket({ code: String(e?.data?.ticket_code || ""), id: String(e?.data?.ticket_id || "") });
        setDraft(null);
        setSuggest("");
      } else setDraftError(e?.message || "Destek talebi oluşturulamadı.");
    } finally {
      setDraftBusy(false);
    }
  };

  const Body = ({ text, mine }: { text: string; mine: boolean }) => (
    <Text style={[type.body, { color: mine ? colors.onPrimary : colors.textPrimary }]}>
      {segments(text).map((s, i) => {
        const to = s.type === "link" ? mobileRoute(s.value) : null;
        return to ? (
          <Text key={i} accessibilityRole="link" onPress={() => router.push(to as any)} style={{ color: mine ? colors.onPrimary : colors.primary, fontWeight: "600", textDecorationLine: "underline" }}>
            {mobileLabel(s.value)}
          </Text>
        ) : (
          <Text key={i}>{s.value}</Text>
        );
      })}
    </Text>
  );

  const empty = !loading && !loadError && messages.length === 0;
  const blocked = locked || Boolean(ticket);
  const sendable = canSend(input, status.maxChars, turnsLeft) && !sending && !blocked && cooldown <= 0;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="obi-chat">
      <StackHeader
        title="Obi'ye Sor"
        subtitle={status.usage || "Yapay zekâ destek asistanı"}
        right={<Button testID="obi-history" size="sm" variant="secondary" label="Geçmiş" onPress={() => router.push("/obi" as any)} />}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl }} keyboardShouldPersistTaps="handled">
          {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} /> : null}
          {loadError ? <Note tone="error">{loadError}</Note> : null}
          {empty ? (
            <View style={styles.hero} testID="obi-empty">
              <Image source={HERO} style={styles.heroImg} resizeMode="contain" accessibilityIgnoresInvertColors />
              <Text style={[type.title, { color: colors.textPrimary, textAlign: "center" }]}>Merhaba, ben Obi</Text>
              <Text style={[type.callout, { color: colors.textSecondary, textAlign: "center" }]}>{status.greeting.replace(/^Merhaba, ben Obi\.\s*/, "")}</Text>
              {!status.available ? <Note tone="info">Obi şu an yanıt veremiyor. Yazdıklarınızı destek ekibine aktarabilirsiniz.</Note> : null}
              <View style={styles.starters}>
                {status.starters.map((s) => (
                  <PressableScale
                    key={s}
                    testID={`obi-starter-${s.slice(0, 12)}`}
                    onPress={() => send(s)}
                    style={[styles.starter, { backgroundColor: colors.surface }]}
                  >
                    <Text style={[type.callout, { color: colors.textPrimary }]}>{s}</Text>
                  </PressableScale>
                ))}
              </View>
            </View>
          ) : null}

          {messages.map((m) => {
            const mine = m.role === "user";
            const arts = mine ? [] : articleTitles(m);
            const links = mine ? [] : recordLinks(m);
            return (
              <View key={m.id} style={[styles.row, mine ? styles.rowMine : null]} testID={mine ? "obi-msg-user" : "obi-msg-obi"}>
                {!mine ? <View style={[styles.avatarTile, { backgroundColor: colors.primarySoft }]}><Image source={AVATAR} style={styles.avatar} accessibilityLabel="Obi" /></View> : null}
                <View
                  style={[
                    styles.bubble,
                    mine
                      ? { backgroundColor: colors.primary, borderBottomRightRadius: 6, opacity: m.pending ? 0.7 : 1 }
                      : { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
                  ]}
                >
                  <Body text={m.content} mine={mine} />
                  {arts.length ? <Text style={[type.caption, { color: colors.textTertiary, marginTop: 6 }]}>{`İlgili yardım: ${arts.join(" · ")}`}</Text> : null}
                  {links.map((l) => (
                    <Button key={l.title} testID="obi-record-link" size="sm" variant="secondary" label={l.title} onPress={() => router.push(l.to as any)} style={{ marginTop: spacing.xs }} />
                  ))}
                </View>
              </View>
            );
          })}
          {sending ? (
            <View style={styles.row}>
              <View style={[styles.avatarTile, { backgroundColor: colors.primarySoft }]}><Image source={AVATAR} style={styles.avatar} accessibilityLabel="Obi" /></View>
              <View style={[styles.bubble, { backgroundColor: colors.surface }]}>
                <Text style={[type.callout, { color: colors.textTertiary }]}>Obi yazıyor…</Text>
              </View>
            </View>
          ) : null}

          {note ? <Note tone="warning" testID="obi-note">{cooldown > 0 ? `${note} (${cooldown} sn)` : note}</Note> : null}
          {ticket ? (
            <LineGroup style={{ marginHorizontal: 0 }}>
              <View style={{ padding: spacing.md, gap: spacing.xs }} testID="obi-ticket">
                <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{`Destek talebi açıldı${ticket.code ? ` · ${ticket.code}` : ""}`}</Text>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>Bu sohbet talebe eklendi; destek ekibi yazışmayı görebilir.</Text>
                {ticket.id ? <Button size="sm" variant="secondary" label="Talebi aç" onPress={() => router.push({ pathname: "/support/[id]", params: { id: ticket.id } } as any)} /> : null}
              </View>
            </LineGroup>
          ) : suggest && convId && !draft ? (
            <LineGroup style={{ marginHorizontal: 0 }}>
              <View style={{ padding: spacing.md, gap: spacing.sm }} testID="obi-suggest">
                <Text style={[type.callout, { color: colors.textPrimary }]}>{suggest}</Text>
                <Button testID="obi-ticket-open" size="sm" label="Destek talebi oluştur" busy={draftBusy} onPress={openDraft} />
              </View>
            </LineGroup>
          ) : null}
          {draft ? (
            <LineGroup style={{ marginHorizontal: 0 }}>
              <View style={{ padding: spacing.md, gap: spacing.sm }} testID="obi-draft">
                <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Destek talebi</Text>
                <FormField testID="obi-draft-subject" label="Konu" value={draft.subject} maxLength={200} onChangeText={(v) => (setDraft({ ...draft, subject: v }), setDraftError(""))} />
                <FormField
                  testID="obi-draft-message"
                  label="Mesaj"
                  value={draft.message}
                  maxLength={2000}
                  multiline
                  hint="Obi ile yaptığınız konuşma talebe kendiliğinden eklenir."
                  onChangeText={(v) => (setDraft({ ...draft, message: v }), setDraftError(""))}
                />
                {draftError ? <Text style={[type.caption, { color: colors.error }]}>{draftError}</Text> : null}
                <ButtonGroup style={{ flexDirection: "row", gap: spacing.sm }}>
                  <Button variant="secondary" label="Vazgeç" onPress={() => (setDraft(null), setDraftError(""))} />
                  <Button testID="obi-ticket-send" label="Gönder" busy={draftBusy} onPress={submitTicket} />
                </ButtonGroup>
              </View>
            </LineGroup>
          ) : null}
        </ScrollView>

        <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <TextInput
            testID="obi-input"
            value={input}
            onChangeText={setInput}
            editable={!blocked}
            multiline
            maxLength={status.maxChars}
            placeholder={blocked ? (ticket ? "Talep açıldı; yeni sohbet başlatabilirsiniz." : "Bu sohbette mesaj hakkı doldu.") : "Sorunuzu yazın…"}
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, type.body, { color: colors.textPrimary, backgroundColor: colors.surfaceMuted }]}
            accessibilityLabel="Obi'ye mesaj"
          />
          <Button testID="obi-send" label={sending ? "…" : "Gönder"} disabled={!sendable} onPress={() => send()} />
        </View>
        {turnsLeft !== null && turnsLeft <= 5 && !blocked ? (
          <Text style={[type.caption, { color: colors.textTertiary, textAlign: "center", backgroundColor: colors.surface, paddingBottom: 4 }]}>{`Bu sohbette ${turnsLeft} mesaj hakkı kaldı`}</Text>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  hero: { alignItems: "center", gap: spacing.sm, paddingTop: spacing.md },
  heroImg: { width: 140, height: 210 },
  starters: { alignSelf: "stretch", gap: spacing.xs, marginTop: spacing.sm },
  starter: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 44, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "flex-end", gap: spacing.xs, maxWidth: "100%" },
  rowMine: { justifyContent: "flex-end" },
  avatarTile: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  avatar: { width: 30, height: 21 },
  bubble: { maxWidth: "82%", borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingTop: 11, paddingBottom: 11 },
});
