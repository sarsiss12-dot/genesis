# LOJİSTİK-1.1 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: LOJİSTİK-1 (oyun kodu `07711c9`, kapanış `4e934ea`).
**Test edilen oyun kodu: `8eaf7ff`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `dfa6fd5`, B `56047ab`, C ara `1701038`, `613b68d` ve `2a5bb26`, C kabul `4110d66`. A, B'den; B, C'den önce kendi testlerini geçti ve gönderildi. A'nın denetimi C'de tekrarlandı (§8, madde 1).
İstem: [prompts/LOJISTIK-1.1.md](../prompts/LOJISTIK-1.1.md) · Kararlar: DEC-0111 – DEC-0115
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A kaynak ayrıntısı ve üretim nedenleri | TAMAMLANDI (emülasyon) | `dfa6fd5` | dört ayrı yerden aynı ekran; eksik ne ise adı ve düğmesi var |
| A doğal başlangıçta yalnız arayüzle üretim | TAMAMLANDI (emülasyon) | `dfa6fd5` | yapısal alaşım, bileşen ve hafif alaşım üretildi |
| B işgücü aktarımı | TAMAMLANDI | `dfa6fd5`, `56047ab` | işi olmayan tesis işçisini taşımaya ve inşaata bırakır |
| B taşıyıcı yatırımı | KISMEN | `56047ab`, `613b68d` | mekanik kolonilerde araçlar doğal akışta kullanılıyor; tahmin iyimser, biyoorganikte hiç yok (§6) |
| B çok duraklı ikmal | TAMAMLANDI (emülasyon) | `56047ab` | yol üstündeki gerçek yakıtla uzak yol |
| B kök nedenler | TAMAMLANDI | `56047ab` | kıtlık sapması ve geniş kompleks sayısı açıklandı (§7) |
| C araç çizimi | KISMEN | `1701038` | 200 ayrı tasarım yakından %28 hızlı; ilk kare ve oyun içi sahneler aynı düzeyde (§11) |
| C kabul koşuları | TAMAMLANDI | `4110d66` | kriz, eksi stok, çift teslim yok |
| Gerçek Android, ağ, yeni oyuncu | **KOŞULMADI** | — | §14'teki liste |

## 2. Neden üretemiyordunuz

Doğal başlangıçta yalnız arayüzle yeniden denendi. Dört neden bulundu:

1. **Yapısal alaşım rafineri ister; başlangıçta rafineri yoktur.** Ekran yalnız "eksik" diyordu, hangi tesisin gerektiğini söylemiyordu.
2. **Hafif alaşım dört araştırmanın sonundadır:** Temel jeoloji → Verimli çıkarım → Verimli rafinaj → Hafif alaşımlar. Kilit, yolun tamamıyla gösterilmiyordu.
3. **"Şu kadar üret" emri yoktu.** Malzeme için yalnız hedef stok vardı; ham madde için o da yoktu.
4. **Alüminyum ve titan bilinen yataklarda olmayabilir.** Çevre toplayıcı veya keşif gerektiği yazmıyordu.

Şimdi ekran nedeni yazar ve yanında düğmesini verir: **Kur, Araştır, Madeni göster, Lojistiği göster, Keşfe çıkar.** Siz dokunmadan hiçbir şey kurulmaz veya araştırılmaz.

## 3. Ne değişti

**Her kaynağın tek ayrıntı ekranı var.** Üst çubuktan, stok listesinden, üretim maliyetinden ve eksik malzeme satırından açılır. Stokun nerede durduğunu, ayrılanı, yoldakini, saatlik üretim ve tüketimi, tarifleri, enerji, işgücü ve süreyi gösterir. Sayılar oyunun kendi verisinden okunur. Bilmediğiniz yatak açık edilmez.

**Her malzemeye emir verilebilir:** bir kez üret veya sürekli stok tut. Sıfır hedef üretimi kapatır; "Otomatik" geri alır.

**Boş duran işçi başka işe geçer.** Üç saat işi olmayan tesis beşte bir nöbetçi tutar; iş gelince ekip döner. Elle ayarladığınız işgücüne dokunulmaz.

**Taşıyıcı araç kendini ödeyecekse önerilir.** Lojistik sekmesi günde kaç ton taşıyacağını, kaç kişiyi serbest bırakacağını ve kaç günde bedelini çıkaracağını yazar. Tek dokunuşla otomasyona bırakabilirsiniz; varsayılan kapalıdır. YZ aynı hesabı kullanır.

**Taşıyıcılar yolda yakıt alabilir.** En çok altı durak; yalnız gerçekten orada duran yakıt kullanılır. Durak boşalır veya yıkılırsa araç yeni yol arar ya da güvenle bekler ve nedenini yazar.

