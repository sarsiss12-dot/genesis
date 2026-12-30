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

### TR-070 · 2026-12-30 · KOLONİ-1.1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `e797ee7` (oyun hesabı `3eecc59` ile aynı; doğal koşular ve süreler onun üzerinde), taban `74980d5` (`5047a61`). Linux bulut, 4 işlemci, Node 22, Playwright 1.63.0.
- Vitest 1512/1512 (67 yeni), hem 2 işçiyle hem varsayılan `npm run verify` ile. ESLint, TypeScript ve üretim yapısı temiz. Arayüz e2e 39 bölümde 1644 geçti, 0 hata. İlk tam koşu bir hata buldu: bildirim yazısı `Seferi başlat` düğmesine dokunuşu yutuyordu; düzeltildi, 39 bölüm baştan koşuldu.
- `e2heap` aynı sınırla (20 s) ikişer kez, 2 işçiyle: taban 16,5 ve 15,3 s, yeni 16,6 ve 15,2 s; hepsi 14/14.
- Başka bir ağır koşuyla aynı anda yapılan koşuda `f61labor` süre karşılaştırması takıldı (41 ms, sınır 35 ms). Boş makinede iki tam koşu temiz geçti; test değişmedi.
- 88 doğal satır: yörünge 18/18, uyduya iniş 18/18, eve iniş 7/7, gidiş dönüş 3/3, M1/M7 aynı. Maden 11/16 teslim, 236 → 201 t; fark biyoorganik madencinin artık tartılan kumanyası.
- Doğal koloniler: 4 gezegen yerleşimi (3 biyoorganik) dörder yıllık pencere boyunca yaşadı; `s3`'te 1 kişi öldü, yerine doğum oldu. 4 uydu yerleşimi, ilk ek kit ve komşu karo doğal.
- Başarısız: `s5` biyoorganik gezegen yolculuğu gerçek ağırlıkla yapılamıyor. `s2` biyoorganik uydu yalnız kompozitle. `k4` kapalı gezegen yine gidemedi.
- En yavaş oyun saati `s0`'da 1.001 → 519 ms. Bellek aynı.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/koloni1-1/`, ayrıntı [paket raporunda](reports/KOLONI-1-1.md).

### TR-069 · 2026-12-29 · KOLONİ-1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `74980d5`, arayüz testi `59c87d3`, taban `f6c90f3` (`1740488`). Linux bulut, 4 işlemci, Node 22, Playwright 1.63.0.
- Vitest 1445/1445 (56 yeni), ESLint ve TypeScript temiz, üretim yapısı başarılı. Arayüz e2e 36 bölümde 1508 geçti, 0 hata.
- Gün sonunda yavaşlayan makinede `e2heap` testi 4 işçiyle üç kez zaman aşımına uğradı (21 – 23 s, sınır 20 s); taban da aynı anda takıldı. 2 işçiyle ve aynı sınırla son koşu 1445/1445.
- İlk arayüz koşusunda 13 denetim takıldı: dokuzu sabit yazılmış kayıt sürümünü (30), dördü hazır uzay aracı sayısını (9) bekliyordu. İkisi de bilinçli değişti; beklenti 31 ve 12 yapıldı, 36 bölüm baştan koşuldu.
- Taban geçidi 1389/1389 ve 88/88 doğal satır. Yeni kodda 85/88 satır aynı; `s2`, `k21` ve `q10` YZ kararıyla kaydı, kriz yok. M7 aynı.
- Doğal yerleşim (hediyesiz): 7 uydu, 3 başka gezegen. 8 yerleşim ikmal aldı. İki insansız karakolun 6 t ve 5 t demiri eve indi. Eksi stok 0.
- Başarısız ya da eksik: `s5` biyoorganik gezegen yerleşimi ~210. günden sonra sıvısız kaldı, 1 kişi yaşadı. `k4` kapalı gezegen seferi hiç başlamadı.
- YZ 600 gün: `c8`, `k12` (mekanik) ve `s5` (biyoorganik) yerleşti, 8'er kişi, kriz 0.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/koloni1/`, ayrıntı [paket raporunda](reports/KOLONI-1.md).

### TR-068 · 2026-12-29 · ASTEROİT-1.1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `f6c90f3`, taban `a939aba`; birleşik aday `5bde12e` ayrıca tam doğrulandı. Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0.
- Vitest 1389/1389 (12 yeni), ESLint ve TypeScript temiz, üretim yapısı başarılı. Arayüz e2e 34 bölümde 1424 geçti, 0 hata.
- Aynen tekrarlanan koşular: yörünge 18/18, uyduya iniş 18/18, eve iniş 7/7, gidiş dönüş 3/3; satırlar tabanla aynı. M1/M7 40/120 gün ve 12 YZ devleti: kriz ve kıtlık 0.
- 16 doğal maden koşusu: 11'i teslimat yaptı (eskiden 7), 236 t (eskiden 143 t). Kriz ve eksi stok 0, yeniden oynatma aynı.
- Kıtlık örnekleri: `q38`'de mekanik koloni 29 t, biyoorganik koloni 17 t titanyumla ileri alaşım yaptı; gezegende bu cevher yok. Zengin ev `s11`: ev 5.000 t, asteroit 24 t demir. Hedefsiz dört dünya kaynak verilmeden durdu.
- YZ: aynı sekiz dünyada 25 yerine 9 sefer (evde bol cevher taşınmıyor); altı kıtlık dünyasında 21 sefer, 103 t. İlk biyoorganik YZ teslimatı 3 t demir.
- En yavaş oyun saati `s28` dünyasında 15,7 → 0,93 s ve 3,85 → 0,86 s; `k6`'da 0,09 → 0,29 s. p50 ve p95 eşit ya da daha iyi.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/ast11/`, ayrıntı [paket raporunda](reports/ASTEROIT-1-1-EKONOMI.md).

