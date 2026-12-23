# ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 — Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ENDÜSTRİ-2 teslimi `8898957` (oyun kodu `c2571c2`).
**Test edilen oyun kodu: `8e238fb`**. Sonraki commit'ler `src/` altını değiştirmez. Checkpoint'ler: A `93ed56b`, B `a90a583`. Uzun koşular ve hız ölçümleri `a90a583` ile alındı; son kod ondan yalnız iki yerde ayrılır: üç kullanılmayan yardımcı silindi ve üretim panelinin "Ayrıntı" bölümü doğrudan dokunuşla açılıyor.
İstem: [prompts/ENDUSTRI-2.1-ARAC-TASARIM-1.md](../prompts/ENDUSTRI-2.1-ARAC-TASARIM-1.md) · Kararlar: DEC-0093 – DEC-0098
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A nihai emir, talep grafiği, üç kip, kararlı tarif | TAMAMLANDI | `0c39e39` | tek emir; tarif ve ara madde kendiliğinden |
| A üretim özeti, malzeme kataloğu, öneriler | TAMAMLANDI | `33fec55` | "ne eksik, ne yapmalı" tek satırda |
| A çevresel karbon/bor kararı, kıtlık, iki kompleks | TAMAMLANDI | `93ed56b` | verim değişmedi (DEC-0094) |
| B ortak `VehicleDesign` verisi, göç (VDES-01) | TAMAMLANDI | `a90a583` | eski tasarım aynı sayılarla çalışır |
| B şablonlar, malzeme sınıfı, kalite, basit ekran (VDES-02) | KISMEN | `a90a583` | yerçekimine göre seçim yok: simülasyonda gövdeye özgü değer bulunmuyor |
| B ırka özgü görünüş, otomatik yerleşim | TAMAMLANDI | `a90a583` | aynı kimyalı ırklar ayırt ediliyor |
| B YZ ve sunucu denetimi | TAMAMLANDI | `a90a583` | aynı şablon, denetim ve maliyet |
| Mekanik / biyoorganik malzeme adları (IND2-08) | KISMEN | — | parça adları ve biçimleri ayrı; stok sınıfı adları ortak |
| Kabul ve ölçümler | KISMEN | `8e238fb` | otomatik kabul geçti; gerçek Android ve ağ yok |

## 2. Ne değişti

**A — Üretim.** Oyuncu "5 keşif aracı" der; oyun rafineri hedefini, tarifi ve sırayı kendisi bulur. Malzemenin tamamı hazır olunca tek adımda düşülür. Eksik bina, araştırma veya enerji varsa nedeni ve "Kur" / "Araştır" düğmesi görünür; oyun izinsiz bina kurmaz. Kipler: tam otomatik, yarı otomatik, elle. Elle kilitlenen tarif, sıfır hedef ve yedek stok hiçbir kipte ezilmez.

**B — Araç tasarımı.** Basit ekran kaldı. Üstünde hazır şablonlar ve başarım yüzdeleri var. Gövde, hareket, depo ve koruma için malzeme sınıfı seçilebiliyor. Hız, menzil, kütle, dayanım, ısı sınırı, maliyet ve rol başarımı anında değişiyor. Ekran stoktaki kaliteyle ne çıkacağını önceden, üretilen araçta ne çıktığını sonradan yazıyor. Tasarımı değiştirmek kuyruktaki emri ve yapılmış aracı değiştirmiyor.

**Görünüş.** Irk imzası oranları, teker/bacak sayısını, kabini, ibiği, dokuyu ve rengi belirliyor. Bunların hiçbiri değerlere girmiyor. Eski araçlar eskisi gibi çiziliyor.

**Kayıt ve ağ.** Kayıt ve şema 20, protokol 17. Eski istemci yeni sunucuya bağlanamaz. Yabancı aracın malzeme sınıfı ve kalitesi gönderilmez.

## 3. Eski ürünler ve sınıflar

Kayıttaki kimlikler değişmedi; yeni stok türü eklenmedi. Oyun içi katalog her sınıfın ne işe yaradığını ve neyden yapıldığını gösterir.

