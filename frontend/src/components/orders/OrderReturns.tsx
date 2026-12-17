// Web mağazası iade kartı (T-0226; web: components/orders/OrderReturns.jsx): talep, karar, kurye günü, iade gönderisi, para iadesi hatırlatması.
// Para iadesi, stok ve belge işlemi YAPILMAZ; "Para iadesi yapıldı" yalnız işarettir. Hata pencerenin içinde gösterilir.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clipboard, Linking, StyleSheet, Text, View } from "react-native";
import { request } from "../../api";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing, type } from "../../theme/tokens";
import { Button, ButtonGroup } from "../../ui/Button";
import { useFeedback } from "../../ui/Feedback";
import { FormField } from "../../ui/FormField";
import { LineGroup, ListRow, SectionTitle } from "../../ui/ListRow";
import { Sheet } from "../../ui/Sheet";
import { Notice } from "../../ui/Studio";
import { StatusBadge } from "../StatusBadge";
import {
  allowedActions, defaultChoice, DONE_TEXT, errorText, formatDay, freshItem, MANUAL, photoPath, pickupBody, REFUND_NOTE, returnPath, returnRows,
  returnsPath, statusBadge, type PickupDates, type ReturnAction, type WebReturn,
} from "../../web-return";

type Mode = "" | "approve" | "reschedule" | "reject";

// Onay / yeni gün: HepsiJet'in adrese geldiği günler; kurye çağrılamıyorsa nedeni ve "kendim ayarlayacağım".
function PickupForm({ row, token, reschedule, busy, error, onSubmit, onClose }: {
  row: WebReturn; token: string; reschedule: boolean; busy: boolean; error: string; onSubmit: (body: object) => void; onClose: () => void;
}) {
  const { colors } = useTheme();
  const [info, setInfo] = useState<PickupDates | null>(null);
  const [choice, setChoice] = useState("");
  const [contact, setContact] = useState({ name: "", phone: "" });
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState("");
  const alive = useRef(true);
  const load = useCallback(async () => {
    setInfo(null);
    let next: PickupDates;
    try {
      next = await request<PickupDates>(returnPath(row.id, "pickup-dates"), { method: "GET" }, token);
    } catch (e: any) {
      next = { available: false, dates: [], message: e?.message || "Kurye günleri alınamadı." };
    }
    if (!alive.current) return;
    setInfo(next);
    setChoice(defaultChoice(next.dates || [], reschedule));
  }, [row.id, token, reschedule]);
  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  // İade teslim alacak kişi (web: HepsiJet ayarları). Mobilde o ayar ekranı yok; eksikse burada girilir.
  const saveContact = async () => {
    if (contactBusy) return;
    setContactBusy(true);
    setContactError("");
    try {
      await request<any>("/hepsijet/return-contact", { method: "POST", body: JSON.stringify({ name: contact.name.trim(), phone: contact.phone.trim() }) }, token);
      await load();
    } catch (e: any) {
      setContactError(errorText(e));
    } finally {
      setContactBusy(false);
    }
  };

  const options = info ? [...(info.dates || []).map((d) => ({ key: d, label: `HepsiJet, ${formatDay(d)}` })), ...(reschedule ? [] : [{ key: MANUAL, label: "Kuryeyi kendim ayarlayacağım" }])] : [];
  const note = choice === MANUAL
    ? "Kurye kaydı açılmaz. Ürünün nasıl alınacağını müşteriye siz bildirin."
    : choice ? `HepsiJet ürünü müşterinin teslimat adresinden alır: ${row.pickup?.place || ""}. Gün müşteriye e-postayla gider.` : "";
  return (
    <>
      {!info ? <Text style={[type.footnote, { color: colors.textSecondary }]}>Kurye günleri alınıyor…</Text> : null}
      {info?.message ? <Notice testID="return-pickup-message" tone="warn" last text={info.message} /> : null}
      {info?.code === "RETURN_CONTACT_MISSING" ? (
        <View style={styles.form}>
          <FormField testID="return-contact-name" label="İade teslim alacak kişi" value={contact.name} onChangeText={(name) => setContact((c) => ({ ...c, name }))} />
          <FormField testID="return-contact-phone" label="Telefonu" keyboardType="phone-pad" value={contact.phone} onChangeText={(phone) => setContact((c) => ({ ...c, phone }))} />
          {contactError ? <Notice tone="bad" last text={contactError} /> : null}
          <Button testID="return-contact-save" variant="secondary" label="Kaydet" busy={contactBusy} disabled={!contact.name.trim() || !contact.phone.trim()} onPress={saveContact} />
        </View>
      ) : null}
      {options.length ? (
        <LineGroup>
          {options.map((o, i) => (
            <ListRow key={o.key} testID={`return-choice-${o.key}`} divider={i > 0} title={o.label} onPress={() => setChoice(o.key)}
              trailing={choice === o.key ? <Text style={[type.callout, styles.selected, { color: colors.primary }]}>Seçili</Text> : undefined} />
          ))}
        </LineGroup>
      ) : null}
      {note ? <Text style={[type.footnote, styles.note, { color: colors.textSecondary }]}>{note}</Text> : null}
      {error ? <Notice testID="return-error" tone="bad" last text={error} /> : null}
      <ButtonGroup style={styles.actions}>
        <Button variant="secondary" label="Vazgeç" disabled={busy} onPress={onClose} />
        <Button testID="return-pickup-submit" label={reschedule ? "Günü kaydet" : "İadeyi onayla"} busy={busy} disabled={!choice} onPress={() => onSubmit(pickupBody(choice, reschedule))} />
      </ButtonGroup>
    </>
  );
}

