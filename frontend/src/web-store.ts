// Web Mağaza özet kartı (saf modül; birim testi dev/test-web-store.mjs). Faz A M9.
// GET/PUT /settings/website/publication-status (PUT {expected_revision, is_published}, yalnız firma sahibi),
// GET/PUT /settings/website/cart-reservations (PUT {expected_revision, enabled}; sahibe active_carts, reserved_units),
// GET /settings/website/payment-monitor (yalnız sahip, son 100), GET /settings/website/members (yalnız sahip, okuma).
// 409 REVISION_CHANGED → yeniden oku. Web: WebsitePaymentsPanel.jsx.

export const publicationBody = (s: any, on: boolean) => ({ expected_revision: Number(s?.revision) || 0, is_published: on });
export const reservationBody = (s: any, on: boolean) => ({ expected_revision: Number(s?.revision) || 0, enabled: on });

export function storeError(e: { status?: number; code?: string; message?: string } | null | undefined): { text: string; reload: boolean } {
  if (e?.code === "REVISION_CHANGED") return { text: "Ayarlar başka bir yerde değişti; güncel hali yüklendi. Gerekirse yeniden deneyin.", reload: true };
  // Paket kapısı (PLAN_FEATURE_LOCKED 403 / PLAN_LIMIT_REACHED 402): nötr metin; sunucu metni ve web_action_* gösterilmez (App Store 3.1.1).
  const code = String(e?.code || "");
  if (code === "PLAN_FEATURE_LOCKED" || code === "PLAN_LIMIT_REACHED" || Number(e?.status) === 402) {
    return { text: "Bu işlem şu an kullanılamıyor.", reload: false };
  }
  if (Number(e?.status) === 403) return { text: "Bu ayarı yalnız firma sahibi değiştirebilir.", reload: false };
  const m = typeof e?.message === "string" ? e.message.trim() : "";
  if (m && !/^Sunucu hatası/.test(m) && m !== e?.code) return { text: m, reload: false };
  return { text: "İşlem doğrulanamadı. Yeniden yükleyip kontrol edin.", reload: false };
}

const STATES: Record<string, string> = {
  preparing: "Hazırlanıyor", reserved: "Stok ayrıldı", token_requested: "Ödeme formu hazırlanıyor", token_uncertain: "Bağlantı kontrol ediliyor",
  payment_pending: "Ödeme bekleniyor", awaiting_transfer: "Havale bekleniyor", paid: "Sipariş işleniyor", completed: "Tamamlandı",
  expired: "Süresi doldu", cancelled: "İptal edildi", failed: "Başarısız", payment_review: "İnceleme gerekli",
};
const TONE: Record<string, "success" | "warning" | "error" | "neutral"> = {
  completed: "success", paid: "success", awaiting_transfer: "warning", payment_pending: "warning", payment_review: "error", failed: "error",
};
const REVIEW: Record<string, string> = { AMOUNT_MISMATCH: "Ödeme tutarı uyuşmuyor.", PAYMENT_AFTER_CANCEL: "İptal edilen işlem için ödeme bildirimi geldi." };

export type MonitorNote = { tone: "error" | "info"; text: string };
export type MonitorRow = {
  id: string;
  code: string;
  state: string;
  tone: "success" | "warning" | "error" | "neutral";
  total: number;
  createdAt: string;
  note: string | null;
  notes: MonitorNote[];
};
export function monitorRows(resp: any): MonitorRow[] {
  return (Array.isArray(resp?.items) ? resp.items : []).map((r: any) => {
    const st = String(r?.state || "");
    const notes: MonitorNote[] = [];
    if (st === "payment_review")
      notes.push({ tone: "error", text: `${REVIEW[String(r?.review_reason || "")] || "Ödeme rezervasyon süresinden sonra geldi."} Sipariş otomatik hazırlanmadı; ödeme mutabakatı gerekli.` });
    else if (r?.needs_attention) notes.push({ tone: "error", text: "Sipariş işleme kontrol edilmeli; ödeme yeniden alınmamalı." });
    // Aynı sipariş ikinci bir ödeme ekranından da ödendi (web 27 Kas): sipariş bir kez işlenir, fazlası PayTR panelinden iade edilir.
    const extra = (Array.isArray(r?.extra_payments) ? r.extra_payments : []).filter((p: any) => p?.merchant_oid);
    if (extra.length)
      notes.push({
        tone: "error",
        text: `Fazla tahsilat: bu sipariş ikinci bir ödeme ekranından da ödendi; sipariş bir kez işlendi. Fazla tutarı PayTR panelinden iade edin: ${extra
          .map((p: any) => `${p.merchant_oid} (${p.amount} TL)`)
          .join(", ")}`,
      });
    if (r?.failure_reason === "PAYTR_TEST_MODE") notes.push({ tone: "info", text: "PayTR hesabı test modunda olduğu için sipariş oluşturulmadı, karttan ücret alınmadı." });
    return {
      id: String(r?.id || ""),
      code: String(r?.id || "").slice(0, 8),
      state: `${STATES[st] || st}${r?.test_mode ? " · Test" : ""}`,
      tone: r?.needs_attention ? "error" : TONE[st] || "neutral",
      total: Number(r?.total) || 0,
      createdAt: String(r?.created_at || ""),
      note: notes[0]?.text ?? null,
      notes,
    };
  });
}

export const publicationText = (s: any) =>
  s?.is_published ? "Mağaza yayında; müşteriler ürünleri görüp sipariş verebilir." : `Mağaza kapalı; ziyaretçiler "${s?.message || "Yakında buradayız"}" sayfasını görür.`;

// T-0229 / T-0220: yayın kapalıyken eksik zorunlu şirket bilgisi (web companyMissingText); yayındaki mağaza kapatılabilir kalır.
export const companyMissingText = (s: any): string => {
  const missing: any[] = !s?.is_published && Array.isArray(s?.company_missing) ? s.company_missing : [];
  if (!missing.length) return "";
  const names = missing.map((m) => (typeof m === "string" ? m : m?.label || m?.key)).filter(Boolean).join(", ");
  return `Yayına almak için zorunlu şirket bilgileri eksik${names ? `: ${names}` : ""}. Web panelinde doldurup taslağı kaydedin.`;
};

export function reservationText(s: any) {
  if (!s?.enabled) return s?.server_ready ? "Kapalı" : "Kapalı · mağaza sepet bağlantısı hazır değil";
  const parts = [`Açık · sepetteki ürün ${Number(s.reservation_minutes) || 15} dakika ayrılır`];
  if (s.active_carts != null) parts.push(`${s.active_carts} aktif sepet, ${Number(s.reserved_units) || 0} adet ayrılmış`);
  return parts.join(" · ");
}