**Kayıt ve ağ.** Kayıt ve şema 24, protokol 21. Eski kayıtlar açılır. Eski istemci yeni sunucuya bağlanamaz ve bunu söyler.

## 4. Doğal başlangıçta ilk üretim (yalnız arayüz)

Stok, tesis, teknoloji eklenmedi. Yalnız saat ileri sarıldı. Nüfus 50.000; üç emir ilk saatte verildi.

| Dünya | Bileşen, saat | Yapısal alaşım, saat | Hafif alaşım, saat | Dokunuş | Açılan ekran |
|---|---:|---:|---:|---:|---:|
| Kara, mekanik | 33 | 73 | 753 | 127 | 40 |
| Sucul, mekanik | 33 | 73 | 713 | 121 | 38 |
| Kara, biyoorganik | 33 | 73 | 753 | 127 | 40 |

- Hafif alaşımın süresi dört araştırmadan gelir; hızlandırılmadı.
- Dokunuşların çoğu, ekrana günde bir bakıp önerileri uygulayan denemenin kendisidir; üretim için gereken komut sayısı 3 emir ve 2 – 3 öneridir.
- Biyoorganik mimaride tarifler mekanikle ortaktır; araç ve görünüş farklıdır. Süreler bu yüzden aynıdır.
- **Bu bir insan denemesi değildir.** Gerçek yeni oyuncu testi KOŞULMADI.

Arayüzsüz 12 doğal denemenin 10'u (3.000 ve 50.000 kişi, kara, sucul, bor kimyası) yapısal alaşım, bileşen ve hafif alaşımın üçünü de 45 gün içinde üretti; iki istisna 45 günde bitmedi. 60 güne uzatınca biri (bor kimyası) tamamladı, diğeri (kara 3.000, `b`) hafif alaşımın 49/50'sinde kaldı. Ham: `bench/loj11/a/`, `bench/loj11/c/mk60/`.

## 5. Üretim ve bekleme, LOJİSTİK-1 → LOJİSTİK-1.1

120 günlük doğal YZ kolonileri. Muhasebe her saat denetlendi.

| Koloni (tohum) | Çıkan t | Üretilen t | Bina emri p50/p95 saat | Araç emri p50/p95 saat | Araçla taşınan t | En büyük fark |
|---|---|---|---|---|---|---:|
| Kara 3.000 (f40-s) | 6.955 → 7.726 | 1.362 → 1.634 | 55/118 → 53/93 | 104/132 → 49/69 | 917 → 1.545 / 8.189 | 0 t |
| Kara 3.000 (l1-a) | 6.468 → 7.387 | 1.120 → 1.387 | 46/56 → 45/62 | 192/220 → 23/50 | 1.194 → 746 / 7.376 | 0 t |
| Kara 50.000 (k21) | 17.266 → 17.173 | 2.701 → 2.660 | 52/80 → 52/80 | 8/33 → 19/51 | 0 → 1.526 / 17.616 | 0 t |
| Kara 100.000 (l1-c) | 28.599 → 29.075 | 4.544 → 5.014 | 42/366 → 37/355 | 11/12 → 18/39 | 0 → 3.372 / 35.866 | 0 t |
| Kara 500.000 (t1-b) | 61.933 → 69.671 | 9.641 → 9.311 | 33/335 → 35/343 | 21/44 → 38/64 | 0 → 2.527 / 77.360 | 0 t |
| Sucul 3.000 (k21) | 7.011 → 7.794 | 1.579 → 1.737 | 45/56 → 46/66 | 95/155 → 30/87 | 927 → 870 / 7.872 | 0 t |
| Sucul 3.000 (l1-b) | 8.774 → 8.460 | 2.502 → 1.739 | 56/171 → 66/112 | 192/783 → 60/286 | 3.097 → 2.751 / 9.870 | 0 t |
| Sucul 50.000 (t1-b) | 14.283 → 16.637 | 2.607 → 3.596 | 51/80 → 53/94 | 20/27 → 15/43 | 0 → 1.799 / 20.313 | 0 t |
| Sucul 500.000 (l1-a) | 54.953 → 55.269 | 8.182 → 8.443 | 50/357 → 51/358 | 27/27 → 17/43 | 0 → 2.896 / 70.668 | 0 t |
| Bor kimyası 3.000 (e21) | 7.615 → 8.330 | 1.561 → 1.828 | 57/111 → 46/95 | 312/532 → 44/57 | 1.851 → 1.657 / 9.234 | 0 t |
| Bor kimyası 3.000 (l1-a) | 7.480 → 8.417 | 1.559 → 1.718 | 45/72 → 53/71 | 20/83 → 30/51 | 1.160 → 2.122 / 9.248 | 0 t |
| Bor kimyası 50.000 (k1-flow) | 17.605 → 17.820 | 2.681 → 2.774 | 70/81 → 70/83 | 16/27 → 16/41 | 734 → 2.252 / 20.572 | 0 t |

