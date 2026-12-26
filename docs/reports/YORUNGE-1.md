# YÖRÜNGE-1 · Sonuç raporu

- **Dal** `codex/yorunge-1`
- **Geliştirme tabanı** `87c4760a50b7dcbb37e1600faddacd3151ae919a` (BİLİM-2 kapanışı, oyun kodu `1b86f2c`)
- **Test edilen oyun kodu** `d260d1a8ddd03ede11edd79d83cb8b4ff1399843`
- **İstem** `main` üzerindeki [YÖRÜNGE-1 belgesi](https://github.com/sarsiss12-dot/genesis/blob/b3ad67d0a4db168205b98a3253c87d91e24d3c74/docs/prompts/YORUNGE-1.md)

Uygulama dalı Claude’un son geliştirme commit’inden açıldı. AG’nin `design/ag-01` ucu `aa887fbea99bfdee5e7e08f001b9eaf22ac4761f`. AG’nin `baseArt.ts`, `moduleArt.ts`, `complexArt.ts` ve `flora.ts` dosyaları bu paketin dışında kaldı. Harita değişiklikleri, elips ve seçili sondanın yörüngesiyle sınırlı. Yeni halka `orbitRender.ts` dosyasında. Main merge, PR, deploy, Render ayarı ve ücretli işlem yapılmadı.

## Görev durumu

| Görev | Durum | Kanıt | Kalan |
|---|---|---|---|
| YOR1-01 · Efemeris ve uçuş | TAMAMLANDI | `1144687`, `d260d1a` · `orbit.ts`, `spaceflight.ts`, [sayısal sonuçlar](../../bench/yorunge1/physics.json) | Rastgele eksantrik üretim ve iklim kabulü ileride |
| YOR1-02 · İlk sonda | TAMAMLANDI (doğal simülasyon) | `27bd9d0`, `7cfd4c5`, `d260d1a` · [9 doğal başlangıç](../../bench/yorunge1/natural.jsonl) | Ayrı biyoorganik itki, mürettebatlı gövde, kapsamlı uzay YZ’si ve farklı fırlatıcılar ileride |
| YOR1-03 · Manevra | KISMEN | `7cfd4c5`, `d260d1a` · otomatik iki yanma, tek zamanlanmış düğüm, iptal, sektör izdüşümü, Chromium emülasyonu | Çok düğümlü düzenleme, başka gövde hedefleri ve filo |
| YOR1-04 · Kabul ve teslim | KISMEN | `d260d1a`, TR-064 · Vitest, Chromium, doğal senaryolar ve ölçümler | Gerçek Android, ağ ve yeni oyuncu denemesi KOŞULMADI |

F0-05 mevcut koordinat çerçevesini koruyor. GEN-SPACE-01/02/04/05 ve GEN-BLD-02 kapsamındaki ilk yerel sonda çalışıyor. GEN-SPACE-03/06, F5-07 ve VDES-05 yerel sondanın ötesinde açık. GEN-BLD-03 ve GEN-FLEET-01 bekliyor. GEN-EXP-02/03 için BİLİM-2 gözlem ve görünürlük sınırları geçerli. BIL2-03/04/05/06, IND21-09/10, küçük koloninin genel üretim dengesi ve KI-0079/0081 izlenmeye devam ediyor. Tasarım bağlantıları DEC-0007, DEC-0104, DEC-0120–0127 ve [öncelik yol haritasında](../ROADMAP_PRIORITY_V2.md).

## Oyuncu akışı

1. Araştırmada **Basit fırlatma araştırması** için önkoşulları sırala. Yol, yerel araçlar, optik ve sentetik yakıtı kullanır. **Yörünge prensibi**, ilk manevraları açar.
2. Yerel atölyenin bulunduğu kendi karona **Rampa** kur. Kara ve sıvı başlangıçları aynı kütle, maliyet ve itkiyi kullanır. Sıvıda kalkış noktası yüzeydeki yüzer platformdur.
3. Karo kartında **Sondayı hazırla**. Montaj sanayi kadrosu ve şebekeyle ilerler. Atölye ve rampa malzeme beklediğinde yerel depo talebi açılır. Montaj tamamlandığında 5 t çelik, 1 t bileşen ve 67 t yakıt bir kez stoktan düşer.
4. **Park yörüngesine fırlat**. Ön kontrol gövdeyi, karo dönüşünü, hasarı, sürüklemeyi, kütleyi ve güvenlik payını değerlendirir. Uygun şebeke saati aynı zamanda ayrı 8 kWh bataryayı besler. Sonda kalkış konumundan başlayıp irtifa alır ve sonlu itkiyle yörüngeye girer.
5. Sondayı haritadan veya **Üniteler** listesinden seç. İrtifa, apsisler, yakıt ve batarya görünür. **İrtifayı hesapla** iki yanmayı, delta-v’yi, yakıtı, beklemeyi ve atmosfer payını gösterir. **Manevra düğümü** üzerinden yörünge yönünde ve radyal hız değişimi, en çok 120 dakika sonrası için seçilebilir. Önizleme oyun saatini ve RNG’yi korur. İptal, kalan yanmayı kaldırır. Harcanan yakıt ve oluşan hız korunur.

Tek sonda, mürettebatsız mekanik şablondur. Biyoorganik üretim seçmiş koloniler de ortak şablonu kurabilir. Rampa çizgisi, yerel depo, güç ve inşa altyapısı yeniden kullanıldı. Teknoloji fiyatları ve bilim havuzlarının oranları korundu. Atmosferik uçuş, kalkış ağacının önkoşulu olmaktan çıkarıldı ve bağımsız işlevini sürdürüyor.

## Fizik, kayıt ve yetki

- Gövde efemerisi tek zaman tabanında analitik Kepler konumu ve hızı verir. Ebeveynin hızı çocuğa eklenir. Yarı büyük eksen, ortalama anomali, apsis ve yön ayrı. Gövde dönüşü bağımsız. Eksantriklik aralığı 0–0,8. Normal üretim, iklim ve eski gövdeler mevcut dairesel davranışlarını korur.
- Yerel uçuşta konum km, hız km/s, kütle kg, itki N. Gövdenin GM’si, yakın atmosferde rijit dönüş ve yaklaşık sürükleme kullanılır. 60 saniyelik tick içinde RK4 adımı en çok 10 saniye, kalkış kılavuzu 2 saniye. Katı yüzey bir gövde küresiyle ve süpürülen kısa kirişlerle izlenir. Araziye ayrıntılı iniş, N-body, komşu gövde çekimi ve aerodinamik ısınma açık.
- Batarya ve itki yakıtı ayrı. Batarya, boşta 3,6 W ve etkin itki denetiminde 288 W çeker. Yakıtsız süzülme propellant tüketimini durdurur. Batarya bittiğinde itki ve yeni kumanda kesilir, araç son fiziksel durumundan ilerler. Mürettebatsız şablonda yaşam desteği tüketicisi bulunmaz.
- Kayıt/şema 27 ve protokol 24. v1–25 kayıt regresyonları ve v26 uyumluluk testi geçiyor. Mevcut demo uyduları sabit dönemli yörüngelerini sürdürür. Yeni sürüm numarası güvenli reddedilir. Yörünge, montaj, batarya, ara yanma ve bekleme durumları kayda girer.
- Aynı saat ve fizik, tahmin ile yürütmeyi bağlar. Geçersiz, negatif, bayat, yetkisiz ve çift emir reddedilir. Gizli sonda ile olmayan sonda aynı yanıtı alır. Sonda telemetrisi ve planı sahibine gönderilir. Ebeveyni bilinmeyen cisim için kesin yörünge elemanları verilmez. Seri cisim adları BIL2-04’te açık.

### Sayısal kanıt

4 kayalık yarıçapta (2.400–8.500 km), dairesel uçuşun 20 tam tur sonunda konum farkı **0,16–1,07 m**, hız farkı **0,00016–0,00124 m/s**. Eksantrikliği 0,25 olan elipste apoapsis konumu **0,003–0,019 m**, hız **0,0000012–0,0000088 m/s** farkla eşleşti. Sonlu yanmanın referans roket denklemi farkı **1,8 × 10⁻¹¹ m/s**. Aynı dört örnekte 700 km’ye otomatik plan, son tick’teki gerçek konum, hız ve yakıtla birebir eşleşti. Yanmanın tahmini bitişinden sonraki tick sınırı **0,9–58,8 sn** sonra geldi. Ayrıca 1/2/3 yıldızlı test dünyasında eliptik gövde hareketiyle tek tick süpürülen meteor çarpması ve gözlem projeksiyonu doğrulandı. Karşılaştırma [sayısal ham ölçümlerde](../../bench/yorunge1/physics.json).

## Doğal oyun akışı

Dokuz koşu, standart başlangıç kiti ve normal oyuncu emirleriyle 120 güne kadar ilerledi. Nüfuslar **3.000 / 50.000 / 500.000**. Kara `k21` mekanik, sucul `s2` biyoorganik, amfibi `l1-a` mekanik üretim seçimiyle başladı. Her satırdaki sayı oyun saatidir. Saatler bir saatlik örneklemden gelir.

| Başlangıç | Fırlatma araştırması | Rampa | Montaj | Kalkış | Park yörüngesi | İrtifa değişti |
|---|---:|---:|---:|---:|---:|---:|
| Kara 3.000 | 1.267 | 1.447 | 1.519 | 1.520 | 1.521 | 1.597 |
| Kara 50.000 | 331 | 462 | 470 | 471 | 472 | 473 |
| Kara 500.000 | 494 | 643 | 662 | 663 | 664 | 665 |
| Sucul 3.000 | 1.412 | 1.587 | 1.767 | 1.768 | 1.769 | 1.770 |
| Sucul 50.000 | 272 | 435 | 441 | 442 | 443 | 444 |
| Sucul 500.000 | 279 | 450 | 457 | 458 | 459 | 460 |
| Amfibi 3.000 | 754 | 924 | 945 | 946 | 947 | 976 |
| Amfibi 50.000 | 264 | 417 | 423 | 424 | 425 | 426 |
| Amfibi 500.000 | 329 | 499 | 505 | 506 | 507 | 508 |

9/9 sonda yörüngeye ulaştı ve 242–248 km hedefe irtifa değiştirdi. 120. günde 2,08–3,66 t itki yakıtı kalmıştı. Sonda defteri her koşuda **−5 t çelik, −1 t bileşen, −67 t yakıt** yazdı. Eksi stok ve kriz 0. Küçük sucul başlangıçta 81 saat yerel malzeme/itici, 62 saat işçi bekleme kaydedildi. Bazı geniş kolonilerde bölge otomasyonu 32 bölge sınırına erişti. Altı 50.000/500.000 başlangıç ilk 40 günde manevra yaptı. Amfibi 3.000 başlangıcı 40. günden önce park yörüngesine girdi ve 976. saatte manevra yaptı. 40 günlük ayrı kara koşularında doğal komut günlüğünün yeniden oynatımı aynı durum hash’ini verdi. [Doğal koşular](../../bench/yorunge1/natural.jsonl) · [tekrar oynatma](../../bench/yorunge1/replay-40days.jsonl)

### 40 ve 120 günlük M1/M7 ile YZ besin regresyonu

M1 (12 başlangıç) ve M7 (4 biyoorganik sucul/amfibi başlangıç), taban ile son sürümde aynı koşullarda 40 ve 120 gün çalıştı. 64 karşılaştırma koşusunda kriz ve kıtlık 0. M1’de mevcut 16 araç mahsur-saati her iki sürümde aynı. M7’de mahsur kalan araç-saati 0. Aşağıdaki toplamlar BİLİM-2 → YÖRÜNGE-1.

| Senaryo | Son nüfus | Keşfedilen karo | Analiz |
|---|---:|---:|---:|
| M1 · 40 gün | 2.461.871 → 2.461.871 | 410 → 410 | 543 → 543 |
| M1 · 120 gün | 2.912.871 → 2.914.769 | 410 → 410 | 577 → 577 |
| M7 · 40 gün | 116.076 → 116.076 | 177 → 177 | 212 → 212 |
| M7 · 120 gün | 139.385 → 139.385 | 177 → 177 | 212 → 212 |

Özel 120 günlük besin regresyonunda sucul `s2` 50.000 ve `l1-a` 500.000 dünyalarının altı YZ kolonisinde aç gün, geçersiz durum ve eksi stok 0. `s2` sorunlu koloni 56.371, `l1-a` sorunlu koloni 645.300 kişide bitti. BİLİM-2 sonucu korundu. [s2](../../bench/yorunge1/ai-s2.json) · [l1-a](../../bench/yorunge1/ai-l1-a.json) · [120 gün M1](../../bench/yorunge1/yorunge-120-scenarios-M1.json) · [120 gün M7](../../bench/yorunge1/yorunge-120-scenarios-M7.json)

Tekrarlamak için `ONLY=M1 SCENARIO_DAYS=40 OUT=yorunge-40 npm exec -- vitest run --config bench/vitest.config.ts bench/f41scenarios.bench.ts --maxWorkers=1`. `ONLY=M7` ve `SCENARIO_DAYS=120` aynı senaryoları farklı sürelerde çalıştırır.

## Test ve kabul

Ortam Linux bulut, 4 vCPU kotası, Node 24.22.3, npm 11.19.1, Playwright 1.63.0 ve sistem Chromium 156.0.8078.79. Kilitli `npm ci` kuruldu. Playwright’ın varsayılan indirme adresi ağ politikasında HTTP 403 verdi. Sistem tarayıcısı Playwright’ın `executablePath` seçeneğiyle kullanıldı.

| Koşu | Sonuç |
|---|---|
| BİLİM-2, `87c4760` | 1179 Vitest. Chromium 21 bölüm, 1025 geçti, 0 hata |
| A, `1144687` | `npm run verify` geçti · 1191 Vitest |
| D, `d260d1a` | `VITEST_MAX_WORKERS=2 npm run verify` geçti · 103 dosya, 1201 Vitest · lint, typecheck, build ve PWA damgası |
| Playwright UI, `d260d1a` | Sistem Chromium ile `node e2e/run.mjs ui` · 22 bölüm, 1047 geçti, 0 hata |
| Standart performans, `d260d1a` | Sistem Chromium ile `node e2e/run.mjs perf` · 5 masaüstü ve 7 mobil emülasyon senaryosu tamamlandı |
| Yeni fizik, doğal akış ve replay | `bench/yorunge1physics.bench.ts` 4/4 (1/2/3 yıldızda eliptik gövde, görünürlük ve meteor süpürmesi dahil), `bench/yorunge1.bench.ts` 9/9, üzerine 40 gün için 2 seçili replay kontrolü |
| Saha | Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox KOŞULMADI |

Eski eşikler korunuyor. Değişen beklentiler kayıt/şema 26→27, protokol 23→24 ve artık kullanılabilen `C_LAUNCH` ile `C_ORBIT` teknolojilerinin kilit durumları. İki eski kayıt testi, sentetik sürüm başlığının eşleşmesi için güncellendi. Önceki ara koşularda CPU yüküyle bir uzun Vitest zaman aşımı, iki doku kuyruğu kontrolü ve bir HUD tıklama zaman aşımı görüldü. Son seri sürüm, kapsamın tamamını mevcut eşiklerle geçti. Üretim derleyicisi mevcut büyük paket uyarısını veriyor.

[Chromium ham sonuçları](../../bench/yorunge1/ui-results.json). Yeni bölüm 640×360 ve 863×360 dokunmatik emülasyonda %70/%100/%120 HUD, apsis kartı, zaman kaydırıcısı, 10x, duraklatma ve manevra iptalini denedi. Ekran senaryosunda sonda kontrollü test düzeneğiyle başlatıldı. Doğal üretim kanıtı yukarıdaki dokuz simülasyondandır.

| Görsel | %70 | %100 | %120 |
|---|---|---|---|
| 640×360 | [640/70](../screenshots/YORUNGE-1/plan-640x360-hud70.png) | [640/100](../screenshots/YORUNGE-1/plan-640x360-hud100.png) | [640/120](../screenshots/YORUNGE-1/plan-640x360-hud120.png) |
| 863×360 | [863/70](../screenshots/YORUNGE-1/plan-863x360-hud70.png) | [863/100](../screenshots/YORUNGE-1/plan-863x360-hud100.png) | [863/120](../screenshots/YORUNGE-1/plan-863x360-hud120.png) |

Saha kabulünde kısa yatay ekranda rampayı bulma, yerel depo ve güç bekleme nedenlerini çözme, ilk sondanın seçimi, iki parmakla haritayı yakınlaştırma ve tahminin oyun saatinden bağımsız kalması izlenebilir. İki gerçek cihazda oyuncuların birbirinin sonda emrini ve keşfedilmemiş gövde elemanlarını göremediği ayrıca sınanmalı.

## Performans

BİLİM-2 `87c4760` ve YÖRÜNGE-1 `d260d1a`, aynı `perf500k` tohumu, yüksek kalite, 200 yerel araç ve 50 dairesel hazır test uydusuyla ölçüldü. Taban, eski dönemli uyduyu çalıştırdı. Son sürüm, aynı başlangıç irtifası ve fazından fiziksel sondayı ilerletti. Uzak/orta/yakın görüntüde görsel gövde yarıçapı sırasıyla 500/1.100/2.400 piksel. Çizim turlarında aynı tick penceresi elle yürütüldü, blok sırası döndürüldü ve piksel okumasıyla çizim tamamlandı. Canlı 10x ölçümde Pixel 7 yatay emülasyonu ve 4× CPU yavaşlatma kullanıldı. İki ölçüm sırasının sonuçları ayrı.

| Görünüm | Çizim p50/p95 (ms) | Canlı FPS düz / ters | Tick p50/p95 düz (ms) | Tick p50/p95 ters (ms) |
|---|---|---|---|---|
| Uzak · 288 kare | 27,4/40,1 → 27,8/39,9 | 5,2 → 4,6 / 4,7 → 4,8 | 0,1/3,0 → 1,1/5,5 | 0,1/3,6 → 1,0/5,3 |
| Orta · 800 kare | 30,7/42,5 → 30,9/48,5 | 3,7 → 3,7 / 3,1 → 4,0 | 0,2/3,6 → 0,8/6,4 | 0,1/4,9 → 0,8/4,7 |
| Yakın · 800 kare | 35,6/67,1 → 35,0/52,2 | 3,5 → 2,7 / 2,5 → 3,2 | 0,2/3,9 → 0,9/8,6 | 0,1/4,9 → 0,6/6,4 |

- Canlı FPS farkı ölçüm sırasına duyarlı. Altı canlı koşuda düşürülen tick 0. Çizim p50 farkı yaklaşık −%2 ile +%1,5 arasında.
- Orta görünüm p95, 288 karede %21 ve ters sırayla 800 karede %14 arttı. Uzun koşuda çizilen nesne sayıları eşit. JavaScript p95’i 7,9 → 8,5 ms, piksel okuması dahil p95 42,5 → 48,5 ms. Kesin neden açık. Yakın ve uzak ölçüm aynı artışı göstermedi. KI-0082’de izleniyor.
- Aynı son kodda tek değişkeni 50 uydunun fizik modeli yapan tarayıcısız 8 çiftte, tick p50/p95 ortalaması **0,014/0,035 → 0,163/0,492 ms**. Fiziksel sondaların yerçekimi, RK4 alt adımları ve ayrı bataryası ek iş oluşturuyor. 50 sonda yakıt harcamadan ilerledi. Yeni ölçüm düzeneğinin ilk koşusu, Vitest’in 5 saniyelik varsayılan süresini aştı. Yalnız bu yeni benchmark’a 60 saniye verildi. Mevcut test sınırları korunuyor.

Örnek tekrar komutu `AB_PROBES=50 AB_REPLAY=8 AB_FRAMES=100 node e2e/ab.mjs BILIM2=<taban-dist> YORUNGE1=<son-dist> -- crowdmid`. Serbest 10x ölçüm için `AB_REPLAY` çıkarılır. İlk koşudan sonra iki yapı parametresinin sırası ters çevrilir. [Ham çizim](../../bench/yorunge1/ab-crowdmid-replay800.jsonl) · [Ham tick](../../bench/yorunge1/tick-cost.json)

Standart `node e2e/run.mjs perf` dizisindeki 12 senaryo da tamamlandı. İki duraklatma senaryosunda beklendiği gibi tick işlemedi. Kalan 10 senaryo pozitif tick ve kare örneği verdi. 10x meteor sahnesi masaüstünde 56,7 FPS ve tick p95 0,9 ms, mobil emülasyonda 14,8 FPS ve tick p95 3,0 ms verdi. 12 koşuda düşürülen tick 0. Bu klasik dünya ölçümleri, yukarıdaki 50 sonda/200 araç A/B ölçümünden ayrıdır. Mobildeki 10x senaryosu ayarı, mevcut otomatik grafik profiliyle düşük kaliteye geçti. [Standart performans ham sonuçları](../../bench/yorunge1/perf-results.json)

## Bulut geliştirme ortamı

`/workspace/genesis` içinde kilitli `npm ci`, tip kontrolü, test ve build doğrulandı. `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` ile sayfa ve manifest yerel HTTP üzerinden cevap verdi. Yeniden oluştururken Node 22.12 veya üzerini kullanın. Sistem Chromium’u seçmek için Playwright’a aşağıdaki yerel modülü yükleyin.

```js
import { chromium } from '/workspace/genesis/node_modules/playwright/index.mjs';
const launch = chromium.launch.bind(chromium);
chromium.launch = (options = {}) => launch({ executablePath: '/usr/bin/chromium', ...options });
```

`NODE_OPTIONS=--import=/workspace/scratch/genesis-system-chromium.mjs node e2e/run.mjs ui` komutu, geliştirme dizininde ve build sonrasında 22 arayüz bölümünü çalıştırır. Ağ listesi, sır ve üretim ortamı değişikliği gerekmedi. Onboarding aracında yeniden kullanılabilir kurulum, başlangıç ve doğrulanmış repo sürümü taslağı `draft_not_editable` ile reddedildi. Bu çalışma ortamı doğrulandı. Taslak güncellemesi ve ortam yayını doğrulanmadı.
