# ObiHub mobil 1.1.19 (build 76) — sürüm notu

Durum: kullanıcı bu mobil oturumda "TestFlight'a yükle" dedi (30 Kas 2026). Kapsam: 1.1.18 (f427896) sonrası, dal `surum-1.1.03` ucu.

## TestFlight "Neler yeni" metni (kullanıcıya)

- Sipariş durumları yenilendi: "Bekleyen" yalnız ödemesi beklenen siparişler. Ödenmiş pazaryeri siparişi "Hazırlanıyor" olarak Gönderime hazır'da. Kargo teslim edemediğinde turuncu "Teslim edilemedi" uyarısı.
- Panelde "Kargolanacak" kartı: kargoya verilmemiş tüm açık siparişler. "3 gündür kargolanmadı" uyarısı aynı kümeyi açar.
- Ödemesi beklenen sipariş sesli bildirim vermez; ödenince bir kez çalar.
- Hepsiburada: hakedişler açıldı; "Hepsiburada'da faturalı" rozeti.
- Taksitli web mağazası siparişinde taksit ve vade farkı satırı.
- Stok: depolar arası transfer, depo ve türe göre stok geçmişi.
- Obi'ye Sor: Panel kartı ve Menü girişi.
- Pazaryeri: Müşteri Soruları, iadeler (onay/ret), hakedişler ve güncel bakiye.
- Web Bayileri (B2B), paket bilgileri, Gelen Faturalar kaynağı, NetGSM alıcı listeleri ve birçok düzeltme.

## Yayın adımları

1. `frontend/app.json` → `"version": "1.1.19"`, commit "Sürüm 1.1.19".
2. Yerel EAS build (production, iOS); build numarası 76 (uzak sayaç 75'ten +1).
3. `node dev/check-ios-build.mjs <ipa>` → UYGUN olmalı.
4. Dalı GitHub'a gönder (`surum-1.1.03`), `eas submit` ile TestFlight.
5. PM'e dal ucu, build numarası ve test sonucu bildirilir.
