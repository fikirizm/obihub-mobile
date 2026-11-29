# Mobil — canlıda doğrulanacaklar

Kod tarafı bitti ve testler yeşil. Bu maddeler gerçek firma hesabıyla, kullanıcı cihazda giriş yaptığında denenecek.
Canlıya yazma yok; yalnız gözlem. Denenen maddeyi tarih ve sonuçla işaretle.

| # | Konu | Ne denenecek | Kaynak | Durum |
|---|------|--------------|--------|-------|
| 1 | Sipariş sesi (APNs Z5TD35YK2J) | Uygulama kapalıyken ya da telefon kilitliyken gerçek sipariş gelir veya Menü > Bildirimler > Test bildirimi gönderilir. cha_ching.wav çalmalı. | devir notu 28 Kas | Bekliyor |
| 2 | Müşteri Soruları | Menü > Operasyon'da görünüyor mu, rozet sayısı doğru mu, cevap pazaryerine gidiyor mu. "Durum doğrulanamadı" etiketi çıkıyor mu. | 07d0431bf, 5dd1464 | Bekliyor |
| 3 | İadeler | Onay, ret ve ön onay (HB), İdefix "ürün ulaştı"; gerçek iadede sonuç mesajları. | 07d0431bf | Bekliyor |
| 4 | Hakedişler: HB "yakında" | HB bağlı firmada "Hepsiburada — hazırlanıyor"; tutar ya da hata gösterilmemeli. | 07d0431bf | Bekliyor |
| 5 | Hakedişler: Trendyol güncel bakiye | Bakiye Trendyol panelindeki "Toplam Güncel Bakiye" ile yaklaşık tutmalı. Son eşitleme saati ve bayat uyarısı doğru mu. Gelecek ödemeler gün ve tutarları doğru mu. Çok hesapta hesap adları doğru mu. | 3c042ae71, 02b2031 | Bekliyor |
| 6 | Abonelik: trial_purchase / amount_review | Deneme içinde paket alan firmada "Paketiniz hazır" notu ve Deneme bitişi, Alınan paket, Başlangıç ve Ödenen dönem sonu satırları görünmeli; bitiyor uyarısı çıkmamalı. Ücret incelemesindeki firmada sarı not görünmeli. | 3c042ae71, 02b2031 | Bekliyor |
| 7 | Paket sınırı 402/403 | Sınırdaki firmada ürün ekleme gibi bir işlemde sunucu mesajı görünmeli; satın alma çağrısı ya da fiyat olmamalı. | 3c042ae71 | Bekliyor |
| 8 | Kilitli firma ekranı | Süresi dolmuş ya da askıdaki firmada tek "Abonelik erişimi kapalı" ekranı görünmeli. Abonelik ve Destek açılmalı, sekmelerde hata yağmuru olmamalı. Askıdaki firmada metin ödemeyle açılır dememeli. | 3c042ae71 | Bekliyor |
