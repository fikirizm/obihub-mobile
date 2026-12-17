// T-0232: PDF'i olmayan gelen e-faturanın HTML görünümü için güvenlik kuralları (saf modül).
// Uzak kaynak (izleme pikseli, yazı tipi, çerçeve) yüklenmez; yalnız gömülü görsel ve satır içi stil.
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'">`;

// DOCTYPE başta kalmalı (yoksa görünüm "quirks" kipine düşer); ilke belgenin geri kalanından önce gelir.
export function safeDocumentHtml(html: string) {
  const prolog = /^\s*(?:<\?xml[^>]*>\s*)?(?:<!doctype[^>]*>)?/i.exec(html)?.[0] || "";
  return prolog + CSP + html.slice(prolog.length);
}

export const allowDocumentRequest = (url: string) => url.startsWith("about:");
