// Sipariş adım şeridi ve "sıradaki adım" grupları (T-0088; saf modül, birim testi dev/test-order-steps.mjs).
// Yalnız gösterimdir: eylemler ve birincil düğme kuralı (order-detail-ui primaryAction) değişmez.
// Fatura adımının yeri kanalın ayarından okunur (integration.credentials.invoice_settings).

export type InvoiceWhen = "arrival" | "shipped" | "delivered";
// auto null: kanal ayarı okunamadı (yetki yok ya da bağlantı yok); not yazılmaz.
export type InvoicePlan = { auto: boolean | null; when: InvoiceWhen };

// Kanalların "Faturalandırılacak sipariş durumu" değerleri (prototip GECIS §6d).
const WHEN: Record<InvoiceWhen, string[]> = {
  arrival: ["created", "neworder", "shipment_ready", "processing"],
  shipped: ["shipped", "shipment_in_cargo"],
  delivered: ["delivered", "shipment_delivered", "completed"],
};

export function invoicePlan(inv: any, _channel?: string): InvoicePlan {
  const raw: unknown[] = Array.isArray(inv?.invoice_statuses) && inv.invoice_statuses.length ? inv.invoice_statuses : [inv?.invoice_status];
  const set = raw.map((v) => String(v ?? "").trim().toLowerCase());
  // Birden çok durum seçiliyse en erken olan geçerlidir.
  const when = (["arrival", "shipped", "delivered"] as InvoiceWhen[]).find((w) => WHEN[w].some((v) => set.includes(v))) || "shipped";
  return { auto: inv?.auto_create_invoice === true, when };
}

export type StepKey = "received" | "label" | "cargo" | "invoice" | "delivery";
export type StepState = "done" | "current" | "todo" | "error";
export type Step = { key: StepKey; label: string; state: StepState; note: string };

const LABELS: Record<StepKey, string> = { received: "Alındı", label: "Etiket", cargo: "Kargo", invoice: "Fatura", delivery: "Teslim" };

export function orderSteps(o: { group: string | null; hasLabel: boolean; invoiced: boolean; invoiceError: boolean; plan: InvoicePlan }): Step[] {
  if (!o.group || ["cancelled", "returned", "deleted"].includes(o.group)) return [];
  const shipped = o.group === "shipped" || o.group === "delivered";
  const keys: StepKey[] = ["received", "label", "cargo", "delivery"];
  keys.splice(o.plan.when === "arrival" ? 1 : o.plan.when === "shipped" ? 3 : 4, 0, "invoice");
  const done: Record<StepKey, boolean> = {
    received: true,
    label: o.hasLabel || shipped,
    cargo: shipped,
    invoice: o.invoiced,
    delivery: o.group === "delivered",
  };
  // Sıradaki adım: fatura dışındaki ilk eksik; fatura yalnız sırası "sipariş gelince" ya da kargo bittiyse sıradaki sayılır.
  const current = keys.find((k) => !done[k] && (k !== "invoice" || o.plan.when === "arrival" || shipped));
  return keys.map((key) => {
    const error = key === "invoice" && !o.invoiced && o.invoiceError;
    return {
      key,
      label: LABELS[key],
      state: done[key] ? "done" : error ? "error" : key === current ? "current" : "todo",
      note: key === "invoice" && !o.invoiced ? (error ? "Kesilemedi" : o.plan.auto === null ? "" : o.plan.auto ? "Otomatik" : "Elle") : "",
    };
  });
}

export type NextStep = "payment" | "take" | "invoice" | "label" | "handover";
// Akış sırası; liste başlıkları.
const GROUPS: [NextStep, string][] = [
  ["payment", "Ödemesi beklenen"],
  ["take", "İşleme alınacak"],
  ["invoice", "Faturası kesilecek"],
  ["label", "Etiketi oluşturulacak"],
  ["handover", "Kargoya verilecek"],
];

export function nextStepKey(o: { paymentAwaiting: boolean; takeNeeded: boolean; hasLabel: boolean; invoiced: boolean; invoiceError: boolean; plan: InvoicePlan }): NextStep {
  if (o.paymentAwaiting) return "payment";
  if (o.takeNeeded) return "take";
  if (!o.invoiced && o.plan.when === "arrival" && (o.plan.auto === false || o.invoiceError)) return "invoice";
  return o.hasLabel ? "handover" : "label";
}

export function groupByStep<T>(items: T[], keyOf: (item: T) => NextStep): { key: NextStep; title: string; items: T[] }[] {
  const by = new Map<NextStep, T[]>();
  for (const item of items) {
    const k = keyOf(item);
    by.set(k, [...(by.get(k) || []), item]);
  }
  return GROUPS.filter(([k]) => by.has(k)).map(([key, title]) => ({ key, title, items: by.get(key)! }));
}
