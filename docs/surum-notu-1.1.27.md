# ObiHub mobil 1.1.27 — sürüm notu

Durum: hazır, hiçbir yere YÜKLENMEDİ (TestFlight/Play için kullanıcının sözü beklenir). Kapsam: T-0117 + Firma Bilgileri vergi hatası (T-0054 karşılığı).

## Neler yeni (kullanıcıya)
- PayTR NeoPOS ayarında tahsilat hesabı seçimi (PayTR hesabı önerilir) ve Test/Canlı ortam seçimi. Ayarı yalnız firma sahibi değiştirir; diğer roller salt okunur görür.
- Firma Bilgileri: geçersiz vergi/T.C. kimlik numarası ve eksik vergi dairesi alanın altında açıklamayla gösterilir; numara kaydetmeden önce de denetlenir.

- NeoPOS test modunda satış ekranında ve düğmede "TEST" etiketi; test ödemesi onaylanınca "Test ödemesi başarılı – satış kaydedilmedi." başarı iletisi (sepet korunur).

## Değişenler
- `app/neopos-settings.tsx`, `src/api-neopos.ts`, `src/pos-neopos.ts` (neoposAccounts, settingsPatch, neoposStatusText).
- `src/company-profile.ts` (TAX_OFFICE_REQUIRED, sunucu metni önde, taxNumberProblem), `app/company-profile.tsx`.
- Sunucu sözleşmesi: GET/PUT /pos/neopos (collection_account_id, test_mode, missing, verify_error); seçenekler GET /pos/payment-settings `card_candidates`.
- Kareler: `docs/ekran-t0117/`.

## Notlar
- Sunucu T-0101 (gorev/t-0101) ve T-0054 canlıya çıkmadan NeoPOS görünmez; vergi hatası eski sunucuda yalnız sabit metni gösterir.
- Gerçek cihazda ve gerçek PayTR ile denenmedi.
