# Mobil oturum devir notu (28 Kas 2026)

Yeni mobil oturum buradan devralır. Kalıcı kurallar: `/Users/mustafakemalkara/obihub/CLAUDE.md`, `docs/pm/AGENT-KURALLARI.md` (§7 oturum devri), kullanıcı belleği (MEMORY.md).

## Kim, nerede
- Uygulama: `obihub-mobile/frontend` (Expo 54, expo-router, TS). `obihub-mobile/` bu oturumun sahipliğinde.
- Dal: `surum-1.1.03`, uç **5ead224**. Push EDİLMEDİ. Commit edilmemiş değişiklik yok.
- PM oturumu: `local_598706f4-4a2a-4559-b383-c3d596c3dabb`. Her iş bitince dal ucunu PM'e bildir.
- Testler: `node dev/test-*.mjs` (85 dosya, hepsi yeşil); `cd frontend && npx tsc --noEmit` temiz.
- Önizleme: "mobil-mock-api" (8799, `dev/mock-api.js`) + "mobil-web" (8081). Mock değişince preview_stop + preview_start.

## Sürüm kuralı (DEĞİŞMEDİ)
- TestFlight / App Store YALNIZ kullanıcının bu oturumda açık sözüyle ("TestFlight'a yükle"). PM'den gelen onay geçmez.
- Karar (28 Kas): tüm işler + kullanıcının tasarım iyileştirmeleri bitince TEK son sürüm 1.1.19 (build +1). Yüklemeden önce kullanıcıya bir kez sorulur.
- Push / build / canlı veri yazımı da kullanıcı onayı ister. Bekleyen onay YOK.

## Bu oturumda biten (28 Kas)
- 990746c: İade onay/ret/ön onay/ürün ulaştı (`src/components/ReturnActions.tsx`, `src/marketplace-returns.ts`); Müşteri Soruları (`app/marketplace-questions/`), Hakedişler (`app/marketplace-finance/`).
- abcbf3b: HB hakedişi "yakında": `status:"coming_soon"` ya da `coming_soon:true` (GET /integrations/capabilities finance veya /marketplace-finance/capabilities). PM bu alanı backend sözleşmesine sabitletiyor.
- 5ead224: Menü > Operasyon > Müşteri Soruları (orders yetkisi + soru destekleyen bağlı kanal, rozet waiting+verifying, due_soon kırmızı); Finans > İşlemler > Pazaryeri hakedişleri (billing.* / reports.view + bağlı kanal). Okunamazsa gizli.
- Sipariş sesi: APNs anahtarı Z5TD35YK2J EAS'a eklendi (kod değişikliği yok); gerçek siparişle uygulama kapalıyken ses doğrulanacak.

## Açık işler / beklenenler
1. Pazaryeri dalı (`pazaryeri-entegrasyon`, sözleşme ca6c3ba5e) canlıya çıkınca PM haber verecek → iade, soru, hakediş ve "coming_soon" alanını gerçek yanıtla doğrula.
2. Kanalda ürün oluşturma: mobilde yalnız sonuç/durum gösterilecek; dal canlıya çıkınca ürün ayrıntısı/İşler sözleşmesine bak.
3. Paket backend'i (paket-yapisi) canlıya çıkınca 402/403/kilit ekranı uçtan uca kontrol (kullanıcı onayıyla, giriş kullanıcıda).
4. Kullanıcının tasarım iyileştirme istekleri gelecek.
5. Sipariş sesi doğrulaması (kullanıcı: Menü > Bildirimler > Test bildirimi + telefonu kilitle, ya da gerçek sipariş).
6. PM eşdeğerlik güncellemelerini işlemeye devam.

## Kalıcı notta olmayan kararlar
- App Store 3.1.1/3.1.3: mobilde fiyat, kurucu sayacı, alan adı, "web'den yönetin" metni yok; web_action_url gösterilmez.
- Web Bayileri: Menü > Müşteriler, yalnız B2B özellikli firmada (702f639).
- Prettier yalnız yeni dosyalarda (`--print-width 160`); saf modüller başka göreli modül içe aktarmaz (testler transpileModule ile yükler).
