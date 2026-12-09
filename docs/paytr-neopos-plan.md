# PayTR NeoPOS Bridge — iş planı (T-0097)

Kaynak: `ObiHubWorkSpace/PayTR NeoPOS Bridge 1.pdf` ve PayTR destek yanıtları (8 ve 9 Ara 2026).
API adresi: beta `https://sirius-beta.paytr.com` (test_mode 1), canlı `https://sirius-4x.paytr.com`; sunucuda ortama göre ayarlanır.

## Akış
1. Sunucu: `POST /sdk/auth/login` (merchant_id, public_key, paytr_token) → access token.
2. Sunucu: `POST /sdk/neopos/payment` → ödeme oturum token'ı.
3. Android: `https://www.paytr.com/payment?paymentSessionToken=…` açılır; kart okutulur.
4. Sonuç iki yoldan gelir: (a) asıl kanıt: Payneos, ödeme isteğinde verdiğimiz `callback` adresine doğrudan POST eder (PayTR 9 Ara); (b) yalnız arayüz dönüşü: ödeme uygulaması aynı adresi app link olarak açar, `?data=` (şifreli).
5. Sunucu callback'i doğrular, satışı tamamlar; uygulama yalnız sunucudan durumu sorar. Fatura mevcut fişten faturaya akışıyla.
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
Kapandı: domain (beta/canlı), callback'in sunucuya POST ile geldiği. PDF'te yok; kullanıcı kararı (9 Ara): PayTR'ye sorulmaz, beta ortamında denenerek bulunur: callback POST gövdesi, hash doğrulaması, durum sorgulama ucu, callback yanıtı, aynı adresin hem POST hem app link olması, ödeme isteğindeki paytr_token formülü, `amount`/`payment_amount` çelişkisi. PDF'te olan: `data` çözülünce `Status` (3 ödeme yapıldı, 5 iptal, 1/2/4/6 hata) ve `Transaction.Receipt.Approved`, `Amount`, `Rrn` alanları (PDF sonu, "Servisten Dönen Cevaplar").

## Kullanıcı yanıtı ve doğrulama (8 Ara)
- Her firma kendi PayTR bilgisiyle bağlanır; mağazada NeoPOS yetkisi açık olmalı (panel: SDK API Kullanıcıları → NeoPOS).
- Telefonda PayTR ve NeoPOS uygulamaları kurulu olmalı. Google Play için ek beyan/onay yok (kullanıcı bilgisi).
- Firma ayarı: merchant_id, merchant_key, merchant_salt, public_key, private_key.
- `callback` hem PayTR'nin sunucuya POST ettiği adres hem de ödeme uygulamasının bizi açtığı app link'tir (PDF örneği iade için `https://provisionpay.com/receipt`, manifest `/receipt`). Test: `test_mode: 1`.
- dev.paytr.com/neopos'ta API ayrıntısı yok; genel durum sorgu (dev.paytr.com/durum-sorgu) NeoPOS'tan söz etmiyor, testte doğrulanacak.

Açık kalan (beta denemesiyle bulunacak, bkz. "Callback doğrulaması"): callback gövdesi, hash formülü, durum sorgu ucu; ödeme isteğinin paytr_token formülü ve tutar alanı; iade ve sorguda hangi merchant_oid (örnekte `NPOS…`).

## Sunucu sözleşmesi (T-0098; mobil buna göre yazıldı, sunucu henüz YOK)
Kullanıcı onayı 8 Ara. PayTR koşulu ekranda yazılı: "POS ihtiyacı olan ve yazarkasa mükellefi olmayan işletmeler".
Uç yoksa (404) mobilde hiçbir NeoPOS öğesi görünmez.

| Uç | İstek | Yanıt |
|---|---|---|
| `GET /pos/neopos` | | `{ready, configured, merchant_id}`; anahtarlar asla dönmez. `ready` = anahtarlar kayıtlı ve PayTR girişi doğrulandı |
| `PUT /pos/neopos` (ayar yetkisi) | `merchant_id, merchant_key, merchant_salt, public_key, private_key` (yalnız dolu alanlar) | aynı görünüm |
| `POST /pos/neopos/payments` + `Idempotency-Key` | `{sale: <POST /pos/sales gövdesi, payment_type kart>, return_url}` | `{id, status:"pending", payment_url}`; tutar sunucuda hesaplanır, stok/rezerv denetimi burada |
| `GET /pos/neopos/payments/{id}` | | `{id, status: pending/paid/failed/cancelled, message, sale}` |
| `POST https://api.obihub.app/neopos/donus` (herkese açık, kimliksiz; `/api` önekinin dışında) | PayTR/Payneos callback gövdesi | PayTR'nin beklediği yanıt (sorulacak). Ödemeyi bizim `merchant_oid`'imizle bulur |
| `POST /pos/neopos/payments/{id}/return` | `{data}` (şifreli yanıt) | aynı; yedek/doğrulama yolu |
| `POST /pos/neopos/payments/{id}/cancel` | | aynı; ödeme alınmışsa `paid` döner |

