# ObiHub mobil 1.1.26 — sürüm notu

Durum: TestFlight'a ve Google Play'e YÜKLENMEDİ. Kapsam: T-0098 PayTR NeoPOS (mobil taraf).

## Değişenler
- Android + NeoPOS bağlı firma: Hızlı satışta Kart seçilince "Temassız kartla al".
- Ayarlar → PayTR NeoPOS (firma kendi PayTR bilgisini girer).
- Dönüş bağlantısı (`app.json` intentFilters), ekran `app/neopos/donus.tsx`.

## Yayın koşulu
Sunucu uçları henüz yok: bu sürümde NeoPOS öğeleri görünmez. Sözleşme: `docs/paytr-neopos-plan.md`.
Android'de doğrulama için `assetlinks.json` gerekir. Gerçek cihaz ve gerçek ödeme denenmedi.
iOS'ta tahsilat yok; ayar satırı (sunucu hazır olunca) iOS'ta da görünür.

Kareler: `docs/ekran-t0098/` (web önizlemede platform koşulu geçici kaldırılarak çekildi).
