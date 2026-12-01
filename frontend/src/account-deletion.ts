// Hesap ve firma silme talebi (App Store 5.1.1(v), Google Play hesap silme; PM 1 Ara sözleşmesi; saf modül, birim testi
// dev/test-account-deletion.mjs). Uçlar: GET /account/deletion-request → {status: none|pending, requested_at?, scheduled_for?};
// POST {password, reason?} → 202 {status: pending, requested_at, scheduled_for (talep + 30 gün)}; 401 INVALID_PASSWORD,
// 403 ACCOUNT_DELETE_OWNER_ONLY; DELETE → talep iptal. Yer: Menü > Ayarlar, en altta.

export const DELETION_PATH = "/account/deletion-request";
export const OWNER_ONLY_TEXT = "Silme talebini yalnız firma sahibi açabilir.";
const clean = (v: unknown) => String(v ?? "").trim();

export const validatePassword = (p: string) => (clean(p) ? "" : "Onaylamak için parolanızı girin.");
// Parola olduğu gibi gönderilir (boşluklar parolanın parçası olabilir); neden isteğe bağlı.
export function requestBody(password: string, reason: string) {
  return clean(reason) ? { password, reason: clean(reason) } : { password };
}

export function dayText(iso: unknown) {
  const mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean(iso));
  return mm ? `${mm[3]}.${mm[2]}.${mm[1]}` : "";
}
export function statusView(r: any) {
  const pending = r?.status === "pending";
  const requestedAt = dayText(r?.requested_at);
  const scheduledFor = dayText(r?.scheduled_for);
  let text = "";
  if (pending) {
    text =
      requestedAt && scheduledFor
        ? `Silme talebiniz ${requestedAt} tarihinde alındı. Hesabınız ve firmanızın verileri ${scheduledFor} tarihinde kalıcı olarak silinecek. O güne kadar talebi iptal edebilirsiniz.`
        : "Silme talebiniz alındı. Silme gerçekleşene kadar talebi iptal edebilirsiniz.";
  }
  return { pending, requestedAt, scheduledFor, text };
}

export function confirmCopy(companyName: string) {
  const who = clean(companyName) ? `${clean(companyName)} firmasının` : "Firmanızın";
  return {
    title: "Hesap ve firma silinsin mi?",
    message: `${who} tüm verileri 30 gün sonra kalıcı olarak silinir. Bu süre içinde talebi iptal edebilirsiniz.`,
    confirmLabel: "Silme talebi aç",
  };
}

export function errorText(e: any): string {
  // Eşleme koda bağlı (PM 1 Ara: sunucu 400 + detail.code döner; eski 401 de aynı kodla gelir).
  if (e?.code === "INVALID_PASSWORD") return "Parola yanlış. Tekrar deneyin.";
  if (e?.code === "ACCOUNT_DELETE_OWNER_ONLY") return OWNER_ONLY_TEXT;
  const msg = clean(e?.message);
  return msg && !/^Sunucu hatası/.test(msg) ? msg : "Silme talebi şu an işlenemedi. Biraz sonra tekrar deneyin.";
}
// Sunucu ucu henüz yoksa (eski sunucu) ekran talep açtırmaz.
export const unavailable = (e: any) => [404, 405].includes(Number(e?.status));

// Parola reddi 401 (INVALID_PASSWORD) oturum düşmesi değildir: ortak request() bu durumda anahtar yenilemez ve çıkış yaptırmaz
// (yoksa yanlış parola kullanıcıyı uygulamadan atardı).
const PASSWORD_401_CODES = new Set(["INVALID_PASSWORD"]);
export const isPasswordReject = (status: number, code: unknown) => status === 401 && PASSWORD_401_CODES.has(String(code || ""));
