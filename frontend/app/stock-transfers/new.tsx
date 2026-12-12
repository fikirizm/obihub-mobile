// Yeni depolar arası transfer — POST /stock/transfers + Idempotency-Key (belirsiz sonuçta aynı anahtar ve gövdeyle yeniden gönderilir;
// ikinci fiş oluşmaz). Depolar GET /warehouses, ürünler GET /catalog/items?kind=goods&warehouse_id=<çıkış> (mevcut miktar `available`).
// Eksi stok engel değil, uyarıdır. Web: pages/stock/TransferFormPage.jsx. Kurallar: src/stock-transfer.ts.
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { newIdempotencyKey, request } from "../../src/api";
import { sendKeyedMoney } from "../../src/api-finans";
import {
  addLine,
  errorText,
  overAvailable,
  searchable,
  searchPath,
  transferBody,
  validate,
  warningsText,
  type TransferForm,
  type TransferLine,
} from "../../src/stock-transfer";
import { useDebounce } from "../../src/hooks/useDebounce";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, tabular, type } from "../../src/theme/tokens";
import { TrashIcon } from "../../src/components/Icons";
import { PressableScale } from "../../src/components/KPICard";
import { Note } from "../../src/components/sms/SmsParts";
import { Button } from "../../src/ui/Button";
import { useFeedback } from "../../src/ui/Feedback";
import { FormField, OptionChips } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup, SectionTitle } from "../../src/ui/ListRow";
import { SearchField } from "../../src/ui/SearchField";

const today = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10); // İstanbul günü