### TR-067 · 2026-12-29 · ASTEROİT-1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `a939aba`, taban `87fb50f`. Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0. `npm ci` temiz.
- Vitest 1377/1377 (48 yeni), ESLint ve TypeScript temiz, üretim yapısı başarılı.
- Arayüz e2e 33 bölümde 1401/1401. Yolda iki gerçek kusur testle, biri ekran görüntüsünden bulunup düzeltildi (raporun §8'i).
- 16 doğal maden koşusu, 100 gün: 7'si depoya cevher teslim etti (3 mekanik, 4 biyoorganik), 3'ü boş döndü, 6'sı yola çıkmadı. Kriz ve eksi stok 0, defter kapanıyor, yeniden oynatma aynı.
- Eve inen gemi 7/7. Taban yörünge dizisi 18/18, uyduya iniş 18/18. Elektromanyetik fırlatıcı `k6` dünyasında asteroit titanyumuyla iki koloni için kuruldu.
- 40/120 gün M1/M7 ve 12 YZ devletiyle 120 gün: kriz ve kıtlık 0; 8 YZ devleti yörüngede. Ayrı 8 dünyada 9 YZ devleti asteroit cevheri getirdi.
- Simülasyon adımı ve şehir çizimi tabanla eşit; uzaktan kuşak çizimi 200 asteroitte 4,9 → 1,4 ms.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/ast1/`, ayrıntı [paket raporunda](reports/ASTEROIT-1.md).

### TR-066 · 2026-12-28 · UZAY-ARAÇ-1.1 + YER-SEÇİM-1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `d2b2ab3`, taban `87fb7cd`. Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0. `npm ci` temiz.
- Vitest 1329/1329 (54'ü yeni dört dosyada), ESLint ve TypeScript temiz, üretim yapısı başarılı.
- Arayüz e2e 31 bölümde 1311/1311. İlk koşuda beş bölüm 9 hata verdi; hepsi sürüm numarasını 28 bekleyen eski kayıt denetimiydi, beklenti 29 yapılıp beş bölüm yeniden koşuldu.
- 39 doğal koşu: kriz ve eksi stok 0. İlk yörünge 18/18, uyduya iniş 18/18 (biyoorganik 9/9), gidiş dönüş gemisi 3/3 ana gezegenin yörüngesinde, inişsiz.
- 40/120 gün M1/M7 ve 12 YZ devletiyle 120 gün: kriz, kıtlık ve reddedilen emir 0; 8 YZ devleti yörüngede.
- Simülasyon adımı tabanla eşit. 92 gözlemevinde saat başı 1,25 → 1,91 ms. Canlı çizim Faaliyet kapalıyken eşit; açıkken uzak görünümde ortalama 17,6 → 21,2 ms, orta görünümde eşit.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/uzay11/`, ayrıntı [paket raporunda](reports/UZAY-ARAC-1-1.md).

### TR-065 · 2026-12-28 · UZAY-ARAÇ-1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `23e13ed`, taban `3dbe530`. Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0, Chromium 158.0.8127.88.
- Vitest 1273/1273, ESLint ve TypeScript temiz, üretim yapısı başarılı.
- Arayüz e2e 27 bölümde 1184/1184: eski 1047 kontrol ve 137 yeni. `uza1c` ilk koşuda 4 hata verdi (test sahnesinde kapsülün yeni malzemesi eksikti); sahne düzeltilince 25/25. Koşu `032bf95` üzerinde; `23e13ed` ile üretilen uygulama dosyası bayt bayt aynı.
- 41 doğal koşu: kriz ve eksi stok 0, altı yeniden oynatma aynı. Rampada 17/18 koloni yörüngede; 9 mekanik sondanın 9'u uyduya indi. Elektromanyetik fırlatıcı 13 koşunun birinde kuruldu.
- 40/120 gün M1/M7 ve 12 YZ devletiyle 120 gün: kriz ve kıtlık 0; 8 YZ devleti yörüngede.
- Simülasyon adımı p50, 200 yerel araçla: 50 uzay aracında 0,133 → 0,065 ms, 200'de 0,449 → 0,230 ms. Çizim uzak görünümde 200 araçta ortalama %14 ağır, diğer görünümlerde yaklaşık eşit.
- Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI. Ham veriler `bench/uzay1/`, ayrıntı [paket raporunda](reports/UZAY-ARAC-1.md).

### TR-064 · 2026-12-26 · YÖRÜNGE-1 · GEÇTİ (otomatik ve emülasyon)

- Oyun kodu `d260d1a8ddd03ede11edd79d83cb8b4ff1399843`, taban `87c4760a50b7dcbb37e1600faddacd3151ae919a`.
- Linux bulut, Node 24.22.3, npm 11.19.1, Playwright 1.63.0, sistem Chromium 156.0.8078.79. `npm ci` ve `VITEST_MAX_WORKERS=2 npm run verify` geçti. 103 dosyada 1201 Vitest, lint, TypeScript, üretim build’i ve PWA damgası geçti.
- `node e2e/run.mjs ui`, sistem Chromium uyarlayıcısıyla 22 bölümde 1047/1047 geçti. Eski 1025 kontrol ve YÖRÜNGE-1’in 22 yeni kontrolü çalıştı.
- 9 doğal başlangıç, 40 günlük iki ek replay ve 4 yarıçapta sayısal fizik karşılaştırması geçti. 40 ve 120 günlük M1/M7 koşuları ve standart performansın 12 masaüstü/mobil emülasyon senaryosu tamamlandı. Gerçek Android, ağ ve yeni oyuncu KOŞULMADI. Ham veriler ve ölçüm sınırları [paket raporunda](reports/YORUNGE-1.md).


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

### TR-008 · 2026-12-20 · F0-09 · ÖLÇÜLDÜ (emülasyon + Node)
**Tarayıcı ölçümü** — Komut: `npm run build && node e2e/run.mjs perf` (her senaryoda 2 sn ısınma ve ardından 10 sn ölçüm). Sonuç dosyası: `e2e/results/perf-results.json`.
Ortam: Chromium 158.0.8127.88 headless; GPU yok: WebGL renderer "ANGLE (Vulkan, SwiftShader Device (Subzero))" yazılımsal sürücü olarak raporlandı, konteyner 4 vCPU Intel(R) Xeon(R) Processor @ 2.30GHz, 16 GB, Linux 6.18.44-fc-v3140, Node v22.23.5. Mobil senaryolar Playwright `Pixel 7 landscape` cihaz emülasyonu ve CDP `Emulation.setCPUThrottlingRate` ile koşuldu. **Gerçek cihaz değildir.**
Kare süresi = ardışık rAF zaman damgaları arası; çizim = `render()` JS süresi (rasterleştirme hariç); tick = `session.tick()` süresi. Tarayıcıda `performance.now()` çözünürlüğü 0,1 ms olduğundan tick p95 değerleri kuantize.

| Senaryo | CPU yavaşlatma | Görünüm @DPR | FPS | Kare ort / p95 / maks (ms) | Çizim ort / p95 (ms) | Tick ort / p95 (ms) | Hız | İş yükü (ölçüm sonu) |
|---|---|---|---|---|---|---|---|---|
| desktop-1x | 1× | 1280×720 @1 | 60.0 | 16.67 / 16.70 / 16.8 | 0.70 / 1.00 | 0.014 / 0.100 (n=100) | 1× | 18 gövde, 432 sektör, 7 birim, 0 meteor, 0 çarpma |
| desktop-10x-meteors | 1× | 1280×720 @1 | 60.0 | 16.67 / 16.80 / 16.8 | 0.80 / 1.30 | 0.082 / 0.200 (n=1002) | 10× | 18 gövde, 432 sektör, 7 birim, 106 meteor, 49 çarpma |
| mobile-emu-1x-cpu4 | 4× | 863×360 @2.625 | 25.9 | 38.61 / 50.10 / 66.7 | 2.97 / 4.70 | 0.087 / 0.700 (n=100) | 1× | 18 gövde, 432 sektör, 7 birim, 0 meteor, 0 çarpma |
| mobile-emu-10x-meteors-cpu4 | 4× | 863×360 @2.625 | 28.0 | 35.76 / 50.10 / 66.7 | 3.09 / 4.70 | 0.271 / 1.000 (n=1005) | 10× | 18 gövde, 432 sektör, 7 birim, 106 meteor, 51 çarpma |
| mobile-emu-1x-cpu4-dpr1 | 4× | 863×360 @1 | 54.9 | 18.21 / 33.30 / 33.5 | 3.06 / 5.00 | 0.087 / 0.600 (n=100) | 1× | 18 gövde, 432 sektör, 7 birim, 0 meteor, 0 çarpma |

Yorum: Masaüstünde FPS, rAF tavanında (60). Emüle edilen telefonda (CPU 4× yavaş) DPR 2'de ~25–31 FPS, aynı senaryoda DPR 1'de ~55–58 FPS ölçüldü; JS çizim süresi ise ikisinde de ~3 ms. Darboğaz, GPU'suz headless ortamda yüksek çözünürlüklü tuvalin yazılımsal rasterleştirilmesi; gerçek bir telefonda GPU hızlandırması olacağı için bu değerler gerçek cihazı **temsil etmez**. Tablo, aynı komutun üç koşusundan sonuncusudur (`e2e/results/perf-results.json` ile aynı). Mobil DPR 2 / DPR 1 FPS değerleri koşu 1'de 25,1 ve 25,4 / —, koşu 2'de 26,6 ve 30,9 / 57,7, koşu 3'te 25,9 ve 28,0 / 54,9 oldu. Koşular arası oynama ±%10–20 civarında.

**Node simülasyon benchmark'ı** — Komut: `npm run bench` (30 parti, medyan ve p95). Sonuç dosyası: `bench/results.json`. Ortam: Node v22.23.5, 4 vCPU Intel(R) Xeon(R) Processor @ 2.30GHz.

| Ölçüm | Medyan (ms) | p95 (ms) | İş yükü (ölçüm başı) |
|---|---|---|---|
| tick: default system, 2 meteors/day | 0.0055 | 0.0084 | 21 gövde, 528 sektör, 0 meteor, 1 çarpma kaydı |
| tick: default system, 200 meteors/day | 0.2167 | 0.2373 | 21 gövde, 528 sektör, 241 meteor, 153 çarpma kaydı |
| tick: max system (10 planets, <=6 moons, 200 asteroids, 256 sectors), 200 meteors/day | 2.2534 | 2.6477 | 241 gövde, 3968 sektör, 205 meteor, 147 çarpma kaydı |
| canonical state hash (default, 200/day) | 9.9331 | 14.8571 | 21 gövde, 528 sektör, 250 meteor, 343 çarpma kaydı |
| createSave + loadSave (default, 200/day) | 38.1010 | 41.0156 | 21 gövde, 528 sektör, 250 meteor, 343 çarpma kaydı |
| viewer snapshot project + hash (default, 200/day) | 11.8338 | 12.8309 | 21 gövde, 528 sektör, 250 meteor, 343 çarpma kaydı |
| canonical state hash (max system) | 36.7381 | 48.4613 | 241 gövde, 3968 sektör, 195 meteor, 237 çarpma kaydı |

Yorum: Varsayılan sistemde tick maliyeti ihmal edilebilir. En büyük yapılandırmada (241 gövde, ~200 uçan meteor) tick ~2,3 ms sürüyor; 10× hızda (100 tick/sn) bu, masaüstünde CPU'nun ~%23'ü eder. Neden: meteor × gövde süpürme testinde geniş faz (broad-phase) yok (KI-0010). Kanonik hash ~10 ms, kaydet+yükle ~38 ms; bu nedenle her tick'te hash alınmıyor (KI-0011).

### TR-009 · 2026-12-20 · F0 son doğrulama · GEÇTİ
- Komut: `rm -rf node_modules dist && npm ci && npm run verify && npm run e2e`
- Sonuç: `npm ci` temiz (0 güvenlik açığı); lint 0, typecheck 0; Vitest 12 dosya / 86 test geçti; build başarılı; UI e2e 21/21 PASS; perf e2e 5 senaryo ölçüldü (TR-008 tablosu bu koşudan).
- KOŞULMADI: gerçek Android cihaz (KI-0001), gerçek ağ (KI-0002), Safari/Firefox motorları (KI-0004).

### TR-010 · 2026-12-20 · F0 saha kanıtı (kullanıcı bildirimi) · SINIRLI KANIT
- Kaynak: Kullanıcı https://genesis-q1f9.onrender.com adresini (F0 build'i) gerçek bir Android cihazda açtı: tarayıcı, yatay konum, 2× hız. Üç ekran görüntüsü paylaştı (F1.0 talimatında özetlendi; görüntüler depoda yok).
- Görüntülerdeki değerler:

| Görüntü | Tick | FPS | Çizim (ms) | Tick (ms) | Düşen tick |
|---|---|---|---|---|---|
| 1–3 | 1433 / 1560 / 1815 | 49–60 | 1,36–1,64 | 0,096–0,101 | 0 |

- Değerlendirme: Uygulamanın gerçek bir Android tarayıcıda açıldığını, yatay konumda çalıştığını ve 2× hızda tick düşürmeden 49–60 FPS gösterdiğini gösteren **sınırlı, kullanıcı bildirimli** bir kanıt. Bağımsız ve sürekli bir benchmark değil.
- Kanıtlanmayanlar: cihaz modeli ve tarayıcı sürümü; dokunma jestleri; kaydet/yükle; meteor; 10×; çevrimdışı/PWA; ağ.
- Durum etkisi: F0-06 ve F0-09 KISMEN kalır.
- Görüntülerde tespit edilen kusurlar: elips gövdeler ve halkalar (KI-0014), büyük tarayıcı arayüzü (KI-0015), dilimli yüzey ve üçgen seçim (F1.0-02/03).

### TR-011 · 2026-12-20 · F1.0-01 · GEÇTİ (emülasyon)
- **Yeniden üretim (düzeltmeden önce, F0 build'i):** `e2e/aspect.mjs` bir kalibrasyon dairesi çiziyor: oyunun kendi tuval koordinatlarında, gerçek bir kareden hemen sonra, yarıçapı 60 CSS px. Ardından sayfanın gerçek ekran görüntüsünde dairenin genişliğini ve yüksekliğini ölçüyor.

| Durum | Ölçülen daire (CSS px) | Oran |
|---|---|---|
| Masaüstü 1280×720 | 120,0 × 120,0 | 1,000 |
| Pixel 7 yatay emülasyonu | 119,6 × 119,3 | 1,003 |
| Pixel 7 yatay + simüle URL çubuğu (`innerHeight` = kutu − 56 px) | 119,6 × 141,4 | **0,846** |

  - Simüle durumda: tuval CSS kutusu 863×360, arka bellek 1726×608, kamera 863×304.
  - Sonuç: tuvalin CSS kutusu (`100vw×100vh`) ile arka bellek/kamera (`innerWidth×innerHeight`) farklı olduğunda içerik dikey olarak gerilir. Bu, kullanıcının ekran görüntülerindeki elips gövdelerle uyumlu bir mekanizmadır. Gerçek cihazda kök neden olduğu **doğrulanmadı** (cihaz yok).
- **Düzeltme:**
  - Arka bellek ve kamera artık tuvalin ölçülen CSS kutusundan boyutlanıyor, eksen başına tam ölçekle (`src/app/viewport.ts`).
  - CSS `100dvh` kullanıyor.
  - Yeniden boyutlandırma olayları dinleniyor; ayrıca her karede bir güvenlik denetimi yapılıyor.
- **Komutlar:** `npm run verify` → 13 dosya / 98 test geçti. `npm run build && node e2e/run.mjs ui` → **41/41 PASS**: önceki 21 kontrol değişmeden geçti, 20 yeni kontrol eklendi.
- **Birim testleri** (`tests/viewport.test.ts`, 10):
  - 9 boyut × 7 DPR × 4 sınır için eksen başına eşleme tam (yarıçap farkı < 1e-9).
  - F0 hata modu belgelendi (oran 0,844).
  - Yeniden boyutlandırmada kamera merkezi ve zoom korunuyor.
  - Tam ekran: destek tespiti; standart ve webkit giriş/çıkış; desteklenmiyorsa hiçbir API çağrılmıyor; ret; durum değişmezse başarı iddia edilmiyor; yüklü görüntü modu tespiti.
- **E2E** (`e2e/viewport.e2e.mjs`, Chromium headless):
  - Daire oranı 6 yapılandırmada 0,997–1,003: masaüstü @1 ve @2, Pixel 7 yatay @2,625, URL çubuğu simülasyonu, Pixel 7 dikey, 640×360 @3.
  - HUD 5 yatay yapılandırmada ekranın içinde, çakışmasız, hedefler ≥ 40 px, yükseklik 48 px.
  - URL çubuğu simülasyonunda uzun basma gezegendeki sektörü buluyor.
  - Pencere 1280×720 → 900×700 → 700×900 → 1280×720 boyunca daire oranı 1,000; kamera merkezi ve zoom bit düzeyinde korunuyor.
  - Tam ekran düğmesi giriyor (`document.fullscreenElement` ve aria-pressed=true) ve çıkıyor.
  - Reddedilen (`requestFullscreen` reddediliyor) ve desteklenmeyen (standart ve webkit API'ler kapalı) durumlarda kurulum rehberi gösteriliyor; neden doğru; aria-pressed=false; oyun tick üretmeye devam ediyor.
- **Sınır:** URL çubuğu bir JS simülasyonudur. Gerçek Android tarayıcı, gerçek tam ekran ve çentik/güvenli alanlar KOŞULMADI (KI-0001, KI-0014).

### TR-012 · 2026-12-20 · F1.0-02 · GEÇTİ (birim + emülasyon)
- Komutlar: `npm run verify` → 14 dosya / 106 test geçti. `npm run build && node e2e/run.mjs ui` → 51/51 PASS.
- **Birim testleri** (`tests/terrain.test.ts`, 8):
  - Aynı tohum ve gövde aynı piksel hash'ini veriyor; başka tohum farklı. Dilimli üretim tek geçişle bayt düzeyinde aynı.
  - 6 tohumda sıvılı tüm kayalık gövdelerde, kenar bandının (ρ ≥ 0,9) her sektör çekirdeğinde (f ∈ [0,26; 0,74]) sıvı/kara sınıfı simülasyonun `isOcean` sonucuna eşit (>1000 nokta).
  - Gaz devinde yalnızca bant sınıfı var. Havasız uyduda yalnızca regolit/maria/krater var; bulut yok. Uygarlık olmayan atmosferli dünya "barren", ana gezegen "living".
  - Yeraltı yatakları, gömülü derinlik, sahiplik, yüzey yatakları ve devlet stokları değiştirildiğinde doku ve imza aynı kalıyor (gizli veri okunmuyor).
  - Gerçek bir meteor çarpması sonrası imza değişiyor ve krater merkezi `Crater` sınıfında. Gezegenin karşı tarafındaki örnek değişmiyor (yerellik). Kaydet/yükle sonrası imza ve pikseller aynı.
  - LOD boyutları. Önbellek: ilk görüşte 32 px; 256 px hazır olduktan sonra 20 karede yeni üretim yok. Hasar değişince yeni doku hazır olana dek eskisi gösteriliyor. Düşük kalitede doku 128 px ile sınırlı ve bulut yok.
- **E2E** (`e2e/art.e2e.mjs`, masaüstü 1280×720 ve Pixel 7 yatay emülasyonu; her birinde 5 kontrol):
  - Dokular önbellekte ve kuyruk boşalıyor (masaüstünde 1,38 Mpx, üretim toplamı ~0,76 s, dilimli).
  - Değişiklik yokken 1,5 sn boyunca üretilen piksel sayısı sabit.
  - Gezegen diskinde 400 örnekte 178–179 farklı renk var. Dilim görünümünde sektör başına tek renk vardı (~24).
  - Kalite "Düşük"e geçiyor ve `genesis.view`'a yazılıyor.
  - Sayfa hatası yok.
- Ekran görüntüleri (`e2e/results/art-*-{system,planet,close,close-low}.png`; seçilenler `docs/screenshots/F1.0/` altında, F1.0-06).
- Sınır: Görsel kalite yalnızca headless Chromium ekran görüntüleriyle değerlendirildi; gerçek cihaz yok.

### TR-013 · 2026-12-20 · F1.0-03 · GEÇTİ (birim + emülasyon)
- Komutlar: `npm run verify` → 16 dosya / 119 test geçti. `npm run build && node e2e/run.mjs ui` → **65/65 PASS**.
- **Birim testleri** (`tests/underground.test.ts`, 8):
  - Kazı doğrulaması: sahiplik, okyanus, gaz, hasar, yuva sınırı, stok. Maliyet stoktan düşülüyor.
  - Yeraltı binası boş yuva istiyor; yüzey ve yeraltı doluluğu ayrı.
  - `collapseSlots` birim testi. Gerçek çarpma yuvaları çökertiyor; kaydet/yükle ve `continueReplay` aynı hash'i veriyor.
  - Tekrar oynatma deterministik.
  - **Gerçek v1 kaydı:** F0 koduyla (commit b0d9c27) üretilmiş fikstür v2'ye migrate ediliyor ve yükleniyor. Yeni alanlar çıkarılıp şema 1 yapılınca 300 tick sonraki hash, F0 kodunun ürettiği hash'e eşit; yani migrasyon simülasyonu değiştirmiyor.
  - MP: projeksiyon, yabancı sektörlerde yeraltı alanlarını `null` yapıyor. Host, sahibi olmayanın kazısını reddediyor; istemci görünümlerinde alanlar `null`.
- **Birim testleri** (`tests/layers.test.ts`, 5, sahte 2D bağlam):
  - Yeraltı görünümünde hücre sayısı, oyuncunun kendi kara sektörlerinin yuva sayısına eşit. Yabancı sektör sayısı kadar "bilinmiyor" çiziliyor. Seyirci için hücre 0.
  - Yörünge görünümünde bina yok.
  - Kesit yalnızca istenince çiziliyor.
  - Bina grupları: r=20 px'de 0; r=80'de sektör başına 1 işaret; r=600'de tür başına 1 glif.
  - Hiçbir katmanın çizimi durum hash'ini değiştirmiyor.
- `tests/save.test.ts`: sentetik migrasyon zinciri testi v2→v3→v4'e kaydırıldı; v1→v2 artık gerçek bir migrasyon.
- **E2E** (`e2e/art.e2e.mjs` → `runLayers`; masaüstü ve Pixel 7 yatay; her birinde 7 kontrol):
  - Ayrıntı panelinden "Kazı yap" ve "Yeraltı konut inşa et" çalışıyor (excavatedSlots=1, konut ×1). Panel "1/2 yuva kazıldı, 1 dolu" gösteriyor.
  - Yeraltı düğmesi aria-pressed=true. Masaüstünde 35 kendi hücresi, 51 bilinmeyen sektör çizildi; bina yok.
  - Kesit açılıp kapanıyor. Yörüngede bina yok. Yüzeyde gruplu binalar var.
  - Viewport HUD yerleşim kontrolü artık katman düğmelerini de içeriyor (çakışma yok, ≥ 40 px).
- Ekran görüntüleri: `e2e/results/layers-{desktop,mobile}-{underground,cutaway,orbit,surface}.png`.
- Sınır: gerçek cihaz yok. Ağ testleri loopback; gerçek ağ yok.

### TR-014 · 2026-12-20 · F1.0-04 · GEÇTİ (birim + emülasyon)
- Komutlar: `npm run verify` → 17 dosya / 125 test geçti. `npm run build && node e2e/run.mjs ui` → **68/68 PASS**.
- **Birim testleri** (`tests/living.test.ts`, 6):
  - **Kraterler:** 400 meteor/gün ile 4000 tick sonra kraterli her gövdede çizilen krater sayısı simüle krater sayısına eşit (kopya yok, kayıp yok). Kare kare ve kaydet/yükle sonrası krater listesi ve imza aynı. Çizim durum hash'ini değiştirmiyor. Yeni çarpma yoksa krater sayısı artmıyor.
  - Çarpmanın tek kez uygulanması zaten F0-07 testleriyle (`meteor.test.ts`) güvencede; F1.0'da değişmedi.
  - **Gece/gündüz:** 3 zamanda tüm yıldız olmayan gövdelerde aydınlık yarıküre yıldıza bakıyor (kosinüs > 0,999). Ana gezegenin ışık yönü yörüngeyle değişiyor.
  - **Kamera uçuşu:** yumuşatma monoton ve uçları sabit. Hareketli hedefte uçuş tam hedefte bitiyor. Zoom monoton; ortada geometrik ortalama. Süre 0 ise anlık.
  - **Ölçek:** görsel yarıçap oranı fiziksel orandan küçük (sıkıştırılmış). `layoutSystem` çağrıları hash'i değiştirmiyor.
- **E2E** (`e2e/art.e2e.mjs` → `runCamera`, masaüstü; 3 kontrol):
  - ⌂ uçuşu 40 kare / ~680 ms sürüyor. Zoom monoton (0,80 → 21,6). Sonunda gezegen tam merkezde (sapma 0 px) ve takip açık.
  - Uçuş sırasında sürükleme uçuşu kesiyor; 900 ms sonra zoom değişmemiş (geri sıçrama yok).
  - `reducedMotion: 'reduce'` ile geçiş anlık.
- Sınır: yalnızca Chromium headless; gerçek cihazda akıcılık ölçülmedi.

### TR-015 · 2026-12-20 · F1.0-05 · ÖLÇÜLDÜ (Node + emülasyon; gerçek cihaz yok)
Ortam: bu konteyner, Intel Xeon @ 2,30 GHz, 4 çekirdek, 16 GB; Node v22.23.5; Chromium 158.0.8127.88 headless (yazılım rasterı). Gerçek Android ve gerçek ağ ölçümü yapılmadı.

**Komutlar ve sonuçlar**
- `npm ci` → 0 güvenlik açığı.
- `npm run verify` → lint, typecheck, 17 dosya / **126 test** geçti, build başarılı.
- `node e2e/run.mjs ui` → **72/72 PASS**.
- `node e2e/run.mjs perf` → 12 senaryo.
- `npm run bench` → geçti.

**Temel çizginin korunması**
- F0'ın 86 birim testinin hepsi aynı adla var ve geçiyor. Bu, F0 worktree'si (d0946fe) ile şimdiki kodun Vitest JSON çıktıları karşılaştırılarak doğrulandı.
- Kasıtlı değişiklik: `save.test.ts` içindeki sentetik migrasyon zinciri v2→v3→v4'e kaydırıldı, çünkü v1→v2 artık gerçek bir migrasyon.
- F0'ın 21 UI kontrolünün hepsi aynı adla var ve geçiyor.
- **Eski kayıtlar:** F0 koduyla üretilmiş gerçek v1 kaydı yükleniyor ve simülasyon hash'i korunuyor (TR-013).

**F1.0'da eklenen kapsam (F1.0-05 listesi)**
| Konu | Test |
|---|---|
| Doku ↔ sektör determinizmi | `terrain.test.ts` |
| En-boy oranı (yatay, dikey, DPR) | `viewport.test.ts`, `viewport.e2e` |
| Tam ekran yedeği | `viewport.test.ts`, `viewport.e2e` |
| Kamera ve dokunma eşlemesi | `viewport.e2e` (URL çubuğu altında uzun basma), `living.test.ts`, `art.e2e/runCamera` |
| Katman seçimi | `layers.test.ts`, `art.e2e/runLayers` |
| Krater kalıcılığı | `living.test.ts`, `terrain.test.ts` |
| Kaydet/yükle ve replay hash'i | `underground.test.ts` |
| MP sahiplik ve bilgi sınırı | `underground.test.ts` |
| Otomatik kalite | `art.e2e/runAutoQuality` (2 kontrol) |
| Sprite önbelleği | `terrain.test.ts`, `art.e2e` |

**F0 ve F1.0 build'lerinin dönüşümlü karşılaştırması** (Pixel 7 yatay emülasyonu, 1×, her biri 6 s, 3 tekrar, medyan; aralık parantez içinde)
| Build | CPU 4× FPS | CPU 1× FPS |
|---|---|---|
| F0 (d0946fe) | 20,7 (11,6–22,7) | 60,0 (60–60) |
| F1.0 yüksek kalite | 14,3 (12,5–16,1) | 56,0 (55,7–60) |
| F1.0 düşük kalite | 18,8 (17,5–20,7) | 60,0 (60–60) |

Bu ölçüm, aydınlatma sprite'ından önce yapıldı. Sprite'ın etkisi ayrı bir A/B ölçümüyle bulundu (DEC-0017): +%15–25.

**Tarayıcı performansı** (`e2e/results/perf-results.json`; ısınma: dokular üretildikten sonra 2 s, otomatik kalitede 10 s; ölçüm 10 s)

| Senaryo | CPU | Kalite | FPS | Kare ort/p95 ms | Çizim ms | Tick ms | Meteor / çarpma | JS heap MB | Doku MB (tahmin) |
|---|---|---|---|---|---|---|---|---|---|
| desktop-pause | 1× | yüksek (oto) | 60,0 | 16,7 / 16,7 | 0,82 | — | 0 / 0 | 2,9 | 2,8 |
| desktop-1x | 1× | yüksek (oto) | 60,0 | 16,7 / 16,7 | 0,80 | 0,026 | 0 / 0 | 2,3 | 2,8 |
| desktop-2x | 1× | yüksek (oto) | 60,0 | 16,7 / 16,7 | 0,81 | 0,023 | 0 / 0 | 2,9 | 2,8 |
| desktop-10x-meteors | 1× | yüksek (oto) | 59,5 | 16,8 / 16,8 | 0,86 | 0,122 | 172 / 105 | 3,6 | 2,8 |
| desktop-1x-low | 1× | düşük | 60,0 | 16,7 / 16,8 | 0,67 | 0,022 | 0 / 0 | 3,7 | 0,3 |
| mobile-emu-pause-cpu4 | 4× | düşük (oto↓) | 27,8 | 36,0 / 50,0 | 2,29 | — | 0 / 0 | 3,2 | 3,0 |
| mobile-emu-1x-cpu4 | 4× | düşük (oto↓) | 18,9 | 52,8 / 66,7 | 3,64 | 0,065 | 0 / 0 | 4,6 | 3,0 |
| mobile-emu-1x-cpu4-high | 4× | yüksek | 13,8 | 72,5 / 100,0 | 3,62 | 0,078 | 0 / 0 | 4,7 | 2,8 |
| mobile-emu-2x-cpu4 | 4× | düşük (oto↓) | 26,7 | 37,4 / 50,0 | 2,75 | 0,092 | 1 / 0 | 3,9 | 3,0 |
| mobile-emu-10x-meteors-cpu4 | 4× | düşük (oto↓) | 14,0 | 71,6 / 183,3 | 5,47 | 0,850 | 252 / 243 | 5,9 | 3,0 |
| mobile-emu-1x-cpu4-low | 4× | düşük | 23,1 | 43,3 / 50,1 | 2,80 | 0,072 | 0 / 0 | 2,9 | 0,3 |
| mobile-emu-1x-cpu4-dpr1 | 4× | yüksek (oto) | 44,1 | 22,7 / 33,4 | 2,80 | 0,057 | 0 / 0 | 4,1 | 1,1 |

Senaryolarla ilgili notlar:
- "oto↓": Otomatik kalite ısınma sırasında düşük kaliteye geçti. Eski yüksek kaliteli dokular 600 kare sonra önbellekten atılır; bu yüzden doku belleği o an hâlâ ~3 MB.
- F0 temel çizgisi (TR-008, aynı makine) şöyleydi:
  - masaüstü 1× 60 FPS ve 10× 60 FPS;
  - mobile-emu-1x-cpu4 25,9 FPS;
  - mobile-emu-10x-meteors-cpu4 28,0 FPS;
  - DPR 1 tanı senaryosu 54,9 FPS.
- 10× meteor senaryosunun iş yükü F0'dan büyük: ısınma uzadığı için 243 çarpma oldu (F0'da 52). Doğrudan kıyaslanamaz.
- Aynı yapılandırmanın tekrarları arasında ±%25 sapma görüldü (yukarıdaki A/B aralıkları).

**Node benchmark'ı** (`bench/results.json`, medyan ms; F0 değerleri TR-008'den)
| Ölçüm | F1.0 | F0 |
|---|---|---|
| tick, varsayılan sistem, 2 meteor/gün | 0,0055 | 0,0055 |
| tick, 200 meteor/gün | 0,2036 | 0,2167 |
| tick, en büyük sistem | 2,316 | 2,253 |
| durum hash'i (200/gün) | 10,35 | 9,93 |
| kaydet + yükle | 29,5 | 38,1 |
| izleyici snapshot'ı + hash | 10,76 | 11,83 |
| durum hash'i (en büyük sistem) | 35,5 | 36,7 |
| arazi modeli kurma (ana gezegen) | 0,023 | yeni |
| doku 128 px (düşük kalite üst sınırı) | 15,2 | yeni |
| doku 256 px | 50,0 | yeni |
| doku 1024 px (yüksek kalite üst sınırı) | 905,6 | yeni |
| bulut katmanı 256 px | 6,0 | yeni |

Benchmark'a ilişkin notlar:
- Simülasyon maliyeti değişmedi; farklar gürültü düzeyinde. Yeraltı alanları hash ve kayıt boyutunu ölçülebilir biçimde büyütmedi.
- Doku üretimi oyun döngüsünde değil, kare başına bütçeyle dilimli yapılır: yüksek kalitede 4 ms, düşükte 2 ms.

**Bulgu (regresyon, KI-0020):**
- CPU 4× yavaşlatılmış telefon emülasyonunda yüksek kalite F0'dan yavaş (~14 FPS'ye karşı ~21 FPS). Düşük kalite F0'a yakın.
- 10× ve yoğun meteor altında her çarpma dokuyu yeniden üretir; kare p95 değeri 183 ms'ye çıkıyor.
- Yavaşlatma olmadan masaüstünde ve telefon emülasyonunda 60 FPS (10× meteorlu masaüstü 59,5).
- Otomatik kalite yavaş cihazda düşük kaliteye geçer.
- Gerçek cihazda ölçülmedi.

