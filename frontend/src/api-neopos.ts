// NeoPOS sunucu çağrıları (sözleşme: docs/paytr-neopos-plan.md). Uç yoksa (404) özellik hiç görünmez.
import { request } from "./api";
import { posSaleFrom, posPayload } from "./api-pos";
import { payCheckoutDraft } from "./api-pos-checkout";
import { NEOPOS_RETURN_URL, neoposAccounts, neoposMode, type NeoposMode, paymentState, paymentTestOk, type NeoposAccount } from "./pos-neopos";

export type NeoposSettings = {
  ready: boolean;
  mode: NeoposMode;
  configured: boolean;
  merchantId: string;
  testMode: boolean;
  accountId: string;
  accountName: string;
  missing: string[];
  verifyError: string;
};

export async function getNeoposSettings(token: string): Promise<NeoposSettings> {
  const d = await request<any>("/pos/neopos", { method: "GET" }, token);
  return {
    ready: !!d?.ready,
    // Satış ekranı Platform'u ayrıca denetler; burada yalnız sunucu yanıtı çözülür.
    mode: neoposMode("android", { ready: !!d?.ready, mode: d?.mode }),
    configured: !!d?.configured,
    merchantId: String(d?.merchant_id || ""),
    testMode: d?.test_mode !== false,
    accountId: String(d?.collection_account_id || ""),
    accountName: String(d?.collection_account?.name || ""),
    missing: Array.isArray(d?.missing) ? d.missing.map(String) : [],
    verifyError: String(d?.verify_error || ""),
  };
}

// Tahsilat hesabı seçenekleri: POS ödeme ayarlarının uygun hesapları (satış izni ister; sahipte vardır).
export async function getNeoposAccounts(token: string): Promise<NeoposAccount[]> {
  return neoposAccounts(await request<any>("/pos/payment-settings", { method: "GET" }, token));
}

export async function saveNeoposSettings(token: string, body: Record<string, string | boolean | null>) {
  return request<any>("/pos/neopos", { method: "PUT", body: JSON.stringify(body) }, token);
}

function payment(d: any) {
  const state = paymentState(d);
  return { id: String(d?.id || ""), draftId: String(d?.draft_id || ""), state, message: String(d?.message || ""), url: String(d?.payment_url || ""), sale: state === "paid" ? posSaleFrom(d.sale) : null, testOk: paymentTestOk(d) };
}

export async function startNeoposPayment(token: string, sale: ReturnType<typeof posPayload>, idempotencyKey: string) {
  return payment(await request<any>("/pos/neopos/payments", { method: "POST", body: JSON.stringify({ sale, return_url: NEOPOS_RETURN_URL }), headers: { "Idempotency-Key": idempotencyKey } }, token));
}

// T-0130: taslağa bağlı ödeme (müşteri bilgisi taslakta). Ödeme hata/iptalde taslak kalır; aynı taslakla yeniden başlatılır.
export async function startDraftNeoposPayment(token: string, draftId: string, idempotencyKey: string) {
  return payment(await payCheckoutDraft(token, draftId, idempotencyKey));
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