- `paid` yalnız `sale` (POSSaleResponse) ile döner; satışı sunucu, doğrulamadan sonra, bir kez yazar. Doğrulanamayan ödeme `pending` kalır.
- Callback kimliksiz bir uçtur: gövdeye tek başına güvenilmez; satışı yalnız aşağıdaki doğrulama kesinleştirir.

### Callback doğrulaması (beta ile sabitlenir; kullanıcı kararı 9 Ara)
1. Kayıt: callback gelince sunucu ham gövdeyi ve başlıkları beta kaydına yazar (anahtar, salt ve kart verisi maskeli; canlıda ham gövde saklanmaz). Hash, PayTR'nin bilinen kalıbıyla denenir: `base64(HMAC-SHA256(merchant_oid + merchant_salt + status + total_amount, merchant_key))`. Tutmazsa dokümandaki NeoPOS `paytr_token` formülü ve gövdedeki alanların sırası denenir. Hangi formülün tuttuğu beta denemesiyle sabitlenir ve bu belgeye yazılır.
2. Kesinleştirme: PDF'te durum sorgu ucu yok. Satış, şu ikisinden biri sağlanınca kesinleşir (a) callback hash'i beta denemesinde sabitlenen formülle doğrulanır ve `merchant_oid` ile tutar bizim ödeme kaydımızla eşleşir; (b) şifreli `data` sunucuda firmanın anahtarıyla çözülür, `Status` 3, `Transaction.Receipt.Approved` true, tutar ve kayıt eşleşir, `Rrn` kaydedilir. İkisi de sağlanmazsa ödeme "doğrulanamadı / beklemede" kalır, kasaya ve satışa yazılmaz (mobilde `pending`). App link'ten gelen `data` telefondan sunucuya iletilir (`/return`) ve yalnız sunucuda çözülür; istemcide çözülen sonuç kanıt sayılmaz. Betada ayrıca doğrulanır: yanlış anahtarla/uydurma `data` çözülemez ya da reddedilir. Betada durum sorgu ucu bulunursa ek teyit olarak eklenir.
3. İdempotans: aynı `merchant_oid` için birden çok POST gelirse tek kayıt oluşur, ikinci satış yazılmaz; PayTR'ye her durumda `OK` dönülür (yanıt biçimi betada doğrulanır).
4. Adresler: beta `https://sirius-beta.paytr.com` (test_mode 1), canlı `https://sirius-4x.paytr.com`; ortam ayarla seçilir.

- Uygulama sonucu yalnız sunucudan okur (`GET .../payments/{id}`); app link'teki `data` uygulamada çözülmez, sunucuya iletilir (`/return`).
- `payment_url` yalnız `https://www.paytr.com/` ile başlar (mobil başkasını açmaz).
- Callback adresi (ödeme isteğinde `callback`) = istekteki `return_url` = `https://api.obihub.app/neopos/donus`. Aynı yola iki istek gelir: Payneos'tan sunucuya POST (asıl kanıt) ve ödeme uygulamasının açtığı GET (app link; Android'de uygulama açılır, açılmazsa sade bir bilgi sayfası). Aynı alanda `/.well-known/assetlinks.json` gerekir (paket `com.obihub.mobile`, Play uygulama imzası SHA-256). Android'de test için EAS imzasının parmak izi de eklenmeli.
- Açık: NeoPOS satışının iptali/iadesi (kart tekrar okutulur) 2. aşama. O zamana kadar sunucu, NeoPOS satışını silerken karttan iade yapılmadığını bildirmeli.
- Web: NeoPOS anahtar ayarı (eşdeğerlik).
- NeoPOS parası PayTR bakiyesine geçer: bu satışta `card_account_id` PayTR hesabı olabilir; "web ödeme hesabı" uyarısı NeoPOS için geçerli değil, bu seçim tezgâh POS varsayılanı yapılmamalı.