| Sınıf | Kaynak | Araçtaki yeri |
|---|---|---|
| Yapısal alaşım (eski çelik), hafif alaşım | eski ürün | mekanik gövde, hareket, depo, koruma sınıfı |
| İletken (eski tel), bileşen, yakıt | eski ürün | motor, sensör ve elektronik; araç yakıtı |
| Biyokütle (eski) | eski ürün | biyoorganik aracın temel sınıfı |
| Dayanımlı alaşım, kompozit, seramik | ENDÜSTRİ-2 | mekanik (ilk ikisi) ve biyoorganik (son ikisi) araç sınıfı |
| İnşaat bloğu, ısıya dayanıklı, yarı iletken, enerji hücresi, nükleer yakıt | ENDÜSTRİ-2 | bina donatımı; araçta zorunlu değil |

## 4. Yönetim yükü, önce ve sonra

Aynı görev: ilk keşif aracını ve 5 aracı üretmek. Gerçek dokunuşlar, emülasyon (`bench/e21/taps.json`); saatler oyun saati. "Önce" ENDÜSTRİ-2.

| Başlangıç (3k) | Dokunuş | Panel geçişi | Reddedilen emir | İlk / son araç (saat) |
|---|---|---|---|---|
| kara, doğal | 9 → 5 | 4 → 1 | 0 → 0 | 102 / 126 → 102 / 126 |
| kara, hazır tesis | 7 → 4 | 2 → 1 | 2 → 0 | 18 / 42 → 18 / 36 |
| biyoorganik kara, doğal | 22 → 6 | 7 → 1 | 16 → 0 | 330 / 354 → 156 / 186 |
| biyoorganik kara, hazır tesis | 7 → 4 | 2 → 1 | 39 → 0 | 228 / 252 → 30 / 54 |
| deniz dibi, doğal | 11 → 5 | 4 → 1 | 0 → 0 | 108 / 144 → 108 / 132 |
| deniz dibi, hazır tesis | 9 → 4 | 2 → 1 | 2 → 0 | 24 / 60 → 18 / 42 |

Elle tarif seçimi iki sürümde de 0; yeni sürümde ara ürün hedefi de girilmiyor. Hazır tesisli biyoorganik başlangıçta eski sürüm atölye ister gibi davranıp emri sürekli reddediyordu.

**36 durumluk tarama** (3k / 50k / 500k; kara, sucul, biyoorganik; doğal ve hazır; 1 ve 5 araç; `bench/e21/load.json`): nihai emir 36 durumun hepsini 1 – 6 komutla ve 0 ret ile bitirdi. Doğrudan emir en çok 160 komut ve 159 ret aldı.

**Yavaşlayan üç durum gizlenmiyor:** 5 araçlık emir kara 3k hazır tesiste 161 → 198 saat, sucul 50k doğalda 306 → 346, sucul 3k doğalda 291 → 295. Yeni rafineri aynı sanayi işçisini paylaşıyor (KI-0073).

## 5. Şablonlar

Bütün araç araştırmaları açık, temel kalite. Tam tablo koddan üretilir: [bench/e21/templates.md](../../bench/e21/templates.md).

| Mekanik kara keşif | Rol, 290 K | Rol, 400 K | Hız | Menzil km | Kütle t | Dayanım | Isı sınırı K | Göreli maliyet |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Standart | %100 | %100 | 57 | 3.333 | 9,0 | %100 | 360 | 200 |
| İklim korumalı | — | %129 | 55 | 3.333 | 10,0 | %100 | 360 + kalkan | 228 |
| Hafif | %105 | %99 | 60 | 3.333 | 7,2 | %85 | 345 | 265 |
| Dayanıklı | %104 | %117 | 59 | 3.333 | 8,4 | %160 | 380 | 261 |
| Uzun menzil | %167 | %167 | 55 | 10.000 | 10,0 | %100 | 360 | 228 |

Hazır şablon aynı parçaları seçen oyuncununkiyle aynı araçtır. Standart şablonun maliyeti ENDÜSTRİ-2 ile birebir aynı. Hafif ve dayanıklı seçenekler %30 civarı pahalıdır ve rolde en çok %11 kazandırır; üstünlükleri sıcak dünyada büyür.

## 6. Ekonomik denge, doğal koşular
Bu bölümde hiçbir şey hazır verilmez. Ham: `bench/e21/`.

| Koşu | ENDÜSTRİ-2 | Bu paket |
|---|---|---|
| 24 akış × 40 gün, nüfus | taban | 24'ünde de aynı |
| 24 akış, çıkarılan maden | taban | en çok ±%0,4 |
| 365 gün, 6 koloni, son nüfus | 861.300 / 854.451 / 163.442 / 127.167 / 5.331 / 8.064 | aynı |
| 365 gün, kriz / eksi stok | 0 / 0 | 0 / 0 |
| M1, 12 koloni, 30 gün: çıkarılan / rafine (t) | 211.844 / 35.508 | 212.502 / 35.461 |
| M7: çıkarılan / rafine (t) | 36.979 / 4.715 | 37.019 / 4.717 |
| 120 gün YZ, 6 koşu: açlık, kriz, reddedilen komut | 0 | 0 |