**Biyoorganik mimari** (ilk ölçüm, 40 gün; karşılaştırma tabanı yok):

| Koloni (tohum) | Çıkan t | Üretilen t | Bina p50/p95 | Araç p50/p95 | Araçla t | Teslim | Fark |
|---|---:|---:|---|---|---|---:|---:|
| Kara 3.000 (l1-a) | 6.976 | 1.029 | 55/76 | 35/44 | 0 / 7.100 | %99,7 | 0 t |
| Kara 50.000 (k21) | 13.376 | 1.893 | 37/78 | 22/33 | 0 / 12.829 | %100,0 | 0 t |
| Kara 500.000 (l1-a) | 37.604 | 5.873 | 49/367 | 31/38 | 0 / 45.677 | %100,0 | 0 t |
| Sucul 3.000 (l1-b) | 7.358 | 1.060 | 56/124 | 66/70 | 0 / 8.319 | %100,0 | 0 t |
| Sucul 50.000 (l1-a) | 12.368 | 1.745 | 41/75 | 34/34 | 0 / 13.412 | %100,0 | 0 t |
| Sucul 500.000 (l1-a) | 42.004 | 6.041 | 48/314 | 20/20 | 0 / 49.561 | %99,7 | 0 t |

Sucul 3.000 (`l1-b`) kolonisinde üretilen %30 azaldı: bileşen 396 → 181 t ve onun girdileri. 120. günün sonunda depodaki bileşen iki sürümde de 100 t; yani daha az üretildi çünkü daha az harcandı (§7).

**Araç emrinin bekleme süresi, 3.000 kişi, 60 gün (ortanca saat):**

| Koloni (tohum) | LOJİSTİK-1 | Şimdi | Biyoorganik |
|---|---:|---:|---:|
| Kara (f40-s) | 104 | 49 | 50 |
| Kara (l1-a) | 192 | 23 | 35 |
| Sucul (k21) | 95 | 30 | 24 |
| Sucul (l1-b) | 192 | 60 | 66 |
| Bor kimyası (e21) | 312 | 44 | — |
| Bor kimyası (l1-a) | 20 | 30 | — |

Aracın beklediği iş çoğunlukla sanayi işçisinin azlığıdır; bor `l1-a` kolonisinde ortanca 20 → 30 saat uzadı.

### Doğal 40 gün

| Koloni (tohum) | Üretilen t | Araçla t | Taşıyıcı | Bekleme p95 saat | Zorlanan saat | Taşıma, kişi-saat |
|---|---|---|---|---|---|---|
| Kara 3.000 (l1-a) | 1.120 → 1.181 | 1.194 → 635 | 2 → 1 | 8 → 10 | 347 → 384 | 21.080 → 29.080 |
| Kara 3.000 (l1-b) | 1.034 → 1.290 | 916 → 1.251 | 2 → 2 | 9 → 10 | 233 → 27 | 21.800 → 25.280 |
| Kara 50.000 (l1-a) | 1.950 → 2.039 | 0 → 455 | 0 → 1 | 1 → 2 | 0 → 0 | 62.540 → 58.020 |
| Kara 500.000 (l1-a) | 6.064 → 6.306 | 0 → 1.121 | 0 → 4 | 1 → 2 | 0 → 0 | 515.580 → 328.720 |
| Sucul 3.000 (l1-a) | 1.278 → 1.482 | 1.087 → 690 | 2 → 1 | 9 → 9 | 299 → 321 | 23.320 → 37.060 |
| Sucul 3.000 (l1-b) | 685 → 1.243 | 891 → 1.248 | 1 → 2 | 16,5 → 19 | 774 → 486 | 50.160 → 64.350 |
| Sucul 50.000 (l1-a) | 2.075 → 2.103 | 0 → 485 | 0 → 1 | 1 → 2 | 0 → 0 | 58.980 → 55.460 |
| Sucul 500.000 (l1-a) | 6.667 → 6.869 | 0 → 1.687 | 0 → 4 | 1 → 5 | 0 → 64 | 659.310 → 624.860 |
| Bor kimyası 3.000 (l1-a) | 1.367 → 1.540 | 1.000 → 1.855 | 2 → 3 | 25 → 19 | 899 → 529 | 68.620 → 47.660 |
| Bor kimyası 3.000 (l1-b) | 1.298 → 1.538 | 852 → 905 | 2 → 2 | 12 → 12 | 449 → 314 | 34.160 → 40.400 |
| Bor kimyası 50.000 (l1-a) | 2.303 → 2.050 | 460 → 0 | 3 → 0 | 15 → 3 | 321 → 0 | 145.140 → 125.320 |
| Bor kimyası 500.000 (l1-a) | 5.901 → 5.917 | 0 → 0 | 0 → 0 | 1 → 1 | 0 → 0 | 527.290 → 591.630 |
| Kara 3.000 (l1-a), **biyoorganik** | 1.029 | 0 | 0 | 19 | 508 | 50.810 |
| Kara 50.000 (k21), **biyoorganik** | 1.893 | 0 | 0 | 1 | 0 | 91.960 |
| Kara 500.000 (l1-a), **biyoorganik** | 5.873 | 0 | 0 | 1 | 0 | 601.940 |
| Sucul 3.000 (l1-b), **biyoorganik** | 1.060 | 0 | 0 | 38 | 707 | 93.370 |
| Sucul 50.000 (l1-a), **biyoorganik** | 1.745 | 0 | 0 | 2 | 0 | 83.560 |
| Sucul 500.000 (l1-a), **biyoorganik** | 6.041 | 0 | 0 | 1 | 0 | 614.610 |

