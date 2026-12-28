# AG-02 Görsel Prototip

Dal `codex/ag-02-visual`. Kesin taban `87fb50f5296af6f0d037fd77355688f50cb05e4a`, test edilen 1.1 oyun kodu `d2b2ab3`. Bu paketin son kaynak commit'i `a3ce992e5e769acc632477f8a59b11ea2eddb187`. [Görev belgesi](https://github.com/sarsiss12-dot/genesis/blob/design/uzay-arac-plan-v2/docs/prompts/AG-02-VISUAL.md) · [1.1 raporu](https://github.com/sarsiss12-dot/genesis/blob/87fb50f5296af6f0d037fd77355688f50cb05e4a/docs/reports/UZAY-ARAC-1-1.md)

## Uygulama

| Aşama | Commit | Kaynak ve görünüm |
| --- | --- | --- |
| B2 | `2fc0076` | `src/app/baseArt.ts` · Yakında malzeme tonundan ince kenar, üstte rim ışığı, tabanda temas gölgesi. Karbon sıcak altın, silisyum camgöbeği, bor fildişi-nane, melez bronz-teal. |
| B3 | `c6611b9` | `src/app/moduleArt.ts`, `src/app/complexArt.ts` · Mevcut işlev profillerinin arkasında doluluğa göre büyüyen ortak hacimler, işlev ve zanaata uygun yüzeyler, bulundukları yuvada okunur modüller. Biyoorganik gözlemevinde kitin siperlik ve koyu diyafram. Kalıcı ırk işareti pencere ritmini, destek ve çatı profilini belirliyor. |
| B4 | `a3ce992` | `src/app/flora.ts` · Yerel ekolojiye bağlı gövdeler ve sürgünler, çözücüye göre sucul biçim seçimi, kök gölgesi ve tonal kontur. Yakın görünüm detayları sprite üzerinde. |

`COMPLEX_FILL=0.76`, `planUnits` yerleştirmesi ve mevcut sprite önbelleği sınırları korunuyor. Yabancı sahnede yapı malzemesi ve pencere ritmi, kayıttaki kurucu ırktan geliyor. Enerji, kadro ve çalışır durum ayrıntıları mevcut Faaliyet katmanının verisi. Modül sanatı kendisine iletilen `off` durumunu kullanıyor. Kayıt şeması **29**, ağ protokolü **26**.

## Gerçek oyun görüntüleri

Üretim yapıları yerel sunucuda gerçek `/` oyun menüsünün **Yeni Oyun → Başlat** yolundan açıldı. Chromium 156 Android yatay emülasyonu, 640×360 ve 863×360 CSS pikseli, DPR 2. PNG'ler görünümün CSS boyutunda dışa aktarıldı. Karşılaştırmalar aynı seed, kamera, HUD, tick, gezegen dönüşü ve sunum saatiyle çekildi. Oyunun doku kuyruğu her çekimde boştu. Doğal uzak LOD PNG’si iki derlemede piksel piksel eşleşti. Gözlemevi ve son bilinen varlık için hazırlanmış durumlar, gerçek yerleştirme ve çizim girişleri üzerinden ayrıca YERSEC testlerinde sınandı.

- Doğal kara başlangıcı, yakın/orta/uzak ve Faaliyet, üç doğal sucul başlangıç ve doğal silisyum/bor/melez ekolojileri. [Dünya ve LOD paftası](../screenshots/AG-02-VISUAL/worlds.png)
- Dört baz × mekanik ve biyoorganik, maden/gözlemevi/rafineri seti ile aynı bazdan iki ırk, ışık ve üretim durumu. Bunlar sabit tohumlu oyun içinde hazırlanmış sahneler. Gösterilen ortak kara sahnesi farklı yapı profillerini aynı topografyaya koyuyor. [Mimari pafta](../screenshots/AG-02-VISUAL/architecture.png)
- Sabit üç yuva üzerinde 1/3/5/10/15 depo modülü, yabancı kurucu mimarisi ile su/amonyak/metan, Faaliyet ON/OFF ve son görülmüş `?`. [Modül ve katman paftası](../screenshots/AG-02-VISUAL/modules-and-layers.png)

[Önce PNG'leri](../screenshots/AG-02-VISUAL/before/) · [Sonra PNG'leri](../screenshots/AG-02-VISUAL/after/) · [Önce sahne ölçümleri](../../bench/ag02/capture-before.json) · [Sonra sahne ölçümleri](../../bench/ag02/capture-after.json)

