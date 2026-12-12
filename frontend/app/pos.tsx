// D1 — Hızlı satış (POS). Web: pages/POSPage.js. Tam ekran, alttan açılır (sekme değil; PM kararı 12 Kas 2026).
// Akış: barkod okut / ara → sepet (adet, genel indirim) → Tahsil et (Nakit / Kart) → POST /pos/sales (işlem anahtarlı) → özet.
// Belirsiz sonuçta (ağ hatası / 5xx) sepet kilitlenir ve AYNI anahtarla AYNI sepet yeniden gönderilir; stok yalnız bir kez düşer.
// Kart + Android + NeoPOS bağlı firma: "Temassız tahsil et" → müşteri formu → taslak → PayTR (T-0130); satışı ödeme doğrulanınca
// sunucu taslaktan yazar (../src/useNeopos, ../src/pos-checkout).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { CameraView, useCameraPermissions } from "expo-camera";
import { createScanGuard } from "../src/scan-guard";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../src/auth/AuthProvider";
import { canSell } from "../src/auth/permissions";
import { getParties, newIdempotencyKey, request } from "../src/api";
import { CREATE_HINT, createBody, createdParty, createdText, createErrorText, createLabel, existingText, PROBE_FAILED_TEXT, probePath, quickOption, resolveProbe, SEARCH_FAILED_TEXT, SUGGEST_HINT, suggestLabel } from "../src/pos-quick-customer";
import { getUiCapabilities } from "../src/api-gider";
import { isZeroPrice, zeroPriceConfirmText, zeroPriceNames, ZERO_PRICE_LABEL } from "../src/pos-catalog";
import { cartTotals, cashPostingText, createPosSale, findByBarcode, getPosPaymentSettings, posPayload, rememberPosCardAccount, searchPosProducts, splitCents, toCents, type CartLine, type PaymentType, type PosProduct, type PosSale } from "../src/api-pos";
import { accountLabel, FIRST_USE_TEXT, keepSelection, NONE_TEXT, pickerMode, REMEMBER_FAILED, rememberBody, rememberDefault, reloadsSettings, WEB_PAYMENT_WARNING, type CardAccount } from "../src/pos-card";
import { nextPosKey, openAccountBlock, posErrorAction } from "../src/pos-money";
import { posSaleErrorText, reservedProductIds, soldOut, stockText } from "../src/pos-catalog";
import type { Party } from "../src/types";
import { markCatalogDirty } from "../src/catalogCache";
import { useDebounce } from "../src/hooks/useDebounce";
import { haptic } from "../src/haptics";
import { NEOPOS_APPS_TEXT, NEOPOS_NOTE, openNeoposApp } from "../src/pos-neopos";
import { completeCheckoutDraftManual, createCheckoutDraft, deleteCheckoutDraft, listCheckoutDrafts, searchCheckoutCustomers } from "../src/api-pos-checkout";
import { type CheckoutDraft, DRAFT_KEPT_TEXT, type FieldKey, serverFieldErrors } from "../src/pos-checkout";
import { type CheckoutCustomerChoice, CheckoutCustomerSheet, rememberCustomer } from "../src/components/CheckoutCustomerSheet";
import { CheckoutDrafts } from "../src/components/CheckoutDrafts";
import { NeoposManualPanel } from "../src/components/NeoposManualPanel";
import { useNeopos } from "../src/useNeopos";
import { useTheme } from "../src/theme/ThemeProvider";
import { radius, spacing, tabular, type, cameraBg, onSolidSoft, palette } from "../src/theme/tokens";
import { formatTry } from "../src/utils";
import { AlertIcon, CheckIcon, PackageIcon, PlusIcon, SearchIcon, TrashIcon, WalletIcon } from "../src/components/Icons";
import { EmptyState } from "../src/components/EmptyState";
import { PressableScale } from "../src/components/KPICard";
import { FadeInDown, SafeAnimatedView } from "../src/components/SafeAnimatedView";
import { Button } from "../src/ui/Button";
import { parseAmount, useFeedback } from "../src/ui/Feedback";
import { FormField, OptionChips } from "../src/ui/FormField";
import { StackHeader } from "../src/ui/Header";
import { HeroCard, ON_HERO } from "../src/ui/HeroCard";
import { LineGroup, SectionTitle } from "../src/ui/ListRow";
import { SearchField } from "../src/ui/SearchField";

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"] as const;
const PAYMENTS: { value: PaymentType; label: string }[] = [
  { value: "nakit", label: "Nakit" },
  { value: "kart", label: "Kart" },
  { value: "karma", label: "Nakit + Kart" },
  { value: "acik_hesap", label: "Açık hesap" },
];

function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  // Barkod çerçevede tutuldukça yeniden sayılmaz; çıkarılıp yeniden gösterilince sayılır (src/scan-guard.ts).
  const guard = useRef(createScanGuard());
  if (Platform.OS === "web") return null;
  if (!permission) return null;
  if (!permission.granted) {
    return (
      <View style={[styles.scanDenied, { backgroundColor: colors.surfaceMuted }]} testID="pos-camera-denied">
        <SearchIcon size={20} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Kamera kapalı</Text>
          <Text style={[type.caption, { color: colors.textSecondary }]}>
            {permission.canAskAgain ? "Barkod okutmak için izin verin ya da ürünü aşağıdan arayın." : "Cihaz ayarlarından kamerayı açabilirsiniz. Şimdilik ürünü aşağıdan arayın."}
          </Text>
        </View>
        {permission.canAskAgain ? <Button size="sm" label="İzin ver" onPress={requestPermission} /> : null}
      </View>
    );
  }
  return (
    <View style={styles.camera}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={({ data }) => {
          if (guard.current.accept(String(data || ""), Date.now())) onCode(String(data));
        }}
      />
      <View pointerEvents="none" style={styles.frame} />
      <Text style={styles.camHint}>Barkodu çerçeveye getirin</Text>
    </View>
  );
}

