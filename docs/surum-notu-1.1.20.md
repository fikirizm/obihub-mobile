# ObiHub mobil 1.1.20 (build 77) — sürüm notu

Durum: kullanıcı bu mobil oturumda "TestFlight Yükle" dedi (30 Kas 2026). Kapsam: 1.1.19 (80b75c2) sonrası, dal `surum-1.1.03` ucu.

## TestFlight "Neler yeni" metni (kullanıcıya)

- Koli: Woo ve web siparişlerinde gönderi açarken koli adedi; aynı takip numarasıyla N koli. "Yeni barkod (ayrı gönderi)" kendi kolisiyle; her barkodda "Koli ekle/değiştir".
- Hepsiburada: HepsiJET paketinde koli adedini Hepsiburada'ya iletme; tüm koli etiketleri tek seferde. Ürünlü etikette koli adedi (Koli 1/N sıra etiketi).
- Amazon'un teslim ettiği siparişler "Tamamlandı" görünür.
- Depolar: depo listesi, depo stoğu, alış/satış değeri ve depo hareketleri (Ürünler > Depolar).
- Stok değeri raporu (Finans raporları > Stok değeri).
- Barkod satırlarında barkod başına yazdırma.

## Yayın adımları

1. `frontend/app.json` → `"version": "1.1.20"`, commit "Sürüm 1.1.20".
2. Yerel EAS build (production, iOS); build numarası 77.
3. `node dev/check-ios-build.mjs <ipa>` → UYGUN.
4. Dal GitHub'a (SSH), `eas submit` ile TestFlight.