function RejectForm({ busy, error, onSubmit, onClose }: { busy: boolean; error: string; onSubmit: (body: object) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <>
      <FormField testID="return-reject-reason" label="Gerekçe" hint="Müşteriye e-postayla aynen gider." multiline maxLength={500} value={reason} onChangeText={setReason} />
      {error ? <Notice testID="return-error" tone="bad" last text={error} /> : null}
      <ButtonGroup style={styles.actions}>
        <Button variant="secondary" label="Vazgeç" disabled={busy} onPress={onClose} />
        <Button testID="return-reject-submit" label="İadeyi reddet" busy={busy} disabled={reason.trim().length < 3} onPress={() => onSubmit({ reason: reason.trim() })} />
      </ButtonGroup>
    </>
  );
}

function ReturnCard({ row, token, canManage, onUpdated, onReload }: {
  row: WebReturn; token: string; canManage: boolean; onUpdated: (item: WebReturn) => void; onReload: () => void;
}) {
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [mode, setMode] = useState<Mode>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const a = allowedActions(row, canManage);
  const badge = statusBadge(row);
  const open = (next: Mode) => {
    setError("");
    setMode(next);
  };
  const close = () => {
    if (!inFlight.current) setMode("");
  };

  const run = async (action: ReturnAction, body: object = {}) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const out = await request<{ item?: WebReturn }>(returnPath(row.id, action), { method: "POST", body: JSON.stringify(body) }, token);
      setMode("");
      toast(DONE_TEXT[action], "success");
      const item = freshItem(out, row.id);
      if (item) onUpdated(item);
      else onReload();
    } catch (e: any) {
      setError(errorText(e));
      // Talep artık bu işleme uygun değilse pencerede kalacak bir şey yoktur.
      if (e?.code === "RETURN_LOCKED") setMode("");
      if (!mode || e?.code === "RETURN_LOCKED") toast(errorText(e), "error");
      if (e?.status === 409) onReload();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const mark = async (action: "receive" | "refunded", title: string, message: string) => {
    if (await confirm({ title, message, confirmLabel: "İşaretle" })) await run(action);
  };
  const openPhoto = async (n: number) => {
    try {
      const { url } = await request<{ url: string }>(photoPath(row.id, n), { method: "GET" }, token);
      await Linking.openURL(url);
    } catch (e: any) {
      toast(e?.message || "Fotoğraf açılamadı.", "error");
    }
  };
  const copy = (code: string) => {
    Clipboard.setString(code);
    toast("İade takip kodu kopyalandı", "success");
  };

  const rows = returnRows(row);
  return (
    <View testID={`web-return-${row.id}`}>
      <LineGroup>
        <ListRow divider={false} title={`İade ${row.number}`} trailing={<StatusBadge label={badge.label} kind={badge.kind} size="sm" plain />} />
        {rows.map(([k, v]) => (
          <ListRow key={k} divider title={k} trailing={<Text selectable style={[type.callout, styles.value, { color: colors.textPrimary }]}>{v}</Text>}
            onPress={k.startsWith("İade gönderisi") ? () => copy(v) : undefined} />
        ))}
        {(row.items || []).map((i) => (
          <ListRow key={`item-${i.line}`} divider title={i.product_name} trailing={<Text style={[type.callout, { color: colors.textSecondary }]}>{`× ${i.quantity}`}</Text>} />
        ))}
      </LineGroup>
      {row.note ? <Text style={[type.footnote, styles.note, { color: colors.textSecondary }]}>{`Müşteri notu: ${row.note}`}</Text> : null}
      {row.photo_count > 0 ? (
        <View style={styles.photos}>
          {Array.from({ length: row.photo_count }, (_, n) => (
            <Button key={n} testID={`return-photo-${n}`} size="sm" variant="secondary" label={`Fotoğraf ${n + 1}`} onPress={() => openPhoto(n)} />
          ))}
        </View>
      ) : null}
      {row.pickup?.error ? <Notice testID="return-pickup-error" tone="bad" last style={styles.pad} text={row.pickup.error} /> : null}
      {row.status === "received" && row.refund?.state !== "done" ? <Notice testID="return-refund-reminder" tone="warn" last style={styles.pad} text={REFUND_NOTE} /> : null}
      {a.approve || a.reject ? (
        <ButtonGroup style={styles.buttons}>
          {a.reject ? <Button testID="return-reject" variant="secondary" label="Reddet" disabled={busy} onPress={() => open("reject")} /> : null}
          {a.approve ? <Button testID="return-approve" label="Onayla" disabled={busy} onPress={() => open("approve")} /> : null}
        </ButtonGroup>
      ) : null}
      {a.reschedule ? <Button testID="return-reschedule" variant="secondary" label="Kurye gününü değiştir" style={styles.buttons} onPress={() => open("reschedule")} /> : null}
      {a.receive ? (
        <Button testID="return-receive" variant="secondary" label="İade teslim alındı" busy={busy} style={styles.buttons}
          onPress={() => mark("receive", "İade teslim alındı mı?", "Talep teslim alındı olarak işaretlenir ve müşteriye e-posta gider.")} />
      ) : null}
      {a.refunded ? (
        <Button testID="return-refunded" variant="secondary" label="Para iadesi yapıldı" busy={busy} style={styles.buttons}
          onPress={() => mark("refunded", "Para iadesi yapıldı mı?", "Yalnız işaretlenir; ObiHub para hareketi yazmaz.")} />
      ) : null}
      {!canManage && row.actions?.approve ? <Text style={[type.footnote, styles.note, { color: colors.textSecondary }]}>İadeyi yalnız sipariş düzenleme yetkisi olanlar sonuçlandırabilir.</Text> : null}
      <Sheet testID="return-sheet" visible={mode !== ""} title={mode === "reject" ? "İadeyi reddet" : mode === "reschedule" ? "Yeni kurye günü" : "İadeyi onayla"} onClose={close}>
        {mode === "approve" || mode === "reschedule" ? (
          <PickupForm key={mode} row={row} token={token} reschedule={mode === "reschedule"} busy={busy} error={error} onSubmit={(body) => run(mode, body)} onClose={close} />
        ) : null}
        {mode === "reject" ? <RejectForm busy={busy} error={error} onSubmit={(body) => run("reject", body)} onClose={close} /> : null}
      </Sheet>
    </View>
  );
}

