// Abonelik ekranı kuralları (saf modül; birim testi dev/test-subscription-ui.mjs).
// PM 13 Kas 2026: yenileme dönemi bitişe 14 gün kala açılır. Mobilde ödeme alınmaz; App Store kuralı gereği
// ödeme bağlantısı ya da fiyat çağrısı YOK, yalnız bilgi metni. PM 28 Kas: alan adı ya da web'e yönlendiren cümle de yok (3.1.1/3.1.3).
// Sözleşme (docs/mobil-oturum-icin-notlar.md): GET /billing/trial-status → renewal {kind, phase, can_renew, window_days,
// days_left, expires_at}; usage / limits {products, orders_monthly, integrations}. renewal yoksa (eski sunucu) expires_at'ten.

export const RENEWAL_WINDOW_DAYS = 14;
const DAY = 86400000;

export type RenewalNotice = { title: string; body: string; tone: "info" | "warning" | "error" };

type Renewal = { kind?: string | null; phase?: string | null; days_left?: number | null } | null | undefined;
type Status = { expires_at?: string | null; subscription_status?: string | null; renewal?: Renewal; trial_purchase?: unknown } | null | undefined;

function windowNotice(trial: boolean, days: number, endsToday: boolean): RenewalNotice {
  const who = trial ? "Deneme sürenizin" : "Aboneliğinizin";
  const when = endsToday ? `${trial ? "Deneme süreniz" : "Aboneliğiniz"} bugün sona eriyor.` : `${who} bitmesine ${days} gün kaldı.`;
  return { title: trial ? "Deneme süreniz bitiyor" : "Yenileme dönemi açıldı", body: when, tone: days <= 3 ? "warning" : "info" };
}

function expiredNotice(trial: boolean): RenewalNotice {
  return { title: trial ? "Deneme süreniz doldu" : "Aboneliğinizin süresi doldu", body: trial ? "Deneme süreniz sona erdi." : "Abonelik süreniz sona erdi.", tone: "error" };
}

export function renewalNotice(s: Status, now = Date.now()): RenewalNotice | null {
  // Paket yapısı §3.4 (29 Kas): deneme içinde paket ödendiyse deneme bitişinde kendiliğinden başlar; bitiyor uyarısı yok
  // (web Header da göstermez; sunucu renewal.phase=none döner, eski yanıta karşı burada da süzülür).
  if (s?.trial_purchase && typeof s.trial_purchase === "object") return null;
  const r = s?.renewal;
  if (r && typeof r === "object" && r.phase) {
    const trial = r.kind === "trial";
    if (r.phase === "expired") return expiredNotice(trial);
    if (r.phase !== "window") return null; // none: pencere kapalı; suspended: ödeme yok, gösterilmez
    const days = Math.max(0, Math.floor(Number(r.days_left) || 0));
    return windowNotice(trial, days, days === 0);
  }
  // Eski sunucu: expires_at'ten hesap.
  const status = String(s?.subscription_status || "").toLowerCase();
  if (status === "cancelled" || status === "suspended") return null;
  const end = Date.parse(String(s?.expires_at || ""));
  if (!Number.isFinite(end)) return null;
  const left = end - now;
  if (left <= 0 || status === "expired") return expiredNotice(false);
  const days = Math.ceil(left / DAY);
  if (days > RENEWAL_WINDOW_DAYS) return null;
  return windowNotice(false, days, left < DAY);
}

// ---- Kullanım çubukları ----
export type UsageBar = { key: string; label: string; used: number; limit: number; ratio: number; tone: "ok" | "warning" | "error" };
type UsageSrc = { usage?: Record<string, unknown> | null; limits?: Record<string, unknown> | null } | null | undefined;

const ROWS: { key: string; label: string; summaryKey?: string }[] = [
  { key: "integrations", label: "Entegrasyon", summaryKey: "billable_integrations" },
  { key: "products", label: "Ürün" },
  { key: "orders_monthly", label: "Aylık sipariş" },
];

export function usageBars(status: UsageSrc, summary: UsageSrc): UsageBar[] {
  const fromStatus = Boolean(status?.limits && typeof status.limits === "object" && Object.keys(status.limits).length);
  const src = fromStatus ? status : summary;
  const out: UsageBar[] = [];
  for (const r of ROWS) {
    const limit = Number(src?.limits?.[r.key]);
    if (!Number.isFinite(limit) || limit <= 0) continue; // sınırsız ya da bilinmeyen limit çubuk olarak gösterilmez
    // Entegrasyon sınırına tabi sayaç /usage/summary'de billable_integrations (muhasebe bağlantıları sayılmaz).
    const rawUsed = !fromStatus && r.summaryKey ? src?.usage?.[r.summaryKey] ?? src?.usage?.[r.key] : src?.usage?.[r.key];
    const used = Math.max(0, Number(rawUsed) || 0);
    const ratio = Math.min(1, Math.round((used / limit) * 100) / 100);
    out.push({ key: r.key, label: r.label, used, limit, ratio, tone: used >= limit ? "error" : ratio >= 0.8 ? "warning" : "ok" });
  }
  return out;
}