"Zorlanan saat": taşıyıcıların yetişemediği saat sayısı.

## 6. Araç yatırımı: tahmin ve gerçek

60 günlük doğal koşular. "Gerçek", aracın o hızla bedelini kaç günde çıkaracağıdır.

| Koloni | Taşıyıcı | Araçla / ekiple t | Tahmin, gün | Gerçek, gün |
|---|---:|---|---|---|
| Kara 3.000 | 1 | 686 / 6.630 | 232 | 121 |
| Kara 50.000 | 1 | 546 / 13.901 | 110 | 146 |
| Kara 500.000 | 4 | 1.321 / 45.816 | 104, 104, 104, 104 | 166, 199, 249, 290 |
| Sucul 3.000 | 1 | 845 / 7.268 | 219 | 152 |
| Sucul 50.000 | 1 | 525 / 12.226 | 77 | 172 |
| Sucul 500.000 | 4 | 2.322 / 58.530 | 75, 75, 75, 75 | 87, 97, 110, 129 |
| Bor kimyası 3.000 | 3 | 2.022 / 7.126 | 213, 235, 235 | 305, 372, 353 |
| Bor kimyası 50.000 | 0 | 0 / 13.350 | — | — |
| Bor kimyası 500.000 | 0 | 0 / 44.056 | — | — |
| Kara 3.000, **biyoorganik** | 0 | 0 / 7.566 | — | — |
| Kara 50.000, **biyoorganik** | 0 | 0 / 13.727 | — | — |
| Kara 500.000, **biyoorganik** | 0 | 0 / 49.888 | — | — |
| Sucul 3.000, **biyoorganik** | 0 | 0 / 9.495 | — | — |
| Sucul 50.000, **biyoorganik** | 0 | 0 / 13.881 | — | — |
| Sucul 500.000, **biyoorganik** | 0 | 0 / 59.627 | — | — |

**İş ve maliyet, 60 gün** (mekanik; ton-km bin olarak):

| Koloni | Ekip ton-km | Ekip, kişi-saat | Araç ton-km | Araç yakıt ve aşınma, puan (kişi-saat karşılığı) |
|---|---:|---:|---:|---:|
| Kara 3.000 | 4.885 | 32.180 | 429 | 16 (787) |
| Kara 50.000 | 16.117 | 95.760 | 342 | 6 (319) |
| Kara 500.000 | 63.565 | 354.440 | 826 | 15 (755) |
| Sucul 3.000 | 5.794 | 37.960 | 575 | 16 (807) |
| Sucul 50.000 | 8.830 | 57.420 | 331 | 4 (193) |
| Sucul 500.000 | 152.043 | 846.700 | 2.190 | 36 (1.796) |
| Bor kimyası 3.000 | 8.146 | 49.480 | 1.655 | 99 (4.965) |
| Bor kimyası 50.000 | 22.611 | 127.560 | 0 | 0 (0) |
| Bor kimyası 500.000 | 138.688 | 720.040 | 0 | 0 (0) |

- **50 bin ve 500 binde araçların sıfır kalma nedeni:** eski kural yalnız ekipler yetişemeyince araç öneriyordu. Büyük kolonide ekip çok olduğu için bu hiç olmuyordu. Yeni kural maliyeti karşılaştırır.
- **Sorun: tahmin hâlâ iyimser.** Kara 500 binde 104 gün deniyor; gerçekte 166 – 290 gün. Sucul 500 binde 75 gün deniyor; gerçekte 87 – 129 gün. 3.000 kişilik kara ve sucul kolonide ise tahminden erken ödüyor. Nedeni, yoğun kazı bittikten sonra trafiğin beklenenden çabuk düşmesi. İlk sürüm çok daha kötüydü: aynı sucul kolonide 14 araç yapılıyor, sonuncular 200 günden geç ödüyordu.
- **Bor kimyalı 50.000 ve 500.000 kişilik `l1-a` kolonisinde araç alınmadı:** o yollarda hiçbir şablon bedelini 120 günde çıkarmıyor. Başka bir tohumda (`k1-flow`) araçlar 2.252 ton taşıdı.
- **Biyoorganik kolonide hiç taşıyıcı yapılmadı.** Canlı taşıyıcı 10 ton taşır (mekanik 20) ve biyokütle yer; ekiplerden ucuz çıkmıyor. Laboratuvarı ana komplekslerden 5 – 8 karo uzağa kurulunca standart şablon yükün yanına varamıyor bile. Sayıyı yükseltmek için denge değiştirilmedi; karar size bırakıldı (IND21-10).
- **YZ hava taşıyıcısını yine seçmedi.** Kara veya deniz yolu varken daha pahalı. Yalnız başka yol yoksa önerilir (testle doğrulandı).

