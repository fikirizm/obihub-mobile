// NeoPOS sunucu çağrıları (sözleşme: docs/paytr-neopos-plan.md). Uç yoksa (404) özellik hiç görünmez.
import { request } from "./api";
import { posSaleFrom, posPayload } from "./api-pos";
import { NEOPOS_RETURN_URL, paymentState } from "./pos-neopos";

export type NeoposSettings = { ready: boolean; configured: boolean; merchantId: string };

export async function getNeoposSettings(token: string): Promise<NeoposSettings> {
  const d = await request<any>("/pos/neopos", { method: "GET" }, token);
  return { ready: !!d?.ready, configured: !!d?.configured, merchantId: String(d?.merchant_id || "") };
}

export async function saveNeoposSettings(token: string, body: Record<string, string>) {
  return request<any>("/pos/neopos", { method: "PUT", body: JSON.stringify(body) }, token);
}

function payment(d: any) {
  const state = paymentState(d);
  return { id: String(d?.id || ""), state, message: String(d?.message || ""), url: String(d?.payment_url || ""), sale: state === "paid" ? posSaleFrom(d.sale) : null };
}

export async function startNeoposPayment(token: string, sale: ReturnType<typeof posPayload>, idempotencyKey: string) {
  return payment(await request<any>("/pos/neopos/payments", { method: "POST", body: JSON.stringify({ sale, return_url: NEOPOS_RETURN_URL }), headers: { "Idempotency-Key": idempotencyKey } }, token));
}

// data: ödeme uygulamasının dönüşte verdiği şifreli yanıt; sunucu çözer.
export async function checkNeoposPayment(token: string, id: string, data?: string) {
  const path = `/pos/neopos/payments/${encodeURIComponent(id)}`;
  return payment(await (data ? request<any>(`${path}/return`, { method: "POST", body: JSON.stringify({ data }) }, token) : request<any>(path, { method: "GET" }, token)));
}

// Sunucu karar verir: ödeme alınmışsa "paid" döner, iptal edilmez.
export async function cancelNeoposPayment(token: string, id: string) {
  return payment(await request<any>(`/pos/neopos/payments/${encodeURIComponent(id)}/cancel`, { method: "POST" }, token));
}
