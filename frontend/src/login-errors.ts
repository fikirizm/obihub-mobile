// Giriş hatası metinleri (saf modül; birim testi dev/test-login-errors.mjs).
// POST /auth/login gövdesinde makine okunur `code` (13 Kas 2026; docs/mobil-oturum-icin-notlar.md). `detail` ve HTTP durumları değişmedi.
//  INVALID_CREDENTIALS 401 · ACCOUNT_INACTIVE 401 · ACCOUNT_SUSPENDED 403 · SUBSCRIPTION_EXPIRED 403 · LOGIN_LOCKED 429 (+ Retry-After sn)
//  24 Kas 2026 (Amazon DPP 1.4.1): PASSWORD_EXPIRED 403 — şifre 365 günden eski; şifre sıfırlama akışı bu kullanıcıda çalışır.
//  Kilit artık kalıcı (Mongo sayacı; 10 deneme → 15 dk), metin aynı.

// reset: giriş ekranı "Yeni şifre belirle" yönlendirmesini öne çıkarır (şifre sıfırlama e-postayla doldurulmuş açılır).
export type LoginErrorView = { text: string; reset: boolean };

// App Store 3.1.1 (T-0092): etkin olmayan hesapta neden, paket ya da web yönlendirmesi söylenmez.
const INACTIVE = "Hesabınız şu an etkin değil. Firma yöneticinize başvurun.";

export function loginErrorText(e: any): LoginErrorView {
  const code = typeof e?.code === "string" ? e.code : "";
  const detail = typeof e?.message === "string" ? e.message.trim() : "";
  switch (code) {
    case "INVALID_CREDENTIALS":
      return { text: "E-posta veya şifre hatalı.", reset: false };
    case "ACCOUNT_INACTIVE":
    case "ACCOUNT_SUSPENDED":
    case "SUBSCRIPTION_EXPIRED":
      return { text: INACTIVE, reset: false };
    case "PASSWORD_EXPIRED":
      // PM sözleşmesi (25 Kas): sunucunun detail metni gösterilir, kullanıcı doğrudan "Şifremi unuttum" akışına yönlenir.
      return { text: detail && !/^Sunucu hatası/.test(detail) ? detail : "Şifrenizin süresi doldu (365 gün). Lütfen 'Şifremi unuttum' ile yeni şifre belirleyin.", reset: true };
    case "LOGIN_LOCKED": {
      const sec = Number(e?.retryAfter);
      const min = Number.isFinite(sec) && sec > 0 ? Math.max(1, Math.ceil(sec / 60)) : 15;
      return {
        text: `Çok fazla hatalı deneme yapıldı. ${min} dakika sonra yeniden deneyin ya da "Şifremi unuttum" ile şifrenizi sıfırlayın. Sorun sürerse ObiHub destekle iletişime geçin.`,
        reset: true,
      };
    }
  }
  // Kodsuz 403 (eski sunucu): hesap engeli sayılır.
  if (Number(e?.status) === 403) return { text: INACTIVE, reset: false };
  return { text: detail || "Giriş başarısız oldu.", reset: false };
}
