# Gizlilik beyanı taslakları — KULLANICI ONAYI GEREKİR

Kaynak: uygulama kodu (`obihub-mobile/frontend`, 1.1.21). Uygulamada reklam, analitik ya da çökme raporlama SDK'sı yok (Firebase, Sentry, Amplitude vb. bulunmadı). Konum, kişiler, sağlık verisi okunmuyor. İzinler: kamera (barkod, ürün fotoğrafı), fotoğraflar (ürün görseli), Face ID / biyometrik kilit (cihazda kalır, sunucuya gitmez), bildirimler.

Bu bir taslaktır. Hukuki doğruluğu (KVKK metniyle uyumu) kullanıcı ya da danışmanı onaylar.

## 1. App Store — App Privacy (Uygulama Gizliliği)

**Takip (tracking): Hayır.** Veri başka şirketlerin uygulama/sitelerindeki verilerle birleştirilmiyor, reklam için kullanılmıyor.

| Apple veri türü | Toplanıyor | Kullanıcıya bağlı | Amaç |
|---|---|---|---|
| Kişi bilgileri › Ad | Evet | Evet | Uygulama işlevselliği |
| Kişi bilgileri › E-posta adresi | Evet | Evet | Uygulama işlevselliği |
| Kişi bilgileri › Telefon numarası | Evet | Evet | Uygulama işlevselliği |
| Kişi bilgileri › Fiziksel adres | Evet (müşteri/teslimat adresleri) | Evet | Uygulama işlevselliği |
| Finansal bilgiler › Diğer finansal bilgiler | Evet (kasa, banka bakiyesi, fatura, cari) | Evet | Uygulama işlevselliği |
| Kullanıcı içeriği › Fotoğraflar veya videolar | Evet (ürün görseli) | Evet | Uygulama işlevselliği |
| Kullanıcı içeriği › Müşteri desteği | Evet (Obi'ye Sor ve destek talepleri) | Evet | Uygulama işlevselliği, Müşteri desteği |
| Kullanıcı içeriği › Diğer kullanıcı içeriği | Evet (ürün, sipariş, stok kayıtları) | Evet | Uygulama işlevselliği |
| Tanımlayıcılar › Kullanıcı kimliği | Evet | Evet | Uygulama işlevselliği |
| Tanımlayıcılar › Cihaz kimliği | Hayır | — | — |
| Kullanım verileri, Tanılama, Konum, Kişiler, Satın almalar, Tarama/Arama geçmişi, Hassas bilgiler, Sağlık | Hayır | — | — |

Not: Bildirim belirteci (push token) Apple'ın tanımında "Cihaz kimliği" sayılmıyor; yalnız bildirim göndermek için tutuluyor.

## 2. Google Play — Veri güvenliği formu

Genel sorular:
- Uygulama zorunlu veri türlerinden herhangi birini topluyor ya da paylaşıyor mu? **Evet**
- Tüm kullanıcı verileri aktarım sırasında şifreleniyor mu? **Evet** (HTTPS)
- Kullanıcıların verilerinin silinmesini isteyebileceği bir yol sunuyor musunuz? **Evet** → hesap silme URL'si gerekir (henüz yok).
- Hesap oluşturma: uygulamada yok, hesaplar web'den açılıyor ("Uygulama dışında hesap oluşturma"). Play yine de web'de silme isteği bağlantısı ister.

Toplanan veriler (hepsi: **toplanıyor, paylaşılmıyor**, zorunlu, amaç **Uygulama işlevselliği** + **Hesap yönetimi**; kullanıcı verisi geçici değil):

| Play kategorisi | Veri türü |
|---|---|
| Kişisel bilgiler | Ad, E-posta adresi, Telefon numarası, Adres |
| Finansal bilgiler | Diğer finansal bilgiler (kasa, banka, fatura, cari kayıtları) |
| Fotoğraflar ve videolar | Fotoğraflar (ürün görseli; isteğe bağlı) |
| Mesajlar | Diğer uygulama içi mesajlar (Obi'ye Sor, destek; amaç ayrıca **Müşteri desteği**) |
| Uygulama bilgileri ve performansı | — (toplanmıyor) |
| Cihaz veya diğer kimlikler | Cihaz veya diğer kimlikler (bildirim belirteci; amaç: bildirim) |
| Konum, Kişiler, Takvim, Sağlık, Web geçmişi, Uygulama etkinliği | — (toplanmıyor) |

"Paylaşılmıyor" gerekçesi: pazaryerlerine, kargo firmalarına ve e-belge sağlayıcısına giden veri kullanıcının kendi işlemiyle (kullanıcı başlatmalı aktarım) gidiyor; yapay zekâ ve barındırma hizmetleri ObiHub adına veri işleyen hizmet sağlayıcı. Play bu iki durumu "paylaşım" saymıyor.

## Onay için sorular

1. Obi'ye Sor sohbetleri bir yapay zekâ sağlayıcısına gidiyor. Gizlilik politikasında bu hizmet sağlayıcı anılıyor mu? (Anılmıyorsa politika güncellenmeli.)
2. Hesap silme isteği için web adresi (ör. obihub.app/hesap-silme) açılacak mı? Play bunu zorunlu tutuyor.
