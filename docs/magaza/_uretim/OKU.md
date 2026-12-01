# Yeniden üretim
1. `node mock8798.js` (mock'un ayrı kopyası, 8798) → `curl "localhost:8798/__mode?demo=1&amzBlock=0"`
2. `node srv.mjs` (tek başsız Chrome, komut portu 8797; 8799 istekleri 8798'e yönlenir). Expo web 8081 açık olmalı.
3. `/size?w=440&h=902&d=3` (telefon) ya da `w=1032&h=1352&d=2` (iPad), girişte `login.js`, sonra `node cek.mjs <dizin> "" '<işler>'`
4. `python3 gen.py <kom dizini>` ve `sh render.sh`. Yollar scratchpad'e göre yazıldı; çalıştırmadan önce düzeltin.
