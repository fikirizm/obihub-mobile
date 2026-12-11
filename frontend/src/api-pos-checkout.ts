// T-0130 — /api/pos/checkout çağrıları (sunucu T-0129). Kurallar ./pos-checkout (saf, birim testli).
import { request } from "./api";
import { posSaleFrom } from "./api-pos";
import { draftFrom } from "./pos-checkout";

const BASE = "/pos/checkout";
const enc = encodeURIComponent;

export async function getCheckoutSettings(token: string): Promise<{ autoInvoice: boolean }> {
  const d = await request<any>(`${BASE}/settings`, { method: "GET" }, token);
  return { autoInvoice: d?.auto_invoice === true };
}

export async function saveCheckoutSettings(token: string, autoInvoice: boolean): Promise<{ autoInvoice: boolean }> {
  const d = await request<any>(`${BASE}/settings`, { method: "PUT", body: JSON.stringify({ auto_invoice: autoInvoice }) }, token);
  return { autoInvoice: d?.auto_invoice === true };
}

// Aynı anahtar + aynı sepet/müşteri yeniden gönderilirse aynı taslak döner (ağ belirsizliğinde güvenli).
export async function createCheckoutDraft(token: string, sale: Record<string, any>, customer: Record<string, string>, idempotencyKey: string) {
  return draftFrom(await request<any>(`${BASE}/drafts`, { method: "POST", body: JSON.stringify({ sale, customer }), headers: { "Idempotency-Key": idempotencyKey } }, token));
}

export async function listCheckoutDrafts(token: string) {
  const d = await request<any>(`${BASE}/drafts`, { method: "GET" }, token);
  return (Array.isArray(d?.items) ? d.items : []).map(draftFrom);
}

export async function deleteCheckoutDraft(token: string, id: string) {
  return request<any>(`${BASE}/drafts/${enc(id)}`, { method: "DELETE" }, token);
}

// Yanıt /pos/neopos/payments ile aynı ödeme görünümü (+ draft_id); useNeopos çözer.
export async function payCheckoutDraft(token: string, id: string, idempotencyKey: string) {
  return request<any>(`${BASE}/drafts/${enc(id)}/neopos`, { method: "POST", body: "{}", headers: { "Idempotency-Key": idempotencyKey } }, token);
}

// Manuel NeoPOS: "Ödeme alındı" → taslaktan tek satış (sunucu idempotent).
export async function completeCheckoutDraftManual(token: string, id: string) {
  const d = await request<any>(`${BASE}/drafts/${enc(id)}/manual`, { method: "POST", body: "{}" }, token);
  return posSaleFrom(d?.sale);
}

// Fişi faturalandır + resmileştir + e-posta (otomatik fatura hatasında elle yeniden deneme). Biten adım tekrarlanmaz.
export async function invoiceCheckoutSale(token: string, saleId: string) {
  return request<any>(`${BASE}/sales/${enc(saleId)}/invoice`, { method: "POST", body: "{}" }, token);
}