## 7. Uzun koşular ve kök nedenler

Son oyun koduyla koşulanlar: 24 doğal akış × 40 gün, altı düzende 120 gün YZ, on düzende 365 gün (dördü kıtlık), M1 ve M7, sekiz doğal YZ dünyası × 60 gün, 6 biyoorganik düzende 365 gün. **Hepsinde kriz, eksi stok, çift teslim ve başlangıç kilidi 0.** 40 günlük akışlarda çıkan %−8…+12, üretilen %−2…+21; ilk ürün 4. saatte.

| 365 gün | Nüfus | Çıkan t | Üretilen t |
|---|---|---|---|
| Sucul 3.000 | 5.347 → 5.532 | 10.976 → 10.225 (−7%) | 3.056 → 2.202 (−28%) |
| Sucul 500.000 | 860.963 → 861.300 | 74.918 → 79.920 (+7%) | 11.042 → 11.889 (+8%) |
| Bor kimyası 50.000 | 127.180 → 127.180 | 30.875 → 32.830 (+6%) | 4.581 → 4.755 (+4%) |
| Kara 3.000 | 8.107 → 8.621 | 8.797 → 9.312 (+6%) | 2.182 → 2.374 (+9%) |
| Kara 50.000 | 163.426 → 163.410 | 40.330 → 40.403 (+0%) | 5.895 → 5.919 (+0%) |
| Kara 500.000 | 861.300 → 861.300 | 95.401 → 97.680 (+2%) | 14.606 → 15.066 (+3%) |
| Sucul 500.000, **kıtlık** | 861.300 → 853.942 | 50.505 → 48.982 (−3%) | 11.858 → 12.047 (+2%) |
| Bor kimyası 50.000, **kıtlık** | 127.180 → 127.167 | 24.095 → 25.283 (+5%) | 6.389 → 6.598 (+3%) |
| Kara 50.000, **kıtlık** | 163.426 → 163.410 | 11.247 → 11.239 (−0%) | 6.554 → 6.722 (+3%) |
| Kara 500.000, **kıtlık** | 861.300 → 872.430 | 35.834 → 35.489 (−1%) | 15.708 → 15.898 (+1%) |

**Biyoorganik mimari, 365 gün** (karşılaştırma tabanı yok; hepsinde kriz ve eksi stok 0, kaydedip açınca dünya aynı):

| Koloni | Nüfus | Çıkan t | Üretilen t |
|---|---:|---:|---:|
| Sucul 50.000 (k21) | 102.647 | 17.603 | 3.346 |
| Kara 3.000 (f40-s) | 8.533 | 9.995 | 2.465 |
| Kara 50.000 (k21) | 163.410 | 41.208 | 5.743 |
| Kara 500.000 (t1-b) | 861.300 | 96.689 | 15.239 |
| Sucul 50.000 (k21), **kıtlık** | 102.647 | 8.395 | 4.128 |
| Kara 50.000 (k21), **kıtlık** | 163.410 | 11.263 | 6.114 |

- **Sucul 3.000'de üretilen %28 az, nüfus %3 fazla.** Fark, daha az onarım bileşeni yapılmasından gelir (426 → 211 t). Araçlar daha az boş yol yapıyor.
- **YZ 120 günde %6 – %22 az üretiyor.** Aynı neden: eski kodda dolum için gidip gelen gözcüler bileşen tüketiyordu (bir devlette 482 bin km ve 442 bileşen; şimdi 41 bin km ve 0). Nüfus aynı, karo sayısı −%1…+%2.
- **Sucul 500 bin kıtlıkta −%33:** taban sürümdeki yüksek üretim, bu gözcü döngüsünün harcadığı bileşenlerden geliyordu. Gerçek bir kıtlık kaybı değildir.
- **Geniş kompleks 7 → 4 dünya:** dinlenen ve daha az çalışan tesisler daha az enerji ister, enerji kompleksi daha seyrek genişler. On iki dünyada modül sayısı −%1,3, üretim +%2,3. Eski sayıyı yakalamak için denge değiştirilmedi.

