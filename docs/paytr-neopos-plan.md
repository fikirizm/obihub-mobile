# PayTR NeoPOS Bridge — iş planı (T-0097)

Kaynak: `ObiHubWorkSpace/PayTR NeoPOS Bridge 1.pdf` ve PayTR destek yanıtı (8 Ara 2026).

## Akış
1. Sunucu: `POST /sdk/auth/login` (merchant_id, public_key, paytr_token) → access token.
2. Sunucu: `POST /sdk/neopos/payment` → ödeme oturum token'ı.
3. Android: `https://www.paytr.com/payment?paymentSessionToken=…` açılır; kart okutulur.
4. Sonuç uygulamaya `?data=` (şifreli) ile ve/veya callback adresine döner (netleşmeli).
5. Sunucu doğrular, satışı tamamlar; fatura mevcut fişten faturaya akışıyla.
İade: `DELETE /sdk/neopos/refund` → token → kart tekrar okutulur (kısmi tutar verilebiliyor).

## Kurallar
- Yalnız Android; iOS'ta düğme görünmez.
- merchant_key/salt, public/private key yalnız sunucuda (şifreli, firma bazında). Dokümandaki SDK örneği private key'i uygulamaya koyuyor: yapılmayacak.
- Satış, sunucu onayı doğrulamadan tamamlanmaz; aynı merchant_oid iki kez satış yazmaz.

## İş (tahmin; yanıtlar gelmeden kesin değil)
- Sunucu 3-4 gün: NeoPOS anahtar ayarı (mevcut `website_paytr.py` yalnız id/key/salt tutuyor), ödeme başlatma, callback, durum, iade, POS satışına bağlama, tahsilat hesabı.
- Mobil 2-3 gün: "Temassız kartla al", dönüş ekranı, app link (`intentFilters`; obihub alan adında `assetlinks.json` web işi).
- Web: ayar alanı. Gerçek cihaz testi 2 gün.

## Dokümanda eksik (PayTR'ye sorulacak)
Domain ve test koşulları; ödeme isteğindeki paytr_token formülü; callback gövdesi ve hash doğrulaması; `data` şifresinin sunucuda çözümü; durum sorgulama ucu; telefona kurulacak uygulama; `amount`/`payment_amount` çelişkisi; üyelik, ÖKC, ücret, Google Play koşulları.

## Kullanıcı yanıtı ve doğrulama (8 Ara)
- Her firma kendi PayTR bilgisiyle bağlanır; mağazada NeoPOS yetkisi açık olmalı (panel: SDK API Kullanıcıları → NeoPOS).
- Telefonda PayTR ve NeoPOS uygulamaları kurulu olmalı. Google Play için ek beyan/onay yok (kullanıcı bilgisi).
- Firma ayarı: merchant_id, merchant_key, merchant_salt, public_key, private_key.
- PDF'e göre `callback`, ödeme uygulamasının bizi açtığı app link'tir (`?data=` şifreli). Test: `test_mode: 1`.
- dev.paytr.com/neopos'ta API ayrıntısı yok; genel durum sorgu (dev.paytr.com/durum-sorgu) NeoPOS'tan söz etmiyor, testte doğrulanacak.

Açık kalan: API domain; ödeme isteğinin paytr_token formülü ve tutar alanı; sunucu bildirimi var mı (hash); `data`yı sunucuda çözme yöntemi; durum sorgu ve iadede hangi merchant_oid.