export function OrderReturns({ orderId, token, canManage, onDone }: { orderId: string; token: string | null; canManage: boolean; onDone: () => void }) {
  const [rows, setRows] = useState<WebReturn[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!token) return;
    setError("");
    try {
      setRows((await request<{ items?: WebReturn[] }>(returnsPath(orderId), { method: "GET" }, token))?.items || []);
    } catch (e: any) {
      setError(e?.message || "İade talepleri alınamadı.");
    }
  }, [orderId, token]);
  useEffect(() => {
    load();
  }, [load]);
  if (!token || (rows && !rows.length && !error)) return null;
  return (
    <View testID="order-returns">
      <SectionTitle title="İade" />
      {error ? <Notice tone="bad" last style={styles.pad} text={error} action={<Button size="sm" variant="secondary" label="Yeniden dene" onPress={load} />} /> : null}
      {!rows && !error ? <Notice tone="info" last style={styles.pad} text="İade bilgisi yükleniyor…" /> : null}
      <View style={styles.list}>
        {(rows || []).map((r) => (
          <ReturnCard key={r.id} row={r} token={token} canManage={canManage}
            onReload={() => {
              load();
              onDone();
            }}
            onUpdated={(item) => {
              setRows((cur) => (cur || []).map((x) => (x.id === item.id ? item : x)));
              onDone();
            }} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: spacing.lg, gap: spacing.lg },
  pad: { marginHorizontal: spacing.lg },
  value: { fontWeight: "600", textAlign: "right", maxWidth: 210 },
  note: { marginTop: spacing.sm },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  buttons: { marginTop: spacing.sm },
  actions: { marginTop: spacing.md },
  form: { gap: spacing.sm, marginVertical: spacing.sm },
  selected: { fontWeight: "700" },
});