## 8. Kabulde bulunan ve düzeltilenler

1. **Yanlış etiket: "Bor (biyoorganik)".** LOJİSTİK-1 raporundaki ve bu paketin ilk ölçümlerindeki bor kolonileri biyoorganik değil, **mekanikti**; yalnız kimyaları farklıydı. Gerçek biyoorganik koşular bu pakette ilk kez yapıldı (§5 – §7) ve eski rapora düzeltme notu eklendi.
2. **Gereksiz araç alımı.** Depolar dolana kadar süren trafik kalıcı sayılıyordu (§6).
3. **Varamayacağı yola araç.** Öneri, aracın yerinden ulaşamayacağı yolları da sayıyordu.
4. **Boşa gidip gelen gözcüler.** Yakıtı yetmeyen gözcü sürekli eve dönüp bileşen harcıyordu.
5. **Yanlış gerekçe.** Geçici bir yığın ekipleri aşınca ekran "uygun hazır taşıyıcı yok" diyordu; oysa vardı, yalnız bedelini süresinde çıkarmıyordu. Artık gün sayısı yazıyor ve isterseniz yine de sipariş verebiliyorsunuz. Hatayı arayüz denemesi yakaladı; beklenti değiştirilmedi.
6. **Kararsız deneme.** Araç düzenleyicinin bir arayüz adımı, ekran o anda yenilenince düşüyordu. Yalnız denemenin kaydırma adımı düzeltildi; denetimler aynı.

## 9. Testler

- **vitest 1008/1008** (`8eaf7ff`; taban 972). Yeni: `l11make` (ayrıntı, nedenler, emirler), `l11rest` (işgücü aktarımı), `l11legs` (yatırım, çok durak, boş ve yıkılan depo, iptal, kayıt, gizlilik), `v2art` (resim önbelleği).
- **Arayüz e2e: 932/0.** Yeni bölüm `l11`: yedi durum.
- **Eski kayıtlar:** v1 – v23 arasındaki gerçek kayıt dosyaları açılıp denendi; stok ve yoldaki yük korundu.
- Ağ testleri aynı süreçte koşan sunucu ve istemciyle yapıldı; gerçek ağ KOŞULMADI.

**Değişen eski beklentiler** (denetlendi, gevşetme bulunmadı):
- Sürümler 23 → 24 ve 20 → 21.
- Ham madde artık emredilebilir; bunu yasaklayan beklenti değişti.
- Taşıyıcı önerisi düzenli yük ister; `l1haul` testleri bunu hazırlanmış düzenli yükle dener. Bir kerelik 300 ton için öneri **çıkmaması** ayrıca sınanır.
- `f40sim`: YZ emir sayısı YZ'nin kendi sınırıyla denetlenir.
- Hazırlanmış ve doğal testler ayrıdır; hazırlanan her şey testin içinde yazar.

## 10. Simülasyon adımı

| Dünya | Ortalama | Ortanca | p95 | % (ort. / ortanca / p95) |
|---|---|---|---|---|
| Oyuncu 500k | 0,0218 → 0,0216 | 0,0191 → 0,0202 | 0,0376 → 0,0398 | -1 / +6 / +6 |
| YZ 500k | 0,0336 → 0,0397 | 0,0250 → 0,0297 | 0,0886 → 0,1073 | +17 / +19 / +24 |
| YZ 50k | 0,0217 → 0,0270 | 0,0170 → 0,0215 | 0,0493 → 0,0635 | +29 / +24 / +39 |
| YZ 3k | 0,0147 → 0,0173 | 0,0126 → 0,0145 | 0,0295 → 0,0445 | +20 / +16 / +52 |
| 4 YZ 500k | 0,0626 → 0,0772 | 0,0456 → 0,0571 | 0,1675 → 0,2050 | +23 / +23 / +25 |
| 200 araç | 0,0914 → 0,0816 | 0,0890 → 0,0760 | 0,1369 → 0,1320 | -1 / +1 / -6 |
| 200 ayrı tasarım, 24 parça | 0,0847 → 0,0916 | 0,0835 → 0,0898 | 0,1194 → 0,1215 | +7 / +8 / +12 |

Milisaniye, 7 dönüşümlü çift, `4e934ea` ↔ `2a5bb26`; sonraki iki commit yalnız lojistik ekranını değiştirdi. % değerleri çiftlerin ortancasıdır. **YZ dünyalarında adım %17 – %29 (p95 %24 – %52) pahalı.** Nedeni ölçüldü: taşıyıcılar artık gerçekten yük taşıyor, her saat yol ve maliyet hesaplanıyor. Mutlak yük küçük: dört büyük YZ ile bile adım ortalama 0,08, p95 0,21 ms. Boş ve yüklü araç değerlerinin birbirini önbellekten atması da düzeltildi; sonuç birebir aynı, kazanç ölçüm gürültüsü içinde kaldı.

