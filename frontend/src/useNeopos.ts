// Satış ekranının NeoPOS durumu: başlat → ödeme uygulaması → dönüşte / öne gelişte sunucudan sor.
// Bekleyen ödemenin yalnız numarası ve tutarı saklanır; uygulama kapansa da sonuç yeniden sorulur.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { cancelNeoposPayment, checkNeoposPayment, getNeoposSettings, startNeoposPayment } from "./api-neopos";
import type { posPayload, PosSale } from "./api-pos";
import { onNeoposReturn, takeNeoposReturn } from "./neopos-return";
import { NEOPOS_APPS_TEXT, NEOPOS_PENDING_KEY, NEOPOS_TEST_OK, neoposMode, parsePending, type NeoposMode, safePaymentUrl, type NeoposPending } from "./pos-neopos";
import { deleteItemAsync, getItemAsync, setItemAsync } from "./storage";

export function useNeopos(token: string | null, on: { paid: (s: PosSale) => void; closed: (message: string, ok?: boolean) => void }) {
  const [mode, setMode] = useState<NeoposMode>("off");
  const visible = mode === "bridge";
  const [test, setTest] = useState(false);
  const [pending, setPending] = useState<NeoposPending | null>(null);
  const [checking, setChecking] = useState(false);
  const handlers = useRef(on);
  handlers.current = on;
  const current = useRef<NeoposPending | null>(null);
  current.current = pending;
  const busy = useRef(false);
  // Sorgu sürerken dönüş yanıtı gelirse bir tur daha sorulur.
  const again = useRef(false);

  const clear = useCallback(() => {
    current.current = null;
    setPending(null);
    deleteItemAsync(NEOPOS_PENDING_KEY);
  }, []);

  const apply = useCallback(
    (p: Awaited<ReturnType<typeof checkNeoposPayment>>) => {
      if (p.state === "pending") return;
      clear();
      if (p.state === "paid" && p.sale) handlers.current.paid(p.sale);
      else if (p.testOk) handlers.current.closed(p.message || NEOPOS_TEST_OK, true);
      else handlers.current.closed(p.message || (p.state === "cancelled" ? "Ödeme iptal edildi; satış kaydedilmedi." : "Ödeme alınamadı; satış kaydedilmedi."));
    },
    [clear]
  );

  const check = useCallback(async () => {
    const p = current.current;
    if (!token || !p) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    setChecking(true);
    try {
      do {
        again.current = false;
        apply(await checkNeoposPayment(token, p.id, takeNeoposReturn() || undefined));
      } while (again.current && current.current);
    } catch {
      // Sonuç alınamadı: ödeme beklemede kalır, kullanıcı yeniden sorar.
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, [token, apply]);

  useEffect(() => {
    if (!token || Platform.OS !== "android") return;
    getNeoposSettings(token)
      .then((s) => {
        setMode(neoposMode(Platform.OS, s));
        setTest(s.testMode);
      })
      .catch(() => setMode("off"));
    getItemAsync(NEOPOS_PENDING_KEY).then((raw) => {
      const p = parsePending(raw);
      if (!p) return;
      current.current = p;
      setPending(p);
      check();
    });
  }, [token, check]);

  useEffect(() => {
    const off = onNeoposReturn(check);
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => {
      off();
      sub.remove();
    };
  }, [check]);

  // Hata fırlatır: çağıran, sunucu mesajını gösterir. Aynı anahtarla yeniden denemek ikinci ödeme açmaz.
  const start = useCallback(
    async (sale: ReturnType<typeof posPayload>, key: string, total: number) => {
      if (!token) return;
      const p = await startNeoposPayment(token, sale, key);
      if (p.state !== "pending") return apply(p);
      if (!p.id || !safePaymentUrl(p.url)) throw new Error("Ödeme başlatılamadı.");
      const next = { id: p.id, total };
      await setItemAsync(NEOPOS_PENDING_KEY, JSON.stringify(next));
      current.current = next;
      setPending(next);
      await Linking.openURL(p.url).catch(() => {
        throw new Error(`Ödeme uygulaması açılamadı. ${NEOPOS_APPS_TEXT}`);
      });
    },
    [token, apply]
  );

  const cancel = useCallback(async () => {
    const p = current.current;
    if (!token || !p) return;
    setChecking(true);
    try {
      apply(await cancelNeoposPayment(token, p.id));
    } finally {
      setChecking(false);
    }
  }, [token, apply]);

  return { mode, visible, test: visible && test, pending, checking, start, check, cancel };
}
