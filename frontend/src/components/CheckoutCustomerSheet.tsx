// T-0141: "Temassız tahsil et" müşteri adımı — tam ekran, arama öncelikli seçici (sunucu T-0140).
// Arama: ad soyad, telefon ya da vergi no (≥2 harf). Sonuç seçilirse eksik zorunlu alan yoksa özet + tahsil; eksik varsa yalnız eksikler.
// Sonuç yoksa / "Yeni müşteri": yazılan metin ad soyada dolu gelir; Bireysel/Kurumsal seçimi altta, kurumsal alanlar onun altında açılır.
// Aramadan önce bu cihazda son seçilen müşteriler listelenir (yalnız maskeli bilgi). Kurallar ../pos-customer-pick ve ../pos-checkout.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CITY_OPTIONS, customerBody, type CustomerForm, type CustomerKind, districtOptions, emptyForm, type FieldKey, KIND_OPTIONS, LABEL, TCKN_NOTE, validateForm } from "../pos-checkout";
import {
  canSearch,
  type CustomerHit,
  hitSubtitle,
  kindLabel,
  mergeMissing,
  missingText,
  newFormLayout,
  parseRecent,
  pickedBody,
  prefillFromQuery,
  pushRecent,
  RECENT_KEY,
  SEARCH_PLACEHOLDER,
  serializeRecent,
  switchKind,
  validatePicked,
} from "../pos-customer-pick";
import { getItemAsync, setItemAsync } from "../storage";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, tabular, type } from "../theme/tokens";
import { formatTry } from "../utils";
import { Button } from "../ui/Button";
import { SegmentedControl } from "../ui/Chip";
import { FormField } from "../ui/FormField";
import { LineGroup, ListRow, SectionTitle } from "../ui/ListRow";
import { SearchField } from "../ui/SearchField";
import { CloseIcon } from "./Icons";
import { PressableScale } from "./KPICard";
import { OptionPicker } from "./OptionPicker";

const KEYBOARD: Partial<Record<FieldKey, "email-address" | "phone-pad" | "number-pad">> = { email: "email-address", phone: "phone-pad", tckn: "number-pad", vkn: "number-pad" };
const MAX: Partial<Record<FieldKey, number>> = { first_name: 60, last_name: 60, company_name: 200, tax_office: 100, address: 300, email: 254, phone: 20, tckn: 11, vkn: 11 };
const FIELD_LABEL: Partial<Record<FieldKey, string>> = { vkn: "Vergi no" };

export type CheckoutCustomerChoice = { customerId?: string; customer: Record<string, string>; hit?: CustomerHit };

export async function loadRecentCustomers(): Promise<CustomerHit[]> {
  try {
    return parseRecent(await getItemAsync(RECENT_KEY));
  } catch {
    return [];
  }
}

export async function rememberCustomer(h: CustomerHit): Promise<void> {
  try {
    await setItemAsync(RECENT_KEY, serializeRecent(pushRecent(await loadRecentCustomers(), { ...h, missing: [] })));
  } catch {
    // son kullanılanlar yalnız kolaylık; yazılamazsa akış sürer
  }
}

type Step = { kind: "search" } | { kind: "new" } | { kind: "picked"; hit: CustomerHit };