## 11. Çizim

**200 ayrı tasarımın hepsi aynı anda çizilirken** (ayrı çizim ölçümü, 5 dönüşümlü çift; taban `4e934ea`, yeni `1701038`, ms):

| Görünüm | Ortanca | p95 | İlk kare |
|---|---|---|---|
| Uzak, hareketli | 3,7 → 2,4 | 35,3 → 34,1 | 59,3 → 56,1 |
| Orta, hareketli | 27,9 → 19,5 | 50,9 → 43,9 | 62,2 → 58,6 |
| Yakın, hareketli | 53,0 → 38,0 | 103,3 → 64,3 | 137,6 → 134,5 |
| Yakın, duran | 20,6 → 11,0 | 95,8 → 62,5 | 130,1 → 79,7 |

Oyunun içindeki sahneler (5 dönüşümlü çift, ayrıntılı çizilen araç ortancasıyla; taban `07711c9`, yeni `2a5bb26`, "yakın" ve "yoğun şehir" satırlarında `613b68d`; çizim kodu üçünde de aynı):

| Sahne | Ortalama ms | % | p95 ms | % | FPS | Çizilen araç |
|---|---|---:|---|---:|---|---|
| 200 araç, uzak, 10x | 12,6 → 12,9 | +2 | 20,7 → 21,1 | +2 | 6,9 → 6,8 | 2 → 2 |
| 200 araç, orta, 10x | 15,4 → 15,3 | -1 | 30,2 → 28,1 | -7 | 5,9 → 6,2 | 2 → 2 |
| 200 araç, yakın, 10x | 20,4 → 19,3 | -5 | 52 → 42,2 | -19 | 4,7 → 5 | 0 → 0 |
| 200 araç, yakın, 1x | 17,1 → 15,2 | -11 | 27,2 → 24,7 | -9 | 4,5 → 4,8 | 0 → 0 |
| yoğun şehir, yakın, 10x | 20,1 → 17,4 | -14 | 46,9 → 42,3 | -10 | 4,8 → 5,1 | 0 → 0 |
| dağınık 200 araç, uzak, 10x | 22,3 → 21,6 | -3 | 39,1 → 34,7 | -11 | 5,7 → 6,1 | 8 → 7 |
| dağınık 200 araç, orta, 10x | 35,2 → 35,0 | -1 | 62,1 → 65,1 | +5 | 5 → 5,3 | 4 → 4 |
| dağınık 200 araç, yakın, 10x | 38,5 → 41,1 | +7 | 75,8 → 82,3 | +9 | 4,2 → 4,1 | 1 → 1 |

- **Oyun içi sahnelerde belirgin kazanç yok.** Ekrana 200 araç sığmıyor; en çok 9'u ayrıntılı çizildi, gerisi nokta veya görüş dışı. 200 farklı aracın sonucu yalnız yukarıdaki ayrı ölçümden gelir.
- "Dağınık, orta" sahnesinin ilk turu +%28 çıktı; iki yeni turda −%1 oldu, gürültü sayıldı. Ham verinin üçü de duruyor. ±%10 içindeki farklar bu makinede anlamlı değildir.
- Bu ortamda ekran kartı yok; mutlak süreler telefonu temsil etmez. Gerçek cihaz KOŞULMADI.
- **Bilinen görsel fark:** resmi henüz hazır olmayan araç en çok yaklaşık 25 kare boyunca ek dikiş ve süsleri olmadan görünür. Yerleşmiş görüntü eskisiyle aynı (bir sahnede en çok 62 bayt fark).

## 12. Görüntüler

`docs/screenshots/LOJISTIK-1.1/` (emülasyon).