**Tarif değişimi, 60 gün:** sucul 500k 18 → 14, bor 500k 20 → 20, kara 500k 10 → 10, bor 50k 15 → 13, kara 50k 7 → 7. İki koloni iyileşti, bor 500k iyileşmedi.

**120 günde YZ.** Doğal akışlar B'den etkilenmedi. YZ'li dünyalarda her tohumda bir devlet daha az üretti; nüfus ve arazi aynı:

| Tohum, devlet | Üretilen (t) A → B | Çıkarılan (t) A → B | Nüfus |
|---|---|---|---|
| `k1-flow`, 2. | 6.667 → 4.582 | 24.812 → 22.851 | 99.567, aynı |
| `k21`, 3. | 4.572 → 4.256 | 26.842 → 26.572 | 110.700, aynı |
| `t1-b`, 2. | 2.685 → 2.555 | 16.666 → 16.495 | 70.775, aynı |

`k1-flow` dünyası 399 K. Bu devlet artık kalkanlı araç yapıyor; araç durumu 120 gün boyunca ‰1000 kalıyor (A'da ‰607'ye iniyordu). Üretim farkı, düşen onarım gideriyle uyumlu; kalem kalem ayrıca ölçülmedi. `k21` (420 K) ve `t1-b` (426 K) devletleri de aynı nedenle kalkanlı araca geçti. Ilıman dünyalardaki YZ tasarımları değişmedi. Dört tohumdaki 12 YZ devletinin hiçbiri 120 günde ileri malzeme sınıfına geçmedi: ılıman dünyada kazanç %10 eşiğinin altında kalıyor.

**Çevresel karbon ve bor** (DEC-0094): yatağı hiç olmayan beş koloni bir yılda tam nüfusa ulaştı; karbon en uzun 66 saat sıfırda kaldı. İki katı verim nüfusu artırmadı. Bu yüzden verim aynı kaldı. Ham: `bench/e21/none-a`, `none-v`.

## 7. Kontrollü kıtlık, 365 gün — **doğal oyun değildir**
%50 bolluklu dünyanın bütün yatakları başta beşte bire indirildi (`bench/e21/scarce-*.json`).

| Koloni | Son nüfus E2 → bu paket | Çeliksiz / telsiz saat |
|---|---|---|
| kara 500k | 861.300 → 861.300 | 0 / 0 |
| sucul 500k | 854.880 → 854.798 | 0 / 0 |
| kara 50k | 163.442 → 163.442 | 0 / 0 |
| bor 50k | 127.167 → 127.167 | 10 / 2 |

## 8. Testler

- `npx vitest run`: **81 dosya, 792/792** (ENDÜSTRİ-2: 742). Yeni: `e21finals` (nihai emir, grafik, kipler, iptal, kayıt), `v1design` 19 durum (tablo, kalite, şablon, yerleşim, YZ, göç, iptal iadesi, ağ gizliliği, iki istemcide aynı durum).
- Arayüz e2e, 15 bağımsız bölüm: **760 geçti, 0 hata** (ENDÜSTRİ-2: 693). Ham: `e2e/results/ui-results.json`. Yeni `v1` bölümü: kara 863×360, biyoorganik ve deniz dibi 640×360, HUD %70 / %100 / %120, gerçek v18 ve v19 kayıtları.
- Eski kayıtlar: v1, v8, v11, v14 – v19 birim testlerinde ve arayüzde. Ağ gizliliği ve determinizm bellek içi taşımayla denendi.

**Test değişiklikleri ve gerekçesi**
- Sürüm sayıları 18 → 20; elle yazılmış tasarımlara `schema: 2` eklendi.
- `e2env`, `k21geo`, `e1ore`, `e21finals`: "eski kayıtta başka hiçbir şey değişmez" denetimi artık her tasarımda `schema: 2` bulunduğunu doğrulayıp onu çıkarır; kalan bütün alanlar yine birebir karşılaştırılır (`tests/old.ts`).
- `k21` arayüz testinin dört eski kayıt denetimi hâlâ kayıt 19 bekliyordu; 20 yapıldı.
- İlk tam arayüz koşusu (`4bb1f1a`) 5 hata verdi: dördü bu sayı, biri yoğun anda açılmayan "Ayrıntı" bölümü. İkincisi oyunda düzeltildi ve bütün bölümler yeniden koşuldu.
- Hiçbir eşik gevşetilmedi. `f61labor` içindeki süre testi, tarayıcı ölçümüyle aynı anda koşulduğunda bir kez sınırı aştı (26,7 ms, sınır 26,0); tek başına üç kez ve tam takımda yeniden geçti.

