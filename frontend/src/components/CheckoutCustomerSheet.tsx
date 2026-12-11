// T-0130: "Temassız tahsil et" müşteri formu (alt sayfa). Bireysel: ad, soyad, e-posta, telefon, il, ilçe zorunlu; adres ve TCKN isteğe
// bağlı (boşsa nihai tüketici). Şirket: şirket adı, VKN, vergi dairesi + iletişim ve il/ilçe zorunlu. Kurallar ../pos-checkout (birim testli).
import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CITY_OPTIONS, type CustomerForm, type CustomerKind, districtOptions, type FieldKey, formFields, KIND_OPTIONS, LABEL, TCKN_NOTE, validateForm } from "../pos-checkout";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../theme/tokens";
import { formatTry } from "../utils";
import { Button } from "../ui/Button";
import { SegmentedControl } from "../ui/Chip";
import { FormField } from "../ui/FormField";
import { OptionPicker } from "./OptionPicker";

const KEYBOARD: Partial<Record<FieldKey, "email-address" | "phone-pad" | "number-pad">> = { email: "email-address", phone: "phone-pad", tckn: "number-pad", vkn: "number-pad" };
const MAX: Partial<Record<FieldKey, number>> = { first_name: 60, last_name: 60, company_name: 200, tax_office: 100, address: 300, email: 254, phone: 20, tckn: 11, vkn: 11 };

export function CheckoutCustomerSheet({
  initial,
  total,
  busy,
  serverErrors,
  submitLabel,
  onSubmit,
  onClose,
}: {
  initial: CustomerForm;
  total: number;
  busy: boolean;
  serverErrors?: Partial<Record<FieldKey, string>>;
  submitLabel: string;
  onSubmit: (f: CustomerForm) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<CustomerForm>(initial);
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState(serverErrors || {});
  useEffect(() => setServer(serverErrors || {}), [serverErrors]);
  const local = useMemo(() => validateForm(form), [form]);
  const errors = { ...(tried ? local : {}), ...server };
  const set = (k: FieldKey, v: string) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === "city" && v !== f.city ? { district: "" } : {}) }));
    setServer((s) => ({ ...s, [k]: undefined }));
  };
  const setKind = (type: CustomerKind) => {
    setForm((f) => ({ ...f, type }));
    setServer({});
  };
  const submit = () => {
    setTried(true);
    if (Object.keys(local).length) return;
    onSubmit(form);
  };
  const districts = useMemo(() => districtOptions(form.city), [form.city]);

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={[styles.overlay, { backgroundColor: colors.overlay }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View testID="checkout-sheet" style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[type.title, { color: colors.textPrimary }]}>Müşteri bilgisi</Text>
            <Text style={[type.headline, tabular, { color: colors.textPrimary }]} testID="checkout-total">{formatTry(total)}</Text>
          </View>
          <Text style={[type.footnote, { color: colors.textSecondary }]}>Fatura bu bilgilerle kesilir ve müşteriye e-postayla gönderilir.</Text>
          <SegmentedControl options={KIND_OPTIONS} value={form.type} onChange={setKind} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            {formFields(form.type).map(({ key, required }) => {
              const label = `${LABEL[key]}${required ? " *" : ""}`;
              if (key === "city" || key === "district") {
                const opts = key === "city" ? CITY_OPTIONS : districts;
                return (
                  <View key={key}>
                    <OptionPicker
                      testID={`checkout-${key}`}
                      label={LABEL[key]}
                      required
                      disabled={busy || (key === "district" && !form.city)}
                      placeholder={key === "district" && !form.city ? "Önce il seçin" : `${LABEL[key]} seçin`}
                      options={opts}
                      value={form[key] ? { id: form[key], label: form[key] } : null}
                      onSelect={(o) => set(key, o.id)}
                    />
                    {errors[key] ? <Text style={[type.caption, { color: colors.error, marginTop: 4 }]}>{errors[key]}</Text> : null}
                  </View>
                );
              }
              return (
                <FormField
                  key={key}
                  testID={`checkout-${key}`}
                  label={label}
                  value={form[key]}
                  onChangeText={(v) => set(key, v)}
                  editable={!busy}
                  maxLength={MAX[key]}
                  keyboardType={KEYBOARD[key]}
                  autoCapitalize={key === "email" ? "none" : key === "first_name" || key === "last_name" || key === "company_name" ? "words" : "sentences"}
                  autoCorrect={false}
                  multiline={key === "address"}
                  error={errors[key]}
                  hint={key === "tckn" ? TCKN_NOTE : undefined}
                />
              );
            })}
          </ScrollView>
          <Button testID="checkout-submit" label={submitLabel} busy={busy} onPress={submit} />
          <Button testID="checkout-cancel" variant="ghost" label="Vazgeç" disabled={busy} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "94%", gap: spacing.sm, padding: spacing.lg, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm },
});