export default function PosScreen() {
  const { token, user } = useAuth();
  const { colors, shadows } = useTheme();
  const { toast, confirm } = useFeedback();
  const insets = useSafeAreaInsets();
  const allowed = canSell(user);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim(), 300);
  const [results, setResults] = useState<PosProduct[]>([]);
  const [searching, setSearching] = useState(false);
  // T-0070: boş aramada sunucu Kasa dizilişinin ilk satırları (favori/çok satan önde; başlık "Hızlı seçim": sıra sunucudan, çok satan garanti edilmez).
  const [quick, setQuick] = useState<PosProduct[]>([]);
  const [discountText, setDiscountText] = useState("");
  const [stage, setStage] = useState<"cart" | "pay" | "done">("cart");
  const [payment, setPayment] = useState<PaymentType>("nakit");
  const [paidText, setPaidText] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  // POS_STOCK_RESERVED: web sepetlerinde rezerve olduğu için satılamayan sepet satırları (vurgulanır).
  const [reservedIds, setReservedIds] = useState<string[]>([]);
  const [sale, setSale] = useState<PosSale | null>(null);
  const [ownerAccounting, setOwnerAccounting] = useState(false);
  // Karma ödemede nakit kısmı; kart = toplam − nakit (kuruşta).
  const [splitCashText, setSplitCashText] = useState("");
  // POS (Kart) hesapları: birden çoksa kart içeren ödemede seçim zorunlu.
  // Faz C1: kart hesabı (GET /pos/payment-settings). Ayar yoksa hiçbir hesap kendiliğinden seçilmez.
  const [cardAccounts, setCardAccounts] = useState<CardAccount[]>([]);
  const [cardConfigured, setCardConfigured] = useState(false);
  const [cardAccountId, setCardAccountId] = useState("");
  const [rememberCard, setRememberCard] = useState(true);
  // Açık hesap: yalnız kayıtlı müşteri kartı (siparişten türetilen kişi ve tedarikçi kartı seçtirilmez).
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [custSearch, setCustSearch] = useState("");
  const custTerm = useDebounce(custSearch.trim(), 300);
  const [custResults, setCustResults] = useState<Party[]>([]);
  const [custHidden, setCustHidden] = useState(0);
  const [custLoading, setCustLoading] = useState(false);
  // Geri bildirim 2: arama hatasında "yeni oluştur" gizlenir; adla kart açma tek uçuşta (çift dokunuş tek istek).
  const [custFailed, setCustFailed] = useState(false);
  const [creatingCust, setCreatingCust] = useState(false);
  const [createCustError, setCreateCustError] = useState("");
  const createCustBusy = useRef(false);
  const keyRef = useRef(newIdempotencyKey("pos"));
  const sending = useRef(false);
  const lookupBusy = useRef(false);

  useEffect(() => {
    if (!token) return;
    getUiCapabilities(token).then((c) => setOwnerAccounting(c.inventoryOwner?.owner === "accounting"));
  }, [token]);

  const loadCardAccounts = useCallback(() => {
    if (!token) return;
    getPosPaymentSettings(token)
      .then((s) => {
        setCardConfigured(s.configured);
        setCardAccounts(s.accounts);
        // Ön seçim yalnız ayardaki etkin varsayılan; kullanıcının seçtiği hesap listede kaldıkça korunur.
        setCardAccountId((cur) => keepSelection(cur, s.accounts, s.preferred));
      })
      .catch(() => {
        setCardAccounts([]);
        setCardConfigured(false);
      });
  }, [token]);
  useEffect(() => {
    loadCardAccounts();
  }, [loadCardAccounts]);

  useEffect(() => {
    if (!token || term.length < 2) {
      setResults([]);
      return;
    }
    let live = true;
    setSearching(true);
    searchPosProducts(token, term)
      .then((r) => live && setResults(r))
      .catch(() => live && setResults([]))
      .finally(() => live && setSearching(false));
    return () => {
      live = false;
    };
  }, [token, term]);

  useEffect(() => {
    if (!token || payment !== "acik_hesap" || customer) return;
    let live = true;
    setCustLoading(true);
    setCreateCustError("");
    getParties(token, { search: custTerm || undefined, role: "customer" })
      .then((r) => {
        if (!live) return;
        const ok = r.items.filter((p) => openAccountBlock(p) === null);
        setCustResults(ok.slice(0, 20));
        setCustHidden(r.items.length - ok.length);
        setCustFailed(false);
      })
      .catch(() => {
        if (!live) return;
        setCustResults([]);
        setCustFailed(true);
      })
      .finally(() => live && setCustLoading(false));
    return () => {
      live = false;
    };
  }, [token, payment, customer, custTerm]);

  // Aranan ad yoksa yalnız adla müşteri kartı açılır ve seçilir. Önce kesin ad sorgusu: aynı adla seçilebilir kart varsa o seçilir,
  // yalnız tedarikçi kartı varsa ikinci kart açılmaz; sorgu yapılamazsa kart açılmaz.
  const createCustomerFromSearch = async (name: string) => {
    if (!token || !name || createCustBusy.current) return;
    createCustBusy.current = true;
    setCreatingCust(true);
    setCreateCustError("");
    try {
      let probe: any;
      try {
        probe = await request<any>(probePath(name), { method: "GET" }, token);
      } catch {
        setCreateCustError(PROBE_FAILED_TEXT);
        return;
      }
      const r = resolveProbe<Party>(Array.isArray(probe?.items) ? probe.items : [], name);
      if (r.kind === "existing") {
        setCustomer({ id: r.party.id, name: r.party.name || r.party.company_name || r.party.full_name || name });
        toast(existingText(r.party), "info");
        return;
      }
      if (r.kind === "blocked") {
        setCreateCustError(r.text);
        return;
      }
      const made = createdParty(await request<any>("/customers", { method: "POST", body: JSON.stringify(createBody(name)) }, token), name);
      if (!made) {
        setCreateCustError(createErrorText(null));
        return;
      }
      setCustomer(made);
      haptic.success();
      toast(createdText(made.name), "success");
    } catch (e: any) {
      setCreateCustError(createErrorText(e));
    } finally {
      createCustBusy.current = false;
      setCreatingCust(false);
    }
  };
  const custOption = quickOption<Party>({ term: custSearch, loading: custLoading || custTerm !== custSearch.trim(), failed: custFailed, results: custResults });

  const discount = discountText.trim() ? parseAmount(discountText, true) : 0;
  const totals = useMemo(() => cartTotals(cart, discount || 0), [cart, discount]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    searchPosProducts(token, "", 8).then((r) => live && setQuick(r)).catch(() => live && setQuick([]));
    return () => {
      live = false;
    };
  }, [token]);
  const [testOk, setTestOk] = useState("");
  // T-0123: anahtarsız NeoPOS — tutar PayTR Mağaza'da çekilir; onayla satış yazılır.
  // T-0130: temassız tahsilat önce müşteri formu → taslak (sepet + müşteri); ödeme taslaktan. Hata/iptalde taslak "Ödeme bekleyen
  // satışlar"da kalır, tek dokunuşla yeniden ödenir. Manuel modda panel taslağa bağlıdır ("Ödeme alındı" → taslaktan tek satış).
  const [manualDraft, setManualDraft] = useState<CheckoutDraft | null>(null);
  const manualOpen = !!manualDraft;
  const [drafts, setDrafts] = useState<CheckoutDraft[]>([]);
  const [draftBusy, setDraftBusy] = useState("");
  const [sheet, setSheet] = useState<{ errors?: Partial<Record<FieldKey, string>> } | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const draftKey = useRef(newIdempotencyKey("checkout"));
  const payKeys = useRef<Record<string, string>>({});
  const reloadDrafts = useRef<() => void>(() => {});
  const openReceipt = (id: string) => id && router.push({ pathname: "/pos-receipts/[id]", params: { id } } as any);
  const neopos = useNeopos(token, {
    paid: (s, draftId) => {
      setSale(s);
      setStage("done");
      setError("");
      markCatalogDirty();
      haptic.success();
      if (draftId) {
        reloadDrafts.current();
        openReceipt(s.id);
      }
    },
    closed: (message, ok, draftId) => {
      if (draftId) {
        reloadDrafts.current();
        message = ok ? message : `${message} ${DRAFT_KEPT_TEXT}`;
      }
      keyRef.current = newIdempotencyKey("pos");
      if (ok) {
        // Test ödemesi onaylandı: satış yazılmadı, sepet korunur; başarı tonunda bildirilir.
        setError("");
        setTestOk(message);
        toast(message, "success");
        haptic.success();
        return;
      }
      setTestOk("");
      setError(message);
      toast(message, "error");
      haptic.error();
    },
  });
  const locked = uncertain || busy || !!neopos.pending || manualOpen;

  const addProduct = useCallback(
    (p: PosProduct) => {
      if (locked) return;
      haptic.success();
      if (isZeroPrice(p)) toast(`${p.displayName}: ${ZERO_PRICE_LABEL} (₺0).`, "error");
      setCart((prev) => {
        const i = prev.findIndex((l) => l.product.id === p.id);
        if (i >= 0) return prev.map((l, j) => (j === i ? { ...l, quantity: l.quantity + 1 } : l));
        return [{ product: p, quantity: 1 }, ...prev];
      });
    },
    [locked, toast]
  );

  const onCode = useCallback(
    async (code: string) => {
      if (!token || lookupBusy.current || locked) return;
      lookupBusy.current = true;
      try {
        const r = await findByBarcode(token, code);
        if (r.exact) {
          addProduct(r.exact);
          toast(`${r.exact.displayName} eklendi.`, "success");
        } else if (r.candidates.length) {
          setSearch(code);
          toast("Birden fazla ürün uyuyor; listeden seçin.");
        } else {
          haptic.error();
          toast(`${code} barkodlu ürün bulunamadı.`, "error");
        }
      } catch (e: any) {
        toast(e?.message || "Ürün aranamadı.", "error");
      } finally {
        lookupBusy.current = false;
      }
    },
    [token, addProduct, toast, locked]
  );

  const setQty = (id: string, q: number) => {
    if (locked) return;
    // Rezerve satır düzeltildiyse o retten kalan mesaj kalkar (son rezerve satır düzelince).
    if (reservedIds.includes(id)) {
      const rest = reservedIds.filter((x) => x !== id);
      setReservedIds(rest);
      if (!rest.length) setError("");
    }
    if (q <= 0) setCart((prev) => prev.filter((l) => l.product.id !== id));
    else setCart((prev) => prev.map((l) => (l.product.id === id ? { ...l, quantity: q } : l)));
  };

  const paid = payment === "nakit" && paidText.trim() ? parseAmount(paidText, true) : null;
  const change = paid !== null ? Math.max(0, paid - totals.total) : 0;
  const totalCents = toCents(totals.total);
  const splitCash = payment === "karma" && splitCashText.trim() ? parseAmount(splitCashText, true) : null;
  const split = payment === "karma" && splitCash !== null ? splitCents(totalCents, toCents(splitCash)) : null;
  const usesCard = payment === "kart" || (payment === "karma" && (split ? split.card > 0 : true));
  const cardMode = pickerMode(cardAccounts, cardConfigured);
  const pickedCard = cardAccounts.find((a) => a.id === cardAccountId);

  const renderProduct = (p: PosProduct, i: number) => (
                      <PressableScale
                        key={p.id}
                        testID={`pos-result-${p.id}`}
                        onPress={() => {
                          addProduct(p);
                          setSearch("");
                        }}
                        style={[styles.result, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                      >
                        <View style={[styles.thumb, { backgroundColor: colors.primarySoft }]}>
                          {p.imageUrl ? <ExpoImage source={{ uri: p.imageUrl }} style={styles.thumbImg} contentFit="cover" /> : <PackageIcon size={18} color={colors.primary} />}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>
                            {p.displayName}
                          </Text>
                          <Text style={[type.caption, tabular, { color: soldOut(p) ? colors.error : p.reserved > 0 ? colors.amber : colors.textTertiary }]} numberOfLines={2}>
                            {[p.barcode || p.sku, stockText(p)].filter(Boolean).join(" · ")}
                          </Text>
                        </View>
                        <Text style={[type.callout, tabular, { color: isZeroPrice(p) ? colors.amber : colors.textPrimary, fontWeight: "700" }]}>{isZeroPrice(p) ? ZERO_PRICE_LABEL : formatTry(p.price)}</Text>
                        <PlusIcon size={18} color={colors.primary} />
                      </PressableScale>
  );

  const openNeopos = () => openNeoposApp((u) => Linking.openURL(u)).catch((e: any) => setError(e?.message || "PayTR Mağaza açılamadı."));
  const loadDrafts = useCallback(() => {
    if (!token || neopos.mode === "off") return setDrafts([]);
    listCheckoutDrafts(token).then(setDrafts).catch(() => {});
  }, [token, neopos.mode]);
  reloadDrafts.current = loadDrafts;
  useEffect(() => {
    loadDrafts();
  }, [loadDrafts]);

  // Ödemesi alınmış taslak (409 NEOPOS_DRAFT_COMPLETED): satış kayıtlı; liste yenilenir, fiş açılır.
  const draftCompleted = (e: any) => {
    loadDrafts();
    toast(e?.message || "Bu taslağın ödemesi alındı; satış kaydedildi.", "success");
    openReceipt(String(e?.data?.sale_id || ""));
  };

  const openCheckout = async () => {
    if (!cart.length || locked) return;
    if (discount === null) return setError("İndirim tutarı geçersiz: en çok 2 ondalık, ör. 12,50.");
    const free = zeroPriceNames(cart);
    if (free.length && !(await confirm({ title: "Fiyatsız ürün var", message: zeroPriceConfirmText(free), confirmLabel: "Yine de sat" }))) return;
    setError("");
    setTestOk("");
    setSheet({});
  };

  const payDraft = async (d: CheckoutDraft) => {
    if (!token || draftBusy) return;
    setError("");
    setTestOk("");
    if (neopos.mode === "manual") {
      setManualDraft(d);
      openNeopos();
      return;
    }
    const key = payKeys.current[d.id] || (payKeys.current[d.id] = newIdempotencyKey("neopos"));
    setDraftBusy(d.id);
    try {
      await neopos.startDraft(d.id, key, d.total);
      delete payKeys.current[d.id];
    } catch (e: any) {
      payKeys.current[d.id] = nextPosKey(key, e, () => newIdempotencyKey("neopos"));
      const code = String(e?.code || "");
      if (code === "NEOPOS_DRAFT_PAYMENT_PENDING" && e?.data?.payment_id) {
        neopos.resume({ id: String(e.data.payment_id), total: d.total, draftId: d.id });
      } else if (code === "NEOPOS_DRAFT_COMPLETED") {
        draftCompleted(e);
      } else {
        setError(`${e?.message || "Ödeme başlatılamadı."} ${DRAFT_KEPT_TEXT}`);
        loadDrafts();
      }
    } finally {
      setDraftBusy("");
    }
  };

  // Form onayı: taslak kaydedilir (stok/kasa yazmaz), sepet taslağa geçer, ödeme başlar.
  const searchCustomers = useCallback((q: string) => (token ? searchCheckoutCustomers(token, q) : Promise.resolve([])), [token]);

  // T-0141: mevcut cari seçildiyse customerId + yalnız eksik alanlar; yeni müşteride tam bilgi.
  const submitCheckout = async (choice: CheckoutCustomerChoice) => {
    if (!token || sheetBusy) return;
    setSheetBusy(true);
    try {
      const customerId = choice.customerId;
      const d = await createCheckoutDraft(token, posPayload(cart, discount || 0, "kart", totals.total), choice.customer, draftKey.current, customerId);
      if (choice.hit) rememberCustomer(choice.hit);
      draftKey.current = newIdempotencyKey("checkout");
      setSheet(null);
      setCart([]);
      setDiscountText("");
      setPaidText("");
      setSplitCashText("");
      setStage("cart");
      setDrafts((prev) => [d, ...prev.filter((x) => x.id !== d.id)]);
      await payDraft(d);
    } catch (e: any) {
      draftKey.current = nextPosKey(draftKey.current, e, () => newIdempotencyKey("checkout"));
      const fields = serverFieldErrors(e);
      if (Object.keys(fields).length) setSheet((s) => (s ? { ...s, errors: fields } : s));
      else toast(e?.message || "Satış taslağı kaydedilemedi.", "error");
    } finally {
      setSheetBusy(false);
    }
  };

  const receiveManual = async () => {
    if (!token || !manualDraft || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const s = await completeCheckoutDraftManual(token, manualDraft.id);
      setManualDraft(null);
      setSale(s);
      setStage("done");
      setError("");
      markCatalogDirty();
      haptic.success();
      loadDrafts();
      openReceipt(s.id);
    } catch (e: any) {
      if (String(e?.code || "") === "NEOPOS_DRAFT_COMPLETED") {
        setManualDraft(null);
        draftCompleted(e);
      } else setError(e?.message || "Satış kaydedilemedi. Yeniden deneyin; satış ikinci kez kaydedilmez.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const removeDraft = async (d: CheckoutDraft) => {
    if (!token || draftBusy) return;
    const ok = await confirm({ title: "Taslak silinsin mi?", message: `${d.customerName} · ${formatTry(d.total)} ödeme bekleyen satış silinir. Stok ve kasa etkilenmez.`, confirmLabel: "Taslağı sil", destructive: true });
    if (!ok) return;
    setDraftBusy(d.id);
    try {
      await deleteCheckoutDraft(token, d.id);
      setDrafts((prev) => prev.filter((x) => x.id !== d.id));
    } catch (e: any) {
      if (String(e?.code || "") === "NEOPOS_DRAFT_COMPLETED") draftCompleted(e);
      else toast(e?.message || "Taslak silinemedi.", "error");
      loadDrafts();
    } finally {
      setDraftBusy("");
    }
  };

  const charge = async () => {
    if (!token || sending.current || !cart.length) return;
    if (discount === null) return setError("İndirim tutarı geçersiz: en çok 2 ondalık, ör. 12,50.");
    if (paidText.trim() && paid === null) return setError("Alınan tutar geçersiz: en çok 2 ondalık, ör. 1.234,56.");
    if (paid !== null && paid < totals.total) return setError("Alınan tutar toplamdan az olamaz.");
    if (payment === "karma") {
      if (!splitCashText.trim() || splitCash === null) return setError("Nakit tutarını girin: en çok 2 ondalık, ör. 100,00.");
      if (toCents(splitCash) > totalCents) return setError("Nakit tutarı fiş toplamını aşamaz.");
      if (toCents(splitCash) <= 0 || toCents(splitCash) >= totalCents) return setError("Karma ödemede nakit ve kart tutarlarının ikisi de sıfırdan büyük olmalı.");
    }
    if (usesCard && !cardAccountId) return setError(cardAccounts.length ? "Kart ödemesinin yazılacağı hesabı seçin." : NONE_TEXT);
    if (payment === "acik_hesap" && !customer) return setError("Açık hesap için satışın yazılacağı cariyi seçin.");
    // T-0070: fiyatı girilmemiş (₺0) ürün varsa satış onayla yapılır.
    const free = zeroPriceNames(cart);
    if (free.length && !(await confirm({ title: "Fiyatsız ürün var", message: zeroPriceConfirmText(free), confirmLabel: "Yine de sat" }))) return;
    setError("");
    setTestOk("");
    sending.current = true;
    setBusy(true);
    try {
      const body = posPayload(cart, discount || 0, payment, paid ?? totals.total, {
        cashCents: split?.cash,
        cardAccountId: usesCard ? cardAccountId : undefined,
        customer: payment === "acik_hesap" ? customer : null,
      });
      const s = await createPosSale(token, body, keyRef.current);
      setSale(s);
      setStage("done");
      setUncertain(false);
      markCatalogDirty();
      haptic.success();
      // İlk kart satışı: işaretliyse seçilen hesap satış ekranının varsayılanı olur (Ayarlar yetkisi yoksa yalnız bilgi verilir).
      const remember = usesCard ? rememberBody(cardConfigured, rememberCard, cardAccountId) : null;
      if (remember) rememberPosCardAccount(token, remember).then(loadCardAccounts).catch(() => toast(REMEMBER_FAILED, "info"));
    } catch (e: any) {
      const code = String(e?.code || "");
      if (reloadsSettings(code)) loadCardAccounts();
      // Kural ../src/pos-money (birim testli): belirsizde aynı anahtar + aynı sepet, kesin retten sonra yeni anahtar.
      const action = posErrorAction(e);
      keyRef.current = nextPosKey(keyRef.current, e, () => newIdempotencyKey("pos"));
      if (action === "conflict") {
        setUncertain(false);
        setError("Bu ödeme farklı bir sepetle başlatılmış; yeni satış olarak yeniden deneyin.");
      } else if (action === "retry-same") {
        // Satış kaydedilmiş olabilir (500: "kaydedildi ancak stok düşülemedi"; 409: stok işlemi başka istekte sürüyor).
        setUncertain(true);
        const status = Number(e?.status || 0);
        setError(e?.message && status !== 0 ? e.message : "Sonuç alınamadı. Satış kaydedilmiş olabilir; aynı ödemeyi yeniden gönderin, ikinci kez işlenmez.");
      } else {
        // Kesin ret (POS_* kodları, 400/422 …): hiçbir şey yazılmadı; sepet açık kalır.
        setUncertain(false);
        const ids = reservedProductIds(e);
        if (code === "POS_STOCK_RESERVED" || code === "POS_SALE_DELETED") {
          setError(posSaleErrorText(e, cart));
          setReservedIds(ids);
          // Rezerve ürün sepetten çıkarılabilsin diye sepete dönülür.
          if (ids.length) setStage("cart");
        } else {
          setError(e?.message || "Satış kaydedilemedi.");
        }
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const newSale = () => {
    setCart([]);
    setDiscountText("");
    setPaidText("");
    setSplitCashText("");
    setCustomer(null);
    setCustSearch("");
    setSale(null);
    setError("");
    setReservedIds([]);
    setUncertain(false);
    setStage("cart");
    keyRef.current = newIdempotencyKey("pos");
  };

  const close = async () => {
    if (cart.length && stage !== "done" && !uncertain) {
      const ok = await confirm({ title: "Sepet silinsin mi?", message: "Sepetteki ürünler kaydedilmeden kapatılır.", confirmLabel: "Kapat", destructive: true });
      if (!ok) return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/dashboard");
  };

  if (!allowed) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]}>
        <StackHeader title="Hızlı satış" />
        <EmptyState icon={<WalletIcon size={30} color={colors.textTertiary} />} title="Yetkiniz yok" description="Hızlı satış için Satışlar modülünde düzenleme yetkisi gerekir." />
      </View>
    );
  }

  // ---- Özet ----
  if (stage === "done" && sale) {
    return (
      <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="pos-done">
        <StackHeader title="Satış tamamlandı" />
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <SafeAnimatedView entering={FadeInDown.duration(380)}>
            <HeroCard>
              <View style={styles.doneIcon}>
                <CheckIcon size={30} color={ON_HERO.text} />
              </View>
              <Text style={styles.doneLabel}>{`Satış ${sale.saleNumber}`}</Text>
              <Text style={[styles.doneValue, tabular]} testID="pos-done-total">
                {formatTry(sale.total)}
              </Text>
              <View style={styles.doneFacts}>
                <Text style={styles.doneFact}>{sale.paymentType === "kart" ? "Kart" : sale.paymentType === "karma" ? "Nakit + Kart" : sale.paymentType === "acik_hesap" ? "Açık hesap" : "Nakit"}</Text>
                <Text style={styles.doneFact}>{`${sale.itemCount || totals.itemCount} kalem`}</Text>
                {payment === "nakit" && paid !== null && change > 0 ? <Text style={styles.doneFact}>{`Para üstü ${formatTry(change)}`}</Text> : null}
              </View>
            </HeroCard>
          </SafeAnimatedView>
          {cashPostingText(sale) ? (
            <View style={[styles.notice, { backgroundColor: sale.cashStatus === "pending" || sale.ledgerStatus === "pending" ? colors.infoBg : colors.successBg }]} testID="pos-cash-note">
              <WalletIcon size={16} color={sale.cashStatus === "pending" || sale.ledgerStatus === "pending" ? colors.info : colors.success} />
              <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>{cashPostingText(sale)}</Text>
            </View>
          ) : null}
          {sale.cashEntries.length > 1 ? (
            <View testID="pos-cash-legs">
            <LineGroup style={{ marginHorizontal: 0 }}>
              {sale.cashEntries.map((e, i) => (
                <View key={`${e.method}-${i}`} style={[styles.leg, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                  <Text style={[type.callout, { color: colors.textSecondary, flex: 1 }]} numberOfLines={1}>{`${e.method === "kart" ? "Kart" : "Nakit"} · ${e.accountName || (e.method === "kart" ? "POS (Kart)" : "Kasa")}`}</Text>
                  <Text style={[type.callout, tabular, { color: colors.textPrimary, fontWeight: "700" }]}>{formatTry(e.amount)}</Text>
                </View>
              ))}
            </LineGroup>
            </View>
          ) : null}
          {sale.rounded ? (
            <Text style={[type.caption, { color: colors.textTertiary, paddingHorizontal: spacing.xs }]}>Bölme 1 kuruş farkla yuvarlandı; fark kart tutarına yansıtıldı.</Text>
          ) : null}
          <View style={[styles.notice, { backgroundColor: colors.successBg }]}>
            <PackageIcon size={16} color={colors.success} />
            <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>{cashPostingText(sale) ? "Ürünler ObiHub stoğundan düşüldü." : "Satış kaydedildi; ürünler ObiHub stoğundan düşüldü."}</Text>
          </View>
          {ownerAccounting ? (
            <View style={[styles.notice, { backgroundColor: colors.infoBg }]} testID="pos-owner-note">
              <AlertIcon size={16} color={colors.info} />
              <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>Stok muhasebe programınızdan da düşülmeli.</Text>
            </View>
          ) : null}
          <Button testID="pos-new-sale" label="Yeni satış" icon={<PlusIcon size={18} color={colors.onPrimary} />} onPress={newSale} />
          {sale.id ? (
            <Button testID="pos-open-receipt" variant="secondary" label="Satış fişini aç" onPress={() => router.push({ pathname: "/pos-receipts/[id]", params: { id: sale.id } } as any)} />
          ) : null}
          <Button variant="secondary" label="Kapat" onPress={close} />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="pos-screen">
      <StackHeader
        title="Hızlı satış"
        subtitle={cart.length ? `${totals.itemCount} ürün sepette` : "Barkod okutun ya da ürün arayın"}
        right={
          neopos.test ? (
            <View testID="pos-neopos-test-badge" accessibilityLabel="NeoPOS test modu" style={[styles.testBadge, { backgroundColor: colors.warningBg }]}>
              <Text style={[type.caption, { color: colors.amber, fontWeight: "700" }]}>TEST</Text>
            </View>
          ) : undefined
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 160 + insets.bottom }} keyboardShouldPersistTaps="handled">
          {neopos.pending ? (
            <View style={[styles.notice, styles.neopos, { backgroundColor: colors.infoBg }]} testID="pos-neopos-pending">
              <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>{`${formatTry(neopos.pending.total)} için ödeme bekleniyor`}</Text>
              <Text style={[type.footnote, { color: colors.textSecondary }]}>Satış, ödeme doğrulanınca kaydedilir.</Text>
              <Button size="sm" testID="pos-neopos-check" label="Durumu kontrol et" busy={neopos.checking} onPress={neopos.check} />
              <Button size="sm" variant="ghost" testID="pos-neopos-cancel" label="Ödemeden vazgeç" disabled={neopos.checking} onPress={() => neopos.cancel().catch((e: any) => setError(e?.message || "İptal edilemedi."))} />
            </View>
          ) : null}
          {manualDraft ? (
            <View style={styles.block}>
              <NeoposManualPanel
                total={manualDraft.total}
                busy={busy}
                onOpen={openNeopos}
                onReceived={receiveManual}
                onCancel={() => {
                  setManualDraft(null);
                  setError("");
                  toast(DRAFT_KEPT_TEXT, "info");
                }}
              />
            </View>
          ) : null}
          {error && !(cart.length && stage === "pay") ? (
            <View style={[styles.notice, { backgroundColor: colors.errorBg }]} testID="pos-top-error" accessibilityRole="alert">
              <AlertIcon size={16} color={colors.error} />
              <Text style={[type.footnote, { color: colors.error, flex: 1 }]}>{error}</Text>
            </View>
          ) : null}
          {stage === "cart" ? (
            <CheckoutDrafts
              drafts={drafts}
              busyId={draftBusy}
              disabled={!!neopos.pending || manualOpen || busy}
              payLabel={neopos.mode === "manual" ? "NeoPOS'ta öde" : "Temassız öde"}
              onPay={payDraft}
              onDelete={removeDraft}
            />
          ) : null}
          {stage === "cart" ? (
            <>
              <Scanner onCode={onCode} />
              <SearchField testID="pos-search" value={search} onChangeText={setSearch} placeholder="Ürün adı, SKU ya da barkod" />
              {term.length >= 2 ? (
                <LineGroup style={styles.block}>
                  {searching ? (
                    <ActivityIndicator color={colors.primary} style={{ margin: spacing.md }} />
                  ) : results.length ? (
                    results.map((p, i) => renderProduct(p, i))
                  ) : (
                    <Text style={[type.footnote, { color: colors.textTertiary, padding: spacing.md }]}>Eşleşen ürün yok.</Text>
                  )}
                </LineGroup>
              ) : quick.length ? (
                <>
                  <SectionTitle title="Hızlı seçim" />
                  <View testID="pos-quick"><LineGroup style={styles.block}>{quick.map((p, i) => renderProduct(p, i))}</LineGroup></View>
                </>
              ) : null}
            </>
          ) : null}

          <SectionTitle title="Sepet" action={cart.length && !locked && stage === "cart" ? <Button size="sm" variant="ghost" label="Temizle" onPress={() => setCart([])} /> : undefined} />
          {cart.length === 0 ? (
            <View style={[styles.empty, { borderColor: colors.border }]} testID="pos-empty">
              <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
                <SearchIcon size={22} color={colors.primary} />
              </View>
              <Text style={[type.bodyStrong, { color: colors.textPrimary }]}>Sepet boş</Text>
              <Text style={[type.caption, { color: colors.textSecondary, textAlign: "center" }]}>Barkodu okutun ya da ürünü arayıp dokunun.</Text>
            </View>
          ) : (
            <LineGroup style={styles.block}>
              {cart.map((l, i) => (
                <View key={l.product.id} testID={`pos-line-${l.product.id}`} style={[styles.line, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, reservedIds.includes(l.product.id) && { backgroundColor: colors.warningBg }]}>
                  <View style={styles.lineTop}>
                    <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]} numberOfLines={2}>
                      {l.product.displayName}
                    </Text>
                    <Text style={[type.callout, tabular, styles.lineTotal, { color: colors.textPrimary }]}>{formatTry(l.product.price * l.quantity)}</Text>
                  </View>
                  <View style={styles.lineTop}>
                    <Text style={[type.caption, tabular, { color: reservedIds.includes(l.product.id) ? colors.amber : colors.textTertiary, flex: 1 }]} testID={reservedIds.includes(l.product.id) ? `pos-reserved-${l.product.id}` : undefined}>
                      {reservedIds.includes(l.product.id) ? `Web sepetinde rezerve · ${stockText(l.product) || "satılamaz"}` : isZeroPrice(l.product) ? `${ZERO_PRICE_LABEL} (₺0) · KDV %${l.product.vatRate}` : `${formatTry(l.product.price)} · KDV %${l.product.vatRate}`}
                    </Text>
                    <View style={[styles.stepper, { borderColor: colors.border }]}>
                      <PressableScale testID={`pos-minus-${l.product.id}`} disabled={locked || stage !== "cart"} onPress={() => setQty(l.product.id, l.quantity - 1)} style={styles.stepBtn} hitSlop={4} accessibilityRole="button" accessibilityLabel={l.quantity === 1 ? `${l.product.name} sepetten çıkar` : `${l.product.name} adedini azalt`}>
                        {l.quantity === 1 ? <TrashIcon size={16} color={colors.error} /> : <Text style={[styles.stepTxt, { color: colors.textPrimary }]}>−</Text>}
                      </PressableScale>
                      <Text style={[type.bodyStrong, tabular, { color: colors.textPrimary, minWidth: 26, textAlign: "center" }]} testID={`pos-qty-${l.product.id}`} accessibilityLabel={`${l.quantity} adet`} accessibilityLiveRegion="polite">
                        {l.quantity}
                      </Text>
                      <PressableScale testID={`pos-plus-${l.product.id}`} disabled={locked || stage !== "cart"} onPress={() => setQty(l.product.id, l.quantity + 1)} style={styles.stepBtn} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${l.product.name} adedini artır`}>
                        <Text style={[styles.stepTxt, { color: colors.textPrimary }]}>+</Text>
                      </PressableScale>
                    </View>
                  </View>
                </View>
              ))}
            </LineGroup>
          )}

          {cart.length ? (
            <View style={styles.form}>
              <FormField testID="pos-discount" label="Genel indirim (isteğe bağlı)" value={discountText} onChangeText={setDiscountText} editable={!locked} keyboardType="decimal-pad" placeholder="0,00" suffix="₺" />
              {stage === "pay" ? (
                <>
                  <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Ödeme</Text>
                  <OptionChips testIDPrefix="pos-pay" options={PAYMENTS} value={payment} onChange={(v) => !locked && setPayment(v)} />
                  {payment === "nakit" ? (
                    <FormField testID="pos-paid" label="Alınan nakit (isteğe bağlı)" value={paidText} onChangeText={setPaidText} editable={!locked} keyboardType="decimal-pad" placeholder={formatTry(totals.total)} hint={change > 0 ? `Para üstü ${formatTry(change)}` : undefined} />
                  ) : null}
                  {payment === "karma" ? (
                    <FormField
                      testID="pos-split-cash"
                      label="Nakit tutarı"
                      value={splitCashText}
                      onChangeText={setSplitCashText}
                      editable={!locked}
                      keyboardType="decimal-pad"
                      placeholder="0,00"
                      suffix="₺"
                      hint={split ? `Kart ${formatTry(split.card / 100)} · Toplam ${formatTry(totals.total)}` : `Kalanı kartla alınır. Toplam ${formatTry(totals.total)}`}
                    />
                  ) : null}
                  {payment === "acik_hesap" ? (
                    customer ? (
                      <View style={[styles.custPicked, { borderColor: colors.border, backgroundColor: colors.surface }]} testID="pos-customer-picked">
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[type.caption, { color: colors.textTertiary }]}>Borç yazılacak cari</Text>
                          <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={1}>{customer.name}</Text>
                        </View>
                        {!locked ? <Button size="sm" variant="ghost" label="Değiştir" testID="pos-customer-change" onPress={() => setCustomer(null)} /> : null}
                      </View>
                    ) : (
                      <>
                        <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Cari</Text>
                        <SearchField inset={false} testID="pos-customer-search" value={custSearch} onChangeText={(v) => (setCustSearch(v), setCreateCustError(""))} placeholder="Cari adı ara" />
                        {custOption.kind === "failed" ? (
                          <View style={[styles.custNote, { backgroundColor: colors.errorBg }]} testID="pos-customer-search-error" accessibilityRole="alert">
                            <Text style={[type.footnote, { color: colors.error }]}>{SEARCH_FAILED_TEXT}</Text>
                          </View>
                        ) : custOption.kind === "suggest" ? (
                          <PressableScale
                            testID="pos-customer-suggest"
                            disabled={locked}
                            onPress={() => setCustomer({ id: custOption.party.id, name: custOption.party.name || custOption.party.company_name || custOption.party.full_name || custSearch.trim() })}
                            style={[styles.quickCust, { borderColor: colors.primary, backgroundColor: colors.surface }]}
                          >
                            <View style={[styles.quickIcon, { backgroundColor: colors.primary }]}>
                              <CheckIcon size={16} color={colors.onPrimary} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>{suggestLabel(custOption.party)}</Text>
                              <Text style={[type.caption, { color: colors.textTertiary }]}>{SUGGEST_HINT}</Text>
                            </View>
                          </PressableScale>
                        ) : custOption.kind === "create" ? (
                          <PressableScale
                            testID="pos-customer-create"
                            disabled={locked || creatingCust}
                            accessibilityState={{ busy: creatingCust, disabled: locked || creatingCust }}
                            onPress={() => createCustomerFromSearch(custOption.name)}
                            style={[styles.quickCust, { borderColor: colors.primary, backgroundColor: colors.surface, opacity: creatingCust ? 0.6 : 1 }]}
                          >
                            <View style={[styles.quickIcon, { backgroundColor: colors.primary }]}>
                              {creatingCust ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <PlusIcon size={16} color={colors.onPrimary} />}
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[type.bodyStrong, { color: colors.textPrimary }]} numberOfLines={2}>{creatingCust ? "Kart açılıyor…" : createLabel(custOption.name)}</Text>
                              <Text style={[type.caption, { color: colors.textTertiary }]}>{CREATE_HINT}</Text>
                            </View>
                          </PressableScale>
                        ) : null}
                        {createCustError ? (
                          <View style={[styles.custNote, { backgroundColor: colors.errorBg }]} testID="pos-customer-create-error" accessibilityRole="alert">
                            <Text style={[type.footnote, { color: colors.error }]}>{createCustError}</Text>
                          </View>
                        ) : null}
                        {custFailed ? null : (
                        <LineGroup style={{ marginHorizontal: 0 }}>
                          {custLoading && !custResults.length ? (
                            <ActivityIndicator color={colors.primary} style={{ margin: spacing.md }} />
                          ) : custResults.length ? (
                            custResults.map((p, i) => {
                              const name = p.name || p.company_name || p.full_name || "Cari";
                              return (
                                <PressableScale
                                  key={p.id}
                                  testID={`pos-customer-${p.id}`}
                                  onPress={() => setCustomer({ id: p.id, name })}
                                  style={[styles.result, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                                >
                                  <Text style={[type.body, { color: colors.textPrimary, flex: 1 }]} numberOfLines={1}>{name}</Text>
                                  {Math.abs(p.balance) > 0.004 ? (
                                    <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{`Bakiye ${formatTry(p.balance)}`}</Text>
                                  ) : null}
                                </PressableScale>
                              );
                            })
                          ) : (
                            <Text style={[type.footnote, { color: colors.textTertiary, padding: spacing.md }]}>Kayıtlı müşteri kartı bulunamadı.</Text>
                          )}
                        </LineGroup>
                        )}
                        <Text style={[type.caption, { color: colors.textTertiary }]}>
                          {custHidden > 0
                            ? "Yalnız kayıtlı müşteri kartları seçilebilir. Siparişten gelen kişileri önce cari olarak kaydedin."
                            : "Yalnız kayıtlı müşteri kartları seçilebilir."}
                        </Text>
                      </>
                    )
                  ) : null}
                  {usesCard && cardMode === "none" ? (
                    <Text testID="pos-card-account-none" style={[type.footnote, { color: colors.amber }]}>{NONE_TEXT}</Text>
                  ) : usesCard && cardMode === "single" ? (
                    <Text testID="pos-card-account-single" style={[type.footnote, { color: colors.textSecondary }]}>{`Kart ödemesi ${cardAccounts[0].name} hesabına yazılır.`}</Text>
                  ) : usesCard ? (
                    <>
                      <Text style={[type.callout, { color: colors.textSecondary, fontWeight: "600" }]}>Kart ödemesinin yazılacağı hesap</Text>
                      <OptionChips
                        testIDPrefix="pos-card-account"
                        options={cardAccounts.map((a) => ({ value: a.id, label: accountLabel(a) }))}
                        value={cardAccountId}
                        onChange={(v) => {
                          if (locked) return;
                          setCardAccountId(v);
                          // Web ödemesi (PayTR vb.) tezgâh POS'u değildir: seçilebilir ama varsayılan olarak hatırlanması önerilmez.
                          if (!cardConfigured) setRememberCard(rememberDefault(cardAccounts.find((a) => a.id === v)));
                        }}
                      />
                      {pickedCard?.web_payment ? (
                        <Text testID="pos-card-account-web-warning" style={[type.footnote, { color: colors.amber }]}>{WEB_PAYMENT_WARNING}</Text>
                      ) : null}
                      {!cardConfigured ? (
                        <>
                          <Text style={[type.caption, { color: colors.textTertiary }]}>{FIRST_USE_TEXT}</Text>
                          <View style={styles.rememberRow}>
                            <Text style={[type.footnote, { color: colors.textSecondary, flex: 1 }]}>Sonraki kart satışlarında bu hesabı kullan</Text>
                            <Switch testID="pos-card-account-remember" value={rememberCard} disabled={locked} onValueChange={setRememberCard} trackColor={{ true: colors.primary, false: colors.border }} />
                          </View>
                        </>
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}
              {neopos.visible && stage === "pay" && payment === "kart" && !neopos.pending && !uncertain ? (
                <>
                  <Button testID="pos-neopos-start" label={`${neopos.test ? "TEST · " : ""}Temassız tahsil et · ${formatTry(totals.total)}`} busy={busy} onPress={openCheckout} />
                  <Text style={[type.caption, { color: colors.textTertiary }]}>Önce müşteri bilgisi alınır; fatura bu bilgilerle kesilir.</Text>
                  <Text style={[type.caption, { color: colors.textTertiary }]}>{`PayTR NeoPOS açılır. ${NEOPOS_APPS_TEXT} ${NEOPOS_NOTE}`}</Text>
                  <Text style={[type.caption, { color: colors.textTertiary }]}>Para PayTR bakiyenize geçer; hesap olarak PayTR hesabınızı seçin. Başka bir POS cihazıyla aldıysanız aşağıdaki düğmeyle kaydedin.</Text>
                </>
              ) : null}
              {neopos.mode === "manual" && stage === "pay" && payment === "kart" && !manualOpen && !uncertain ? (
                <>
                  <Button testID="pos-neopos-manual-start" label={`Temassız tahsil et · ${formatTry(totals.total)}`} disabled={busy} onPress={openCheckout} />
                  <Text style={[type.caption, { color: colors.textTertiary }]}>{`PayTR Mağaza açılır; tutarı NeoPOS'ta girip kartı okutun. ${NEOPOS_NOTE}`}</Text>
                </>
              ) : null}
              {uncertain ? (
                <View style={[styles.notice, { backgroundColor: colors.warningBg, marginHorizontal: 0 }]} testID="pos-uncertain">
                  <AlertIcon size={16} color={colors.amber} />
                  <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>Sepet kilitlendi. Aynı ödemeyi yeniden gönderin; satış ikinci kez kaydedilmez, stok bir kez düşer.</Text>
                </View>
              ) : null}
              {testOk ? (
                <View style={[styles.notice, { backgroundColor: colors.successBg, marginHorizontal: 0 }]} testID="pos-neopos-test-ok">
                  <CheckIcon size={16} color={colors.success} />
                  <Text style={[type.footnote, { color: colors.textPrimary, flex: 1 }]}>{testOk}</Text>
                </View>
              ) : null}
              {error ? (
                <View style={[styles.notice, { backgroundColor: colors.errorBg, marginHorizontal: 0 }]} testID="pos-error" accessibilityRole="alert">
                  <AlertIcon size={16} color={colors.error} />
                  <Text style={[type.footnote, { color: colors.error, flex: 1 }]}>{error}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        {cart.length ? (
          <View style={[styles.bar, shadows.md, { backgroundColor: colors.surface, borderTopColor: colors.borderSubtle, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.barTop}>
              <View>
                <Text style={[type.caption, { color: colors.textSecondary }]}>{totals.discount > 0 ? `Toplam (indirim ${formatTry(totals.discount)})` : "Toplam"}</Text>
                <Text style={[styles.barTotal, tabular, { color: colors.textPrimary }]} testID="pos-total">
                  {formatTry(totals.total)}
                </Text>
              </View>
              <Text style={[type.caption, tabular, { color: colors.textTertiary }]}>{`KDV ${formatTry(totals.vat)}`}</Text>
            </View>
            {stage === "cart" ? (
              <Button testID="pos-checkout" label="Tahsil et" icon={<WalletIcon size={18} color={colors.onPrimary} />} onPress={() => (discount === null ? setError("İndirim tutarı geçersiz: en çok 2 ondalık, ör. 12,50.") : (setError(""), setStage("pay")))} />
            ) : (
              <View style={styles.row2}>
                {!locked ? <Button variant="secondary" label="Geri" onPress={() => setStage("cart")} style={{ flexGrow: 1 }} /> : null}
                <Button
                  testID="pos-charge"
                  label={uncertain ? "Aynı ödemeyi yeniden gönder" : payment === "acik_hesap" ? `Açık hesaba ${formatTry(totals.total)} yaz` : `${payment === "kart" ? "Kartla" : payment === "karma" ? "Nakit + kart" : "Nakit"} ${formatTry(totals.total)} al`}
                  busy={busy}
                  disabled={!!neopos.pending || manualOpen}
                  onPress={() => charge()}
                  style={{ flex: 2 }}
                />
              </View>
            )}
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {sheet ? (
        <CheckoutCustomerSheet
          total={totals.total}
          busy={sheetBusy}
          serverErrors={sheet.errors}
          submitLabel={`Temassız tahsil et · ${formatTry(totals.total)}`}
          search={searchCustomers}
          onSubmit={submitCheckout}
          onClose={() => !sheetBusy && setSheet(null)}
        />
      ) : null}
      {!cart.length ? (
        <View style={[styles.closeWrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Button variant="secondary" label="Kapat" onPress={close} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  testBadge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm },
  neopos: { flexDirection: "column", alignItems: "stretch", marginBottom: spacing.sm },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  wrap: { flex: 1 },
  block: { marginHorizontal: spacing.lg },
  form: { paddingHorizontal: spacing.lg, gap: spacing.md, marginTop: spacing.md },
  row2: { flexDirection: "row", gap: spacing.sm },
  camera: { height: 180, marginHorizontal: spacing.lg, marginBottom: spacing.sm, borderRadius: radius.xl, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: cameraBg },
  frame: { width: "78%", height: 90, borderRadius: radius.lg, borderWidth: 2, borderColor: palette.light.onSolid },
  camHint: { position: "absolute", bottom: spacing.sm, color: palette.light.onSolid, fontSize: 12, fontWeight: "600" },
  scanDenied: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, borderRadius: radius.lg, },
  result: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, minHeight: 56 },
  quickCust: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, minHeight: 56, borderWidth: 1, borderRadius: radius.md },
  quickIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  custNote: { padding: spacing.sm, borderRadius: radius.md },
  thumb: { width: 40, height: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  thumbImg: { width: "100%", height: "100%" },
  empty: { marginHorizontal: spacing.lg, alignItems: "center", gap: spacing.xs, padding: spacing.xl, borderWidth: 1.5, borderStyle: "dashed", borderRadius: radius.xl },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: spacing.xs },
  line: { padding: spacing.md, gap: spacing.xs },
  lineTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  stepper: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.sm },
  stepBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  stepTxt: { fontSize: 20, fontWeight: "700" },
  lineTotal: { fontWeight: "700", minWidth: 76, textAlign: "right" },
  custPicked: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  leg: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 44 },
  notice: { flexDirection: "row", gap: spacing.xs, alignItems: "flex-start", marginHorizontal: spacing.lg, padding: spacing.sm, borderRadius: radius.md },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  barTop: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  barTotal: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  closeWrap: { paddingHorizontal: spacing.lg },
  doneIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: onSolidSoft, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  doneLabel: { color: ON_HERO.soft, fontSize: 14, fontWeight: "600", textAlign: "center", marginTop: spacing.sm },
  doneValue: { color: ON_HERO.text, fontSize: 40, fontWeight: "800", textAlign: "center", letterSpacing: -0.8 },
  doneFacts: { flexDirection: "row", justifyContent: "center", gap: spacing.md, marginTop: spacing.sm },
  doneFact: { color: ON_HERO.soft, fontSize: 13, fontWeight: "600" },
});