export function CheckoutCustomerSheet({
  total,
  busy,
  serverErrors,
  submitLabel,
  search,
  onSubmit,
  onClose,
}: {
  total: number;
  busy: boolean;
  serverErrors?: Partial<Record<FieldKey, string>>;
  submitLabel: string;
  search: (q: string) => Promise<CustomerHit[]>;
  onSubmit: (c: CheckoutCustomerChoice) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>({ kind: "search" });
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [recent, setRecent] = useState<CustomerHit[]>([]);
  const [form, setForm] = useState<CustomerForm>(emptyForm());
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState(serverErrors || {});
  const seq = useRef(0);

  useEffect(() => setServer(serverErrors || {}), [serverErrors]);
  useEffect(() => {
    loadRecentCustomers().then(setRecent);
  }, []);

  // Yazarken arama (250 ms bekleme); geç gelen eski yanıt yenisini ezmez.
  useEffect(() => {
    const id = ++seq.current;
    if (!canSearch(query)) {
      setHits([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      search(query)
        .then((r) => {
          if (id !== seq.current) return;
          setHits(r);
          setSearchError("");
        })
        .catch((e: any) => {
          if (id === seq.current) setSearchError(e?.message || "Arama yapılamadı. Yeniden deneyin.");
        })
        .finally(() => {
          if (id === seq.current) setSearching(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);

  const pickedKeys = useMemo(() => (step.kind === "picked" ? mergeMissing(step.hit.missing, server) : []), [step, server]);
  const local = useMemo(() => (step.kind === "picked" ? validatePicked(form, pickedKeys) : validateForm(form)), [step, form, pickedKeys]);
  const errors = { ...(tried ? local : {}), ...server };
  const districts = useMemo(() => districtOptions(form.city), [form.city]);

  const set = (k: FieldKey, v: string) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === "city" && v !== f.city ? { district: "" } : {}) }));
    setServer((s) => ({ ...s, [k]: undefined }));
  };
  const pick = (hit: CustomerHit) => {
    setForm(emptyForm(hit.type));
    setTried(false);
    setServer({});
    setStep({ kind: "picked", hit });
  };
  const startNew = () => {
    setForm(prefillFromQuery(query));
    setTried(false);
    setServer({});
    setStep({ kind: "new" });
  };
  const back = () => {
    setTried(false);
    setServer({});
    setStep({ kind: "search" });
  };
  const changeKind = (t: CustomerKind) => {
    setForm((f) => switchKind(f, t));
    setServer({});
  };
  const submit = () => {
    setTried(true);
    if (Object.keys(local).length) return;
    if (step.kind === "picked") onSubmit({ customerId: step.hit.id, customer: pickedBody(form, pickedKeys), hit: step.hit });
    else onSubmit({ customer: customerBody(form) });
  };

  const field = (key: FieldKey, required: boolean) => {
    const label = FIELD_LABEL[key] || LABEL[key];
    if (key === "city" || key === "district") {
      const opts = key === "city" ? CITY_OPTIONS : districts;
      return (
        <View key={key}>
          <OptionPicker
            testID={`checkout-${key}`}
            label={label}
            required
            disabled={busy || (key === "district" && !form.city)}
            placeholder={key === "district" && !form.city ? "Önce il seçin" : `${label} seçin`}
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
        label={`${label}${required ? " *" : ""}`}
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
  };

  const pill = (label: string, tone: "muted" | "warning", testID?: string) => (
    <View testID={testID} style={[styles.pill, { borderColor: tone === "warning" ? colors.amber : colors.border }]}>
      <Text style={[type.caption, { color: tone === "warning" ? colors.amber : colors.textSecondary, fontWeight: "600" }]}>{label}</Text>
    </View>
  );
  const badges = (h: CustomerHit) => (
    <View style={styles.pills}>
      {pill(kindLabel(h.type), "muted")}
      {h.missing.length ? pill(missingText(h), "warning", `checkout-hit-missing-${h.id}`) : null}
    </View>
  );
  const hitList = (list: CustomerHit[]) => (
    <LineGroup>
      {list.map((h, i) => (
        <ListRow key={h.id} testID={`checkout-hit-${h.id}`} title={h.name} subtitle={hitSubtitle(h)} footer={badges(h)} chevron divider={i > 0} onPress={() => pick(h)} />
      ))}
    </LineGroup>
  );

  const active = canSearch(query);
  const layout = newFormLayout(form.type);

  return (
    <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={() => (busy ? null : step.kind === "search" ? onClose() : back())}>
      <KeyboardAvoidingView style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View testID="checkout-sheet" style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={[type.title, { color: colors.textPrimary }]}>
              {step.kind === "new" ? "Yeni müşteri" : "Müşteri"}
            </Text>
            <Text style={[type.headline, tabular, { color: colors.textSecondary }]} testID="checkout-total">
              {formatTry(total)}
            </Text>
          </View>
          <PressableScale testID="checkout-cancel" onPress={() => !busy && onClose()} accessibilityRole="button" accessibilityLabel="Vazgeç" style={styles.close}>
            <CloseIcon size={18} color={colors.textPrimary} />
          </PressableScale>
        </View>

        {step.kind === "search" ? (
          <>
            <View style={styles.searchWrap}>
              <SearchField testID="checkout-search" large autoFocus inset={false} value={query} onChangeText={setQuery} placeholder={SEARCH_PLACEHOLDER} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
              {!active ? (
                recent.length ? (
                  <View testID="checkout-recent" style={{ gap: spacing.xs }}>
                    <SectionTitle title="Son kullanılanlar" />
                    {hitList(recent)}
                  </View>
                ) : (
                  <Text testID="checkout-recent" style={[type.footnote, { color: colors.textSecondary }]}>
                    Kayıtlı müşteriyi bulmak için en az 2 harf yazın; yoksa yeni müşteri ekleyin.
                  </Text>
                )
              ) : searching && !hits.length ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
              ) : searchError ? (
                <Text style={[type.footnote, { color: colors.error }]}>{searchError}</Text>
              ) : hits.length ? (
                <View testID="checkout-results" style={{ gap: spacing.xs }}>
                  <SectionTitle title={`${hits.length} müşteri`} />
                  {hitList(hits)}
                </View>
              ) : (
                <Text testID="checkout-no-results" style={[type.callout, { color: colors.textSecondary }]}>
                  “{query.trim()}” için kayıtlı müşteri yok.
                </Text>
              )}
              <Button testID="checkout-new" variant="secondary" label={active ? `Yeni müşteri: ${query.trim()}` : "Yeni müşteri"} onPress={startNew} />
            </ScrollView>
          </>
        ) : step.kind === "picked" ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <LineGroup padded>
              <View testID="checkout-picked" style={{ gap: 4 }}>
                <Text style={[type.headline, { color: colors.textPrimary }]}>{step.hit.name}</Text>
                {hitSubtitle(step.hit) ? <Text style={[type.footnote, { color: colors.textSecondary }]}>{hitSubtitle(step.hit)}</Text> : null}
                <View style={styles.pills}>{pill(kindLabel(step.hit.type), "muted")}</View>
              </View>
            </LineGroup>
            {pickedKeys.length ? (
              <>
                <Text style={[type.footnote, { color: colors.textSecondary }]}>Fatura için eksik bilgileri tamamlayın; kayıtlı bilgiler değişmez.</Text>
                {pickedKeys.map((k) => field(k, k !== "address" && k !== "tckn"))}
              </>
            ) : (
              <Text style={[type.footnote, { color: colors.textSecondary }]}>Fatura bu müşteri adına kesilir ve e-postayla gönderilir.</Text>
            )}
            <Button testID="checkout-change" variant="ghost" label="Başka müşteri seç" disabled={busy} onPress={back} />
          </ScrollView>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {layout.top.map(({ key, required }) => field(key, required))}
            <View style={{ gap: spacing.xs }}>
              <Text style={[type.footnote, { color: colors.textSecondary }]}>Fatura türü</Text>
              <SegmentedControl options={KIND_OPTIONS} value={form.type} onChange={changeKind} />
            </View>
            {layout.kind.map(({ key, required }) => field(key, required))}
            <Button testID="checkout-back" variant="ghost" label="Aramaya dön" disabled={busy} onPress={back} />
          </ScrollView>
        )}

        {step.kind !== "search" ? (
          <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.md), borderTopColor: colors.border }]}>
            <Button testID="checkout-submit" label={submitLabel} busy={busy} onPress={submit} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", letterSpacing: -0.5 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -spacing.xs },
  searchWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  body: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  foot: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth * 2 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: radius.sm, borderWidth: 1 },
});
