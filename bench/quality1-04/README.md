# GENESIS Q1-04 ham doğrulama

Görev checkout'u `7a1453eec2311e2beeebc771ca05401512d191df`. A, Q1 öncesi `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58`. B0, önceki Q1 tesliminin oyun ve güncel test kaynaklarını içeren görev checkout'u. B1, dar Q1 düzeltmesini içeren `5e08bd471c723eb4e3af39c676e4fdbb7da06612`. Uygulama dalı `codex/genesis-q1-04`. [Sabit görev](../../docs/prompts/GENESIS-Q1-04.md) · [B0 oyun, test ve sunulan dosya kimlikleri](raw/identity.json) · [B1 kimlikleri](raw/B1/identity.json)

## A · Build ve Chromium

`npm ci` ve `npm run verify` temiz B0 ve B1 checkout'larında. A için aynı kilitli paketler ve üretim build'i. Yerel önizlemeler `127.0.0.1:4194` ve `127.0.0.1:4195`. Manifestteki her dosyanın SHA-256 değeri yerel HTTP üzerinden de karşılaştırıldı. Git'in kaynak, test ve kilit dosyası nesnesi ayrı kaydedildi. Chromium 156.0.8078.79, Playwright 1.63.0, Node v24.22.3. Bu ortamda Playwright'ın Chrome başlatıcı yolu aynı kurulu Chromium'a bağlandı. [A manifesti](raw/B0/baseline-dist.sha256) · [B0 manifesti](raw/B0/candidate-dist.sha256) · [B1 manifesti](raw/B1/candidate-dist.sha256) · [B1 korunan kaynakları](raw/B1/protected-diff.json)

Her özgün bölüm ayrı ve seri `UI_PART` çağrısında çalışır. `UI_COMMIT` çalışan checkout'tan gelir. İlk çıktılar, tekrarlar ve resmi birleşimler ayrı dizinlere yazılır. Test bölümü başarısızsa aynı koşullarda tam bölüm tekrarı yapılır. `uiMerge.mjs` geçici sonuç dizininde çalışır. Okuduğu part dosyalarının ayrı orijinal kopyaları kalır. [Gerçek koşu betiği](raw/B0/run-full-ui.sh)

`ui_coverage.py` önceki 1.644 özgün adı ve sayıyı bölüm başına yeni kayıtlara bağlar. Kayıt adında ölçülmüş değer yazan kontrollerin farkı, eşik değişikliği olup olmadığını göstermek için raporda ayrıca incelenir.

## B · Hedefli oyun akışı

`replay_targets.sh` önceki Q1 sürücülerini geçici test dizinine kopyalar. Yalnız ekran yollarını değiştirir. Doğal panel, pregame, ilk sıra/emir, simülasyon ve eski kayıt sonuçları `archive-driver` altına çıkar. `interaction.mjs` ayrıca yeni oyun menüsüyle açılan 50k kara ve 3k sucul başlangıçta 640/863 CSS px, gerçek dokunuş ve CDP touch drag/pinch ile kutu açık haritayı sınar. Kutu, hedefleme çubuğunun kendi kurallarına göre geçici olarak örtülür. Açık ve kullanıcı tarafından kapatılmış durumlar ayrı ölçülür.

Son bilinen `?` senaryosunda yabancı yapı yerleştirmek ve görülme sonrasında kaldırmak açıkça fixture'dır. Keşif, hafıza ve gizlilik gerçek simülasyondan gelir. Normal tick sürücüsü yalnız zamanı ilerletir. Kamera başlangıç konumu ayrıca etiketlidir. Gerçek zamanlı Playwright ve Chromium telefon emülasyonu fiziksel Android veya yeni katılımcı testi değildir.

## C · Eşli performans

`performance.mjs` önceki 200 yerel + 200 uzay fixture'ını ve raster flush yöntemini kullanır. Dört ayrı hücre, iki ABBA çevrimi, hücre başına dört A/B eşi. Varsayılan 240 sabit kare ve tick, 60 saniye 10× canlı süre, 4× CDP CPU. Canlı oturum 100 kare hedefine ulaşmazsa 30 saniyelik ek pencerelerle en çok 150 saniyeye uzar. Her oturum yeni Chromium süreci ve yeni bağlam açar. Her iki build'de aynı canlı örnek dinleyicisi, ring buffer'a eklenen tüm kare/render/tick örneklerini ayrıca kaydeder. Sabit ölçümde 1 px Canvas okuması raster işini dahil eder. Isınma ve ekran kaydı ölçülen pencerelerin dışındadır.

`performance_summary.py` hücre başına A/A gürültüsünü aynı dört bağımsız A oturumunun p95 dağılımından verir. Eşlerin göreli ve mutlak farkı, örnek sayısı, sabit son hash, canlı tick/dropped tick, layout, heap, cache, gerçek panel hit/scroll ve hatalar kayıtta. CSS/OS ve Chromium kontrolü yerel emülasyon içindir.

```sh
Q104_IDENTITY="$PWD/bench/quality1-04/raw/identity.json" \
Q104_PERF_OUT="$PWD/bench/quality1-04/raw/performance" \
Q104_SHOTS="$PWD/docs/screenshots/GENESIS-Q1-04/performance" \
Q1_CHROMIUM=/usr/bin/chromium node bench/quality1-04/performance.mjs
```