### TR-016 · 2026-12-20 · F1.0-06 · GEÇTİ (build) / gerçek cihaz YOK
- `node -v` → v22.23.5.
- `npm ci` → 0 güvenlik açığı.
- `npm run build` → tsc temiz; Vite çıktısı:
  - `dist/index.html` 1,17 kB;
  - `assets/index-*.css` 2,33 kB;
  - `assets/index-*.js` ~80 kB (gzip ~29 kB) ve kaynak haritası;
  - manifest, ikonlar, damgalı `sw.js`.
- Son build üzerinde `node e2e/run.mjs ui` → **72/72 PASS**. `npm run verify` → 126/126.
- 11 ekran görüntüsü `docs/screenshots/F1.0/` altında (JPEG, mobil olanlar yarı çözünürlükte); kaynakları `e2e/results/*.png`.
- Render'a dağıtım yapılmadı (canlı sürüm değişmedi). Gerçek Android kabulü STATUS'taki listeyle yapılacak.

### TR-017 · 2026-12-20 · F2.0-02 (KI-0020) · ÖLÇÜLDÜ (Node + emülasyon; gerçek cihaz yok)
Ortam: TR-015 ile aynı konteyner ve Chromium (yazılım rasterı). Pixel 7 yatay **emülasyonu**, CPU 4× yavaşlatılmış, grafik "yüksek"e sabit. Gerçek Android ölçümü yok.

**Yöntem:** `e2e/ab.mjs`. F0 build'i, F1.0 build'i (4478828) ve aday build sırayla ve dönüşümlü ölçüldü (3 tekrar). Ölçüm penceresi saniyeyle değil, simülasyon tick'iyle tanımlandı. Aynı tohum ve hızla her build aynı tick'leri, dolayısıyla **aynı çarpmaları** simüle eder: pencerede her koşuda 60 çarpma vardı. Ham veri `e2e/results/ab-ki0020.json`.

**Darboğaz (ölçüm):** F1.0'da 10× meteor penceresinde doku üretimi 12 saniyenin 4,5–5,6 saniyesini aldı. JS çizim süresi ise ortalama ~4 ms'de kaldı. Kodda iki neden doğrulandı:
1. Her çarpma, gövdenin tüm LOD dokularını ve bulut katmanını baştan üretiyordu. Bulutlar çarpmadan hiç etkilenmediği halde.
2. Üretim adımları 16k piksellikti. CPU 4×'te bir adım ~60 ms sürdüğü için 4 ms'lik kare bütçesi her karede aşılıyordu.

**Sonuçlar (medyan, 3 tekrar; aynı iş yükü):**

| Senaryo | Build | FPS (3 koşu) | Medyan FPS | Kare p95 | Penceredeki doku üretimi |
|---|---|---|---|---|---|
| 10× hız, 200 meteor/gün, tick 300–1500 (60 çarpma) | F0 | 28,6 / 23,6 / 20,0 | **23,6** | 67 ms | yok (düz çizim) |
| | F1.0 | 9,1 / 10,4 / 12,2 | **10,4** | 150 ms | 4855 ms |
| | Aday | 18,6 / 16,3 / 21,5 | **18,6** | 83 ms | 1280 ms |
| 1× hız, tick 60–160 (çarpma yok) | F0 | 27,5 / 22,0 / 28,4 | **27,5** | 50 ms | — |
| | F1.0 | 19,5 / 23,4 / 20,7 | **20,7** | 67 ms | ~0 |
| | Aday | 19,3 / 20,5 / 21,1 | **20,5** | 67 ms | ~0,7 s (ilk 1024 px doku hâlâ üretiliyor) |

