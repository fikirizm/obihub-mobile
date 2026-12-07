# ObiHub mobil 1.1.24 — sürüm notu

Durum: hazır, TestFlight'a YÜKLENMEDİ (kullanıcının "yükle" sözü beklenir). Kapsam: T-0093 tasarım/UX elden geçirme.

## TestFlight "Neler yeni"
- Mağazaya dokununca artık o mağazanın siparişleri açılır; ayarlar sağ üstteki simgede.
- Düğmeler tüm ekranlarda aynı boyut, hiza ve sırada.
- Uzaktan yazdırma açıksa sipariş ekranında Yazdır'ın yanında "Uzaktan yazdır".

## Değişenler
- `src/ui/Button.tsx`: `ButtonGroup` (yan yana eylemler), iki yükseklik (48 / 44), tehlike düğmesi kırmızı tonlu, `selected` durumu.
- Yeni ekran `app/channel-settings.tsx`; `app/integrations/[id].tsx` yalnız sipariş listesi + senkron.
- `src/remote-print.ts`: `GET /settings/auto-print` → `allowed && enabled && has_agent_token`.
- Kareler: `docs/ekran-t0093/once` ve `sonra` (açık + koyu). Gezinme yapısı ve sipariş sesi değişmedi.

## Build
Build numarası EAS tarafından artırılır (appVersionSource: remote, autoIncrement).
