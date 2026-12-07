// "Uzaktan yazdır" görünürlüğü. Kaynak web ile aynı uç: GET /settings/auto-print.
// Sunucu işi yalnız anahtar açık ve bir yazdırma bilgisayarı bağlıyken kuyruğa alır; düğme de o firmada görünür.
// Yanıt yoksa gizli (web'deki güvenli varsayılan).
export function remotePrintReady(s: { allowed?: boolean; enabled?: boolean; has_agent_token?: boolean } | null | undefined): boolean {
  return Boolean(s?.allowed && s.enabled && s.has_agent_token);
}
