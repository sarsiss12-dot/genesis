# QUALITY-1 · Tekrar ve ham kanıt

Kesin plan kabulü `072ec76f82ff616ec9355ac6e6bd71af4da8d82e`, görev tabanı `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58`, kabul edilen oyun kaynak tabanı `e797ee78cc6402495fd200fda55c59ab59ea3629`. İki ayrı çalışma ağacı ve yerel üretim sunucusu. QA sürücüleri oyun komutları, emüle dokunuş ve ayrı belirtilen kamera/saat yardımcıları kullanır.

```sh
npm ci
npm run verify
npm exec -- vite preview --host 127.0.0.1 --port 4195 --strictPort
```

Taban checkout'ında aynı komutlar, önizleme portu 4194. Paket Playwright tarayıcısı veya bu ortamda kurulu Chromium için `Q1_CHROMIUM=/usr/bin/chromium`. Mevcut tarayıcı seti `E2E_URL=http://127.0.0.1:4195/ npm run e2e -- ui`; mevcut bölüm anahtarları ve birleşim için `e2e/ui.e2e.mjs` ve `e2e/uiMerge.mjs`. Aday/fixture logları denetim dalına ayrı yazılır.

```sh
export Q1_CHROMIUM=/usr/bin/chromium
export Q1_BASE_REV=e3c3142dd71e77d68dcfc6bced50e334ef0e7f58
export Q1_REV=636efda245693af8471016ff12f3f7721cdb0c1b

node bench/quality1/panel.mjs
node bench/quality1/panel.mjs --broad
node bench/quality1/pregame.mjs
node bench/quality1/early.mjs
node bench/quality1/early.mjs --guided
node bench/quality1/early.mjs --guided --cancel
node bench/quality1/early.mjs --guided --double
node bench/quality1/early.mjs --paced
node bench/quality1/early.mjs --sea-finish
node bench/quality1/early.mjs --tech
node bench/quality1/save.mjs
node bench/quality1/performance.mjs
Q1_PERF_SECONDS=20 node bench/quality1/performance.mjs --activity-repeat
node bench/quality1/performance.mjs --layout-diagnosis
```

İlk üç doğal sürücü `--baseline` ile taban portunu kullanır. Eşli hızlı simülasyon için `panel` içindeki özel cache teşhisi doğallık iddiası taşımaz. `early` doğal Menü → Başlat ve gerçek inşa onayı, çabuk sonuç için normal simülasyon tick'leri. `compare` aynı tohum ve adımda simülasyon hash'i, emir, maliyet/elde tutulan malzeme, stok, işgücü, maden ve teknoloji eşliğini kontrol eder. `paced` gerçek 1× duvar süresi, ilk emrin hemen ardından 0/1/5/15 dk. İnsan oyuncu denemesi değil. Ölçümlerde CSS ve kamera ayarı raporlanır. Üretim, teknoloji ve varlıklar başlangıca hediye edilmez.

`--sea-finish` 3k sucul bor/amonyak başlangıcındaki aynı maden emrini 3.000 normal tick'lik adımlarla izler. İlk 48.000 tick sonunda tamamlanma veya bekleme durumunu kaydeder. `--double` aynı noktanın iki yerel dokunuşta hedefini ve ikinci dokunuştan sonraki seçimi/komut günlüğünü sınar. `--tech` kilitli bir inşa önizlemesinden araştırmaya gidip aynı karara dönmeyi kayıt altına alır.

Koşu günlüğünde `attempts` sürücü giriş denemeleri, `taps` başarılı dokunuşlar. Metin ve klavye, kamera yardımcıları ve simülasyon adımları ayrı. Kaydırılabilir içerik boyutu ile kaydırma konumu kaydedilir. Katalog içeriğine Playwright'ın otomatik görünürlük kaydırması dokunuş sayısı değildir.

Performans doğal 500k ve 200 yerel + 200 uzay fixture'ını ayrı ölçer. A/B/B/A sırası aday etkisini oturum sırasından ayırmak için kullanılır. Aynı genişlik/DPR, 10× hız, CDP CPU 4× ve 60 eşit sabit tick. Sabit çalışmada 1 px okuma, bekleyen rasterı da ölçüme alır. Panel tap/scroll ve layout/style sayaçları canlı kare örneğinden sonra alınır. Koşu emülasyondur, fiziksel cihaz FPS ölçümü değildir.

[İlk performans matrisi](performance.json) her koşu için tekil kare/tick sürelerini, p50/p95/p99/maksimumu, cache'i, üç aç/kaydır/kapat çevrimini, JS heap'i ve CDP layout/style farklarını içerir. İlk AB oturumunda eşzamanlı test yükü BA'dan daha yüksekti. [Faaliyet açık tekrarı](performance-activity-repeat.json) iki sahneyi tek süreçte eşli ABBA ile yeniden ölçer. `--layout-diagnosis` 200+200 sahnesinde İlk karar düğmesini gösteren ve kullanıcı dokunuşuyla gizleyen aynı aday build'i tabanla eşleştirir. Her tekrar bağımsız bir tarayıcı bağlamında başlar.

[Taban UI özeti](tests/ui-baseline.json) tam taban koşusundan ve K2 tekrarından oluşur. [Aday UI kapsamı](tests/ui-candidate-coverage.json) 39 bölümün ham koşu dosyasını, build SHA'sını ve sayısını listeler. Tabanda, `5e51d04` adayında ve `636efda` son adayda Chromium `156.0.8078.79` kullanıldı.
