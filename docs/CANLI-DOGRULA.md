# Mobil — canlıda doğrulanacaklar

Kod tarafı bitti ve testler yeşil. Bu maddeler gerçek firma hesabıyla, kullanıcı cihazda giriş yaptığında denenecek.
Canlıya yazma yok; yalnız gözlem. Denenen maddeyi tarih ve sonuçla işaretle.

| # | Konu | Ne denenecek | Kaynak | Durum |
|---|------|--------------|--------|-------|
| 1 | Sipariş sesi (APNs Z5TD35YK2J) | Uygulama kapalıyken ya da telefon kilitliyken gerçek sipariş gelir veya Menü > Bildirimler > Test bildirimi gönderilir. cha_ching.wav çalmalı. | devir notu 28 Kas | Bekliyor |
| 2 | Müşteri Soruları | Menü > Operasyon'da görünüyor mu, rozet sayısı doğru mu, cevap pazaryerine gidiyor mu. "Durum doğrulanamadı" etiketi çıkıyor mu. | 07d0431bf, 5dd1464 | Bekliyor |
| 3 | İadeler | Onay, ret ve ön onay (HB), İdefix "ürün ulaştı"; gerçek iadede sonuç mesajları. | 07d0431bf | Bekliyor |
| 4 | Hakedişler: HB açık (30 Kas) | HB bağlı firmada "hazırlanıyor" yazmamalı; HB satırları ve haftalık ödeme toplamı ("Ödeme", Ödenen tutarı) görünmeli, ödeme satırı nete eklenmemeli. | 07d0431bf, bef9924f1 | Bekliyor |
| 5 | Hakedişler: Trendyol güncel bakiye | Bakiye Trendyol panelindeki "Toplam Güncel Bakiye" ile yaklaşık tutmalı. Son eşitleme saati ve bayat uyarısı doğru mu. Gelecek ödemeler gün ve tutarları doğru mu. Çok hesapta hesap adları doğru mu. | 3c042ae71, 02b2031 | Bekliyor |
| 6 | Abonelik: trial_purchase / amount_review | Deneme içinde paket alan firmada "Paketiniz hazır" notu ve Deneme bitişi, Alınan paket, Başlangıç ve Ödenen dönem sonu satırları görünmeli; bitiyor uyarısı çıkmamalı. Ücret incelemesindeki firmada sarı not görünmeli. | 3c042ae71, 02b2031 | Bekliyor |
| 7 | Paket sınırı 402/403 | Sınırdaki firmada ürün ekleme gibi bir işlemde sunucu mesajı görünmeli; satın alma çağrısı ya da fiyat olmamalı. | 3c042ae71 | Bekliyor |
| 8 | Kilitli firma ekranı | Süresi dolmuş ya da askıdaki firmada tek "Abonelik erişimi kapalı" ekranı görünmeli. Abonelik ve Destek açılmalı, sekmelerde hata yağmuru olmamalı. Askıdaki firmada metin ödemeyle açılır dememeli. | 3c042ae71 | Bekliyor |
| 9 | Obi'ye Sor | Panel kartı ve Menü girişi görünüyor mu? Gerçek yapay zekâ yanıtı geliyor mu, günlük sayaç doğru mu? "Destek talebi oluştur" ile talep açılıp Destek Taleplerim'de görünüyor mu? Destek modülü kapalı firmada kart ve giriş gizli mi? | e1b4214 | Bekliyor |
| 10 | Depo transferi ve stok geçmişi | Gerçek iki depolu firmada transfer, iptal ve PDF. Paraşüt bağlıysa "Paraşüt'e iletildi" görünüyor mu? Stok geçmişinde transfer satırı ve belge bağlantısı doğru mu? | 75dfd97, 01ae124 | Bekliyor |
| 11 | HB fatura rozeti | Kargodaki, "fatura eksik" listesinde olmayan HB siparişinde "Hepsiburada'da faturalı"; listedekinde "Faturalandır"; bilinmeyende (null) "Fatura yok". | 0ed6018 | Bekliyor |
| 12 | Taksitli web siparişi | PayTR ile taksitli ödenen web mağazası / ödeme linki siparişinde "Taksit: 3 taksit · vade farkı X TL"; sipariş tutarı değişmemeli. | bef9924f1 | Bekliyor |
| 13 | Sipariş durum standardı | Bekleyen sekmesi yalnız ödeme bekleyen (havale/EFT); ödenmiş pazaryeri siparişi "Hazırlanıyor" çipiyle Gönderime hazır'da. TY/HB teslim edilemedi siparişi Kargoda + turuncu uyarı. Panelde `open_unshipped_orders` gelince "Kargolanacak" kartı, dokununca açık siparişler. Ödeme bekleyen sipariş sesli bildirim vermemeli, ödenince bir kez çalmalı. | (bu commit) | Bekliyor |
| 14 | Amazon teslim görünümü | FBA (AFN) ya da son teslim tarihi geçmiş Amazon siparişi Tamamlandı sekmesinde yeşil "Tamamlandı" çipiyle; Kargoda sayısı web ile aynı. | 897707fb5 | Bekliyor |
| 15 | Kendi kargo koli (Woo / web) | İlk gönderide "Koli adedi" − n + → N koli tek takip no. "Yeni barkod (ayrı gönderi)" kendi kolisiyle ayrı takip no (Yurtiçi'de yok). Her barkodda "N koli · Koli ekle/değiştir" → onay → o gönderi iptal + yeni takip no, diğer barkodlar değişmez. Özet "N koli · B barkod". Sunucu canlıda (0fc2500c7), mobilde açık. 502 sonrası "Gönderi oluştur" adedi cargo_pending_parcels ile başlar. | 26bf34e+ | Bekliyor |
| 16 | Depolar | Ürünler > Depolar: depo listesi, toplam adet ve eksi stok, Paraşüt eşleşme rozetleri; depoya dokununca stoklu ürünler, alış/satış değeri toplamı, "Depo hareketleri". Paraşüt depoları modundaki firmada salt okunur Paraşüt listesi. | (bu commit) | Bekliyor |
| 17 | Çok kolili etiket (HB / Trendyol) | HB HepsiJET paketinde koli adedi − n + → "Hepsiburada'ya ilet"; 25+ üründe tek koli uyarısı; Aras vb.de açıklama + panel düğmesi. Hepsiburada etiketi tüm kolileri tek PDF basar; ZPL gelirse paylaşım. Ürünlü etikette koli adedi (Koli 1/N sıra etiketi). Sunucu canlıda (df490ff21); alan adları main koduyla karşılaştırıldı, aynı. trendyol_parcel_count şimdilik dolmuyor, 1 varsayılır. | 37bf733 | Bekliyor |
| 18 | Stok değeri raporu | Menü > Finans raporları > Stok değeri: özet kartları web raporuyla aynı tutmalı; depo, arama, "Stoğu olmayanlar", sıralama; dövizli ve eksi stoklu ürün notları. | (bu commit) | Bekliyor |
