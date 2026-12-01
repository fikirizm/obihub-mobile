# ObiHub mağaza sayfaları (App Store + Google Play)

Hazırlanma: 1 Aralık 2026. Durum: **kullanıcı onayladı; App Store Connect dolduruldu (1 Ara 2026), incelemeye gönderilmedi.** Google Play hesabı henüz yok.

| Dosya | İçerik |
|---|---|
| `app-store.md` | Ad, alt başlık, anahtar kelimeler, tanıtım metni, açıklama, neler yeni, kategori, URL'ler, inceleme notu |
| `google-play.md` | Başlık, kısa ve tam açıklama, mağaza ayarları |
| `gizlilik-beyani.md` | App Privacy ve Play veri güvenliği taslağı |
| `gorseller/app-store-iphone-6.9/` | 9 kare, 1320×2868 (kaynak) |
| `gorseller/app-store-iphone-6.3/` | 9 kare, 1206×2622 — App Store Connect'e yüklenen (yeni arayüz "iPhone with Dynamic Island, medium display" 6.1/6.3" istiyor) |
| `gorseller/app-store-ipad-13/` | 8 kare, 2064×2752 |
| `gorseller/google-play-telefon/` | 8 kare, 1350×2400 (Play tam 9:16 istiyor) |
| `gorseller/google-play-diger/` | Öne çıkan görsel 1024×500, simge 512×512 |
| `_uretim/` | Görselleri yeniden üretmek için betikler |

## ASO önerisi (kısa gerekçe)

- **Ad: "ObiHub: E-ticaret ve Muhasebe".** Marka yeni, kimse "ObiHub" diye aramıyor. Adın en ağırlıklı alan olduğu iki mağazada da en geniş iki aramayı (e-ticaret, muhasebe) ada koyduk.
- **App Store alt başlık: "Pazaryeri, Sipariş, e-Fatura".** Satıcının asıl derdi (pazaryeri siparişi) ve en çok aranan zorunlu iş (e-Fatura). Marka tanımı "Ticaretinizin İşletim Sistemi" tanıtım metninde, açıklamanın ilk satırında ve ilk görselde aynen var. İsterseniz alt başlık da bu olabilir; arama gücü düşer.
- **Anahtar kelimeler:** stok, kargo, etiket, ön (muhasebe), arşiv (e-Arşiv), entegrasyon, cari, kasa, hakediş, depo, barkod, satıcı, mağaza, irsaliye, kobi, pos. Apple alanları birleştirerek "ön muhasebe", "kargo etiketi", "e-arşiv", "stok takibi" gibi aramaları karşılar.
- **Pazaryeri adları (Trendyol, Hepsiburada…)** anahtar kelimede yok, açıklamada var. Apple başka markaları anahtar kelimede reddedebiliyor. Play'de tam açıklama aranıyor, bu yüzden Play metninde bu adlar ve "stok takibi", "ön muhasebe", "e-Arşiv" doğal cümlelerle geçiyor.
- **Görseller:** ilk iki kare aramada liste görünümünde çıkar: 1) marka tanımı + Panel ve Obi, 2) tüm mağazalar tek yerde (pazaryeri logoları). Sonra sipariş, kargo etiketi, finans, hakediş, stok, Obi'ye Sor.
- **Fiyat ve satın alma yok:** metinlerde fiyat, "web'den satın alın" ya da ödeme yönlendirmesi yok (App Store 3.1.1 / 3.1.3). Play açıklamasının son satırı yalnız hesap açmayı anar; istenirse kaldırılır.

## Görseller nasıl üretildi

- Ekranlar uygulamanın kendisinden: Expo web (8081), mock API'nin ayrı bir kopyası (8798, demo kipi: "Örnek / Demo" adlar). Gerçek müşteri verisi yok.
- Tek başsız tarayıcı süreci (Playwright + Chrome) bütün çekimi ve kompozisyonu yaptı; tarayıcı tekrar tekrar açılıp kapanmadı.
- Çekime özel düzeltmeler (uygulama kodu değişmedi): Panel'de alt menü düğmesinin altına giren "Dikkat isteyenler" satırları gizlendi; sipariş ayrıntısında "Yurtiçi gönderisi açılamaz" uyarısı gizlendi; grafik etiketlerine sistem yazı tipi verildi; mock'taki geçici Woo hatası ve Hepsiburada yetki uyarısı kapatıldı.
- Kompozisyon: marka gradyanı, ışık, ızgara, cihaz çerçevesi (iPhone: Dynamic Island; Play: delik kamera), seçili karelerde büyütülmüş "odak kartı", 3B Obi.

## Açık riskler (yüklemeden önce bilinmeli)