| Konu | Görüntü |
|---|---|
| Kaynak ayrıntısı | [640](../screenshots/LOJISTIK-1.1/a1-steel-640x360.png) · [863](../screenshots/LOJISTIK-1.1/a1-steel-863x360.png) |
| Dört tarif, açık | [640](../screenshots/LOJISTIK-1.1/a2-steel-ways-640x360.png) · [863](../screenshots/LOJISTIK-1.1/a2-steel-ways-863x360.png) |
| Kilitli hafif alaşım | [640](../screenshots/LOJISTIK-1.1/a3-alloy-locked-640x360.png) · [863](../screenshots/LOJISTIK-1.1/a3-alloy-locked-863x360.png) |
| Bilinmeyen kaynak (nikel) | [640](../screenshots/LOJISTIK-1.1/a4-nickel-640x360.png) · [863](../screenshots/LOJISTIK-1.1/a4-nickel-863x360.png) |
| HUD %120 | [640](../screenshots/LOJISTIK-1.1/a5-hud120-640x360.png) · [863](../screenshots/LOJISTIK-1.1/a5-hud120-863x360.png) |
| Üretimi kapatma ve emir | [kapalı](../screenshots/LOJISTIK-1.1/a6-closed-863x360.png) · [emir](../screenshots/LOJISTIK-1.1/a7-order-863x360.png) |
| Eksik tesis, doğal başlangıç | [kara](../screenshots/LOJISTIK-1.1/b1-steel-order-land.png) · [sucul](../screenshots/LOJISTIK-1.1/b1-steel-order-sea.png) · [biyoorganik](../screenshots/LOJISTIK-1.1/b1-steel-order-bio.png) |
| Üretilen hafif alaşım | [kara](../screenshots/LOJISTIK-1.1/b2-alloy-made-land.png) · [sucul](../screenshots/LOJISTIK-1.1/b2-alloy-made-sea.png) · [biyoorganik](../screenshots/LOJISTIK-1.1/b2-alloy-made-bio.png) |
| Taşıyıcı önerisi ve kullanımı | [öneri](../screenshots/LOJISTIK-1.1/c1-offer-640x360.png) · [izin](../screenshots/LOJISTIK-1.1/c2-leave-640x360.png) · [kullanım](../screenshots/LOJISTIK-1.1/c3-used-640x360.png) · [bedelini çıkarmıyor](../screenshots/LOJISTIK-1.1/c4-slow-640x360.png) |
| Çok duraklı yol ve taşınan yük | [harita](../screenshots/LOJISTIK-1.1/d1-stops-map-863x360.png) · [liste](../screenshots/LOJISTIK-1.1/d2-stops-list-863x360.png) |

## 13. Açık sorunlar (KI-0079)
- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Kaynak ekranı, nedenler ve üretim yalnız emülasyonda denendi.
- Taşıyıcının geri ödeme tahmini iyimser: kara 500.000 kişide 104 gün deniyor, aynı hızla 166 – 290 gün sürüyor. İlk kazı döneminden sonra trafik beklenenden hızlı düşüyor (IND21-09).
- **Biyoorganik kolonide hiç taşıyıcı yapılmıyor.** Canlı taşıyıcı 10 ton taşır (mekanik 20) ve ton başına yaklaşık 44 kg biyokütle yer; ekiplerden ucuz değildir. Laboratuvarı ana komplekslerden 5 – 8 karo uzağa kurulunca standart şablon yükün yanına tek depoyla varamaz. Bir yıllık üretim mekanikle aynı düzeyde ama 3.000 kişilik sucul kolonide bekleme p95 19 → 38 saat. Denge kararı kullanıcınındır (IND21-10).
- Hafif alaşım doğal başlangıçta 700 – 1.100 saat sürüyor (dört araştırma). 12 doğal denemenin birinde (kara 3.000, `b`) 60 günde 50 tonun 49'u bitti.
- YZ doğal koşularda hava taşıyıcısı seçmedi.
- 200 farklı araç yakından çizilirken kare hâlâ ağır (yaklaşık 38 ms); hareketli ilk kare aynı kaldı (137,6 → 134,5 ms, ölçüm aralığı geniş). Resmi hazır olmayan araç yaklaşık 25 kare boyunca ek dikiş ve süsleri olmadan çizilir.
- YZ dünyalarında simülasyon adımı %17 – %29 pahalı (mutlak en çok 0,08 ms ortalama).
- Taşıma tek gezegen içindedir; gezegenler arası aktarma yoktur.

Sonraki paket: **BİLİM-1**, ardından BİLİM-2 → YÖRÜNGE-1 → UZAY-ARAÇ-1 → ASTEROİT → KOLONİ. Bu pakette başlatılmadı.

## 14. Saha kabul listesi (gerçek Android, yatay)
1. Hiç yardım almadan yapısal alaşım üretilebiliyor.
2. Hafif alaşımın neden kilitli olduğu ekrandan anlaşılıyor, "Araştır" çalışıyor.
3. Üst çubuk, stok listesi, maliyet ve eksik satırı aynı ayrıntıyı açıyor; "Geri" önceki ekrana dönüyor.
4. HUD %70, %100 ve %120'de hiçbir düğme kesilmiyor, ilk dokunuşta çalışıyor.
5. "Bir kez üret" emri tamamlanıyor; sıfır hedef üretimi durduruyor, "Otomatik" geri açıyor.
6. Eski kayıt "Devam Et" ile açılıyor; stok ve yoldaki yük aynı.
7. Taşıyıcı önerisi okunuyor; izin verilince araç yapılıp yük taşıyor, izin kapatılınca yeni araç yapılmıyor.
8. Uzak yolda araç durakta doluyor; durak boşsa neden yazıyor.
9. Kalabalık şehirde yakın görünümde takılma ve ısınma not ediliyor.
10. İki cihazla ağ oyununda rakip; stok, yük, durak ve yatırım iznini görmüyor.
