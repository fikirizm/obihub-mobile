// Müşteri sorusu ayrıntısı ve cevap (Dalga 1B). Soru listeden taşınır (src/question-store; tekil GET ucu yok).
// Cevap alanı ve Gönder yalnız `can_answer === true` iken; diğer durumlarda sunucunun `status_label`'ı olduğu gibi yazılır.
// POST /marketplace-questions/{id}/answer {text}: "verifying" = gönderildi, pazaryeri onayı bekleniyor. Kurallar: src/marketplace-questions.ts.
import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { request } from "../../src/api";
import { answerError, answerMax, answerMeta, answerPath, answerProblem, answerResult, badgeView, canAnswer, dayText, productTitle, rulesText, safeUrl } from "../../src/marketplace-questions";
import { getQuestion, markQuestionsChanged } from "../../src/question-store";
import { EmptyState } from "../../src/components/EmptyState";
import { InboxIcon } from "../../src/components/Icons";
import { PlatformLogo } from "../../src/components/PlatformLogo";
import { StatusBadge } from "../../src/components/StatusBadge";
import { Note } from "../../src/components/sms/SmsParts";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup } from "../../src/ui/ListRow";

export default function QuestionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const q = getQuestion(String(id || ""));
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  if (!q) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Müşteri sorusu" />
        <EmptyState icon={<InboxIcon size={30} color={colors.textTertiary} />} title="Soru açılamadı" description="Soru listesine dönüp yeniden seçin." actionLabel="Listeye dön" onAction={() => router.back()} />
      </View>
    );
  }

  const b = badgeView(q);
  const may = canAnswer(q);
  const max = answerMax(q);
  const len = text.trim().length;
  const problem = answerProblem(text, q);
  const rule = rulesText(q.rules);
  const productUrl = safeUrl(q.product?.url);

  const send = async () => {
    setTried(true);
    setError("");
    if (!token || problem || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const r = await request<any>(answerPath(String(q.id)), { method: "POST", body: JSON.stringify({ text: text.trim() }) }, token);
      const res = answerResult(r);
      toast(res.text, res.kind);
      markQuestionsChanged();
      router.back();
    } catch (e: any) {
      const err = answerError(e);
      setError(err.text);
      if (err.reload) markQuestionsChanged();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.wrap, { backgroundColor: colors.background }]} behavior={Platform.OS === "ios" ? "padding" : undefined} testID="question-detail-screen">
      <StackHeader title="Müşteri sorusu" subtitle={[q.provider_label, q.status_label].filter(Boolean).join(" · ") || undefined} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <LineGroup style={styles.product}>
          <PlatformLogo provider={String(q.provider || "")} size="sm" />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>
              {productTitle(q)}
            </Text>
            {[q.order_number && q.product?.name ? `Sipariş ${q.order_number}` : "", q.product?.stock_code, q.product?.barcode].filter(Boolean).length ? (
              <Text style={[type.caption, { color: colors.textTertiary }]}>{[q.order_number && q.product?.name ? `Sipariş ${q.order_number}` : "", q.product?.stock_code, q.product?.barcode].filter(Boolean).join(" · ")}</Text>
            ) : null}
            {b.label ? (
              <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <StatusBadge label={b.label} kind={b.kind} size="sm" />
              </View>
            ) : null}
          </View>
        </LineGroup>
        {productUrl ? <Button testID="question-open-product" size="sm" variant="ghost" label="Ürünü pazaryerinde aç" onPress={() => Linking.openURL(productUrl)} /> : null}

        <View style={[styles.bubble, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="question-text">
          <Text style={[type.body, { color: colors.textPrimary }]}>{q.question}</Text>
          <Text style={[type.caption, { color: colors.textTertiary }]}>{[q.customer_name, dayText(q.created_at), q.subject].filter(Boolean).join(" · ")}</Text>
        </View>
        {q.status === "waiting" && q.answer_deadline ? (
          <Text style={[type.footnote, { color: colors.textSecondary }]}>{`${q.deadline_source === "estimated" ? "Tahmini son gün" : "Son gün"}: ${dayText(q.answer_deadline)}`}</Text>
        ) : null}
        {q.answer?.text ? (
          <View style={[styles.bubble, styles.answer, { backgroundColor: colors.infoBg, borderColor: colors.border }]} testID="question-answer">
            <Text style={[type.body, { color: colors.textPrimary }]}>{q.answer.text}</Text>
            <Text style={[type.caption, { color: colors.textTertiary }]}>{answerMeta(q.answer)}</Text>
          </View>
        ) : null}
        {q.answer_note ? (
          <Note tone="warning" testID="question-note">
            {q.answer_note}
          </Note>
        ) : null}

        {may ? (
          <View style={{ gap: spacing.xs }}>
            <FormField
              testID="question-answer-input"
              label="Cevabınız"
              value={text}
              onChangeText={(t) => {
                setText(t);
                if (error) setError("");
              }}
              placeholder="Müşteriye kısa ve net bir cevap yazın."
              multiline
              maxLength={max + 200}
              error={tried && problem ? problem : undefined}
            />
            <View style={styles.meta}>
              <Text style={[type.caption, { color: colors.textTertiary, flex: 1 }]}>{rule ? `${q.provider_label || "Kanal"}: ${rule}.` : ""}</Text>
              <Text style={[type.caption, { color: len > max ? colors.error : colors.textTertiary }]} testID="question-count">{`${len} / ${max}`}</Text>
            </View>
            {error ? (
              <Text testID="question-send-error" accessibilityRole="alert" style={[type.footnote, { color: colors.error }]}>
                {error}
              </Text>
            ) : null}
            <Button testID="question-send" label="Gönder" busy={busy} disabled={busy} onPress={send} style={{ marginTop: spacing.sm }} />
          </View>
        ) : q.status === "waiting" ? (
          <Text style={[type.footnote, { color: colors.textSecondary }]} testID="question-no-answer">Bu kanal soruların API ile cevaplanmasını desteklemiyor; cevabı pazaryeri panelinden yazın.</Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  product: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md },
  bubble: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs, marginRight: spacing.xl },
  answer: { marginRight: 0, marginLeft: spacing.xl },
  meta: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
