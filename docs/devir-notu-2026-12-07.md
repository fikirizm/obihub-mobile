# Mobil oturum devir notu (7 Aralık 2026)

PM onaylı oturum devri (AGENT-KURALLARI §7).

## Dal ve durum
- Depo `obihub-mobile/`, dal `gorev/t-0088`; uçlar: 26ebe29 (adım 2), 90c8499 (adım 3), 4e58589 (renk temizliği) + bu not. Push yok.
- Testler: `cd frontend && npx tsc --noEmit`; `for f in dev/test-*.mjs; do node $f; done` (hepsi yeşil).
- Son rapor: pm-merkez/raporlar/T-0088-20261207-082445.md. Kareler: docs/ekran-t0088/.

## Sıra
- Adım 5 BİTTİ (oturum e11088fb). Simge rengi `IconTile tone` (error/warning/muted/selected) ile; kart/dolu düğme kuralları `dev/test-design-rules.mjs`'de. T-0083 BİTTİ (`src/fx-pay.ts`, `components/FxTlFields.tsx`; kareler docs/ekran-t0083). T-0086 BİTTİ (`src/product-sales.ts`, `finance-reports/products.tsx`, `src/bulk-import.ts`, `incoming/bulk.tsx`; kareler docs/ekran-t0086). Sırada bekleyen yok; QA/PM onayı.
1. **T-0088 Adım 5**
   - Menü, Hızlı işlemler ve tüm liste satırı simgeleri tek tonlu: nötr yüzey + turkuaz ya da metin rengi. Turuncu/mor/yeşil kareler kalkar; uyarı satırlarının anlamsal renkleri (hata/uyarı) kalabilir.
   - Kendi kenarlıklı kartını çizen ~31 dosya ortak parçalara (`grep -rln "borderColor: colors.borderSubtle" frontend/app frontend/src`).
   - "Ortak parça dışı kart/düğme" kuralı `dev/test-design-rules.mjs` içine (önce kırmızı).
2. **T-0083** (dövizli cariye TL ödeme/tahsilat): önce `gorev/t-0082` backend sözleşmesini oku. PM: T-0082 7 Ara'da yayın 31 ile canlıya çıkıyor.
3. **T-0086** (yayın 31 karşılıkları).
Her adımda açık+koyu kare ve `gorev.py rapor`.

## Kararlar
- "Faturalandır" düğmesi mevcut davranışıyla kalır (T-0081); tasarım yalnız kanal ayarını doğru gösterir.
- Renkli menü simgesi yok (kullanıcı, 6 Ara). Uygulama ikonu mevcut haliyle kalır. Gezinme ve sipariş sesi değişmez.
- Resmî logo dışında işaret çizilmez. TestFlight yalnız kullanıcı açıkça isterse.

## Ekran karesi alma
- `node dev/mock-api.js` (8799) ve `frontend/` içinde `EXPO_PUBLIC_OBIHUB_API_URL=http://localhost:8799 BROWSER=none npx expo start --web --port 8088`.
- `CI=1` KULLANMA: Metro değişiklikleri izlemez, kareler eski kodu gösterir.
- agent-browser, 390 genişlik; tema `localStorage.obihub_theme_mode` = light|dark. Sahte girişte herhangi bir e-posta/şifre yeter.

## Açık uyarılar
- Cihazda denenmedi.
- `docs/pm/handoff/obihub-mobil.md` bu depoda yok (pm/yonetim-duzeni dalında); güncellenemedi, PM bu nottan aktarabilir.

## T-0093 (7 Ara, sonradan)
- Dal `gorev/t-0093` (taban gorev/t-0092), sürüm 1.1.24. Yan yana düğmeler `ButtonGroup` (`src/ui/Button.tsx`; `keepOrder`, `compact`); kural testi `dev/test-design-rules.mjs`.
- Kanal ekranı sipariş listesi; ayarlar `app/channel-settings.tsx`. Uzaktan yazdır koşulu `src/remote-print.ts`.
- Kareler `docs/ekran-t0093/{once,sonra}`. Sahte API'de değişiklikten sonra `node dev/mock-api.js` yeniden başlatılır.