**Hazırlanmış sahneler:** `v1` arayüz testi atölye, araştırma ve stok ekler; doğal başlangıç durumu ayrıca denenir. `v1design` kendi stok ve kalitesini kurar. 200 araçlı ölçüm sahnesi araçları doğrudan ekler. Bölüm 6'daki koşularda hiçbir şey verilmez.

## 9. Performans
### Simülasyon adımı
ENDÜSTRİ-2 (`c2571c2`) ↔ `a90a583`, Node, çizim hariç, 9 dönüşümlü çift. Milisaniyeler ortanca; yüzdeler aynı turdaki çiftlerin oranı. Ham: `bench/e21/tick-a90a583-paired.tsv`.

| Dünya | Ortalama ms | Ortanca ms | p95 ms | Çift farkı: ortalama / ortanca / p95, % |
|---|---|---|---|---|
| oyuncu 500k | 0,0120 → 0,0120 | 0,0095 → 0,0097 | 0,0232 → 0,0204 | 0 / +4 / −13 |
| YZ 500k | 0,0190 → 0,0191 | 0,0131 → 0,0135 | 0,0477 → 0,0486 | 0 / +4 / +4 |
| YZ 50k | 0,0113 → 0,0117 | 0,0093 → 0,0093 | 0,0245 → 0,0259 | +1 / 0 / +6 |
| YZ 3k | 0,0066 → 0,0072 | 0,0050 → 0,0052 | 0,0133 → 0,0140 | +6 / +8 / +9 |
| 4 YZ 500k | 0,0336 → 0,0334 | 0,0217 → 0,0216 | 0,0918 → 0,0926 | +3 / 0 / +4 |
| **200 araç** | 0,0466 → 0,0470 | 0,0440 → 0,0444 | 0,0574 → 0,0599 | +2 / +3 / +4 |

En büyük artış 3k YZ kolonisinde, tick başına 0,0006 ms. Paylaşımlı makinede turdan tura oynama buna yakındır.

### Çizim
`node e2e/ab.mjs`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci; tekrarların ortancası. Ham: `bench/e21/ab/`. **Gerçek cihaz değildir.** 200 araç sahnesinde yeni sürüm dört ırkın ayrı görünüşünü ve oturtulmuş parçaları çizer; eski sürüm bunları bilmez.

| Sahne | Tekrar | Çizim ms | Çizim p95 ms | FPS | Düşen tick |
|---|---:|---|---|---|---|
| yoğun şehir, orta | 5 | 8,4 → 7,2 | 13,7 → 12,9 | 8,7 → 9,4 | 0 |
| yakın (10x) | 5 | 9,7 → 9,3 | 19,3 → 19,9 | 7,6 → 7,7 | 0 |
| **200 araç** | 5 | 9,9 → 10,3 | 15,2 → 16,0 | 8,8 → 8,7 | 0 |
| uzak (1x) | 3 | 3,8 → 3,6 | 5,2 → 4,9 | 22,3 → 23,3 | 0 |

200 araçta çizim yaklaşık %4 pahalı; tekrar aralıkları örtüşüyor. Öteki sahnelerde güvenilir fark yok.

## 10. Görüntüler
`docs/screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/` (emülasyon).