export default function NewStockTransferScreen() {
  const { token } = useAuth();
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [form, setForm] = useState<TransferForm>(() => ({ name: "Depo transferi", date: today(), from: "", to: "", note: "" }));
  const [lines, setLines] = useState<TransferLine[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string; is_default?: boolean }[] | null>(null);
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim(), 300);
  const [results, setResults] = useState<any[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const key = useRef(newIdempotencyKey("trf"));
  const lockedBody = useRef<any>(null);

  useEffect(() => {
    if (!token) return;
    request<any>("/warehouses?include_archived=0&with_totals=0", { method: "GET" }, token)
      .then((r) => {
        const list = (Array.isArray(r?.items) ? r.items : []).filter((w: any) => !w.archived);
        setWarehouses(list);
        const def = list.find((w: any) => w.is_default) || list[0];
        if (def) setForm((f) => (f.from ? f : { ...f, from: def.id }));
      })
      .catch(() => setWarehouses([]));
  }, [token]);
  useEffect(() => {
    if (!token || term.length < 2) return setResults([]);
    let alive = true;
    request<any>(searchPath(term, form.from), { method: "GET" }, token)
      .then((r) => alive && setResults(searchable(r?.items)))
      .catch(() => alive && setResults([]));
    return () => {
      alive = false;
    };
  }, [token, term, form.from]);

  const setField = (k: keyof TransferForm) => (v: string) => {
    if (locked) return;
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  // Çıkış deposu değişince satırlardaki mevcut miktar o depoya göre geçersizdir (web de yeniden okur); yeniden aramada güncellenir.
  const setFrom = (v: string) => {
    if (locked) return;
    setForm((f) => ({ ...f, from: v, to: f.to === v ? "" : f.to }));
    setLines((ls) => ls.map((l) => ({ ...l, available: null })));
    setErrors((e) => ({ ...e, from: "", to: "" }));
  };
  const patchLine = (i: number, qty: string) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, qty } : l)));

  const submit = async () => {
    if (!token || busy) return;
    let body = lockedBody.current;
    if (!body) {
      const e = validate(form, lines);
      setErrors(e);
      setFormError("");
      if (Object.keys(e).length) return toast(Object.values(e)[0], "error");
      body = transferBody(form, lines);
    }
    setBusy(true);
    const out = await sendKeyedMoney(
      () => request<any>("/stock/transfers", { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": key.current } }, token),
      () => confirm({ title: "Sonuç alınamadı", message: "Transfer kaydedilmiş olabilir. Yeniden gönderirseniz ikinci kez kaydedilmez.", confirmLabel: "Yeniden gönder" })
    );
    setBusy(false);
    if (out.ok) {
      const tr = out.result?.transfer;
      const warn = warningsText(out.result?.warnings, tr);
      toast(warn || "Transfer kaydedildi.", warn ? "info" : "success");
      if (tr?.id) router.replace({ pathname: "/stock-transfers/[id]", params: { id: String(tr.id) } } as any);
      else router.back();
      return;
    }
    if (out.uncertain) {
      lockedBody.current = body;
      setLocked(true);
      setFormError("Sonuç alınamadı. Bilgiler kilitlendi; aynı transferi yeniden gönderin (ikinci kez kaydedilmez).");
      return;
    }
    key.current = newIdempotencyKey("trf");
    lockedBody.current = null;
    setLocked(false);
    setFormError(errorText(out.error));
  };

  const options = (warehouses || []).map((w) => ({ value: w.id, label: w.name }));
  const tooFew = warehouses !== null && warehouses.length < 2;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="transfer-form">
      <StackHeader title="Yeni transfer" subtitle="Stok bir depodan diğerine taşınır" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.huge, gap: spacing.xs }} keyboardShouldPersistTaps="handled">
          {formError ? (
            <View style={styles.block}>
              <Note tone="error" testID="trf-error">{formError}</Note>
            </View>
          ) : null}
          {warehouses === null ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} /> : null}
          {tooFew ? (
            <View style={styles.block}>
              <Note tone="info" testID="trf-one-warehouse">Transfer için en az iki etkin depo gerekir. Depoları web panelinden ekleyebilirsiniz.</Note>
            </View>
          ) : null}

          <SectionTitle title="Depolar" />
          <View style={[styles.block, { gap: spacing.sm }]}>
            <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Çıkış deposu</Text>
            <OptionChips testIDPrefix="trf-from" options={options} value={form.from} onChange={setFrom} />
            {errors.from ? <Text style={[type.caption, { color: colors.error }]}>{errors.from}</Text> : null}
            <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Giriş deposu</Text>
            <OptionChips testIDPrefix="trf-to" options={options.filter((o) => o.value !== form.from)} value={form.to} onChange={setField("to")} />
            {errors.to ? <Text style={[type.caption, { color: colors.error }]}>{errors.to}</Text> : null}
          </View>

          <SectionTitle title="Fiş" />
          <View style={[styles.block, { gap: spacing.sm }]}>
            <FormField testID="trf-name" label="Transfer adı" value={form.name} maxLength={120} editable={!locked} error={errors.name || undefined} onChangeText={setField("name")} />
            <FormField testID="trf-date" label="Tarih (YYYY-AA-GG)" value={form.date} maxLength={10} autoCapitalize="none" editable={!locked} error={errors.date || undefined} onChangeText={setField("date")} />
          </View>

          <SectionTitle title="Ürünler" action={<Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{`${lines.length} ürün`}</Text>} />
          <View style={[styles.block, { gap: spacing.sm }]}>
            {!locked ? <SearchField inset={false} testID="trf-item-search" value={search} onChangeText={setSearch} placeholder="Ürün ara (ad, stok kodu, barkod)" /> : null}
            {results.length ? (
              <LineGroup style={{ marginHorizontal: 0 }}>
                {results.map((r, i) => (
                  <PressableScale
                    key={r.id}
                    testID={`trf-result-${r.id}`}
                    onPress={() => (setLines((ls) => addLine(ls, r)), setSearch(""), setResults([]), setErrors((e) => ({ ...e, lines: "" })))}
                    style={[styles.result, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.border }]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>{r.name}</Text>
                      <Text style={[type.caption, { color: colors.textTertiary }]} numberOfLines={1}>{[r.sku, r.barcode].filter(Boolean).join(" · ") || " "}</Text>
                    </View>
                    <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{form.from ? `Çıkışta: ${r.available ?? "—"}` : "Depo seçilmedi"}</Text>
                  </PressableScale>
                ))}
              </LineGroup>
            ) : null}
            {lines.map((l, i) => {
              const low = overAvailable(l);
              return (
                <LineGroup key={l.product_id} style={{ marginHorizontal: 0 }}>
                  <View style={styles.line} testID={`trf-line-${i}`}>
                    <View style={styles.lineTop}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>{l.name}</Text>
                        <Text style={[type.caption, { color: colors.textTertiary }]}>
                          {[l.sku, l.available !== null && l.available !== undefined ? `Çıkış deposunda: ${l.available}` : ""].filter(Boolean).join(" · ") || " "}
                        </Text>
                      </View>
                      {!locked ? (
                        <PressableScale accessibilityRole="button" accessibilityLabel={`${l.name} satırını kaldır`} onPress={() => setLines((ls) => ls.filter((_, k) => k !== i))} style={styles.trash}>
                          <TrashIcon size={18} color={colors.error} />
                        </PressableScale>
                      ) : null}
                    </View>
                    <FormField testID={`trf-qty-${i}`} label="Miktar" suffix="adet" value={l.qty} editable={!locked} keyboardType="number-pad" onChangeText={(v) => patchLine(i, v)} />
                    {low ? <Text style={[type.caption, { color: colors.warning }]}>Çıkış deposundaki miktardan fazla; kaydedilirse stok eksiye düşer.</Text> : null}
                  </View>
                </LineGroup>
              );
            })}
            {!lines.length ? <Text style={[type.footnote, { color: colors.textTertiary }]}>Henüz ürün eklenmedi. Stok takibi kapalı ürünler listelenmez.</Text> : null}
            {errors.lines ? <Text style={[type.caption, { color: colors.error }]}>{errors.lines}</Text> : null}
          </View>

          <SectionTitle title="Not" />
          <View style={styles.block}>
            <FormField testID="trf-note" label="Not (isteğe bağlı)" value={form.note} maxLength={500} multiline editable={!locked} onChangeText={setField("note")} />
          </View>

          <View style={[styles.block, { marginTop: spacing.md }]}>
            <Button testID="trf-save" label={busy ? "Kaydediliyor…" : locked ? "Yeniden gönder" : "Transferi kaydet"} busy={busy} disabled={busy || tooFew} onPress={submit} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  result: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, minHeight: 56 },
  line: { paddingVertical: spacing.md, gap: spacing.sm },
  lineTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  trash: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
