# ObiHub mobil 1.1.21 — sürüm notu taslağı

Durum: kullanıcı bu mobil oturumda "TestFlight yükleyelim" dedi (1 Ara 2026).
Kapsam: 1.1.20 (aad7b89) sonrası, dal `surum-1.1.03` ucu. Sunucu: pm/yayin-14 (bekleyen koli adedi, ürün besin değerleri) canlıya alınmış olmalı.

## TestFlight "Neler yeni" metni (kullanıcıya)

- Ürün besin değerleri: ürün kartında porsiyon ve "1 porsiyon / 100 g" seçimiyle besin tablosu; diğer sütun kendiliğinden hesaplanır (web ile aynı hesap). Web mağazası teması destekliyorsa görünür.
- Koli: koli değişiminde yeni gönderi açılamazsa istenen adet hatırlanır; "Barkod oluştur" ya da "Yeni barkod" sayacı o adetle başlar.
- Mağazaya ilet: e-belge modülleriyle (Turkcell, E-Faturam, EDM) resmileşen faturada düğme; taslak, iptal ya da e-belgesi iptal edilmiş faturada gizli.
- Küçük düzeltmeler: Ürünler'de stok kısayolları tek satırda; ayrı gönderi düğmesinde metin bölünmesi giderildi.

## Teknik özet (PM için)

- A) cargo_pending_parcels: firstParcels (bekleyen > total_parcels > 1), newShipmentStart (bekleyen > 1), 502'de after502 yerel yansıma (barkod kalkar, adet bekler) + yerel sayaçlar sıfırlanır + yeniden çekme.
- B) src/nutrition.ts (BigInt, ROUND_HALF_UP; web lib/nutrition.js aynası), ortak 29 vektör dev/fixtures/nutritionVectors.json; ProductNutritionCard (supported:true + kind≠service; düzenleme katalog yetkisiyle).

## Yayın adımları

1. `frontend/app.json` → `"version": "1.1.21"`, commit "Sürüm 1.1.21".
2. Yerel EAS build (production, iOS); build numarası 78.
3. `node dev/check-ios-build.mjs <ipa>` → UYGUN.
4. Dal GitHub'a (SSH), `eas submit` ile TestFlight.