**Yorum:**
- Yoğun çarpma altında aday, F1.0'ın FPS'ini yaklaşık 1,8 katına çıkarıyor ve kare p95'ini 150 ms'den 83 ms'ye indiriyor. F0'ın 23,6 FPS'ine hâlâ ulaşmıyor.
- Çarpmasız durumda aday F1.0 ile aynı. Kalan fark, döndürülmüş dokunun yazılım rasterındaki çizim maliyeti; bu değişiklik onu ele almadı.
- İnce dilimleme nedeniyle ilk 1024 px doku yavaş CPU'da daha geç tamamlanıyor. Bu sürede küçük LOD görünür kalıyor (önceki davranış).

**Doğruluk (Node, `tests/terrain.test.ts`):**
- Gerçek meteor çarpmaları (20×200 tick, 6 gövde, 64/128 px): yamalanmış her doku, aynı modelin tam üretimiyle **piksel piksel aynı**.
- Tek bir çarpma (krater, hasar ve yükseklik değişimi), 1024 px dokunun %15'inden azını yeniden çiziyor. Bulut ve tam doku üretimi olmuyor; sonuç tam üretimle aynı.
- Kıyı değişimi (sektör deniz seviyesinin altına iniyor) tam üretime düşüyor ve sonuç doğru.
- Dilimleme: bir karede ilerleme en fazla birkaç 1k piksellik adımla sınırlı.
- F1.0'dan kalan bir hata düzeltildi: hasarı tavanda (1000) olan bir sektörde yalnızca yükseklik değiştiğinde model yenilenmiyordu. Artık yenileniyor.

### TR-018 · 2026-12-20 · F2.0-01 · GEÇTİ (Node)
`tests/spin.test.ts` (9 test):
- **Determinizm ve dağılım:** aynı tohum aynı yönleri verir. 24 tohumda iki yön de bol bulunuyor ve bir sistemde iki yön birlikte görülebiliyor. Yıldızlar ve uydular +1.
- **Ayrı akış:** `spin` alanı çıkarılınca üç tohumun dünyası F1.0 kodunun (4478828) hash'leriyle aynı.
- **Kinematik:** iki yön için dönüş hızı `spin/period`; yörünge her iki durumda da ilerleyen; sabit yüzey noktası (bina, duran birim) dünyada `spin` yönünde taşınır; yıldız altı nokta yüzeyde ters yönde kayar (gece/gündüz sırası ters döner); yüzey↔dünya gidiş-dönüş tam.
- **Simülasyon (her iki yön için ayrı):** 300 meteor/gün, bina ve hareket komutu ile 600 tick. İki oturum aynı hash'i veriyor; komut günlüğünden replay aynı; 300. tick'te kaydet/yükle ve devam aynı; çarpma oldu; birim yüzeyde hareket etti.
- **Çarpma:** iki yönde de her çarpma kaydının sektörü, yüzey açısının sektörüyle tutarlı.
- **Doğrulama:** eksik veya 0 `spin` reddedilir; ters dönen kilitli uydu reddedilir; projeksiyon `spin` taşır; protokol 3.
- **Migrasyon:**
  - Gerçek F1.0 kaydı (v2, F1.0 koduyla üretildi: 400 tick, kazı ve yeraltı binası, 28 krater) v3'e yükseltiliyor ve tüm gövdeler +1 alıyor. 300 tick sonra `spin` çıkarılıp şema 2 yazıldığında F1.0 kodunun hash'i ile aynı.
  - Bozulmuş F1.0 kaydı migrasyondan önce reddediliyor.
  - FOUNDATION.0 kaydı (v1) artık v1→v2→v3 zincirinden geçiyor ve hâlâ F0 hash'ini üretiyor (`underground.test.ts`).
- **Kasıtlı test değişikliği:** `save.test.ts` sentetik migrasyon zinciri `SAVE_VERSION`'a göre kaydırıldı (v3→v4→v5).
- **UI e2e (emülasyon, masaüstü + Pixel 7):** `node e2e/run.mjs ui` → **73/73 PASS**. Yeni kontrol: ayrıntı panelinde dönüş yönü yazıyor. Varsayılan e2e tohumunda ana gezegen −1 yönünde dönüyor; uzun basma, sektör seçimi, kazı ve katman kontrolleri bu yönde de geçti.

### TR-019 · 2026-12-20 · F2.0-03..06 · GEÇTİ (Node)
`tests/species.test.ts` (23 test) ve `tests/terrain.test.ts` ek bölümü (3 test):
- **Tür modeli:** nötr tür geçerli ve tüm etkiler taban değerde. Reddedilenler: uyumsuz biyokimya × çözücü, yer altında fotosentez, karada yüzgeç, bütçe aşımı (8/6), çelişen ve yinelenen özellik, 4'ten fazla özellik, `fantasy: true`, bilinmeyen biyokimya/yuva, hatalı renk. Puan sistemi kapalıyken bütçe aşımı uyarıyla serbest. Spekülatif kimyalar uyarıyla geçerli. Etkiler toplanıyor ve kenetleniyor.
- **Uyum (her geçerli biyokimya × çözücü × yaşam alanı × metabolizma, 132 bileşim):** ana gezegen sıcaklığı türün rahat aralığında, denizler türün çözücüsü, yerli yaşam türün biyokimyası, `assess` engel yok, oyuncu yalnızca yaşayabileceği sektörlerde başlıyor.
- **Farklı dünyalar:** metan < amonyak < su < formamid sıcaklık sırası; metan dünyası hedef sıcaklıkta. Uyumsuz tür için `assess` nedeni yazıyor; gaz devi "katı yüzey yok"; atmosfersiz deniz sıvı değil.
- **Rastgele ana gezegen:** metan türü için yaşanamaz; oyun yine başlıyor, nüfus var, özet nedeni veriyor.
- **Klasik kip:** tek nötr tür, tüm devletler 0. türde, ana gezegen su/karbon, diğer gövdelerde yaşam yok.
- **YZ:** aynı tohum aynı dünya (kanonik hash), farklı tohum farklı. 40 tohum × 3 YZ devleti: her YZ türü geçerli, gövdesinde engel yok, nüfusu var; yerli yaşam YZ biyokimyasında; `validateState` temiz; ana gezegen dışı başlangıçlar var. Boş aday listesinde ana gezegen yedeği; ölü dünyada açık `StartGenerationError`. 300 rastgele tür geçerli. Yapılandırma doğrulaması geçersiz tür ve `homeworld` değerini reddediyor.
- **Etkiler:** sucul tür denize girer/karaya giremez, kanatlı tür atmosferde denizi aşar (atmosfersiz aşamaz), amfibik girer. Gerçek dünyada sucul tür denizde başlıyor, denizde inşa ediyor, karada edemiyor, birimi karaya gönderilemiyor. İnşa maliyeti ‰800, kazı ‰500 (yer altı), çarpma kaybı 3000/2550/3450, çevik tür hızı ×1,15.
- **Determinizm ve kalıcılık:** tür dünyası (3 devlet, 200 meteor/gün, hareket komutu) replay ve kaydet/yükle + 100 tick devamında aynı hash. Bozuk tür, `speciesIndex` ve iklim `validateState` ile reddediliyor.
- **Bilgi sınırı:** izleyici yalnızca kendi türünü görüyor; YZ dünyasındaki yaşam oyuncuya `null`, YZ'ye görünür; `publicPart` iki izleyicide aynı. Arayüz modeli başka türün dünyasını yaşamsız dünyayla aynı paletle çiziyor.
- **Şablonlar:** gidiş-dönüş bayt bayt aynı; listeleme/silme; yüklenen şablon aynı dünyayı üretiyor. Bozuk JSON, yabancı biçim, sürüm 2 ve 0, `design: null`, uyumsuz kimya, bütçe aşımı, `fantasy`, bilinmeyen alan ve eksik anatomi gerekçeli reddediliyor; geçersiz tasarım yazılamıyor.
- **Görünüm:** klasik ana gezegen paleti F1.0 ile aynı; metan denizi ve silisyum yaşamı farklı renkte; donmuş deniz buz renginde ve yaşamsız.
- **Eski kayıtlar:** F0 (v1) ve F1.0 (v2) gerçek kayıtları v1→…→v4 zincirinden geçip eski kodun hash'iyle devam ediyor (`underground.test.ts`, `spin.test.ts`; yeni alanlar çıkarılarak karşılaştırılıyor).
- **Kasıtlı test değişikliği:** `spin.test.ts` protokol sürümünü `>= 3` olarak denetliyor (protokol 4).
- Tüm birim testleri: **166/166 GEÇTİ** (`npx vitest run`).