// Paket adı (web billing/subscription/model.planDisplayName ile aynı): growth satışta "Pro" adıyla görünür.
export function planName(plan: unknown): string {
  const p = String(plan || "").trim().toLowerCase();
  if (p === "trial") return "Deneme";
  if (p === "growth") return "Pro";
  if (p === "enterprise") return "Premium"; // paket-yapisi 28 Kas: enterprise → premium
  return p ? p.charAt(0).toLocaleUpperCase("tr-TR") + p.slice(1) : "-";
}

const thousands = (n: unknown) => String(Math.trunc(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// Türkiye saati (UTC+3, yaz saati yok) ile "18 Ara 2026" (ekrandaki formatDate biçimiyle aynı).
const TR_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
function trDay(iso: unknown): string {
  const t = Date.parse(String(iso || ""));
  if (!Number.isFinite(t)) return "dönem sonu";
  const d = new Date(t + 3 * 3600 * 1000);
  return `${d.getUTCDate()} ${TR_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export type NextPlanView = { status: string; detail: string; overflow: { key: string; label: string; text: string }[]; note: string };

// 25 Kas 2026 D2-C: GET /billing/trial-status → next_plan {plan_key, billing_cycle, paid, effective_at, overflow[], overflow_note}.
// Mobilde salt okunur (seçim ve "mevcut paketle devam et" web'de; App Store: uygulama içinde fiyat/ödeme yönlendirmesi yok).
export function nextPlanView(np: any): NextPlanView | null {
  if (!np || typeof np !== "object" || !String(np.plan_key || "").trim()) return null;
  const name = planName(np.plan_key);
  const when = trDay(np.effective_at);
  const cycle = String(np.billing_cycle || "") === "yearly" ? "Yıllık" : "Aylık";
  const paid = np.paid === true;
  return {
    status: `${name} · ${cycle} — ${when} tarihinden itibaren`,
    detail: String(np.start_message || "").trim()
      ? String(np.start_message).trim()
      : paid
      ? `Ödemesi alındı. Mevcut paketiniz ${when} tarihine kadar aynen sürer; sonra ${name} başlar.`
      : `Mevcut paketiniz dönem sonuna kadar aynen sürer. Yeni paket, yeni dönemi ödediğinizde ${when} tarihinde başlar.`,
    overflow: (Array.isArray(np.overflow) ? np.overflow : []).map((r: any) => ({
      key: String(r?.key || r?.label || ""),
      label: String(r?.label || r?.key || ""),
      text: `${thousands(r?.used)} / ${thousands(r?.limit)} (${thousands(r?.excess)} fazla)`,
    })),
    note: String(np.overflow_note || ""),
  };
}

// ---- Paket yapısı canlı (3c042ae71, 29 Kas): durum notları ----
// GET /billing/trial-status → amount_review {required, message}; trial_purchase {plan_key, billing_cycle, starts_at, paid_until, message}.
// Mesajlar sunucudan aynen yazılır; eylem/fiyat/bağlantı yok (App Store 3.1.1).
export type StatusNote = { key: string; title: string; body: string; tone: "info" | "warning" };
type PackageStatus = { amount_review?: any; trial_purchase?: any; is_trial?: boolean; days_left?: number | null } | null | undefined;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function statusNotes(s: PackageStatus): StatusNote[] {
  const out: StatusNote[] = [];
  const ar = s?.amount_review;
  if (ar && ar.required === true && text(ar.message)) out.push({ key: "amount_review", title: "Paket ücreti inceleniyor", body: text(ar.message), tone: "warning" });
  const tp = s?.trial_purchase;
  if (tp && typeof tp === "object" && text(tp.message)) out.push({ key: "trial_purchase", title: "Paketiniz hazır", body: text(tp.message), tone: "info" });
  return out;
}

// Deneme içinde alınan paketin bilgileri (expires_at/days_left bu durumda DENEME bitişidir; ödenen dönem sonu paid_until'da).
export function trialPurchaseRows(tp: any): { key: string; label: string; value: string }[] {
  if (!tp || typeof tp !== "object" || !text(tp.plan_key)) return [];
  const rows = [{ key: "tp-plan", label: "Alınan paket", value: `${planName(tp.plan_key)} · ${tp.billing_cycle === "yearly" ? "Yıllık" : "Aylık"}` }];
  if (Number.isFinite(Date.parse(String(tp.starts_at || "")))) rows.push({ key: "tp-start", label: "Başlangıç", value: trDay(tp.starts_at) });
  if (Number.isFinite(Date.parse(String(tp.paid_until || "")))) rows.push({ key: "tp-paid", label: "Ödenen dönem sonu", value: trDay(tp.paid_until) });
  return rows;
}

// Deneme içinde paket alındıysa "Sonraki dönem paketi" kartı tekrar olur (web de denemede göstermez).
export const showNextPlan = (s: PackageStatus) => !(s?.trial_purchase && typeof s.trial_purchase === "object");

export function endRow(s: PackageStatus): { label: string; urgent: boolean } {
  const days = s?.days_left;
  const urgent = !(s?.trial_purchase && typeof s.trial_purchase === "object") && typeof days === "number" && days <= 7;
  return { label: s?.is_trial ? "Deneme bitişi" : "Bitiş tarihi", urgent };
}
