// Havale onayı (T-0214; web: components/orders/TransferApproval.jsx): havalesi beklenen web siparişinin ayrıntısında bant + onay penceresi.
// Yinelenen istek sunucuda tek tahsilat yazar; hata pencerede kalır (bildirim iOS'ta açık pencerenin arkasında kalırdı).
import React, { useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { request } from "../../api";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing, tabular, type } from "../../theme/tokens";
import { Button, ButtonGroup } from "../../ui/Button";
import { useFeedback } from "../../ui/Feedback";
import { LineGroup, ListRow } from "../../ui/ListRow";
import { Sheet } from "../../ui/Sheet";
import { Notice } from "../../ui/Studio";
import { displayOrderNo, formatTry } from "../../utils";
import { confirmPath, transferBand, transferDeadline, transferDoneText, transferErrorText, TRANSFER_LABEL, TRANSFER_NOTE } from "../../web-order";
import { ClockIcon } from "../Icons";
import type { Order } from "../../types";

export function TransferApproval({
  order,
  token,
  expiresAt,
  canConfirm,
  onConfirmed,
}: {
  order: Order;
  token: string | null;
  expiresAt?: string | null;
  canConfirm: boolean;
  onConfirmed: () => void;
}) {
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const band = transferBand(expiresAt, canConfirm);
  const no = displayOrderNo(order);
  const deadline = transferDeadline(expiresAt);
  const rows: [string, string][] = [
    ["Tutar", formatTry(order.total_amount || 0)],
    ["Sipariş no", `#${no}`],
    ["Müşteri", order.customer_name || "-"],
  ];
  if (deadline) rows.push(["Son ödeme", deadline]);

  const close = () => {
    if (!inFlight.current) setOpen(false);
  };
  const approve = async () => {
    if (!token || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await request<any>(confirmPath(String(order.id)), { method: "POST", body: "{}" }, token);
      setOpen(false);
      toast(transferDoneText(no), "success");
      onConfirmed();
    } catch (e: any) {
      setError(transferErrorText(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <Notice
        testID="transfer-band"
        tone="warn"
        icon={<ClockIcon />}
        last={band.canConfirm}
        style={styles.band}
        title={TRANSFER_LABEL}
        text={band.text}
      />
      {band.canConfirm ? (
        <Button
          testID="web-transfer-confirm"
          label="Havaleyi doğrula"
          onPress={() => {
            setError("");
            setOpen(true);
          }}
          style={styles.button}
        />
      ) : null}
      <Sheet testID="transfer-sheet" visible={open} title="Havale doğrulansın mı?" onClose={close}>
        <LineGroup>
          {rows.map(([k, v], i) => (
            <ListRow
              key={k}
              divider={i > 0}
              title={k}
              trailing={
                <Text style={[type.callout, tabular, styles.value, { color: colors.textPrimary }]} numberOfLines={2}>
                  {v}
                </Text>
              }
            />
          ))}
        </LineGroup>
        <Text style={[type.footnote, styles.note, { color: colors.textSecondary }]}>{TRANSFER_NOTE}</Text>
        {error ? <Notice testID="transfer-error" tone="bad" last text={error} /> : null}
        <ButtonGroup style={styles.actions}>
          <Button testID="transfer-cancel" variant="secondary" label="Vazgeç" disabled={busy} onPress={close} />
          <Button testID="transfer-approve" label="Tahsilatı onayla" busy={busy} onPress={approve} />
        </ButtonGroup>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  band: { marginHorizontal: spacing.lg },
  button: { marginHorizontal: spacing.lg, marginTop: spacing.xs },
  value: { fontWeight: "600", textAlign: "right", maxWidth: 230 },
  note: { marginTop: spacing.md },
  actions: { marginTop: spacing.md },
});
