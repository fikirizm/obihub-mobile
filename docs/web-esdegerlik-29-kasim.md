# Web ↔ Mobil eşdeğerlik taraması (29 Kas 2026)

- **Web kaynağı:** `obihub2027/main` (3c042ae71). Dosyalar git ile okundu.
- **Mobil kaynağı:** `surum-1.1.03` dalı.
- **Yöntem:** Web sayfalarının çağırdığı uçlar mobilde aranarak karşılaştırıldı. Ekranlar çalıştırılmadı.
- 12 Kasım listesinin (`web-esdegerlik-acik-listesi.md`) yerine geçer.

## Açık maddeler (değer sırasıyla)

| # | İşlev | Web | Uç(lar) | Mobil | Değer | Büyüklük | Durum |
|---|---|---|---|---|---|---|---|
| 1 | Depolar arası stok transferi | stock/Transfer*.jsx | /stock/transfers (+cancel, pdf, parasut-sync) | Yoktu | Yüksek | M | **Bitti 75dfd97** |
| 2 | Stok geçmişi: depo bazlı ve tüm ürünler | stock/StockHistoryPage.jsx | /stock/history | Kısmi: yalnız ürün başına /stock/movements | Yüksek | S–M | **Bitti 01ae124** |
| 3 | Depolar listesi ve depo stoğu | stock/Warehouses*.jsx | /warehouses?with_totals=1, /warehouses/:id/stock | Kısmi: yalnız seçici | Orta–Yüksek | M | **Bitti (salt okunur; yönetim web'de)** |
| 4 | Stok değeri raporu | reports/StockValueReportPage.jsx | /reports/stock-value | Yok | Orta | S | **Bitti (Excel hariç)** |
| 5 | Ürün alış ve satış geçmişi | ProductDetailPage (stockReports.js) | /products/:id/purchases, /products/:id/sales | Kısmi | Orta | S | Sırada |
| 6 | Ürün detayında entegrasyon işi durumu | ProductDetailPage.js | /integration-jobs?… (+retry) | Kısmi: genel iş listesi var | Orta | S | Sırada |
| 7 | Destek talebini kapatma ve puanlama | SupportTicketsPage.js | /support/tickets/:id/close, /rating, /support/summary | Kısmi | Orta | S | Sırada |
| 8 | Obi'ye Sor (yapay zekâ sohbeti) | ObiAskPage.jsx | /obi/status, /obi/conversations | Yok | Orta | M | **Bitti (Panel kartı + Menü)** |
| 9 | Ürünü kanala gönderme | ProductDetailPage.js | /products/:id/create-channel-product + kategori, marka, özellik uçları | Yok | Orta | L | Devir notu: mobilde yalnız sonuç/durum |
| 10 | Ekip yönetimi (davet, rol, çıkar) | UsersPage.jsx | /team/members, /team/invites | Yok | Düşük–Orta | M | |
| 11 | Profil: e-posta değiştirme | settings/ProfilePage.jsx | /auth/email-change/* | Yok | Düşük | S | |
| 12 | Paraşüt faturasında alıcı tamamlama ve e-belge hazırlık kontrolü | InvoiceDetailPage.js | /parasut/invoices/:id/complete-recipient, /edoc-readiness | Kısmi | Düşük–Orta | S | |
| 13 | Ürün kategorileri yönetimi | CategoriesPage.js | /categories | Yok | Düşük | M | |
| 14 | Siparişlerden cari oluşturma | CustomersPage.js | /customers/sync-from-orders | Yok | Düşük | S | |

## Mobilde yapılmayacaklar

Bunlar kurulum ya da masaüstü işi. Bazıları App Store 3.1.1 kuralına takılıyor.

- Pazaryeri kategori eşleştirme.
- Entegrasyon, kargo, e-Belge, muhasebe ve API ayarları.
- Numaralandırma ve yazdırma şablonları.
- Depo kaynağı eşleştirme.
- Toplu ürün eşleştirme. Mobilde `products/match` var.
- Kategori göçü ve fiyat listesi yönetimi.
- Yapay zekâ ile toplu zenginleştirme.
- Firma, abonelik ödemesi ve fiyat ekranları (App Store 3.1.1).
