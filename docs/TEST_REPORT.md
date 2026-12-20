# GENESIS — Test Raporu (TEST_REPORT)

Kural: Yalnızca gerçekten koşulmuş testler ve gerçekten ölçülmüş değerler yazılır. Komut, ortam, sonuç ve commit belirtilir. Koşulmamış testler "KOŞULMADI" olarak listelenir.

## Ortam
- Konteyner: Linux 6.18 (bulut, 4 vCPU, 15 GB RAM), Node v22.23.5, npm 10.9.9.
- Tarayıcı: Playwright 1.63.0 ile önceden kurulu Chromium (headless).

## Koşulmamış / bekleyen testler
- Gerçek Android cihaz (KI-0001)
- Gerçek ağ (KI-0002)
- Safari/Firefox motorları (KI-0004)

## Koşular

### TR-001 · 2026-12-20 · F0-02 · GEÇTİ
- Komut: `rm -rf node_modules dist && npm ci && npm run verify`
- Sonuç: lint 0 hata; typecheck 0 hata; Vitest 3 dosya / 15 test geçti (`dmath`, `hash` [SHA-256 node:crypto ile karşılaştırıldı, kanonik serileştirme, RNG], `docs`); vite build başarılı; sw.js damgalandı.
- Kapsam dışı: tarayıcıda SW kaydı (F0-09).

### TR-002 · 2026-12-20 · F0-03 · GEÇTİ
- Komut: `npm run verify`
- Sonuç: 7 test dosyası / 39 test geçti. Yeni testler: `worldgen` (8), `commands` (6, ESLint kural testi dahil), `replay` (4), `clock` (4).
- Bulunan hata: geçersiz (`null`) komut zarfı `step()` fonksiyonunu çökertiyordu; düzeltildi. Saat ilk sürümde kayan noktalı biriktirme yüzünden 1 saniyede 9 tick üretiyordu; tamsayı mikrosaniye muhasebesine geçildi.
- Ortam: Node v22.23.5 (V8). Diğer JS motorları: KOŞULMADI (KI-0004).

### TR-003 · 2026-12-20 · F0-04 · GEÇTİ
- Komut: `npm run verify`
- Sonuç: 8 test dosyası / 44 test geçti. Yeni `tests/save.test.ts` (5): gidiş-dönüşte hash ve günlük korunuyor ve kayıt bayt düzeyinde aynı; 1234. tick'te kaydedip yükledikten sonra 3000. tick'e kadar devam etmek kesintisiz çalıştırmayla aynı hash'i veriyor; kayıtlı günlüğün replay'i aynı hash'i veriyor; bozuk JSON, yabancı biçim, gelecek sürüm, sürüm 0, değiştirilmiş durum (hash uyuşmazlığı) ve yapısal olarak geçersiz durumlar (negatif nüfus, sırasız ID'ler) reddediliyor; sentetik v1→v2→v3 migrasyon zinciri doğru sırada uygulanıyor, eksik halka hata veriyor.
- Not: Bu koşuda meteorlar `spawnMeteor` ile ekleniyor, ancak çarpışma henüz yok (F0-07). Çarpma ve kraterli devam testi F0-07'de tekrarlanacak.

### TR-004 · 2026-12-20 · F0-05 · GEÇTİ
- Komut: `npm run verify`
- Sonuç: 9 test dosyası / 56 test geçti. Yeni `tests/coords.test.ts` (12): sınırlarda ve negatif değerlerde `sectorOf`; 0/1 dikişini kısa yoldan geçen `stepToward`; dikişi geçip hedefe varan kara birimi; yüzey↔dünya dönüşümünün tersinirliği; çeyrek günde +0,25 tur, tam günde aynı açı; eş-dönen katmanların dönüşle hareket etmesi, yörünge katmanının inersiyal kalması; ayrık atmosfer ve yörünge irtifa bantları (atmosfersiz gövdede atmosfer bandı yok); başlangıç birimlerinin geçerli katmanlarda olması; 1/2/3 yıldızlı sistemlerde dairesel yörünge yarıçapı ve periyodu; ikili yıldızların kütle merkezinin karşıt taraflarında kalması.

