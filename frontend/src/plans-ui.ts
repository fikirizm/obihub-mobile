// Paket kataloğu, salt okuma (saf modül; birim testi dev/test-plans-ui.mjs). Sözleşme: docs/pm/tasarim/paket-yapisi-2026-11-28.md §0.2
// GET /public/plans → packages (ya da plans) [{key, name, badge, description, features[{label, included}], limits{…}, sort_order, visible}].
// Anahtarlar starter · plus · pro · premium (kurumsal listede yok); eski growth → pro, enterprise → premium.
// App Store: uygulama içinde satın alma, fiyat ya da ödeme yönlendirmesi YOK (PM 13 Kas kuralı); fiyat ve kurucu sayacı okunmaz.
// PM 28 Kas: alan adı, bağlantı ya da "web'den yönetin" cümlesi de yok.

export function normalizePlanKey(plan: unknown): string {
  const p = String(plan || "")
    .trim()
    .toLowerCase();
  if (p === "growth") return "pro";
  if (p === "enterprise") return "premium";
  return p;
}

export function planLabel(plan: unknown): string {
  const p = normalizePlanKey(plan);
  if (p === "trial") return "Deneme";
  return p ? p.charAt(0).toLocaleUpperCase("tr-TR") + p.slice(1) : "-";
}

const thousands = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const LIMITS: [string, string][] = [
  ["max_integrations", "Entegrasyon"],
  ["max_products", "Ürün"],
  ["max_orders_monthly", "Aylık sipariş"],
  ["max_warehouses", "Depo"],
];

export type PlanCard = {
  key: string;
  name: string;
  badge: string | null;
  description: string | null;
  current: boolean;
  features: { label: string; included: boolean }[];
  limits: [string, string][];
};

export function plansView(resp: any, currentPlan: unknown): PlanCard[] {
  const raw = Array.isArray(resp?.packages) ? resp.packages : Array.isArray(resp?.plans) ? resp.plans : [];
  const cur = normalizePlanKey(currentPlan);
  return raw
    .filter((p: any) => p && p.key && p.visible !== false && normalizePlanKey(p.key) !== "kurumsal")
    .slice()
    .sort((a: any, b: any) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    .map((p: any) => {
      const key = normalizePlanKey(p.key);
      const lim = p.limits && typeof p.limits === "object" ? p.limits : {};
      const limits: [string, string][] = [];
      for (const [k, label] of LIMITS) {
        if (!(k in lim)) continue;
        const v = lim[k];
        if (v === null) limits.push([label, "Sınırsız"]);
        else if (Number.isFinite(Number(v))) limits.push([label, thousands(Number(v))]);
      }
      if (typeof lim.website_enabled === "boolean") limits.push(["Web mağaza", lim.website_enabled ? "Var" : "Yok"]);
      return {
        key,
        name: String(p.name || planLabel(key)),
        badge: typeof p.badge === "string" && p.badge.trim() ? p.badge.trim() : null,
        description: typeof p.description === "string" && p.description.trim() ? p.description.trim() : null,
        current: key === cur,
        features: (Array.isArray(p.features) ? p.features : [])
          .filter((f: any) => f && typeof f.label === "string" && f.label.trim())
          .map((f: any) => ({ label: f.label.trim(), included: f.included !== false })),
        limits,
      };
    });
}

// ---- Firmanın kendi paketi: GET /billing/trial-status → plan_key, plan_features, founder (paket-yapisi 28 Kas) ----
const FEATURE_ROWS: [string, string, "n" | "b" | "min"][] = [
  ["max_integrations", "Entegrasyon", "n"],
  ["max_products", "Ürün", "n"],
  ["max_orders_monthly", "Aylık sipariş", "n"],
  ["max_warehouses", "Depo", "n"],
  ["max_pos_registers", "POS kasası", "n"],
  ["max_print_devices", "Uzaktan yazdırma cihazı", "n"],
  ["max_team", "Ekip üyesi", "n"],
  ["max_b2b_dealers", "B2B bayi", "n"],
  ["max_b2b_groups", "B2B bayi grubu", "n"],
  ["ai_daily_enrich", "Günlük AI ürün metni", "n"],
  ["ai_daily_image", "Günlük AI görsel", "n"],
  ["obi_daily_chat", "Günlük Obi sohbeti", "n"],
  ["order_poll_minutes", "Sipariş çekme aralığı", "min"],
  ["sms_enabled", "SMS", "b"],
  ["product_stock_sync_enabled", "Kanallara stok ve fiyat gönderimi", "b"],
  ["website_enabled", "Web mağaza", "b"],
  ["b2b_enabled", "B2B bayi portalı", "b"],
  ["custom_theme_included", "Özel tema", "b"],
  ["auto_officialize", "Otomatik resmileştirme", "b"],
];
export function featureRows(f: any): [string, string][] {
  if (!f || typeof f !== "object") return [];
  const out: [string, string][] = [];
  for (const [k, label, kind] of FEATURE_ROWS) {
    if (!(k in f)) continue;
    const v = f[k];
    if (kind === "b") {
      if (typeof v === "boolean") out.push([label, v ? "Var" : "Yok"]);
    } else if (v === null) out.push([label, kind === "min" ? "Anlık" : "Sınırsız"]);
    else if (Number.isFinite(Number(v))) {
      const n = Number(v);
      out.push([label, kind === "min" ? `${thousands(n)} dk` : n === 0 ? "Yok" : thousands(n)]);
    }
  }
  return out;
}
// Kurucu Firma: yalnız rozet. Fiyat kilidi tarihi ve fiyat mobilde gösterilmez (App Store 3.1.1).
export const founderBadge = (f: any): string | null => (f && typeof f === "object" && f.price_lock_until ? "Kurucu Firma" : null);
export function currentPlanKey(t: any): string {
  if (!t || typeof t !== "object") return "";
  return normalizePlanKey(t.plan_key || t.plan || t.subscription_plan_legacy || "");
}