| Konu | Kara 863×360 | Biyoorganik 640×360 | Deniz dibi 640×360 |
|---|---|---|---|
| Tek emir | [a1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a1-order-natural-land-863x360.png) | [a1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a1-order-natural-land-bio-640x360.png) | [a1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a1-order-natural-subsea-640x360.png) |
| Üretim sürüyor | [a2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a2-in-production-land-863x360.png) | [a2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a2-in-production-land-bio-640x360.png) | [a2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a2-in-production-subsea-640x360.png) |
| Yarı otomatik kip | [a3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a3-semi-land-863x360.png) | [a3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a3-semi-land-bio-640x360.png) | [a3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a3-semi-subsea-640x360.png) |
| Ayrıntı | [a4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a4-details-land-863x360.png) | [a4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a4-details-land-bio-640x360.png) | [a4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a4-details-subsea-640x360.png) |
| Üretim, HUD %70 | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud70-land-863x360.png) | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud70-land-bio-640x360.png) | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud70-subsea-640x360.png) |
| Üretim, HUD %120 | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud120-land-863x360.png) | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud120-land-bio-640x360.png) | [a5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a5-hud120-subsea-640x360.png) |
| Malzeme kataloğu | [a6](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a6-catalogue-land-863x360.png) | [a6](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a6-catalogue-land-bio-640x360.png) | [a6](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a6-catalogue-subsea-640x360.png) |
| Şablonlar, doğal başlangıç | [b1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b1-templates-natural-land-863x360.png) | [b1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b1-templates-natural-land-bio-640x360.png) | [b1](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b1-templates-natural-subsea-640x360.png) |
| Şablon seçili | [b2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b2-template-land-863x360.png) | [b2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b2-template-land-bio-640x360.png) | [b2](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b2-template-subsea-640x360.png) |
| Kendi tasarımı | [b3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b3-own-design-land-863x360.png) | [b3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b3-own-design-land-bio-640x360.png) | [b3](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b3-own-design-subsea-640x360.png) |
| Gerçekleşen değerler | [b4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b4-fleet-realised-land-863x360.png) | [b4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b4-fleet-realised-land-bio-640x360.png) | [b4](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b4-fleet-realised-subsea-640x360.png) |
| Tasarım, HUD %70 | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud70-land-863x360.png) | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud70-land-bio-640x360.png) | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud70-subsea-640x360.png) |
| Tasarım, HUD %120 | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud120-land-863x360.png) | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud120-land-bio-640x360.png) | [b5](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b5-hud120-subsea-640x360.png) |

- [Eski v18 kaydı](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/a7-legacy-v18.png), [eski v19 kaydı](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b6-legacy-v19.png)
- [Irk görünüşleri](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b7-race-looks.png): aynı parçalar; ilk sütun eski görünüş, diğer beşi ayrı ırk. Çizim koduyla üretilmiş tablodur, oyun ekranı değildir.

## 11. Açık sorunlar (KI-0073, KI-0074)
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002, KI-0063).
- Gövdeye özgü yerçekimi simülasyonda yok; şablon ona göre seçilmiyor.
- Doğal koşularda hiçbir YZ ileri malzeme sınıfına geçmedi (4 tohum, 120 gün); geçiş yalnız birim testinde çalıştı.
- Koloni stoku gövde genelinde. Uzak atölye malzemeyi yol süresi kadar bekler; kompleksler arası ayrı stok yok.
- Üç durumda 5 araçlık nihai emir doğrudan emirden yavaş (§4).
- Küçük ekranda tasarım paneli kaydırma ister: önizleme ilk ekranda yalnız kısmen görünür.
- Biyoorganik kolonide stok sınıfı adları mekanik kolonidekiyle aynı (IND2-08).
- Elle yerleşim editörü, tasarım paylaşımı, kargo görevi ve yeni hava/uzay hareketi yok.

## 12. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; araçlar, tasarımlar ve kuyruk yerinde, araçlar eskisi gibi görünüyor.
2. Üretim panelinden tek emirle keşif aracı verilebiliyor; eksikler ve düğmeler parmakla kullanılıyor.
3. Yarı otomatik ve elle kipte kilitlenen tarif değişmiyor; 0 hedefi 0 kalıyor.
4. Tasarım ekranında şablonlar ve malzeme listeleri parmakla seçiliyor (HUD %70, %100, %120).
5. Parça ve malzeme değişince hız, menzil, dayanım ve maliyet hemen değişiyor.
6. Üretilen aracın "Gerçekleşen" satırı okunuyor.
7. Tasarım değişince kuyruktaki ve yapılmış araçlar aynı kalıyor.
8. Sıcak dünyada iklim korumalı şablon ★ ile öneriliyor.
9. İki farklı ırkın araçları haritada ayırt ediliyor.
10. 20 dakika oyunda ısınma, takılma ve pil tüketimi not ediliyor.
11. İki cihazla ağ oyununda rakip aracın malzemesi ve kalitesi görünmüyor.

## 13. Sonraki adım
Önce saha kabulü (§12). Ardından ARAÇ-TASARIM-2: elle 2.5D yerleşim editörü; aynı `VehicleDesign` verisini kullanır. Bilim ağacı, hava/uzay, asteroit ve ileri malzemeler ayrı paketlerdir ve başlatılmadı.
