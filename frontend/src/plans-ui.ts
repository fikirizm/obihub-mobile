// Paket kataloğu, salt okuma (saf modül; birim testi dev/test-plans-ui.mjs). Sözleşme: docs/pm/tasarim/paket-yapisi-2026-11-28.md §0.2
// GET /public/plans → packages (ya da plans) [{key, name, badge, description, features[{label, included}], limits{…}, sort_order, visible}].
// Anahtarlar starter · plus · pro · premium (kurumsal listede yok); eski growth → pro, enterprise → premium.
// App Store: uygulama içinde satın alma, fiyat ya da ödeme yönlendirmesi YOK (PM 13 Kas kuralı); fiyat ve kurucu sayacı okunmaz.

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

export const MANAGE_TEXT = "Paket değişikliği ve ödemeler obihub.app üzerinden yönetilir.";
