// Ürün yorumları (T-0228; web Ayarlar › Web sitesi › Yorumlar). Sekmeler Onay bekleyen · Yayında · Gizli · Tümü, sayfalama
// ("Daha fazla"); satıra dokununca ayrıntı penceresi: tam metin, Onayla / Reddet (gizle), mağaza yanıtı. Yetkisizde salt okunur.
// Yazmalar revizyonlu; 409'da liste ve açık yorum güncellenir, hata pencerede kalır. Kurallar: src/web-reviews.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthProvider";
import { canModerateReviews } from "../../src/auth/permissions";
import { request } from "../../src/api";
import {
  dateText,
  DONE,
  errorText,
  isConflict,
  listPath,
  REPLY_MAX,
  replyBody,
  replyPath,
  stars,
  STATUS,
  statusActions,
  statusBody,
  statusPath,
  tabCount,
  TABS,
  type ReviewStatus,
} from "../../src/web-reviews";
import { EmptyState } from "../../src/components/EmptyState";
import { AlertIcon, InboxIcon } from "../../src/components/Icons";
import { FormSkeleton } from "../../src/components/Skeleton";
import { StatusBadge } from "../../src/components/StatusBadge";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, ListRow } from "../../src/ui/ListRow";
import { Sheet } from "../../src/ui/Sheet";
import { Notice, UnderlineTabs } from "../../src/ui/Studio";