### TR-020 · 2026-12-20 · F2.0-07 · GEÇTİ (emülasyon + masaüstü Chromium; gerçek cihaz YOK)
`e2e/pregame.e2e.mjs` (`node e2e/run.mjs pregame`, ayrıca `ui` içinde): **21/21 PASS**.
- **Düzen (Pixel 7 yatay emülasyonu 863×360, 640×360 dokunmatik emülasyon, masaüstü 1280×720), dört sekmenin her birinde:** tüm parçalar görünür alanda, başlık/düzenleyici/yan sütun/önizleme/özet/Başlat çakışmıyor, yatay kaydırma yok, etkin düğmeler ≥ 36 px. Başlat'tan önce oyun başlamıyor.
- **Etkileşim (iki mobil boyutta):** silisyum seçilince su devre dışı ve çözücü açıklamayla değişiyor; özet dönüş yönünü ve tohumu açıklıyor; bütçe aşımı gerekçeli ve Başlat kapalı; çelişen özellik devre dışı.
- **Şablonlar:** kaydedilen şablon yeniden yüklemeden sonra listede ve yükleniyor; bozuk şablon gerekçeyle reddediliyor.
- **Yaşanamaz dünya:** rastgele ana gezegende engel satırları görünüyor, ilk dokunuş başlatmıyor, "Yine de başlat" çıkıyor.
- **Başlat:** başlayan oyunun tohumu, ana gezegen iklimi, dönüşü ve tür adları önizlemeyle aynı; türün biyokimyası silisyum. Sayfa hatası yok.
- Ekran görüntüleri: `e2e/results/pregame-*.png`.
- **Tam UI e2e** (`node e2e/run.mjs ui`, bir kez): **94/94 PASS** (F1.0/F2.0-01'in 73 kontrolü + 21 oyun öncesi). Mevcut betikler `?seed=` ile klasik başladığı için değişmeden geçti.
- Bu sonuçlar **emülasyondur**; Android'de geçti denemez (KI-0001).

### TR-021 · 2026-12-20 · F2.0-08 · GEÇTİ (Node + emülasyon; gerçek cihaz YOK)
Paket sonunda bir kez, son kod üzerinde:
- `npm ci`: 0 güvenlik açığı. `npm run verify` (lint + typecheck + test + build): **GEÇTİ**, 19 dosya / **166 test**.
- `node e2e/run.mjs ui` (tek tam koşu): **94/94 PASS** (TR-020).
- `npm run bench` (Node v22.23.5, 4 çekirdek Xeon, `bench/results.json`): çıktı mevcut. Sim maliyeti için F2.0-01 (d52abc6) ile sırayla, aynı makinede 3'er koşu A/B yapıldı (medyan tick ms):

| Senaryo | d52abc6 (3 koşu) | F2.0 son (3 koşu) |
|---|---|---|
| varsayılan, 2 meteor/gün | 0,0061 / 0,0058 / 0,0056 | 0,0053 / 0,0058 / 0,0056 |
| varsayılan, 200 meteor/gün | 0,213 / 0,264 / 0,204 | 0,225 / 0,241 / 0,249 |
| en büyük sistem, 200 meteor/gün | 2,97 / 2,74 / 2,34 | 2,49 / 2,59 / 2,53 |

  Fark koşular arası gürültünün içinde (200/gün'de aday medyanı ~%13 yüksek, en büyük sistemde ~%8 düşük). Tek başına ilk bench koşusu 0,32 ms gösterdi; tekrarında 0,23–0,25 ms çıktı, bu yüzden tek koşu kanıt sayılmadı.
- **Performans A/B (Pixel 7 yatay EMÜLASYONU, CPU 4×, yüksek kalite, aynı tick penceresi; `e2e/ab.mjs`, `e2e/results/ab-f2-final-*.json`), medyan / 3 koşu:**

| Senaryo | F0 | F1.0 | F2.0 son |
|---|---|---|---|
| 1× çarpmasız (tick 60–160), FPS | 20,7 | 13,8 | 16,4 |
| 1× kare p95 (ms) | 66,7 | 100 | 83,4 |
| 10× yoğun meteor (aynı 60 çarpma), FPS | 23,1 | 11,5 | 18,9 |
| 10× kare p95 (ms) | 66,7 | 133,4 | 66,7 |
| 10× pencere içi doku üretimi (ms) | — | 4364 | 1206 |

  Bu koşuda makine TR-017'dekinden yavaştı (F0 1×: 27,5 yerine 20,7); bu yüzden yalnızca aynı koşudaki yapılar karşılaştırılır. Tür/iklim işi, F2.0-02 adayına göre gerileme getirmedi. F0 ile fark sürüyor; **KI-0020 açık**.
- `e2e/perf.e2e.mjs`'in tam matrisi bu pakette yeniden koşulmadı; ilgili iki senaryo yukarıdaki A/B ile ölçüldü.
- **Gerçek Android cihazda hiçbir şey ölçülmedi veya denenmedi** (KI-0001). Sonuçlar Node ve Chromium emülasyonudur.


### TR-022 · 2026-12-20 · F2.1-01..07 · GEÇTİ (Node + masaüstü Chromium + emülasyon; gerçek cihaz YOK)
Geliştirme sırasında hedefli koşular:
- **`npx vitest run`:** 830d9b3 sonrası 22 dosya / **211 test** geçti. Yeni ve değişen dosyalar:
  - `tests/f21sim.test.ts` (21 test):
    - tür modeli: bedeller, beslenme, plan sınırları, uzuv yığma yok, habitat ↔ hareket, v1→v2 dönüşüm, v1 şablonları;
    - aynı hareket kuralı oyuncu/YZ/komut;
    - YZ uyumu ve yedek, rastgele YZ türleri;
    - demo araç/uydu yok;
    - dört tür × 3 gün kıtlıksız;
    - kıtlık ve toparlanma, hayalet sıvı yok, hasat ve yenilenme;
    - fiziksel keşif ve gerekçeli durma, projeksiyon sisi;
    - gerçek v3 ve v4 kayıtların migrasyonu.
  - `tests/camera.test.ts` (13): kilit 1/5/10×, gezegen + uydu, iki dönüş yönü, yakın/uzak bölge.
  - `tests/terrainQuery.test.ts` (7).
  - `tests/creature.test.ts` (6): determinizm ve 7 ayırt edilebilir siluet, baz/pigment kuralları, hareketler, LOD, LRU sınırları, biyota bilgi sınırı.
  - `tests/species.test.ts`.
- **`node e2e/run.mjs ui`** (210b334 sonrası): **95/95 PASS**. Değişen kontroller:
  - mobilde tek parmak sürükleme yakın bölgede döndürüyor, uzak bölgede kilidi bırakıp kaydırıyor;
  - kazı/katman testi görünüm dönüşünü (`camera.rot`) hesaba katıyor.
- **`node e2e/run.mjs pregame`** (be887f3): **28/28 PASS** (Pixel 7 yatay emülasyonu, 640×360 dokunmatik emülasyon, 1280×720 masaüstü):
  - menü ilk girişte; Devam Et/Çok Oyunculu gerekçeyle devre dışı; tam ekran düğmesi; taşma yok;
  - her sekmede üç sütun ve en geniş sütun canlı sahnesi; çakışma ve yatay kaydırma yok; düğmeler ≥ 36 px;
  - anatomi değişikliği ve döndürme canlıyı yeniden çiziyor;
  - Önceki geri alıyor; menüye dönüş tasarımı koruyor;
  - ad yazıp hemen kart tıklama kaybolmuyor;
  - F2.0'ın şablon, yaşanamaz dünya ve "önizlenen dünya başlar" kontrolleri.
- Bu sonuçlar emülasyondur (KI-0001).

### TR-023 · 2026-12-20 · F2.1-08 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
Yöntem: `e2e/ab.mjs`, Pixel 7 yatay emülasyonu, CPU 4×, kalite yüksek, aynı tohum ve tick penceresi; F0 / F1.0 / F2.0 (5c351ca) / F2.1 adayı sırayla, 3 tekrar.

| Koşu (aday) | 1× FPS aday / F2.0 | 10× FPS aday / F2.0 | 10× render ms aday / F2.0 | Dosya |
|---|---|---|---|---|
| Düzeltme öncesi | 20,4 / 19,3 (ort.) | 15,8 / 18,7 (ort.) | 17,2 / 3,55 | ab-f21-before-fix-* |
| a3f6eb0 | 20,9 / 18,9 (medyan) | 21,0 / 23,4 (medyan) | 2,99 / 2,75 | ab-f21-a3f6eb0-* |
| 6bd69b8 (son) | 21,7 / 20,7 (medyan) | 21,9 / 23,2 (medyan) | 4,02 / 2,74 | ab-f21-final-* |

- Son koşuda F0: 1× 27,0 FPS, 10× 32,2 FPS. F1.0: 20,1 ve 13,5 FPS.
- Sonuç:
  - aydınlatma sprite'ındaki yeniden üretim gerilemesi giderildi;
  - 1×'te aday ≥ F2.0;
  - 10×'te aday ≈%6 altında;
  - F0'ın altında. **KI-0020 AÇIK.**
- F0'ın koşular arası değişimi (23,6–32 FPS) gürültünün büyük olduğunu gösteriyor. Gerçek cihaz ölçümü yok.

### TR-024 · 2026-12-20 · F2.1-09 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
Kod `6bd69b8`'de sabitken birer kez koşuldu:
- **`npm run verify`:** EXIT 0. eslint ve tsc temiz; Vitest 22 dosya / 211 test geçti; vite build 202,95 kB JS (gzip 72,18 kB).
- **`node e2e/run.mjs ui`:** **102/102 PASS**. Pregame (24) ve menü (4) kontrollerini içerir.
- **Koşulmayanlar:** gerçek Android cihaz, gerçek ağ, Safari/Firefox, `npm run bench`, `e2e/perf.e2e.mjs` tam matrisi.

### TR-025 · 2026-12-21 · F3.0-01..08 · GEÇTİ (Node)
- **Birim testleri:** `tests/f30sim.test.ts` 25 test. Kapsam:
  - tam başlangıç nüfusu ve kapsam;
  - ışınlanmayan, negatife düşmeyen stok; sıfır nüfus ve küçük kohort;
  - çalışan oranında üretim; otomatik/öncelikli/elle dağılım; salınımsızlık; komut doğrulaması;
  - 7 temsili tür 30 gün; yaşam döngüsü farkı; ihmal sonucu;
  - kriz ve bekleme süresi; çölleşme ve restorasyon; av ve koruma;
  - baz profilleri ve 3+3 kimlik; hava (deterministik, atmosfersizde yok, sıvı etiketi);
  - YZ komutları; ad sicili; eski kayıt ad uyarısı;
  - gerçek F2.1 v5 fixture'ları (tür: toplamlar aynı; klasik: hash F2.1 ile aynı); bozuk v6; projeksiyon gizliliği.
- **Senaryo koşusu** (geçici betik, depoya eklenmedi; sayılar reports/F3.0 §5):
  - S1 tam nüfus;
  - S2 7 tür × 3 nüfus, 30 gün;
  - S3 kriz ve toparlanma; S4 iş gücü; S5 ışınlanma yok; S6 işsiz ve sıfır nüfus;
  - S7 flora/fauna aşırı kullanım ve toparlanma; S8 hava;
  - S9 YZ ve adlar; S10 kaydet/yükle/replay; S11 sis ve yetki; S12 temel akış.
- **S8b uygunsuz dünya:** yaşanabilirliği %0 olan "rastgele" ana gezegende 10 günde nüfus 50.000 → 36.755. Bu bir bulgu olarak kaydedildi (KI-0030).
- **Bulunan hata:** amfibik türün başlangıç bölgesi derin deniz tabanına düşüyordu; 30 günde nüfusun ~%66'sı kayboluyordu. Düzeltildi (269e98b): kara + sığ kıyı. Sonuç: 30 günde +1,3…+4,9 %. Teste eklendi.

### TR-026 · 2026-12-21 · F3.0-09 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
Son kod `30d758d`'de:
- **`npm run verify`:** EXIT 0 (son belgelerle birlikte). eslint ve tsc temiz; Vitest 23 dosya / 237 test geçti; vite build 245,2 kB JS (gzip 87,6 kB).
- **`node e2e/run.mjs ui`:** **116/116 PASS**. Kapsam:
  - pregame 30 (ad zarı, yaşam döngüsü/kimlik, nüfus kapsamı dahil) ve menü 4;
  - yaşam 8 (mobil + 640×360): panel, komutlar, sektör ayrıntısı, yakın zoom hash değişmezliği;
  - viewport 14, katmanlar 14, art 12, tam ekran 6, kamera 3.
- **0/360 arazi ve kamera regresyonu:** `terrainQuery.test` (0/360 dikişi) ve `camera.test` birim testlerinde geçti.
- Paneldeki üst çubuk çakışması 30d758d'de düzeltildi; e2e artık panelin HUD düğmelerini örtmediğini de denetler.
- **Koşulmayanlar:** gerçek Android cihaz, gerçek ağ, Safari/Firefox, `npm run bench`, `e2e/perf.e2e.mjs` tam matrisi.

### TR-027 · 2026-12-21 · F3.0-09 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
Yöntem: `e2e/ab.mjs`, Pixel 7 yatay emülasyonu, CPU 4×, kalite yüksek, aynı tohum/ayar/tick penceresi. F2.1 (6bd69b8) ve F3.0 (d243af6) sırayla, 3 tekrar. Dosyalar: `ab-f30-final-*`.

| Senaryo | FPS medyan F2.1 / F3.0 | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal (50k) | 18,6 / 18,9 | 77,8 / 83,3 | 3,34 / 3,40 | 0,07 / 0,08 |
| 10× yoğun meteor (60 çarpma) | 18,1 / 19,4 | 83,4 / 72,3 | 5,31 / 4,82 | 0,32 / 0,30 |
| 500k tür kipi, 10×, yakın yüzey | 6,9 / 8,4 | 194 / 150 | 10,27 / 7,57 | 0,04 / 0,06 |

- Düşen tick hiçbir koşuda yok. Hiçbir senaryoda anlamlı gerileme yok.
- 500k'da F3.0 tick maliyeti göreli arttı (saatlik yaşam, ekoloji ve hava geçişi), mutlak değeri çok küçük.
- 500k'da çizimin hızlanmasının olası nedeni daha az çiftlik binası çizilmesidir; doğrulanmadı.
- Ölçüm d243af6'da yapıldı. Sonraki değişiklikler bu iş yüklerini etkilemiyor: pregame kapsam çipi, amfibik yerleşim, panel konumu.
- Emülatör sonuçları gerçek telefon FPS'i değildir. KI-0020 açık.

### TR-028 · 2026-12-21 · F4.0-01..10 · GEÇTİ (Node; bir bulgu)
- **Birim testleri:** `tests/f40sim.test.ts` 35 test (yeni). Kapsam: yaşam saati (0/1, 59/60, 1439/1440, yarıda kayıt, hız/duraklatma, gerçek F3.0 v6 fixture'ı); denetçi yetkisi (host komutu, aynı tick devralma, katılma/kopma/geri devir, kayıt, klasik v6 fixture'ı F3.0 hash'iyle 300 tick); rastgele/zorlu ana gezegen; 3k bor-amonyak sucul 100 gün; yerel defter ve v6 → v7 toplam koruması; ışınlanma yok; atomik rezerv; katalog/maden/tükenme/analiz; tarifler; şebeke; iş emri/kapasite/meteor hasarı; bölgeler/otomasyon/toplu yıkım; kayıt/projeksiyon/YZ ekonomisi; host komut doğrulaması; malzeme muhasebesi. `tests/f30sim.test.ts` koloni kaybında malzeme kaydını da denetliyor.
- **Senaryolar:** `bench/scenarios.bench.ts` (depoda), sonuçlar `bench/scenarios-results.json`, kod `97d3624`:
  - S1: 4 kimya/habitat × 3k/50k/500k, 30 gün YZ + her biri 50k yönetimsiz. 16 koşunun 15'i kıtlıksız (nüfus 0 … +10,4 %).
  - **Bulgu:** 500k bor-amonyak amfibik etçil −22,2 % (yönetimsiz −31 %; F3.0 kodu da −31 %) → KI-0036.
  - S2: 3k bor-amonyak sucul, 120 gün YZ: +27,8 %, sağlık %100, kıtlık 0.
  - S3: maden → rafineri → depo (5 günde bitti), tam otomatik bölge (10 günde 2 emir), kesinti (üretim 0 kW, neden yazılı, besin sürüyor) ve yeniden bağlanma (391 kW), kayıt/yükleme + 1 gün devam: hash eşit.
  - S4: 10 günlük YZ dünyası replay hash'i eşit.
- **Ekonomi maliyeti:** `bench/economy.bench.ts` → `bench/economy-results.json`. Medyan ms/tick: 3k 0,0119; 50k 0,0124; 500k 0,0106; 500k + 10.000 bina 0,0146. Projeksiyon + hash (500k + 10k bina) 7,4 ms.

### TR-029 · 2026-12-21 · F4.0-06..09 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
Son kod `97d3624`'te:
- **`npm run verify`:** EXIT 0. eslint ve tsc temiz; Vitest 24 dosya / **273 test** geçti; vite build 313,2 kB JS (gzip 110,4 kB).
- **`node e2e/run.mjs ui`:** **126/126 PASS**, 0 FAIL. Kapsam: pregame 32 (mimari dil ve tükenme seçimi dahil), ekonomi 8 (863×360 ve 640×360: panel yerleşimi, stok/ipucu, inşa siparişi ve rezerv, kuyruk duraklat/iptal, şebeke/bölge/tam otomatik/toplu yıkım önizlemesi), yaşam 8, menü 4, viewport 14, katmanlar 14, art 12, masaüstü 12, mobil 10, tam ekran 6, kamera 3, otomatik kalite 2, dikey 1.
- Bulunan ve düzeltilen: 640×360'ta Ekonomi paneli ekrandan taşıyordu (`box-sizing`); önizleme ekip yokken süre veremiyordu; pregame metni YZ ekonomisini "yok" diyordu.
- **Koşulmayanlar:** gerçek Android cihaz, gerçek ağ, Safari/Firefox, `npm run bench`, `e2e/perf.e2e.mjs` tam matrisi.

### TR-030 · 2026-12-21 · F4.0-10 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
Yöntem: `e2e/ab.mjs`, Pixel 7 yatay emülasyonu, CPU 4×, kalite yüksek, aynı tohum/ayar/tick penceresi. F3.0 (`30d758d`) ve F4.0 sırayla, 3 tekrar. Dosyalar: `ab-f40-final-*` (ilk), `ab-f40b-*` (sprite önbelleğiyle).

| Senaryo | FPS medyan F3.0 / F4.0 | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal (50k) | 16,0 / 17,3 | 83,3 / 83,3 | 3,90 / 3,74 | 0,069 / 0,093 |
| 10× yoğun meteor (60 çarpma) | 14,5 / 17,4 | 100 / 83,4 | 6,57 / 5,41 | 0,334 / 0,297 |
| 500k tür kipi, 10×, yakın yüzey | 6,9 / 7,3 | 166,7 / 183,3 | 10,74 / 10,24 | 0,068 / 0,134 |
| 500k + 10.000 bina (ilk) | 6,6 / 5,9 | 200 / 200,1 | 13,39 / 18,97 | 0,076 / 0,162 |
| 500k + 10.000 bina (önbellekli) | 7,2 / 7,1 | 166,7 / 183,4 | 10,82 / 12,86 | 0,066 / 0,128 |

- Düşen tick hiçbir koşuda yok.
- İlk stres ölçümündeki gerileme (yakın mimari yol çizimi) sprite önbelleğiyle giderildi; çizim hâlâ ~2 ms fazla.
- 1× ve 10× meteor `b1b10aa` çizim koduyla ölçüldü; sonraki çizim değişikliği yalnız yakın düzeyde ve bu iki senaryoda çizilmiyor.
- F3.0'ın bu koşudaki medyanları TR-027'dekinden düşük; makine yükü değişken, karşılaştırma aynı koşu içinde.
- Emülatör sonuçları gerçek telefon FPS'i değildir. KI-0020 açık.

### TR-031 · 2026-12-21 · F4.1-01..04 · GEÇTİ (Node)
- **Birim testleri:** `tests/f41sim.test.ts` (15 test) ve `tests/hud1data.test.ts` (7 test), yeni. Kapsam:
  - besin işlevleri, mera kapasitesi ve sürdürülebilir başlangıç; 3k sanayi kadrosu ve 60 günde rafineri (çelik + tel); iş gücü toplamları; `boostLabor`;
  - akışkan defteri (yaşam + yakıt ≤ fiziksel stok), tank profili/hasar/taşma, `setFuelReserve`; v7 → v8 gerçek F4.0 fikstürü;
  - bölge şablonu (yetki, alan, stok, kayıt); enerji uyarısı histerezisi, sessiz dönem ve kayıt;
  - stil aileleri ve eski `fiber`; HUD kaynak özetleri (yerel/toplam, boş durum, kategoriler); katman verisi yalnız bilinen sektör; gece güneşi ≥ 0; `underHud`.
- **Senaryo matrisi:** `bench/f41scenarios.bench.ts`, sonuçlar `bench/f41-scenarios-M1..M5.json`. Bütün koşularda kıtlık 0, kriz 0, en düşük nüfus değişimi %0.
  - M1: 4 biyokimya × 3k/50k/500k, 30 gün YZ: +%4,9 … +%10,4. 50k ilk ürün 92–108 sa. 500k'da 30 günde ürün yok (KI-0039).
  - M2: 500k bor-amonyak etçil 120 gün, 3 tohum: yönetimsiz 558.000; YZ 596.700–612.900. f41-b YZ sıvı neti −50.
  - M3: 3k kara hepçil ve amfibik etçil, 2 tohum, 120 gün: yönetimsiz +%27,5 … +%41,9; YZ +%27,0 … +%36,5.
  - M4: oynanış akışı (gerçek komutlar): çiftlik → maden → rafineri → tank → depo 6 günde; çelik 98, tel 49; bölge otomasyonu 12 emir; kesinti uyarısı açılıp kapandı; kayıt/yükleme ve devam eşit.
  - M5: 14.400 tick replay hash'i eşit.
- **Bulgu ve düzeltmeler:**
  - Gece güneş üretimi negatifti (KI-0037).
  - Enerji uyarısı her gece tekrar ediyordu (17 günde 31 olay). Sessiz dönemle 1 açılış olayına indi.

### TR-032 · 2026-12-21 · HUD.1-01..04, F4.1-05 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- **`npm run verify`:** EXIT 0. eslint ve tsc temiz; Vitest 26 dosya / **296 test**; vite build 361,7 kB JS (gzip 126,2 kB).
- **`node e2e/run.mjs ui`:** **168/168 PASS**, 0 FAIL. Yeni `e2e/hudui.e2e.mjs` 640×360 (DPR 2, dokunma), 863×360 (DPR 2, dokunma) ve PC'de:
  - tek satır üst çubuk ve dört açılır menü (canlı değer, üç kapatma yolu, girdi yalıtımı);
  - kapsam, hız, menü ve geliştirici katmanı;
  - tek etkin modül, inşa durumu, iç kaydırma, kilitli araştırma;
  - katmanlar, hızlı seçim (sabitle/temizle/odak);
  - kart ve yakın odak (kayma 0); ölçek; sayfa hatası yok.
- **Ekran görüntüleri:** `docs/screenshots/F4.1-HUD.1/` (5 adet).
- **Son koşuda bulunan ve düzeltilen:**
  - Tür paneli 640×360'ta taşıyordu.
  - Seçim kartı Ekonomi kuyruğu düğmesini örtüyordu.
  - Uzak bölge sürükleme testi yeni üst çubuğun üstünden başlıyordu (test noktası taşındı).
- **Koşulmayanlar:** gerçek Android cihaz, gerçek ağ, Safari/Firefox, `npm run bench`, `e2e/perf.e2e.mjs` tam matrisi.

### TR-033 · 2026-12-21 · F4.1-05 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
- **Yöntem:** `e2e/ab.mjs`, Pixel 7 yatay emülasyonu, CPU 4×, kalite yüksek, aynı tohum/tick penceresi.
- **Karşılaştırma:** F4.0 (`97d3624`) ve F4.1 sırayla, 3 tekrar.
- **Dosyalar:** `ab-f41-final-*` (kod `0495442`), `ab-f41b-*` (HUD DOM düzeltmesi `460b5a2`).

| Senaryo | FPS medyan F4.0 / F4.1 | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal (ilk) | 19,6 / 18,3 | 66,7 / 66,7 | 3,20 / 3,35 | 0,082 / 0,060 |
| 10× meteor (ilk) | 17,4 / 16,4 | 83,3 / 83,4 | 5,53 / 5,80 | 0,341 / 0,331 |
| 500k yakın | 6,2 / 6,3 | 200 / 216,7 | 12,39 / 11,91 | 0,163 / 0,156 |
| 500k + 10.000 bina | 6,7 / 6,8 | 200 / 199,9 | 14,09 / 13,50 | 0,143 / 0,155 |
| 1× normal (son) | 19,4 / 21,0 | 66,7 / 66,7 | 3,17 / 3,18 | 0,080 / 0,068 |
| 10× meteor (son) | 20,4 / 20,0 | 66,7 / 66,7 | 4,35 / 4,63 | 0,301 / 0,292 |

- Düşen tick hiçbir koşuda yok.
- **İlk ölçümdeki düşüş:** 1×/10× meteorda %5–7. Neden: HUD zamanlayıcısının değişmeyen DOM yazıları. `460b5a2` ile giderildi.
- **Çizim süresi:** 10× meteorda +0,28 ms kaldı (etiket çakışma denetimi olası neden, doğrulanmadı).
- Emülatör sonuçları gerçek telefon FPS'i değildir. KI-0020 açık.

### TR-034 · 2026-12-21 · F5.0-01..09 · GEÇTİ (Node)
- `npm run verify`: Vitest 27 dosya, 313/313; lint, typecheck, build temiz.
- `tests/f50sim.test.ts` 17 test: P0 ekonomi (3), araştırma (6), otomatik keşif, göksel keşif (3), depo, v8 → v9 geçişi (914a3a6'da üretilen gerçek v8 fikstürü), harita profilleri, bina seçimi (0/360, ters dönüş).
- Gereksinimi değişen testler: `f40sim`, `hud1data` (analizsiz yatak bilinmiyor), `species.test.ts` (bilinmeyen gövdenin iklimi yok), şema 8 → 9 beklentileri.
- Senaryo M1 (`bench/f50-scenarios-M1.json`): 4 biyokimya × 3k/50k/500k, 30 gün, YZ; kıtlık 0, kriz 0; nüfus büyümesi F4.1 ile aynı; 500k ilk rafine 1. saatte.

### TR-035 · 2026-12-21 · F5.0-05/10 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- `node e2e/run.mjs ui` 168 PASS; `hud` 42 PASS (640×360, 863×360, PC; araştırma paneli dahil); `pregame` 52 PASS; FAIL yok.
- Görüntüler: `docs/screenshots/F5.0/` (HUD, araştırma paneli 3 boyut, gökyüzü başlangıç/tespit).

### TR-036 · 2026-12-21 · F5.0-10 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
`node e2e/ab.mjs f41=<914a3a6> f50=<F5.0> -- <senaryo> 3`, Pixel 7 yatay emülasyonu, CPU 4×, 3 tekrar medyan. Ham: `e2e/results/ab-f50-final-*.json`.

| Senaryo | FPS F4.1 / F5.0 | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal | 22,1 / 21,9 | 66,7 / 66,7 | 2,92 / 2,85 | 0,092 / 0,085 |
| 500k yakın | 8,8 / 8,8 | 150 / 149,9 | 7,43 / 6,84 | 0,124 / 0,159 |
| 500k + 10.000 bina | 8,1 / 8,1 | 150,1 / 166,7 | 11,23 / 10,06 | 0,140 / 0,196 |

- Düşen tick yok; pencere içi çarpmalar eşit.
- Tick maliyeti 500k'da +%28/+%40 (araştırma, gözlem, depo; mutlak < 0,06 ms). Çizim değişmedi veya hızlandı.
- Emülatör sonuçları gerçek telefon FPS'i değildir. KI-0020 açık.

### TR-037 · 2026-12-21 · F5.1-01..05, F6.0-01..06 · GEÇTİ (Node)
- `tests/f51sim.test.ts` 21 test:
  - bilgi sınırı (7), site/kompleks (4), depo/ekip (4; KI-0040 deniz tabanı portu), damar (3; gerçek v9 fikstürü), araştırma hızı (3).
- `tests/f60vehicles.test.ts` 15 test:
  - katalog/şablon, kilit/uyum, revizyon/tohum;
  - üretim/iptal/doğum yeri, engel nedenleri, biyo-organik üretim;
  - park halinde yakıt sabit ve ikmal, stoksuz uyarı, 0/360;
  - grup/ince atmosfer, YZ;
  - kayıt, yabancı görünüm, oynatma, retrofit.
- Gereksinimi değişen testler:
  - şema 9 → 10 (`f21sim`, `f30sim`, `f41sim`, `spin`, `underground`);
  - `species.test.ts` (keşfedilmemiş gövde `bodies` içinde yok);
  - `f50sim` (gelecek düğümler C_LAUNCH, C_ORBIT).

### TR-038 · 2026-12-21 · F5.1-05, F6.0-06 · ÖLÇÜLDÜ (Node, senaryo)
- M1 (`bench/f60-scenarios-M1.json`): 4 biyokimya × 3k/50k/500k, 30 gün, YZ.
  - Nüfus F5.0 ile aynı; kıtlık 0, kriz 0.
  - Rafine üretim hibrit 3k dışında aynı ya da yüksek. Hibrit 3k: 830 → 55 t (KI-0046).
  - C_VEHICLES 166–708. sa. Sucul YZ deniz araçları 4.320–32.400 km yol aldı; kara YZ araçları keşfedilecek alan bulamadı.
- M6 (`-M6.json`): laboratuvarsız oyuncu 30 günde 7–9 araştırılan (bağışlar hariç); laboratuvarlı YZ 50k/500k 25–28.
- M7 (`-M7.json`): biyo-organik YZ silisyum 50k'da 2 sualtı aracı ve 5.280 km. 3k'larda ve bor 50k'da 30 günde araç yok.

### TR-039 · 2026-12-21 · F5.1/F6.0 UI · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- `node e2e/run.mjs ui`: ilk tam koşu 183 PASS / 4 FAIL. Hepsi aynı HUD yerleşim denetimi: 640×360 ve 863×360'ta "Diğer modüller" görünüm dışındaydı. Neden yeni Araçlar düğmesi.
- Düzeltmeden sonra tam koşu: **187 PASS / 0 FAIL** (HUD, pregame ve araç turları dahil; ada göre önek sayımı: `hud` 42, `pregame` 32, `vehicles` 19).
- Görüntüler: `docs/screenshots/F5.1-F6.0/` (8 dosya).

### TR-040 · 2026-12-21 · F6.0-07 (KI-0020) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
`node e2e/ab.mjs f50=<58f1b86> f60=<aday> -- <senaryo> 3`, Pixel 7 yatay emülasyonu, CPU 4×, 3 tekrar medyan. Ham sonuçlar: `e2e/results/ab-f60-final-*.json`.

| Senaryo | FPS F5.0 / aday | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal | 18,1 / 19,3 | 83,4 / 66,7 | 3,72 / 3,41 | 0,124 / 0,057 |
| 10× meteor | 21,0 / 20,4 | 66,7 / 66,7 | 3,96 / 4,42 | 0,266 / 0,303 |
| 500k yakın | 7,9 / 7,7 | 150 / 166,7 | 7,57 / 8,47 | 0,177 / 0,241 |
| 500k + 10.000 bina | 7,5 / 7,1 | 166,7 / 183,2 | 10,78 / 14,11 | 0,203 / 0,280 |
| 500k + 200 araç (yalnız aday) | — / 7,7 | — / 166,6 | — / 10,10 | — / 0,290 |

- Düşen tick yok; pencere içi çarpmalar eşit.
- İlk adayda 10k bina çizimi 20,8 ms'ydi. İki çizim hatası giderildi (O(n²) grup kopyası, dönen açıya bağlı sprite tohumu); kalan +3,3 ms tek tek site çiziminden geliyor (KI-0054).
- 200 araç 20 saatte 554.075 km yol aldı, tekrarlar arasında aynı.
- Emülatör sonuçları gerçek telefon FPS'i değildir.

### TR-041 · 2026-12-22 · F6.1 sim/kayıt · GEÇTİ (Node; gerçek ağ YOK)
- `npm run verify`: lint, typecheck, build geçti; Vitest **33 dosya / 371 test / 0 hata**.
- Yeni: f61android (3), f61labor (8: 6 kategori, 3k/50k/500k/1,25M defter değişmezleri, O(bina) süresi, düzey/boost, `laborLevel` yetkisi + kayıt, kapanan çiftlikte anında üst sınır, v10 → v11 fikstür göçü, determinizm + round trip + nüfus korunumu), f61industry (5), f61vehicles (5: park yakıtı, denizde acil iniş, sınıf geçişi, şablonlar, sınır salınımı regresyonu).
- 50k/500k slot tabloları ve bench M1/M6/M7: [reports/F6.1](reports/F6.1.md) §2.2 ve §4 (`bench/f61-scenarios-*.json`). M1'de 12/12 koloni rafine ürün yapıyor; kıtlık/kriz 0.

### TR-042 · 2026-12-22 · F6.1-07 (KI-0054) · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
`node e2e/ab.mjs f60=<b1b2ba2> f61=<fa4b9b5> -- <senaryo> 3`, Pixel 7 yatay, CPU 4×, 3 tekrar medyan. Ham: `e2e/results/ab-f61-final-*.json`.

| Senaryo | FPS F6.0 / F6.1 | Kare p95 ms | Çizim ort. ms | Tick ort. ms |
|---|---|---|---|---|
| 1× normal | 21,9 / 23,3 | 66,7 / 50,1 | 2,93 / 2,82 | 0,099 / 0,084 |
| 10× meteor | 22,2 / 22,1 | 50,1 / 66,6 | 4,24 / 4,05 | 0,291 / 0,282 |
| 500k yakın | 8,5 / 8,5 | 150 / 150,1 | 7,86 / 8,12 | 0,219 / 0,233 |
| 500k + 10.000 bina | 7,2 / 8,0 | 183,4 / 166,7 | 13,21 / 11,85 | 0,289 / 0,273 |
| 500k + 200 araç | 8,1 / 9,0 | 166,6 / 150 | 10,05 / 8,79 | 0,308 / 0,313 |

- Düşen tick yok. İlk species500k koşusu pregame zaman aşımıyla düştü (altyapı); yeniden koşuldu, 3/3 tekrar.
- 10k bina çizimi 14,11 ms hedefinin altında; ideal 10,78 ms'ye ulaşılmadı. Ayrı çizim optimizasyonu yapılmadı.
- 200 araç: 20 saatte 554.075 → 416.420 km (sınır salınımı düzeltmesi), tekrarlar arasında aynı.

### TR-043 · 2026-12-22 · F6.1 UI · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- `node e2e/run.mjs ui`: **236 PASS / 0 FAIL** (`hud` 42, `pregame` 32, `vehicles` 19, `air/sub` 5, `android` 42, `life` 10).
- Ara koşularda düzeltilen başarısızlıklar: araç tasarım adı kayboluyordu (`morph` form işleyicisi); uçak yakıt bitiriyordu (sektör sınırı denetimi); hedef sektör sınırında salınım; biyolab büyütmesi bilim işçisi bekliyordu; airsub kurulumunda kıyı/üretici/depo ve rastgele tohum.
- Görüntüler: `docs/screenshots/F6.1/` (6 dosya).

### TR-044 · 2026-12-22 · F6.2 sim/kayıt · GEÇTİ (Node; gerçek ağ YOK)
- `npm run verify` (`dfbd5e7` + rapor belgeleri): lint, typecheck, build geçti; Vitest **35 dosya / 388 test / 0 hata** (F6.2 durum eşleşme testi dahil; `627248b` üzerinde 387/387).
- Yeni: f62energy (10: 0/yarım/tam santral kadrosu, hizmet bölüşümü, otomatik/elle, `laborOrder` ve %5 adım, madencilik önceliği → üretim + çekirdek besin, iki araçlı enerji defteri, şebekesiz liman, sıfır kadro/dolu batarya, kayıt/yükleme hash, `laborLevel` doğrulaması), f62complex (5: ayak izi + tek kompleks, sınır/çakışma/bilinmeyen şablon/host reddi, grup iptali + iade, inşa ortasında kayıt, depo sıralaması), f61vehicles +1 (limanda mahsur kurtarma).
- Bench M1/M6/M7 (`bench/f62-scenarios-*.json`): F6.1 ile aynı (karbon 50k ürün 1210 → 1200 t); 12/12 M1 rafine; kıtlık/kriz 0. Yeni keşif ölçümleri: KI-0060.

### TR-045 · 2026-12-22 · F6.2-08 performans · ÖLÇÜLDÜ (emülasyon; gerçek cihaz yok)
- `node e2e/ab.mjs` `ecdf641` ↔ `627248b`, 3 tekrar medyan (ham `e2e/results/ab-f62-final-*.json`): FPS high1x 24.5→24.7, meteors10x 23.7→23.7, species500k 9.6→9.5, stress10k 8.6→8.9 (çizim 10.96→10.98 ms), vehicles200 9.7→9.4; düşen kare 0; hepsi F6.1 tabanlarının üstünde. stress10k p95 150→167 ms (izleniyor). 200 araç yol 416 420→411 420 km.
- SwiftShader yazılımsal render; gerçek cihaz değil.

### TR-046 · 2026-12-22 · F6.2 UI · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- `node e2e/run.mjs ui`: `627248b` üzerinde **245 PASS / 0 FAIL**; `dfbd5e7` üzerinde de **245 PASS / 0 FAIL** (`hud` 45, `pregame` 32, `vehicles` 19, `air/sub` 9, `android` 42, `life` 12, diğer 86). Ham: `e2e/results/ui-results.json`.
- Ara koşular: 240/5 ve 243/2 (grafik düğümü ayrıntı açmıyordu: morph dinleyicileri taşımıyor; iş gücü sekmesi telefon ilk görünümüne sığmıyordu). Araç e2e ara koşularında bulunan: limanda mahsur kalan araç (düzeltildi), rastgele dünyada laboratuvar enerjisi 0 (KI-0059, kurulum beyanlı), uçağın tek depo menzili dışındaki hedefe çıkmaması (KI-0055).
- Görüntüler: `docs/screenshots/F6.2/`.


### TR-047 · 2026-12-22 · F6.3-ART · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz YOK)
- Kod `75a0501`. `npm run verify`: **36 dosya, 394/394 PASS** (F6.2 388 + f63art 5 + docs F6.3 eşleşmesi 1). tsc ve eslint temiz.
- `node e2e/run.mjs ui`: **245 PASS / 0 FAIL** (`hud` 45, `android` 42, `pregame` 32, `vehicles` 19, `air/sub` 9, `life` 12, `art` 12, diğer 74). Ham: `e2e/results/ui-results.json`. Kamera üst sınırı ve site çizim sınırı değişikliği hiçbir mevcut testi bozmadı.
- `tests/f63art.test.ts` (5): kayıtlı profil + doğrulama + kayıt/yükleme hash'i; sahip değişiminde korunma; sunum-yalnız (1440 tick, profilsiz koşu aynı); 4 baz farklı yapı yolu + deterministik; salon dışı tipler ve uzak LOD.
- Oyun içi görüntüler (Vite dev, Chromium; 1280×720 DSF 4, 640×360 ve 863×360 DSF 3): `docs/screenshots/F6.3-ART/`. Kurulum: araştırma önkoşulu ve stok script ile; kompleks siparişi gerçek UI düğmesiyle.
- Performans: `node e2e/ab.mjs f62=<dist 627248b> f63=<dist 75a0501> -- <sc> 3`, aynı makine, SwiftShader emülasyonu, 3 tekrar medyanı (uzak kamera; yakın görünüm ölçülmedi): **high1x** FPS 24.1 → 24.6, p95 50.1 → 50.1 ms, render 2.76 → 2.66 ms; **stress10k** FPS 8.8 → 8.9, p95 133.4 → 133.4 ms, render 10.76 → 11.54 ms (+%7), düşen kare 0. Ham satırlar: reports/F6.3-ART Ek A. meteors10x, species500k, vehicles200 ve gerçek cihaz **KOŞULMADI**.

### TR-048 · 2026-12-22 · F6.3 (CONTINUE) · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- Kod `3cd959d` (src = `a58195f`). `npm run verify` (`3cd959d`): **44 dosya, 430/430** (`a58195f`: 428/428) (ART 394 → 430; silinen test yok). tsc ve eslint temiz.
- Yeni: f63grid 10, f63explore 5, f63teams 7, f63complex 4, f63tech 3, f63assign 2, f63visual 4, f63save 2 (gerçek v11 kaydı, F6.2 `627248b` ile üretilmiş fikstür).
- `node e2e/run.mjs ui`: **295 PASS / 0 FAIL** (ART 245 + `f63` 50). Ham: `e2e/results/ui-results.json`. Ara koşular: 142 PASS + çökme (karo kartı üst HUD altına taşıyordu; izolasyon dokunuşu Üniteler sekmesine denk geliyordu) ve 291/1 (air görev ortası kayıtta araç doğal olarak park etmişti; test kayıttan önce gerçek hareket emri veriyor — beyan edilen kurulum).
- Bench (30 gün, aynı tohumlar, F6.2 tabanı `bench/f62-*`): M1 araçlı 0 km 7/12 → 0/12, km 16.323 → 203.219, ölçülen sektör 16 → 67, mahsur araç-saati 839 → 2, ikmal 22 → 65; 12/12 rafine, kriz 0, enerji açığı 0. M6 birebir aynı. M7 aynı km; bor biyo 50k deniz aracı 0 km (KI-0055). Ham: `bench/f63-scenarios-M1/M6/M7.json`.
- A/B (`627248b` ↔ `a58195f`, SwiftShader, 6 senaryo × 3 tekrar medyanı): uzak/orta görünümde FPS/p95 aynı bantta (high1x 27,4 → 26,8; stress10k 9,1 → 9,1, p95 133,4 → 133,4; vehicles200 9,6 → 9,2); çizim süresi +%12–21. **near2400** (yeni yakın senaryo) gerileme: FPS 8,2 → 7,4, p95 150 → 166,7 ms, çizim 9,63 → 13,49 ms (KI-0054). Düşen kare 0. Ham satırlar reports/F6.3 Ek A. Gerçek cihaz KOŞULMADI.

### TR-049 · 2026-12-22 · F6.3-CLOSE · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- Kod `69c45ae`. `npm run verify`: **50 dosya, 491/491**, EXIT 0 (F6.3 430 → 491: close01 7, close02 9, close03 15, close04 11, close05 12, close06 7; silinen/atlanan test yok). tsc ve eslint temiz.
- `node e2e/run.mjs ui`: **344 PASS / 0 FAIL** (F6.3 295 + close 49). Ham: `e2e/results/ui-results.json`. Geliştirme sırasında: `node e2e/run.mjs close` 29/29 (CLOSE-04), 43/43 (CLOSE-05); close-06 bloğu tek başına önce 4/6 (menzil dışı hareket gidip-gelmesi; dizi karşılaştırması test hatası), düzeltme sonrası 6/6.
- Bench (30 gün, aynı tohumlar, doğal; ham `bench/close-scenarios-M1.json`, `bench/close-scenarios-M7.json`; taban `bench/f63-scenarios-*`): M1 12/12 rafine, kriz/kıtlık 0, 19/19 araç hareket (önce 2 araç 0 km), km 203.219 → 219.187, araç analizi 55 → 55, mahsur 2 → 10 sa, rafine 11.536 → 11.356 (otomasyon sınırları). M7 bor 50k: 0+0 → 7.504+6.254 km, 3 ikmal; Si 50k ikinci araç 0 km (nedeni kayıtlı). `69c45ae` menzil düzeltmesi M1/M7 sonuçlarını değiştirmedi (yalnız süre alanları farklı).
- A/B (`3cd959d` ↔ `9bac353`, SwiftShader, 3 tekrar medyanı; ham `bench/close-ab/`): near2400 çizim 13,02 → 9,66 ms (−%26), p95 27 → 19,8; stress10k 14,10 → 11,19 (−%21); vehicles200 iki koşu 6 tekrar 9,96 → 10,02 (değişim yok, KI-0064); high1x 3,02 → 3,30. Düşen kare 0. Gerçek cihaz KOŞULMADI.

### TR-050 · 2026-12-22 · KOMPLEKS-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- Kod `41b494e`. `npm run verify`: **55 dosya, 547/547**. Yeni: k1core, k1save, k1start, k1vein, k1art (58 test). `f51sim`'den eski yerleşim modeline ait 2 test kaldırıldı; F6.2/F6.3 kompleks ve kayıt testleri v12 modeline uyarlandı.
- UI e2e, sekiz bağımsız grup: **400 PASS / 0 FAIL**. Ham `e2e/results/ui-results.json`. F6.3-CLOSE'un kayıp 344'lük ham çıktısı `e2e/results/raw/F6.3-CLOSE-69c45ae-ui-stdout.txt`.
- Bench: `bench/k1-scenarios-M1/M7.json` (M1 12/12 rafine, kriz/kıtlık 0, 19/20 araç hareket, mahsur 10 → 25 sa), `bench/k1-flow-*.json` (40 gün doğal; sınır aşımı ve geçersiz durum 0).
- A/B (`267b85e` ↔ `a24fb1a`, SwiftShader, 3 tekrar medyanı, `bench/k1-ab/`): çizim high1x 4,12 → 3,83, near2400 13,35 → 9,74, vehicles200 10,55 → 9,45, stress10k 14,70 → 10,44 ms. Oynama büyük; sonuç "gerileme yok". Ara aday `c51440f` stress10k 85 ms (önbellek hatası, düzeltildi).
- Düzeltme (TR-049): M1 ikmal toplamı 63'tür; rapordaki 64 yanlıştı.

### TR-051 · 2026-12-22 · KOMPLEKS-1.1 / TERRAIN-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- Kod `8cb8073`. `npm run verify`: **56 dosya, 566/566**. Yeni: `terrain11` (19 test) ve gerçek K1 v12 kayıt fikstürü.
- UI e2e, dokuz bağımsız grup: **432 PASS / 0 FAIL**; ham `e2e/results/ui-results.json`. Ara koşularda `core` sağ tık kontrolü iki kez kaldı: gerçek gerilemeydi (`8cb8073` ile düzeltildi).
- Bench (`72a6ce0`): `bench/t1-scenarios-M1/M7.json` (M1 12/12 rafine, kriz/kıtlık 0, 19/20 araç hareket, mahsur 25 sa), `bench/t1-flow-*.json` (6 doğal akış, sınır aşımı ve geçersiz durum 0), `bench/t1-start.json` (60 oyuncu + 60 YZ başlangıcı).
- A/B (`1c391c3` ↔ `8cb8073`, `bench/t1-ab/`), çizim ms: high1x (uzak) 4,40 → 4,34; near2400 (yakın) 10,41 → 10,90; vehicles200 9,16 → 10,07; stress10k 8,78 → 9,15. vehicles200 artışı KI-0064'te.

### TR-052 · 2026-12-23 · KOMPLEKS-2 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- Kod `3de3410`. `npm run verify`: **62 dosya, 600/600**. Yeni: k2tempo, k2know, k2ui, k2claim, k2mine, k2panel (34 test) ve gerçek v13 kayıt fikstürü.
- UI e2e, on bağımsız grup: **500 PASS / 0 FAIL**; ham `e2e/results/ui-results.json`. Yeni `k2` grubu 68 kontrol: keşif → analiz → karakol → maden → rafineri, gerçek dokunuşla, stok veya teknoloji verilmeden.
- Bench (`61980e4`; sonrasında simülasyon değişmedi): `bench/k2-scenarios-M1/M7.json` (M1 12/12 rafine, kriz/kıtlık 0, nüfus TERRAIN-1 ile aynı, bekleyen araç-saati 25 → 108, yolda mahsur 0), `bench/k2-flow-*.json` (6 doğal akış, zincir 6/6), `bench/k2-start.json` (120 başlangıç, TERRAIN-1 ile birebir aynı).
- A/B (`8cb8073` ↔ `3de3410`, `bench/k2-ab/`), çizim ms: high1x 5,97 → 5,93; near2400 11,07 → 12,93; vehicles200 15,80 → 12,97; stress10k 10,83 → 11,60. Gürültü büyük; ilk koşu `first-ab-*.json` (`61980e4`) high1x gerilemesini gösterdi, düzeltildi.

### TR-053 · 2026-12-23 · KOMPLEKS-2.1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz KOŞULMADI)
- `npm run verify` (`0aeb9a1`): **64 dosya, 627/627**. Yeni: k21geo, k21view ve gerçek v14 kayıt fikstürü. Test süresi sınırı 5 → 20 sn: ay koşan iki test önceki koşularda yalnız süreye takılmıştı; beklentiler aynı.
- UI e2e (`d5c7959`), 11 bağımsız grup: **556 PASS / 0 FAIL**; ham `e2e/results/ui-results.json`. Yeni `k21` grubu 52 kontrol; v1, v8, v11 ve v14 kayıtları "Devam Et" ile açılıyor.
- Önceki tam koşular temiz değildi: `f842b74` 2 FAIL (boş zemine maden), `081cae8` 2 FAIL (dokunuşun açılan karta da basması). İkisi de oyun hatasıydı, düzeltildi.
- Bench: `bench/k21/flow-*.json` (24 doğal akış × 40 gün), `bench/k21-scenarios-M1/M7.json`, `ai-*.json` (30 gün), `ai120-*.json` (120 gün), `bench/k21-geology.json`.
- A/B (`bench/k21-ab/`, taban `3de3410`), çizim ms: high1x 4,41 → 3,68; near2400 14,11 → 11,94; stress10k 13,06 → 10,21; vehicles200 iki koşuda ters yönde (10,43 → 11,99; 14,81 → 12,64). Aday high1x'te `f842b74`, diğerlerinde `263a468`; son commit'te yinelenmedi. Gürültü büyük.

### TR-054 · 2026-12-23 · KOMPLEKS-3 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npm run verify`: **72 dosya, 668/668**, çıkış 0 (`dbb81c4`; KOMPLEKS-2.1: 627). Yeni: k3arch, k3auto, k3deep, k3explore, k3face, k3flora, k3mark, k3signal.
- UI e2e, 12 bağımsız grup: **593 PASS / 0 FAIL** (`dbb81c4`; KOMPLEKS-2.1: 556). Ham: `e2e/results/ui-results.json`. Yeni `k3` grubu 4 durum × 9 kontrol ve gerçek v15 kaydı.
- Önceki tam koşular temiz değildi: `216740d` 6 FAIL ve `0672d7d` 1 FAIL (test sorunları: `k2` dokunuş yeri, `f63` otomatik kalite, `k21` çizilmeyen kare); `ac533f7` 1 FAIL (`android`: inşa listesi sıçraması, gerçek hata, düzeltildi).
- 120 günlük koşu, YZ araştırma sırasında bir gerileme buldu; `0672d7d` ile düzeltildi ve teste eklendi.
- Bench: `bench/k3/` (24 doğal akış, 120 gün YZ, 120 gün otomasyon, 12 tohum keşif), `bench/k3-scenarios-M1/M7.json`, `bench/k3tick.bench.ts`.
- A/B `bench/k3-ab/`, taban `2ff1549`: iki tur ve yoğun şehir için dengeli 8 tekrar (11,79 → 11,02 ms). Gürültü büyük, kesin kazanç veya kayıp yok.

### TR-055 · 2026-12-23 · KOMPLEKS-3.1 + ENDÜSTRİ-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **77 dosya, 699/699** (oyun kodu `eedd20d`). Yeni: k31dock, k31seabed, k31advice, k31perf, e1ore ve gerçek v16 kayıt fikstürü.
- UI e2e, 13 bağımsız bölüm: **631 PASS / 0 FAIL** (`bfd7026`). A checkpoint'i: 593/0 (`b298534`). Önceki koşu `688e949` 12 FAIL: 5 şema sayısı, 7 rastgele dünyada birime denk gelen dokunuş; ikisi de test sorunu.
- Bench: `bench/k31/`, `bench/e1/` (24 doğal akış, 120 gün YZ, 365 gün doğal, 365 gün kontrollü kıtlık, 150 tohum jeoloji, M1/M7, tick).
- Kontrollü kıtlık testi bir kilitlenme buldu (DEC-0084, `eedd20d`).
- Çizim A/B `bench/k31-ab/`, taban `e1b147a`: 7 sahne × 5 tekrar, gerileme yok.

### TR-056 · 2026-12-23 · ENDÜSTRİ-2 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **79 dosya, 742/742** (oyun kodu `c2571c2`; ENDÜSTRİ-1: 699). Yeni: e2env (29), e2heap (14) ve gerçek v17 kayıt fikstürü.
- UI e2e, 14 bağımsız bölüm: **693 PASS / 0 FAIL** (`c2571c2`; `0c6e01d` ile de 693/0). 2A checkpoint'i: 673/0 (`d95534d`).
- Bench: `bench/e2/` (24 doğal akış, 120 gün YZ, 365 gün doğal, 365 gün kontrollü kıtlık, M1/M7, tick, çizim).
- 120 günlük YZ koşusu bir gerileme buldu: güneş şebekesi gece açığında sürekli panel kuruyordu. Düzeltme `0c6e01d` (DEC-0092); bütün uzun koşular düzeltmeden sonra yeniden alındı.
- Tick A/B taban `eedd20d`, 10 çift (`c2571c2`): 200 araç ortalama −%19, p95 −%14; diğer beş dünya ortalama +%5 – +%11. Çizim A/B: güvenilir fark yok.
- `c2571c2` yalnız hızlandırma: on dünyada durum özeti `0c6e01d` ile aynı.

### TR-057 · 2026-12-23 · ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **81 dosya, 792/792** (oyun kodu `8e238fb`; ENDÜSTRİ-2: 742). Yeni: e21finals, v1design (19) ve gerçek v18, v19 kayıt fikstürleri.
- UI e2e, 15 bağımsız bölüm: **760 geçti, 0 hata** (`8e238fb`). A checkpoint'i: 734/0. İlk B koşusu (`4bb1f1a`) 5 hata verdi: dördü `k21` testinin eski kayıt sürümü beklentisi, biri yoğun anda açılmayan "Ayrıntı" bölümü; ikisi de düzeltildi.
- Bench: `bench/e21/` (24 doğal akış, 120 gün YZ, 365 gün doğal ve kıtlık, M1/M7, yönetim yükü, şablon tablosu, tick, çizim).
- Tick A/B taban `c2571c2`, 9 çift (`a90a583`): ortalama 0 – +%6; 200 araç ortalama +%2, p95 +%4.
- Çizim A/B, 5 tekrar: 200 araç 9,9 → 10,3 ms; şehir ve yakın görünümde güvenilir fark yok.

### TR-063 · 2026-12-25 · BİLİM-2 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI)
- `npx vitest run`: **1179/1179** (oyun kodu `1b86f2c`; önceki paket: 1134). Yeni: bilim2a, bilim2b, bilim2c ve gerçek v25 kayıt fikstürü; v1 – v25 kayıtlar açılıyor.
- UI e2e, 21 bağımsız bölüm: **1025 geçti, 0 hata**. Yeni bölüm: b2.
- Bench: `bench/bilim2/` (48 YZ kolonisi 120 gün eski/yeni, 35 strateji koşusu 60 – 365 gün, 40 gün akış, 120 gün muhasebe, M1/M7, adım, birebir aynı karelerle çizim, FPS iki sırayla).
- Kabulde bulunan ve düzeltilen: soğuk dünyaların gezegen bulamaması, uçuşun gecikmesi, ağ paketinde cisim kimliği. Rapor §9.
- Bir eski beklenti gevşetildi (YZ araç tasarımı sürümü 4 → 5); gerekçe raporun §10'unda.

### TR-062 · 2026-12-24 · BİLİM-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI)
- `npx vitest run`: **1134/1134** (oyun kodu `a71ea68`; önceki paket: 1008). Yeni: bilim1, bilim1b, bilim1c ve gerçek v24 kayıt fikstürü; v1 – v24 kayıtlar açılıyor.
- UI e2e, 20 bağımsız bölüm: **972 geçti, 0 hata**. Yeni bölüm: b1.
- Bench: `bench/bilim1/` (üç strateji 365 gün, hafif alaşım eski/yeni, YZ dağılımı, 24 doğal akış, 120 gün muhasebe, 365 gün doğal ve kıtlık, M1/M7, biyoorganik, adım ve çizim).
- Kabulde bulunan: enerjisiz laboratuvar, küçük kolonide laboratuvar önerisinin ilk alaşımı geciktirmesi, donanım hesabının pahalı adımı, strateji ve YZ ölçümündeki kriz sayacının yanlış olay adına bakması (düzeltildi, koşular yinelendi). Rapor §10.
- İki eski beklenti gevşetildi (`f63explore`, `k3auto`); gerekçe raporun §11'inde.

### TR-061 · 2026-12-24 · LOJİSTİK-1.1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI)
- `npx vitest run`: **1008/1008** (oyun kodu `8eaf7ff`; önceki paket: 972). Yeni: l11make, l11rest, l11legs ve gerçek v23 kayıt fikstürü.
- UI e2e, 19 bağımsız bölüm: **932/0**. Yeni bölüm: l11 (doğal başlangıçta yalnız arayüzle üretim dahil).
- Bench: `bench/loj11/` (doğal üretim, muhasebe, 24 doğal akış, 120 gün YZ, 365 gün doğal ve kıtlık, M1/M7, taşıyıcı geri ödemesi, biyoorganik mimari, tick, çizim).
- Kabulde bulunan: "Bor (biyoorganik)" etiketi yanlıştı, o koloniler mekanikti; biyoorganik koşular ilk kez yapıldı. Taşıyıcı yatırımı doldurma trafiğini kalıcı sayıyordu (rapor §8).
- Değişen eski beklentiler ve nedenleri raporun §9'unda.

### TR-060 · 2026-12-24 · LOJİSTİK-1 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **91 dosya, 972/972** (oyun kodu `07711c9`; önceki paket: 893). Yeni: l1stores, l1haul, l1view ve gerçek v22 kayıt fikstürü; v1 – v22 arası 24 kayıt dosyası açılıyor.
- UI e2e, 18 bağımsız bölüm: **897 geçti, 0 hata** (`07711c9`). Yeni bölüm: l1.
- Bench: `bench/loj1/` (muhasebe, 24 doğal akış, 120 gün YZ, 365 gün doğal ve kıtlık, M1/M7, 8 doğal YZ koşusu, tek karo kontrolü, tick, çizim). 50 uzun koşuda kriz, eksi stok ve geçersiz durum yok; 12 kolonide muhasebe farkı 0 t.
- Değişen eski beklentiler ve nedenleri raporun §9'unda.
- Kabulde bulunan ve düzeltilen hatalar: yüküyle mahsur kalan taşıyıcı, boş bekleyen inşaat ekibi, dolmayan iskele, gizlenen yol süresi, geç başlayan üretim (rapor §8).
- Simülasyon adımı tabana göre ortalama %16 – %36 pahalı (0,002 – 0,009 ms; 5 çift).
- Harita çizimi ortalama en çok %7, p95 en çok %17 pahalı; 200 ayrı tasarımın birlikte çiziminde fark yok.

### TR-059 · 2026-12-24 · ARAÇ-TASARIM-3 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **88 dosya, 893/893** (oyun kodu `a4fa8be`; önceki paket: 820). Yeni: v3balance, v3physics, v3flight, v3suit, v3ai ve gerçek v21 kayıt fikstürü.
- UI e2e, 17 bağımsız bölüm: **856 geçti, 0 hata** (`a4fa8be`).
- Bench: `bench/at3/` (24 doğal akış, 120 gün YZ, 365 gün doğal ve kıtlık, M1/M7, 8 doğal YZ koşusu, dünya ve parça tabloları, tick, çizim). 50 uzun koşunun hepsi bitti; 24 akış tabanla birebir aynı.
- `f63explore` testinin "ileri depo açar" beklentisi değişti: `f40-s` dünyasında aynı alan depo açılmadan bitiyor; depo şartı `t1-a-b` dünyasına taşındı.
- Kabulde bulunan ve düzeltilen hata: keşif aracının aynı karoya gidip gelmesi (KI-0077).
- Tick A/B taban `34e4113`, 9 çift: 200 araçta +%2, 24 parçada +%4; YZ 50k ve 500k'da p95 +%13 ve +%15. Çizim A/B, 5 tekrar: uzak p95 11,6 → 9,8 ms; dağınık yakın p95 38,4 → 42,8 ms (aralıklar örtüşüyor).

### TR-058 · 2026-12-24 · ARAÇ-TASARIM-2 · GEÇTİ (masaüstü Chromium + emülasyon; gerçek cihaz ve gerçek ağ KOŞULMADI)
- `npx vitest run`: **83 dosya, 820/820** (oyun kodu `34e4113`; önceki paket: 792). Yeni: v2design (22), v2art (6) ve gerçek v20 kayıt fikstürü.
- UI e2e, 16 bağımsız bölüm: **822 geçti, 0 hata** (`34e4113`). `cf47e63` ilk koşusu: 4 hata, hepsi `v1` testinin eski tasarım sürümü beklentisi. `3484ee8` koşusu: 1 hata, yenilenen panelde açılmayan "Üretim akışı"; oyunda düzeltildi.
- Bench: `bench/at2/` (24 doğal akış, 120 gün YZ, 365 gün doğal ve kıtlık, M1/M7, şablon ve ek parça tabloları, tick, çizim, parça bütçesi). Doğal koşular tabanla aynı.
- Tick A/B taban `8e238fb`, 9 çift (`7f6ebbf`): ortalama −%2 – +%2; 200 ayrı 24 parçalı tasarımda +%4.
- Çizim A/B, 5 tekrar: 200 araç 9,6 → 8,6 ms. Uzak görünümde p95 gerilemesi 10,7 → 13,2 ms bulundu; düzeltmeden sonra 11,1 → 11,9 ms.