1. **Hesap silme.** Uygulamada kullanıcının kendi hesabını silme yolu yok. Kayıt uygulamada olmadığı için Apple 5.1.1(v) doğrudan uygulanmayabilir, ama inceleyen sorabilir; Çalışanlar ekranında ekip üyesi açılıyorsa risk artar. **Google Play, hesabı olan her uygulama için web'de hesap silme isteği URL'si ister** (ör. obihub.app/hesap-silme). Mobil oturum / PM işi.
2. **Demo hesap.** App Review ve Play "Uygulama erişimi" için dolu verili demo hesap gerekli. E-posta/şifreyi kullanıcı girer.
3. **Pazaryeri logoları** (2. kare). Entegrasyonu anlattığı için genelde sorun olmaz; inceleme itiraz ederse 2. kare logosuz çipsiz sürümle değiştirilir.
4. **Obi'ye Sor ve yapay zekâ.** Gizlilik politikasında yapay zekâ hizmet sağlayıcısı anılmalı (gizlilik-beyani.md, soru 1).

## App Store Connect'te yapılanlar (1 Ara 2026)

- Uygulama Bilgileri: ad "ObiHub: E-ticaret ve Muhasebe", alt başlık "Pazaryeri, Sipariş, e-Fatura", kategori İş + Finans. Kaydedildi.
- Sürüm 1.0 (Türkçe): tanıtım metni, açıklama, anahtar kelimeler, destek ve pazarlama URL'si, telif, inceleme notu. Kaydedildi.
- Ekran görüntüleri: iPhone 9 kare (6.3"), iPad 13" 8 kare. Sıra doğru.
- App Privacy: gizlilik URL'si + 9 veri türü (hepsi Uygulama işlevselliği, kimliğe bağlı, takip yok). **Publish'e basılmadı.**
- Yaş derecelendirmesi: tüm sorular Hayır/Yok → 4+. Kaydedildi.
- Fiyat: Ücretsiz (0 $), taban ABD. Onaylandı.
- Build 78 seçildi, sürüm numarası 1.1.21 yapıldı. Content Rights: "Evet, gerekli haklar var" (kullanıcı onayı).
- Demo hesap: appreview@obihub.app (şifre kullanıcıda). Yeni cihaz e-posta kodu istisnası ve canlı demo firma PM'e iletildi.

## Google Play Console'da yapılanlar (1 Ara 2026)

Hesap: FIKIRIZM kurumsal geliştirici hesabı (info@fikirizm.com), uygulama "obihub" taslağı.
- Ana mağaza girişi (tr-TR): ad, kısa ve tam açıklama, simge 512, öne çıkan görsel, 8 telefon görseli (sıra doğru). Taslak kaydedildi.
- Mağaza ayarları: kategori İş; iletişim destek@obihub.app (sitede herkese açık adres), web https://obihub.app.
- Uygulama içeriği: gizlilik politikası URL'si; reklam yok; oturum açma bilgisi (appreview@obihub.app + İngilizce talimat, **şifre boş**); hedef kitle 18+; reklam kimliği yok; resmi kurum değil; finans özelliği yok; sağlık özelliği yok; veri güvenliği (9 tür, toplanıyor/paylaşılmıyor, aktarımda şifreli, hesap oluşturma uygulamada yok, kurumsal hesapla giriş).
- İçerik derecelendirmesi (kullanıcı onayıyla IARC şartları kabul edildi): Diğer tüm uygulama türleri; online içerik Evet (Obi yapay zekâ yanıtları), diğer tüm sorular Hayır → tüm yaşlar. İletişim destek@obihub.app.
- Uygulama içeriğinde bekleyen beyan kalmadı. **Yapılmadı:** veri silme URL'si (isteğe bağlı, sayfa yok); oturum açma şifresi (kullanıcı girer).
- Hesap kısıtlı: "Satıcı statüsünü beyan edin" ve "Telefon numaralarını doğrulayın" kullanıcıda. Android .aab yok (mobil oturum).

## Kullanıcı adımları

- [ ] Metinleri ve görselleri onayla (değişiklik varsa söyle).
- [ ] Gizlilik beyanı taslağını onayla.
- [x] App Store Connect sürüm sayfası dolduruldu (incelemeye gönderilmedi).
- [ ] App Privacy sayfasında **Publish** (gizlilik etiketini yayınla).
- [ ] Sürüm sayfası > App Review Information: iletişim adı, soyadı, telefon, e-posta.
- [x] Build 78 (1.1.21) seçildi.
- [x] Content Rights: Evet, haklar var.
- [ ] Fiyat ve Erişilebilirlik > App Availability: ülkeler (öneri: yalnız Türkiye ya da tümü). Mac ve Vision Pro'da kullanılabilirlik kutuları varsayılan olarak işaretli; test edilmediyse kaldır.
- [ ] App Review demo hesap e-posta/şifresini kendin gir.
- [ ] Google Play Console geliştirici hesabını aç (kimlik doğrulama, 25 $ kayıt ücreti, D-U-N-S kuruluş hesabı için). Açılınca uygulamayı oluştur ya da ajana söyle; ajan mağaza girişini doldurur.
- [ ] Hesap silme URL'sini aç (Play zorunlu).
- [ ] İncelemeye gönder / yayınla: senin kararın.