### AG-01 sanat referansları

Aşağıdaki paftalar `design/ag-01 @ aa887fbea99bfdee5e7e08f001b9eaf22ac4761f` tasarım hedefleri. AG-02'nin gerçek oyun PNG'leri yukarıda. AG-01'in kendi emülasyon ekranları eski tabana ait. [AG-01 raporu ve altı eski gerçek ekran](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/REPORT.md) · [Renk, kontur ve malzeme kılavuzu](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/VISUAL_POLISH_TOKENS.md)

| AG-01 konsepti | AG-02'de karşılaştırılacak oyun sahnesi |
| --- | --- |
| [Karbon/su yüzey cilası](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-surface-refinement-carbon-water.jpg) | [Doğal kara, yakın](../screenshots/AG-02-VISUAL/after/normal-near.png) |
| [Dört baz ve iki üretim tarzı](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-four-bases-comparison.jpg) | [Mimari pafta, aynı işlevlerle sekiz görünüm](../screenshots/AG-02-VISUAL/architecture.png) |
| [Kara gün/gece, deniz tabanı ve uzak LOD](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-land-subsea-day-night.jpg) | [Dünya paftası](../screenshots/AG-02-VISUAL/worlds.png) |
| [Biyoorganik mercek ve donanım](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-bio-lens-hardware-sheet.jpg) | [Biyoorganik silisyum gözlemevi modülü](../screenshots/AG-02-VISUAL/after/silicon-bio.png). Münferit donanım ayrımı B5. |
| [BİLİM-2 gözlem paneli](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-bilim2-observation-ui-863x360.jpg) | [Mevcut Faaliyet katmanı](../screenshots/AG-02-VISUAL/after/observatory-activity-on.png) ve [son görülen varlığın işareti](../screenshots/AG-02-VISUAL/after/remembered-activity-on.png). Panel tasarımı AG-03. |
| [Araştırma ağacı cilası](https://github.com/sarsiss12-dot/genesis/blob/aa887fbea99bfdee5e7e08f001b9eaf22ac4761f/docs/design/AG-01/concepts/ag01-research-tree-refinement.jpg) | Araştırma ağacı bu dört dosyanın dışında. |

Yakın örneklerde kalın siyah çizgiler seyrekleşiyor, endüstri ve bilim profilleri ayrı okunuyor. Gece örneğinde bina malzemesi ve habitat seçilebiliyor. AG-01'deki yumuşak jeoloji, pusu ve gece tonlamasının büyük bölümü B1'e bağlı. Aynı bazdan iki ırkın farkı yakın ve orta ölçekte pencerede ve taşıyıcıda okunuyor. Uzak görünümde işlev piktogramları baskın. Hazırlanmış sahnelerde sucul yabancı yapı örneği var. Doğal yabancı gezegen koloni döngüsü KOŞULMADI.

## Doğrulama

- `npm ci --cache /workspace/scratch/ag02-npm` başarılı. Sistem Chromium 156.0.8078.79 kullanıldı. B2/B3 lint, TypeScript, 15 odaklı test ve üretim build'i geçti. B4 lint, TypeScript, üretim build'i ve ilgili 20 odaklı test geçti. Vite mevcut büyük paket uyarısını verdi.
- `87fb50f` tabanının lint ve TypeScript kontrolleri geçti. Arayüz koşusuyla eşzamanlı tam Vitest koşusu 1.326 geçiş, iki zaman aşımı ve bir süre oranı hatası verdi. Bu üç dosyayı tek işçiyle ve arayüz koşusu bittikten sonra yeniden çalıştırınca **32/32** test ve taban üretim derlemesi geçti. [Doğrulama kaydı](../../bench/ag02/verify-results.json)
- Aday üretim derlemesinde tam `npm run verify` geçti. Vitest 112 dosyada **1.329/1.329**. Chromium arayüz regresyonu 31 bölümde **1.311/1.311**. [Ham arayüz sonuçları](../../bench/ag02/ui-results.json)
- YERSEC-01–04 için 114 kontrol geçti. Maden erişimi ve gözlemevi görüşü Faaliyet anahtarını izledi. Son görülen `?` Faaliyet'ten bağımsız kaldı ve görülmemiş yapıya işaret konmadı. Dokunmatik HUD %70, %100 ve %120 iki yatay boyutta sınandı.
- Kabulde 35 görsel eşleşme denetlendi. Depo önizlemesinde arka plan renginden ayrışan piksel binde payı 1/3/5/10/15 modülde tabanda 365/384/406/457/521, adayda 383/410/440/493/564.
- Fiziksel Android cihaz, gerçek ağ/MP, yeni oyuncu oturumu, Safari ve Firefox **KOŞULMADI**. 1.1'in doğal uzay ve koloni sınırları için 1.1 raporundaki durum geçerli. AG-03 B1/B5/B6/C ve ASTEROİT dalıyla bütünleştirme ayrı kabul işleri.

## Performans

Aynı `perf500k` menü başlangıcı ve hazırlanmış yoğun kompleks, 200 yerel araç ile 50/200 yörünge aracı. Yakın/orta/uzak, Faaliyet açık/kapalı, 10× simülasyon, yüksek kalite, Chromium CPU x4 emülasyonu. Her eşleşme iki sırada koşuldu. Sabit adımlı tekrar 12 aynı tick'i çizip Canvas'ı okur. Canlı ölçümün FPS, kare ve tick dağılımı ayrıca kaydedilir. JavaScript heap, sprite sayısı ve çizim sayaçları ham kayıtta.

48 koşu tamamlandı. A/B ve B/A ölçümleri birlikte değerlendirildi. Her canlı koşu dört saniye sürdü. Aşağıda **önce → sonra**, süreler ms ve heap MiB. Sabit tekrar tarayıcı yavaşlatması uygulanmadan ölçüldü.

| Mesafe, yörünge aracı, Faaliyet | FPS | Canlı kare p50 / p95 | Canlı tick p50 / p95 | Sabit tekrar kare p50 / p95 | JS heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yakın 50 kapalı | 4,0 → 4,3 | 250,0 → 225,0 / 458,3 → 375,0 | 0,7 → 0,8 / 5,6 → 4,8 | 38,7 → 33,8 / 67,8 → 44,0 | 13,6 → 14,8 |
| Yakın 50 açık | 3,6 → 3,3 | 266,7 → 291,7 / 483,4 → 541,7 | 0,7 → 0,8 / 6,5 → 6,2 | 33,9 → 40,4 / 45,8 → 56,8 | 15,1 → 16,3 |
| Yakın 200 kapalı | 3,6 → 3,5 | 266,6 → 283,3 / 474,9 → 483,2 | 1,3 → 1,4 / 6,2 → 8,2 | 33,8 → 40,4 / 39,2 → 53,4 | 14,8 → 14,3 |
| Yakın 200 açık | 3,0 → 3,1 | 283,3 → 291,7 / 566,6 → 558,4 | 1,8 → 1,4 / 8,0 → 8,2 | 38,6 → 39,1 / 47,4 → 53,8 | 14,5 → 13,7 |
| Orta 50 kapalı | 4,1 → 3,4 | 258,3 → 283,4 / 491,7 → 624,9 | 0,7 → 1,0 / 6,9 → 8,7 | 27,9 → 34,5 / 44,1 → 50,9 | 14,4 → 16,3 |
| Orta 50 açık | 4,3 → 5,0 | 216,7 → 175,1 / 441,6 → 358,3 | 0,9 → 0,8 / 6,2 → 5,0 | 28,7 → 29,2 / 40,2 → 37,8 | 13,9 → 14,9 |
| Orta 200 kapalı | 5,1 → 4,6 | 183,3 → 200,0 / 308,3 → 466,7 | 1,2 → 1,3 / 5,8 → 6,5 | 26,2 → 25,8 / 41,5 → 31,2 | 12,0 → 14,4 |
| Orta 200 açık | 3,9 → 4,7 | 266,7 → 200,0 / 533,3 → 424,9 | 1,5 → 1,3 / 8,1 → 5,7 | 27,7 → 27,4 / 37,3 → 36,4 | 14,6 → 14,9 |
| Uzak 50 kapalı | 8,5 → 7,3 | 108,4 → 116,8 / 183,3 → 225,0 | 0,6 → 0,8 / 4,4 → 5,8 | 18,9 → 18,4 / 31,0 → 26,6 | 18,2 → 16,9 |
| Uzak 50 açık | 7,0 → 7,7 | 125,0 → 116,6 / 250,0 → 200,0 | 0,9 → 0,7 / 5,0 → 4,9 | 20,7 → 20,0 / 26,0 → 25,3 | 16,6 → 15,1 |
| Uzak 200 kapalı | 6,4 → 6,3 | 141,7 → 150,0 / 266,7 → 266,7 | 1,3 → 1,3 / 6,6 → 6,5 | 21,8 → 20,1 / 28,4 → 28,4 | 17,7 → 15,3 |
| Uzak 200 açık | 6,9 → 6,0 | 133,4 → 158,3 / 224,9 → 258,4 | 1,2 → 1,2 / 5,5 → 6,1 | 22,8 → 22,2 / 30,1 → 31,4 | 13,4 → 14,9 |

Senaryolar eşit ağırlıklandığında FPS 5,02 → 4,94 ve sabit tekrar kare p95 39,9 → 39,7 ms. Adayın yakın 200, Faaliyet kapalı sabit tekrarı 39,2 → 53,4 ms. Orta 50, Faaliyet kapalı canlı p95 491,7 → 624,9 ms. Bazı ters yöndeki örnekler tabloda görülüyor. Bu kısa ve düşük FPS’li örneklem, sahnelerin tamamında maliyet eşitliğini doğrulamadı. KI-0079 açık.

Isınma sonrasında 48 koşuda yeni kompleks sprite çizimi **0**. Yakın flora önbelleğinde önce 10.973 isabet ve 8 kaçırma, sonra 11.095 isabet ve 8 kaçırma kaydedildi. Canlı kare sayısı ölçüm başına 11–34 aralığında. Canlı tick sonu gerçek çizim temposuna bağlı, sabit tekrar her koşuda aynı 0–12 tick aralığını kullandı. [Ham koşular](../../bench/ag02/perf-results.json) · [Özet ve eşleşme denetimi](../../bench/ag02/summary.json)

İlk ölçümdeki iki yavaş örnek, boş doku kuyruğuyla ve 72 sabit adımla iki sırada yeniden ölçüldü. Yakın 200, Faaliyet kapalı tekrarda kare p95 **37,8 → 40,5 ms**, canlı FPS **4,77 → 4,92**. Orta 50, Faaliyet kapalı tekrarda kare p95 **29,8 → 27,4 ms**, canlı FPS **7,22 → 7,30**. Orta sahnedeki canlı kare p95 farkı **191,6 → 191,7 ms** düzeyinde kaldı. Yakın sahnenin kuyruğun sonundaki karelerinde yaklaşık 2,7 ms fark kaldı. Ağır yakın sahneler için performans kabulü açık. [Yakın 200 tekrarları](../../bench/ag02/perf-repeat-near200-off.json) · [Orta 50 tekrarları](../../bench/ag02/perf-repeat-middle50-off.json)

## Yeniden çalıştırma

`npm run build` ile taban ve aday derlemelerini ayrı dizinlerde hazırlayın. Üretim önizlemelerini yerel ve ayrı portlarda açın. `AG02_CHROMIUM` verildiğinde betikler o Chromium'u kullanır. Bu koşuda taban 4173 ve aday 4182 portundaydı.

```sh
node bench/ag02/capture.mjs http://127.0.0.1:4173/ before
node bench/ag02/capture.mjs http://127.0.0.1:4182/ after
AG02_SECONDS=4 node bench/ag02/perf.mjs http://127.0.0.1:4173/ http://127.0.0.1:4182/
node bench/ag02/compare.mjs
node bench/ag02/sheets.mjs
```

Pafta oluşturmak için ImageMagick gerekir. Ham PNG'ler her iki derlemenin kendi Canvas ve HUD çıktısıdır. Paftalar çekimleri yeniden ölçekleyip eşli olarak dizer. [Yakalama](../../bench/ag02/capture.mjs) · [Ölçüm](../../bench/ag02/perf.mjs) · [Karşılaştırma](../../bench/ag02/compare.mjs)

Uzun tekrarlar için `AG02_REPLAY_FRAMES=72 AG02_SETTLE_TERRAIN=1 AG02_SECONDS=4` eklenir. Senaryo `AG02_CASE=near:200:false` veya `AG02_CASE=middle:50:false` ile, ayrı çıktı dosyası `AG02_OUT` ile seçilir.