### TR-005 · 2026-12-20 · F0-07 · GEÇTİ
- Komut: `npm run verify`
- Sonuç: 10 test dosyası / 70 test geçti (Vitest süresi ~3,9 sn; en uzun test: 6000 tick'lik meteor fırtınası ve replay'i, ~3 sn). Yeni `tests/meteor.test.ts` (14).
- Bulunan ve düzeltilen sorunlar: (1) 1000 t'luk ve 100.000 km/s hızlı (5·10²¹ J) meteor yalnızca yarıçapa bakıldığı için airburst sayılıyordu; airburst kuralına enerji üst sınırı eklendi. (2) Çok uzun doğru parçalarında TOI'de iptal hatası vardı (göreli hata ~1e-10); iki Newton adımıyla temas noktası hatası 1e-6 km'nin altına indi. (3) Iskalayan meteorlar birikip testi 5 sn'nin üzerine çıkarıyordu; 2 günlük ömür sınırı eklendi.

### TR-006 · 2026-12-20 · F0-08 · GEÇTİ
- Komut: `npm run verify`
- Sonuç: 11 test dosyası / 78 test geçti. Yeni `tests/net.test.ts` (8), ~3,1 sn.
- Ölçüm (tek seferlik, Node 22, bu konteyner, `seed: mp`, 800 tick, 6 çarpma): tam görünüm snapshot'ı 91.514 bayt; gidiş-dönüş (projeksiyon + hash + JSON + ayrıştırma + hash) 50 tekrar ortalaması 6,66 ms; simülasyon tick'i 200 tekrar ortalaması 0,021 ms. Bu ölçüm geçici bir betikle yapıldı ve depoya eklenmedi; F0-09 ölçüm betiğinde tekrarlanacak.
- Bulunan sorunlar: Bellek içi ağ, aynı `advance` aralığında vadesi gelen yanıtları teslim etmiyordu; olay güdümlü hale getirildi. İlk testte her tick snapshot göndermek testi 10 sn'ye çıkardı (KI-0007).
- Kapsam dışı: gerçek ağ (KI-0002).

### TR-007 · 2026-12-20 · F0-06 · GEÇTİ (emülasyon)
- Komutlar: `npm run verify` → 12 test dosyası / 86 test geçti. `npm run build && node e2e/run.mjs ui` → 21/21 kontrol PASS (Chromium 158.0.8127.88, headless). Sonuç dosyası: `e2e/results/ui-results.json`.
- Birim testleri (`tests/camera.test.ts`, 8): kamera ters dönüşümleri, sabit çapa noktasıyla yakınlaştırma, zoom sınırı; jestler (kaydırma eşiği, iki parmakla yakınlaştırma katsayısı, 500 ms'de tek seferlik uzun basma, hareketle iptal, dokunma ve çift dokunma); 1500 tick boyunca her tick'te render, pick ve kamera hareketi yapılan oturumun hash'i başsız (headless) oturumla aynı (sahte Canvas bağlamıyla).
- E2E kontrolleri: masaüstü 1280×720 (yatay arayüzde döndürme katmanı gizli, duraklatma tick'i durduruyor, 10× hızda ~100 tick/sn, tekerlekle yakınlaştırma, sağ tıkla sektör ayrıntısı, demo meteoru çarpıyor, UI üzerinden kaydet/yükle tick'i ve krateri geri getiriyor, service worker kaydoluyor, çevrimdışı yeniden yükleme çalışıyor, sayfa hatası yok); `Pixel 7 landscape` emülasyonu, CDP dokunma olaylarıyla (tek parmakla kaydırma, iki parmakla yakınlaştırma (×3,00), 750 ms uzun basmada ayrıntı paneli, kısa dokunmada panel açılmıyor, dokunma hedefleri ≥40 px, yüksek DPR'de tuval her karede tamamen temizleniyor, sayfa hatası yok); `Pixel 7` dikey konumda "cihazı döndürün" katmanı gösteriliyor.
- Bulunan ve düzeltilen hata: DPR > 1 olduğunda arka plan yalnızca tuvalin sol üst kısmını temizliyordu (önceki karelerin izleri kalıyordu). Regresyon kontrolünün, hata geri eklendiğinde FAIL verdiği doğrulandı.
- Sınır: Dokunma olayları masaüstü Chromium'da CDP ile **emüle** edildi; gerçek Android cihaz/tarayıcı testi KOŞULMADI (KI-0001).
