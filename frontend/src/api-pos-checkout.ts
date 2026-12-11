// T-0130 — /api/pos/checkout çağrıları (sunucu T-0129). Kurallar ./pos-checkout (saf, birim testli).
import { request } from "./api";
import { posSaleFrom } from "./api-pos";
import { draftFrom } from "./pos-checkout";
import { type CustomerHit, canSearch, cleanQuery, hitsFrom } from "./pos-customer-pick";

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
// T-0141: customerId = mevcut cari kartı (sunucu kartla birleştirir; customer yalnız eksik alanları taşır).
export async function createCheckoutDraft(token: string, sale: Record<string, any>, customer: Record<string, string>, idempotencyKey: string, customerId?: string) {
  const body = customerId ? { sale, customer_id: customerId, customer } : { sale, customer };
  return draftFrom(await request<any>(`${BASE}/drafts`, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": idempotencyKey } }, token));
}

// T-0141: hızlı cari arama (ad/unvan, telefon, e-posta, VKN/TCKN; en az 2 harf, en çok 20). Kısa sorguda istek atılmaz.
export async function searchCheckoutCustomers(token: string, q: string): Promise<CustomerHit[]> {
  if (!canSearch(q)) return [];
  return hitsFrom(await request<any>(`${BASE}/customers?q=${enc(cleanQuery(q))}`, { method: "GET" }, token));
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
