// Gelen faturaları toplu içeri alma (T-0086; web BulkImportDialog). Akış: önizleme (yazmaz; tedarikçi başına gider mi, stok
// alışı mı) → onay (20'şer sürer) → sonuç ve geri alma. Karar değişince önizleme yenilenir. Kurallar: src/bulk-import.ts.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { newIdempotencyKey, request } from "../../src/api";
import { amountsText, BULK, bulkErrorText, canUndo, effectiveDecision, itemText, jobLine, missingWarehouse, requestDecisions, runApply, SOURCE_LABEL, STUCK_TEXT, supplierTitle, type Decision, type Edits } from "../../src/bulk-import";
import { listPath } from "../../src/warehouses";
import { useTheme } from "../../src/theme/ThemeProvider";
import { spacing, type } from "../../src/theme/tokens";
import { InfoNote } from "../../src/components/reports/ReportParts";
import { Button } from "../../src/ui/Button";
import { OptionChips } from "../../src/ui/FormField";
import { StackHeader } from "../../src/ui/Header";
import { LineGroup } from "../../src/ui/ListRow";

type Phase = "loading" | "preview" | "applying" | "result";

export default function BulkImportScreen() {
  const p = useLocalSearchParams<{ provider?: string; keys?: string; q?: string }>();
  const provider = String(p.provider || "");
  const { token } = useAuth();
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase>("loading");
  const [preview, setPreview] = useState<any>(null);
  const [edits, setEdits] = useState<Edits>({});
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [remember, setRemember] = useState(true);
  const [job, setJob] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const applyKey = useRef("");

  const post = useCallback((path: string, body: unknown) => request<any>(`${BULK}${path}`, { method: "POST", body: JSON.stringify(body) }, token as string), [token]);

  const runPreview = useCallback(
    async (next: Edits, current: any) => {
      if (!token) return;
      const id = ++seq.current;
      setBusy(true);
      setError("");
      let keys: string[] = [];
      try {
        keys = p.keys ? JSON.parse(String(p.keys)) : [];
      } catch {
        keys = [];
      }
      const decisions = requestDecisions(current?.suppliers || [], next);
      try {
        const res = await post("/preview", { provider, ...(keys.length ? { document_keys: keys } : p.q ? { q: String(p.q) } : {}), ...(Object.keys(decisions).length ? { decisions } : {}) });
        if (id !== seq.current) return;
        setPreview(res);
        applyKey.current = "";
      } catch (e) {
        if (id === seq.current) setError(bulkErrorText(e));
      } finally {
        if (id === seq.current) {
          setBusy(false);
          setPhase("preview");
        }
      }
    },
    [token, provider, p.keys, p.q, post]
  );

  useEffect(() => {
    if (!token) return;
    runPreview({}, null);
    request<any>(listPath(false), { method: "GET" }, token)
      .then((r) => setWarehouses((Array.isArray(r?.items) ? r.items : []).filter((w: any) => w?.id && !w.archived).map((w: any) => ({ id: String(w.id), name: String(w.name || "Depo") }))))
      .catch(() => setWarehouses([]));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const suppliers: any[] = preview?.suppliers || [];
  const lacking = missingWarehouse(suppliers, edits);
  const total = preview?.count || 0;

  const edit = (tax: string, patch: Decision) => {
    const next = { ...edits, [tax]: { ...(edits[tax] || {}), ...patch } };
    setEdits(next);
    // Stok seçildi ama depo yok: sunucuya gitmez; depo seçilince önizleme yenilenir.
    if (missingWarehouse(suppliers, next).length === 0) runPreview(next, preview);
  };

  const apply = async () => {
    if (!preview || busy) return;
    if (!applyKey.current) applyKey.current = newIdempotencyKey("bulkin");
    setPhase("applying");
    setError("");
    setBusy(true);
    const body = { provider, idempotency_key: applyKey.current, document_keys: preview.document_keys, preview_digest: preview.preview_digest, remember, decisions: requestDecisions(suppliers, edits) };
    try {
      const { stuck } = await runApply(() => post("/apply", body), setJob);
      if (stuck) setError(STUCK_TEXT);
      else setPhase("result");
      setBusy(false);
    } catch (e: any) {
      setBusy(false);
      if (e?.code === "BULK_PREVIEW_CHANGED") {
        setPhase("preview");
        await runPreview(edits, preview);
        setError("Önizlemeden sonra seçim değişti. Önizleme yenilendi; tekrar onaylayın.");
        return;
      }
      setError(`${bulkErrorText(e)} Kaldığı yerden sürdürmek için “Devam et” düğmesini kullanın.`);
    }
  };

  const undo = async () => {
    if (!job?.job_id || busy) return;
    setBusy(true);
    setError("");
    try {
      setJob(await post(`/${encodeURIComponent(job.job_id)}/undo`, {}));
    } catch (e) {
      setError(bulkErrorText(e, "Geri alınamadı. Biraz sonra yeniden deneyin."));
    } finally {
      setBusy(false);
    }
  };

  const attention = (job?.items || []).filter((i: any) => i.status !== "imported" || i.undo_status);

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="bulk-import">
      <StackHeader title="Toplu içeri al" subtitle="Tedarikçi başına gider ya da stok alışı" />
      <ScrollView contentContainerStyle={styles.body}>
        {phase === "loading" ? <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} /> : null}
        {error ? <InfoNote tone="warning">{error}</InfoNote> : null}

        {phase === "preview" && preview ? (
          <>
            <Text style={[type.callout, { color: colors.textPrimary }]}>{`${total} fatura · ${suppliers.length} tedarikçi. Yalnız içeri alınmamış faturalar işlenir.${busy ? " Güncelleniyor…" : ""}`}</Text>
            {suppliers.map((s) => {
              const d = effectiveDecision(s, edits);
              const tax = String(s.supplier_tax_no || "");
              return (
                <LineGroup key={tax || "none"} style={styles.card}>
                  <Text testID="bulk-supplier" style={[type.rowTitle, { color: colors.textPrimary }]}>{supplierTitle(s)}</Text>
                  <Text style={[type.footnote, { color: colors.textSecondary }]}>{`${s.count} fatura · ${amountsText(s.amounts)} · ${edits[tax] ? SOURCE_LABEL.request : SOURCE_LABEL[s.decision_source] || SOURCE_LABEL.default}`}</Text>
                  <OptionChips testIDPrefix="bulk-mode" options={[{ value: "expense", label: "Gider olarak" }, { value: "stock", label: "Stok alışı olarak" }]} value={d.mode} onChange={(v) => !busy && edit(tax, { mode: v as "expense" | "stock" })} />
                  {d.mode === "stock" ? (
                    <>
                      <Text style={[type.caption, { color: d.warehouse_id ? colors.textTertiary : colors.error }]}>{d.warehouse_id ? "Depo" : "Depo seçin"}</Text>
                      <OptionChips testIDPrefix="bulk-warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} value={d.warehouse_id || ""} onChange={(v) => !busy && edit(tax, { warehouse_id: v })} />
                    </>
                  ) : null}
                </LineGroup>
              );
            })}
            <View style={styles.remember}>
              <Text style={[type.footnote, { color: colors.textSecondary, flex: 1 }]}>Kararlarım bu tedarikçilerin sonraki faturaları için hatırlansın</Text>
              <Switch testID="bulk-remember" value={remember} onValueChange={setRemember} trackColor={{ true: colors.primary }} accessibilityLabel="Kararları hatırla" />
            </View>
            <Text style={[type.caption, { color: colors.textTertiary }]}>Otomatik alınamayan faturalar “inceleme gerekli” kalır; hiçbir şey yazılmaz. İşlem bitince tamamını geri alabilirsiniz.</Text>
            <Button testID="bulk-apply" label={total ? `${total} faturayı içeri al` : "İçeri al"} busy={busy} disabled={busy || !total || lacking.length > 0} onPress={apply} />
          </>
        ) : null}

        {phase === "applying" ? (
          <>
            <Text style={[type.callout, { color: colors.textPrimary }]}>{`${job?.processed || 0} / ${job?.total || total} fatura işlendi${error ? "." : "…"}`}</Text>
            {error ? (
              <>
                <Button testID="bulk-continue" label="Devam et" onPress={apply} />
                <Button variant="secondary" label="Kapat" onPress={() => router.back()} />
              </>
            ) : (
              <ActivityIndicator color={colors.primary} />
            )}
          </>
        ) : null}

        {phase === "result" ? (
          <>
            <Text testID="bulk-result" style={[type.bodyStrong, { color: colors.textPrimary }]}>{jobLine(job)}</Text>
            {attention.length ? (
              <LineGroup style={styles.card}>
                {attention.map((i: any) => (
                  <Text key={i.document_key} style={[type.footnote, { color: colors.textSecondary }]}>{itemText(i)}</Text>
                ))}
              </LineGroup>
            ) : null}
            {canUndo(job) ? <Button testID="bulk-undo" variant="secondary" label="İçeri alınanları geri al" busy={busy} disabled={busy} onPress={undo} /> : null}
            <Button label="Kapat" onPress={() => router.back()} />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge },
  card: { padding: spacing.md, gap: spacing.xs },
  remember: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