export default function WebReviewsScreen() {
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const mayWrite = canModerateReviews(user);
  const [tab, setTab] = useState<string>("pending");
  const [data, setData] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<any>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState("");
  const [writeError, setWriteError] = useState("");
  const seq = useRef(0);
  const lock = useRef(false);

  const load = useCallback(
    async (nextPage = 1) => {
      if (!token) return null;
      const my = ++seq.current;
      if (nextPage > 1) setMore(true);
      try {
        const d = await request<any>(listPath(tab, nextPage), { method: "GET" }, token);
        if (my !== seq.current) return null;
        const rows: any[] = Array.isArray(d?.items) ? d.items : [];
        setData(d);
        setItems((prev) => (nextPage > 1 ? [...prev, ...rows] : rows));
        setPage(nextPage);
        setError("");
        return rows;
      } catch (e: any) {
        if (my !== seq.current) return null;
        setError(Number(e?.status) === 403 ? "Yorumları görme yetkiniz yok." : errorText(e, "Yorumlar yüklenemedi."));
        return null;
      } finally {
        if (my === seq.current) {
          setRefreshing(false);
          setMore(false);
        }
      }
    },
    [token, tab]
  );
  useEffect(() => {
    setData(null);
    setItems([]);
    load(1);
  }, [load]);

  const show = (r: any) => {
    setOpen(r);
    setReply(r.reply?.text || "");
    setWriteError("");
  };
  const close = () => {
    if (!lock.current) setOpen(null);
  };

  // 409: yorum başka yerde değişti. Durumu değişmiş olabileceğinden güncel hali "Tümü" listesinde aranır; yazılan yanıt korunur.
  const refreshOpen = async (id: string) => {
    try {
      const all = await request<any>(listPath("all", 1), { method: "GET" }, token!);
      const fresh = (all?.items || []).find((x: any) => x.id === id);
      if (fresh) setOpen(fresh);
    } catch {
      // Liste aşağıda yine yenilenir.
    }
  };

  const write = async (key: string, run: () => Promise<any>, done: string, fallback: string) => {
    if (!token || !open || lock.current) return;
    lock.current = true;
    setBusy(key);
    setWriteError("");
    try {
      const out = await run();
      if (out?.review) {
        setOpen(out.review);
        setReply(out.review.reply?.text || "");
      }
      toast(done, "success");
      if (key !== "reply") setOpen(null);
      await load(1);
    } catch (e: any) {
      setWriteError(errorText(e, fallback));
      if (isConflict(e)) await refreshOpen(open.id);
      await load(1);
    } finally {
      lock.current = false;
      setBusy("");
    }
  };

  const setStatus = (to: ReviewStatus) =>
    write(to, () => request<any>(statusPath(open.id), { method: "POST", body: JSON.stringify(statusBody(to, open)) }, token!), DONE[to], "Yorum güncellenemedi.");
  const saveReply = () =>
    write(
      "reply",
      () => request<any>(replyPath(open.id), { method: "PUT", body: JSON.stringify(replyBody(reply, open)) }, token!),
      reply.trim() ? "Yanıt kaydedildi" : "Yanıt kaldırıldı",
      "Yanıt kaydedilemedi."
    );

  const totalPages = Number(data?.pages) || 1;
  const savedReply = String(open?.reply?.text || "");
  const replyChanged = reply.trim() !== savedReply;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="reviews-screen">
      <StackHeader title="Ürün yorumları" subtitle="Web mağazası" />
      <UnderlineTabs
        value={tab}
        onChange={setTab}
        items={TABS.map((t) => ({ key: t.id, label: t.label, testID: `reviews-tab-${t.id}`, count: data ? tabCount(data.counts, t.id) || null : null }))}
      />
      {data === null && !error ? (
        <FormSkeleton fields={4} label="Yorumlar yükleniyor" />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(1);
              }}
              tintColor={colors.primary}
            />
          }
        >
          {!mayWrite ? <Notice testID="reviews-readonly" tone="warn" last text="Yorumları yönetme yetkiniz yok; bu ekran salt okunur." /> : null}
          {error ? (
            <EmptyState icon={<AlertIcon size={30} color={colors.error} />} title="Yorumlar yüklenemedi" description={error} actionLabel="Tekrar dene" onAction={() => load(1)} />
          ) : !items.length ? (
            <EmptyState
              icon={<InboxIcon size={30} color={colors.textTertiary} />}
              title={tab === "pending" ? "Onay bekleyen yorum yok" : "Henüz yorum yok"}
              description="Web müşterileriniz ürün sayfalarından yorum yazdığında burada listelenir."
            />
          ) : (
            <LineGroup>
              {items.map((r, i) => (
                <ListRow
                  key={r.id}
                  divider={i > 0}
                  testID={`review-${r.id}`}
                  title={r.product_name || "Ürün artık katalogda yok"}
                  subtitle={[r.title, r.body].filter(Boolean).join(" · ")}
                  meta={`${stars(r.rating)}  ${r.author_name || "Müşteri"} · ${dateText(r.created_at)}${r.reply ? " · Yanıtlandı" : ""}`}
                  trailing={tab === "all" ? <StatusBadge label={STATUS[r.status]?.label || r.status} kind={STATUS[r.status]?.kind} size="sm" plain /> : undefined}
                  chevron
                  onPress={() => show(r)}
                />
              ))}
            </LineGroup>
          )}
          {!error && page < totalPages ? (
            more ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
            ) : (
              <Button testID="reviews-more" variant="ghost" label="Daha fazla göster" onPress={() => load(page + 1)} />
            )
          ) : null}
        </ScrollView>
      )}

      <Sheet testID="review-sheet" visible={Boolean(open)} title={open?.title || "Yorum"} sub={open?.product_name || undefined} onClose={close}>
        {open ? (
          <View style={styles.detail}>
            <View style={styles.row}>
              <Text style={[type.callout, { color: colors.textPrimary }]} accessibilityLabel={`5 üzerinden ${open.rating} yıldız`}>
                {stars(open.rating)}
              </Text>
              <StatusBadge label={STATUS[open.status]?.label || open.status} kind={STATUS[open.status]?.kind} size="sm" />
            </View>
            <Text testID="review-body" style={[type.body, { color: colors.textPrimary }]}>
              {open.body}
            </Text>
            <Text style={[type.footnote, { color: colors.textSecondary }]}>
              {[open.author_name || "Müşteri", open.verified_buyer ? "Doğrulanmış alıcı" : "Siparişi doğrulanmadı", dateText(open.created_at)].join(" · ")}
            </Text>
            {writeError ? <Notice testID="review-error" tone="bad" last text={writeError} /> : null}
            {mayWrite ? (
              <>
                {statusActions(open.status).map((a, i) => (
                  <Button
                    key={a.to}
                    testID={`review-to-${a.to}`}
                    variant={i === 0 ? "primary" : "secondary"}
                    label={a.label}
                    busy={busy === a.to}
                    disabled={Boolean(busy)}
                    onPress={() => setStatus(a.to)}
                  />
                ))}
                <FormField
                  testID="review-reply"
                  label="Mağaza yanıtı"
                  value={reply}
                  onChangeText={setReply}
                  multiline
                  maxLength={REPLY_MAX}
                  placeholder="Müşteriye teşekkür edin ya da sorusunu yanıtlayın"
                  hint={`${reply.length}/${REPLY_MAX} · ${open.status === "published" ? "Yanıt yorumun altında hemen görünür." : "Yanıt, yorum yayına alınınca görünür."}`}
                />
                <Button
                  testID="review-reply-save"
                  variant="secondary"
                  label={!reply.trim() && savedReply ? "Yanıtı kaldır" : "Yanıtı yayınla"}
                  busy={busy === "reply"}
                  disabled={Boolean(busy) || !replyChanged}
                  onPress={saveReply}
                />
              </>
            ) : savedReply ? (
              <Text style={[type.callout, { color: colors.textSecondary }]}>{`Mağaza yanıtı: ${savedReply}`}</Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  list: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge },
  detail: { gap: spacing.sm, paddingBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
