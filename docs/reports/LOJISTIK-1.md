# LOJİSTİK-1 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ARAÇ-TASARIM-3 (oyun kodu `a4fa8be`).
**Test edilen oyun kodu: `07711c9`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `a52f9e3`, B `ba213cf`, C `42cb9d7`, kabulde bulunan hataların düzeltmeleri `46c6c41` ve `07711c9`. A, B'den; B, C'den önce kendi kabulünü geçti ve gönderildi.
İstem: [prompts/LOJISTIK-1.md](../prompts/LOJISTIK-1.md) · Kararlar: DEC-0109, DEC-0110
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

> **Düzeltme (LOJİSTİK-1.1, 2026-12-24):** bu raporda "Bor (biyoorganik)" yazan bench kolonileri gerçekte **bor kimyalı ve mekanik** mimarilidir. Biyoorganik mimari burada yalnız arayüz denemelerinde koşuldu; gerçek biyoorganik uzun koşular [LOJISTIK-1.1](LOJISTIK-1.1.md) raporundadır.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A fiziksel stok, eski kayıtlar | TAMAMLANDI | `a52f9e3` | her ton tek yerde; bütün koşularda muhasebe farkı 0 t |
| B taşıma, otomasyon, YZ | TAMAMLANDI | `ba213cf`, `07711c9` | nihai emir taşımayı kendisi doğurur |
| B hava taşıması | KISMEN | `ba213cf` | çalışıyor; YZ doğal koşularda hiç seçmedi |
| C lojistik paneli ve harita | TAMAMLANDI (emülasyon) | `42cb9d7` | yerel stok, yoldaki yük, darboğaz ve çözümü |
| C ağ gizliliği, tekrar gelen emir | TAMAMLANDI (testte) | `42cb9d7` | rakip stok, yük ve rotayı görmez |
| C performans | KISMEN | `07711c9` | simülasyon adımı %16 – %36, harita çizimi en çok %7 pahalı; bütçe içinde (§10, §11) |
| Gerçek Android ve ağ kabulü | **KOŞULMADI** | — | §14'teki liste |

## 2. Ne değişti

**Stok artık bir yerde duruyor.** Her kompleksin kendi avlusu, her karonun kendi zemini veya deposu var. Aynı kompleksteki tesisler aynı depoyu kullanır. Gezegen toplamı yalnız göstergedir; ondan harcama yapılmaz.

**Malzeme yolda zaman geçiriyor.** Siz nihai emri verirsiniz. Şantiye, atölye ve tesisler eksiğini kendisi ister; yük ayrılır, taşınır, teslim edilir. Ek taşıma emri gerekmez.

**İki tür taşıyıcı var.** Her kolonide baştan yaya ekipler çalışır; yavaştır ve işçi harcar. Taşıyıcı araç üretirseniz uygun yükleri o alır. İlk taşıyıcıyı üretmek için taşıyıcı gerekmez.

**Yeni "Lojistik" sekmesi.** Seçili karoda ne olduğunu, yoldakileri, tahmini varışı ve sorunu gösterir: taşıyıcı yok, rota yok, depo dolu, enerji yok gibi. Çözüm varsa tek dokunuşla açılır. Otomatik varsayılandır; yarı otomatik, elle taşıma, kalıcı rota ve araç kilidi isteğe bağlıdır.

**Dolu depo malzeme yok etmiyor.** Eskiden taşan stok silinirdi; şimdi üretim yer açılana kadar bekler.

**Kayıt ve ağ.** Kayıt ve şema 23, protokol 20. Eski kayıtlar açılır; sığmayan eski stok "miras deposu" olarak görünür. Eski istemci yeni sunucuya bağlanamaz ve bunu açıkça söyler.

## 3. A: muhasebe

`başlangıç + gelen − kullanılan − kayıp = depoda + ayrılmış + yolda + araçta + şantiyede`. 12 kolonide 120 gün boyunca her saat denetlendi: **en büyük fark 0 t, kayıp 0 t.** Ham tablo bütün malzemelerle: [bench/loj1/c/books](../../bench/loj1/c/books/).

Kara 50.000 kişi (`k21`), 120. gün, ton. Yalnız sekiz ana malzeme satır olarak gösterildi; toplam hepsini kapsar:

| Malzeme | Başlangıç | + gelen | − kullanılan | − kayıp | = depoda | ayrılmış | yolda | araçta | şantiyede |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Silikat | 2.000 | 9.092 | 4.030 | 0 | 7.062 | 0 | 0 | 0 | 0 |
| Karbon | 200 | 1.856 | 1.024 | 0 | 1.032 | 0 | 0 | 0 | 0 |
| Demir | 800 | 3.014 | 1.234 | 0 | 2.580 | 0 | 0 | 0 | 0 |
| Bakır | 100 | 2.232 | 956 | 0 | 1.376 | 0 | 0 | 0 | 0 |
| Çelik | 150 | 1.194 | 656 | 0 | 688 | 0 | 0 | 0 | 0 |
| Tel | 60 | 548 | 263 | 0 | 345 | 0 | 0 | 0 | 0 |
| Bileşen | 0 | 200 | 28 | 0 | 172 | 0 | 0 | 0 | 0 |
| Silisyum | 0 | 1.039 | 523 | 0 | 516 | 0 | 0 | 0 | 0 |
| **Bütün malzemeler** | **3.310** | **20.000** | **9.185** | **0** | **14.125** | **0** | **0** | **0** | **0** |

Eski kayıtlar: v1 – v22 arasındaki 24 gerçek kayıt dosyası tek tek açılıp denendi. Aynı dosya her seferinde aynı dağılımı verir, ikinci geçiş hiçbir şeyi değiştirmez, toplamlar tutar.

## 4. Üretim ve bekleme, taban → LOJİSTİK-1

120 günlük doğal YZ kolonileri. "Araçla" sıfırsa bütün yükü ekipler taşıdı.

| Koloni (tohum) | Çıkan t | Üretilen t | Bina emri p50/p95 saat | Araç emri p50/p95 saat | Taşınan t (araçla) | En büyük fark |
|---|---|---|---|---|---|---:|
| Kara 3.000 (f40-s) | 6.846 → 6.955 | 1.181 → 1.362 | 50/70 → 55/118 | 33/61 → 104/132 | 7.354 (917) | 0 t |
| Kara 3.000 (l1-a) | 6.360 → 6.468 | 1.038 → 1.120 | 45/56 → 46/56 | 83/108 → 192/220 | 6.223 (1.194) | 0 t |
| Kara 50.000 (k21) | 17.227 → 17.266 | 2.675 → 2.701 | 45/78 → 52/80 | 19/35 → 8/33 | 17.915 (0) | 0 t |
| Kara 100.000 (l1-c) | 28.942 → 28.599 | 4.595 → 4.544 | 41/362 → 42/366 | 10/15 → 11/12 | 35.474 (0) | 0 t |
| Kara 500.000 (t1-b) | 69.177 → 61.933 | 9.336 → 9.641 | 26/348 → 33/335 | 21/58 → 21/44 | 95.724 (0) | 0 t |
| Sucul 3.000 (k21) | 6.939 → 7.011 | 1.328 → 1.579 | 49/55 → 45/56 | 3/70 → 95/155 | 6.811 (927) | 0 t |
| Sucul 3.000 (l1-b) | 7.616 → 8.774 | 1.481 → 2.502 | 55/89 → 56/171 | 270/333 → 192/783 | 9.929 (3.097) | 0 t |
| Sucul 50.000 (t1-b) | 14.247 → 14.283 | 2.559 → 2.607 | 50/76 → 51/80 | 19/27 → 20/27 | 16.049 (0) | 0 t |
| Sucul 500.000 (l1-a) | 37.635 → 54.953 | 7.968 → 8.182 | 41/361 → 50/357 | 27/27 → 27/27 | 71.544 (0) | 0 t |
| Bor (biyoorganik) 3.000 (e21) | 7.766 → 7.615 | 1.588 → 1.561 | 45/77 → 57/111 | 112/191 → 312/532 | 8.349 (1.851) | 0 t |
| Bor (biyoorganik) 3.000 (l1-a) | 7.077 → 7.480 | 1.314 → 1.559 | 45/58 → 45/72 | 28/121 → 20/83 | 8.113 (1.160) | 0 t |
| Bor (biyoorganik) 50.000 (k1-flow) | 17.092 → 17.605 | 2.598 → 2.681 | 45/73 → 70/81 | 16/27 → 16/27 | 19.892 (734) | 0 t |

- **Teslim oranı:** ayrılan yükün tamamı teslim edildi (%100). En uzun süren yük 15 – 99 saat sürdü.
- **Küçük kolonide araç daha geç bitiyor.** 3.000 kişilik altı koloninin dördünde ortanca süre uzadı: 33 → 104, 83 → 192, 3 → 95 ve 112 → 312 saat. İkisinde kısaldı. En yavaş koloninin (`e21`) emirleri tek tek izlendi: bekleme taşımadan değil, sanayi işçisi eksiğinden ve sıradan geliyor. Taşıma ekipleri ve şantiyeler aynı az sayıda işçiyi kullanır. Yol haritasında IND21-05.
- **50.000 ve üstünde** araçların ortanca süresi en çok 1 saat uzadı ya da kısaldı.
- **Kara 500 binde** çıkarılan maden %10 az (69.177 → 61.933 t), üretilen %3 fazla. 40 günlük akışlarda da çıkarılan %13 az.
- **Kontrol, tek karo** (taşınacak yer yok, diğer karolar baştan bırakıldı): çıkarılan maden aynı, üretilen %0 – 3 az. Fark, ham maddenin karo zemininden kompleks avlusuna alınmasından gelir.

### Doğal 40 gün (YZ yönetir), son kod

| Koloni (tohum) | Üretilen t | Taşınan t (araçla) | Taşıyıcı | Bekleme p50/p95 saat | Zorlanan saat | Taşıma işgücü, kişi-saat |
|---|---|---|---:|---|---:|---:|
| Kara 3.000 (l1-a) | 996 → 1.120 | 8.412 (1.194) | 2 | 2/8 | 347 | 21.080 |
| Kara 3.000 (l1-b) | 1.012 → 1.034 | 8.037 (916) | 2 | 3/9 | 233 | 21.800 |
| Kara 50.000 (l1-a) | 1.908 → 1.950 | 17.599 (0) | 0 | 0/1 | 0 | 62.540 |
| Kara 500.000 (l1-a) | 6.022 → 6.064 | 57.923 (0) | 0 | 0/1 | 0 | 515.580 |
| Sucul 3.000 (l1-a) | 1.138 → 1.278 | 8.553 (1.087) | 2 | 5/9 | 299 | 23.320 |
| Sucul 3.000 (l1-b) | 861 → 685 | 8.534 (891) | 1 | 6/16,5 | 774 | 50.160 |
| Sucul 50.000 (l1-a) | 2.153 → 2.075 | 17.565 (0) | 0 | 0/1 | 0 | 58.980 |
| Sucul 500.000 (l1-a) | 6.668 → 6.667 | 66.263 (0) | 0 | 0/1 | 0 | 659.310 |
| Bor (biyoorganik) 3.000 (l1-a) | 1.164 → 1.367 | 10.258 (1.000) | 2 | 13/25 | 899 | 68.620 |
| Bor (biyoorganik) 3.000 (l1-b) | 1.154 → 1.298 | 10.357 (852) | 2 | 2/12 | 449 | 34.160 |
| Bor (biyoorganik) 50.000 (l1-a) | 2.047 → 2.303 | 21.009 (460) | 3 | 0/15 | 321 | 145.140 |
| Bor (biyoorganik) 500.000 (l1-a) | 5.974 → 5.901 | 51.080 (0) | 0 | 0/1 | 0 | 527.290 |

"Zorlanan saat": taşıyıcıların yetişemediği saat sayısı. İşgücü bedeli büyük kolonide de küçük: kara 50 binde ortalama 65 kişi.

### İlk üretim

Tabanda ilk ürün çoğu dünyada 1. – 2. saatte, şimdi **4. saatte** çıkıyor; ham madde önce tesise taşınır. Kara 3.000'in iki tohumunda ilk ürün iki sürümde de geç: 76. ve yaklaşık 245. saat. Başlangıç kilidi yok.

## 5. Uzun koşular, taban → LOJİSTİK-1

50 koşunun hepsi bitti: **kriz 0, eksi stok 0, geçersiz durum 0**; 365 günlük on koşu, kaydedilip yüklenince aynı sonucu verdi. Ham: [bench/loj1/c](../../bench/loj1/c/).

| 365 gün | Nüfus | Çıkan t | Üretilen t |
|---|---|---|---|
| Sucul 3.000 | 5.331 → 5.347 | 9.835 → 10.976 (+12%) | 1.948 → 3.056 (+57%) |
| Sucul 500.000 | 856.332 → 860.963 | 79.189 → 74.918 (−5%) | 11.571 → 11.042 (−5%) |
| Bor (biyoorganik) 50.000 | 127.167 → 127.180 | 30.007 → 30.875 (+3%) | 4.262 → 4.581 (+7%) |
| Kara 3.000 | 8.064 → 8.107 | 8.757 → 8.797 (+0%) | 2.041 → 2.182 (+7%) |
| Kara 50.000 | 163.442 → 163.426 | 40.421 → 40.330 (−0%) | 5.856 → 5.895 (+1%) |
| Kara 500.000 | 861.300 → 861.300 | 97.395 → 95.401 (−2%) | 14.241 → 14.606 (+3%) |
| Sucul 500.000, **kıtlık** | 854.709 → 861.300 | 32.180 → 50.505 (+57%) | 17.712 → 11.858 (−33%) |
| Bor (biyoorganik) 50.000, **kıtlık** | 127.167 → 127.180 | 24.161 → 24.095 (−0%) | 4.672 → 6.389 (+37%) |
| Kara 50.000, **kıtlık** | 163.442 → 163.426 | 11.240 → 11.247 (+0%) | 6.583 → 6.554 (−0%) |
| Kara 500.000, **kıtlık** | 861.300 → 861.300 | 38.325 → 35.834 (−6%) | 16.387 → 15.708 (−4%) |

- **Sucul 500 bin, kıtlık: üretilen %33 az** (17.712 → 11.858 t), çıkarılan %57 fazla. Dönem sonu stoku ve nüfus aynı kaldı; ancak çelik 18, tel 24 saat sıfıra indi (tabanda hiç inmemişti). Nedeni kanıtlanmadı.
- **YZ, 120 gün:** üretilen %12 – %36 fazla, nüfus aynı.
- **24 doğal akış, 40 gün:** çıkarılan %−13 – +8, üretilen %−3 – +3, nüfus aynı.
- **M1 ve M7** tamamlandı.

## 6. YZ

- 8 doğal koşu, 24 YZ, 60 gün: bilinen sektör 922 → 921; keşif yavaşlamadı.
- YZ taşıyıcısını oyuncunun kurallarıyla ve bedeliyle üretir. Küçük kolonilerde 1 – 3 taşıyıcı yaptı; büyüklerde ekipler yetti.
- **YZ hiçbir doğal koşuda hava taşıyıcısı seçmedi.** Kural, yerdeki en iyi seçenekten %25 fazla iş ister. Zorla çeşitlilik eklenmedi.

## 7. Oyuncunun yükü

| Aynı araç emri, 863×360 | Taban | LOJİSTİK-1 |
|---|---:|---:|
| Dokunuş | 2 | 2 |
| Açılan panel | 1 | 1 |
| Verilen komut | 1 | 1 |
| Ek taşıma emri | 0 | **0** |
| Aracın hazır olması | 10 saat | **27 saat** |

Süre farkı gerçek: denemede malzeme başka karoya kondu ve 16 saat yol aldı. Emir ekranı artık bunu baştan söyler (tahmin 28 saat, gerçek 27).

## 8. Kabulde bulunan ve düzeltilen hatalar

1. **Mahsur kalan yük.** Kıtlıkta kara 50 bin kolonisinin nüfusu 163.442 yerine 124.200'de kaldı. Hedefe varan taşıyıcı, dönüş yakıtı yetmediği için boşaltmadan "yakıt bitti" oluyordu; konut emri o 20 tonu sonsuza dek bekliyordu. Araç artık önce boşaltır; yolda kalırsa yükü başkası alır ya da sipariş 24 saat sonra yeniden malzeme ister. Yeni koşu: 163.426.
2. **Boş bekleyen inşaat ekibi.** Malzemesi yolda olan şantiye 200 işçiyi günlerce tutuyordu. Artık ekip, malzemeden 2 saat önce toplanır.
3. **Hiç dolmayan iskele.** Bir seferlik bataryayı bir arada bulamayan depo yardım göndermiyordu; artık parça parça gönderir.
4. **Gizlenen yol süresi.** Emir ekranı taşımayı saymıyordu (12 saat yazıp 27 saat sürüyordu).
5. **Geç başlayan üretim.** Tesisler ilk ham maddeyi 6. saatte istiyordu; şimdi ilk saatte ister.

## 9. Testler

- **vitest 972/972** (`07711c9`; taban 893). Yeni: `l1stores` (stok, 24 eski kayıt), `l1haul` (taşıma, aksilikler, oyuncu, YZ), `l1view` (panel, gizlilik, tekrar gelen emir).
- **Arayüz e2e: 897 geçti, 0 hata, 18 bağımsız bölüm**. Yeni bölüm `l1`: sekiz durum; kara, sucul, hava ve biyoorganik taşıma dahil.
- Ağ testleri aynı süreçte koşan sunucu ve istemciyle yapıldı; gerçek ağ KOŞULMADI.

**Değişen eski testler** (bilerek, hepsi):
- Stok hazırlayan testler malzemeyi artık bir depoya koyar (`tests/stock.ts`); sürüm beklentileri 22 → 23.
- Yolda olan malzeme beklentileri: başka karoya giden iş malzemesini bekler; sahipsiz karodan dönen malzeme depoya yürür.
- `v1design`, `v2design`, `v3balance`: eski kayıttaki boş taşıyıcılar artık yük taşıdığı için testte kilitlenir; yeni nesne numaraları kayar.
- `k3auto`: 50 bin kişilik bir dünya artık 70 günde geniş kompleks yapmıyor. On iki doğal dünyada genişleyen sayısı **7 → 4** ([liste](../../bench/loj1/c/widening.txt)); beklenti, iki sürümde de genişleyen dünyaya taşındı.
- `f40sim`: YZ sırasındaki emir sayımı gövdesini bekleyen modülleri saymaz, sınır 3 yerine 2.
- `close-06` e2e malzemenin gelmesini en çok 72 saat bekler.

## 10. Simülasyon adımı

Taban `a4fa8be` ↔ `07711c9`, 5 dönüşümlü çift, tick başına ms. Ham: `bench/loj1/c/tick-ab.tsv`.

| Dünya | Ortalama | Ortanca | p95 | % (ort. / ortanca / p95) |
|---|---|---|---|---|
| Oyuncu 500k | 0,0115 → 0,0142 | 0,0094 → 0,0116 | 0,0188 → 0,0261 | +22 / +23 / +38 |
| YZ 500k | 0,0182 → 0,0210 | 0,0128 → 0,0156 | 0,0493 → 0,0545 | +16 / +23 / +11 |
| YZ 50k | 0,0115 → 0,0136 | 0,0088 → 0,0110 | 0,0271 → 0,0297 | +19 / +24 / +12 |
| YZ 3k | 0,0067 → 0,0091 | 0,0051 → 0,0076 | 0,0133 → 0,0162 | +36 / +49 / +23 |
| 4 YZ 500k | 0,0320 → 0,0381 | 0,0215 → 0,0281 | 0,0905 → 0,0979 | +19 / +32 / +8 |
| 200 araç | 0,0470 → 0,0561 | 0,0448 → 0,0532 | 0,0599 → 0,0701 | +17 / +15 / +17 |
| 200 ayrı tasarım, 24 parça | 0,0495 → 0,0580 | 0,0481 → 0,0568 | 0,0569 → 0,0652 | +17 / +19 / +13 |

**Bütün dünyalar pahalandı:** ortalamada %16 – %36, mutlak olarak 0,002 – 0,009 ms. Bedel, her saat yapılan depo hesabı ve taşıma planından gelir. İlk ölçüm daha kötüydü (3k kolonide +%52); hesaplar sadeleştirildi ve sonuçların birebir aynı kaldığı üç dünyada 30 günle doğrulandı. 10x hızda bile adım bütçesinin çok altındadır.

Planlayıcı her adımda değil, saatte bir çalışır. Saatte en çok 24 yeni yük planlar ve araçlar için en çok 12 yola bakar; bütün karo çiftleri taranmaz.

## 11. Çizim

`a4fa8be` ↔ `07711c9`, `node e2e/ab.mjs`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, sahne başına 5 dönüşümlü tekrar, tekrarların ortancası, ms. **Gerçek cihaz değildir.** Ham: `bench/loj1/c/ab/`.

| Sahne | Ortalama | % | p95 | % | FPS |
|---|---|---:|---|---:|---|
| 200 araç, uzak, 10x | 6,9 → 7,3 | +6 | 9,3 → 10,2 | +10 | 12,0 → 11,5 |
| 200 araç, orta, 10x | 8,2 → 8,5 | +3 | 14,0 → 13,9 | −1 | 9,9 → 9,5 |
| 200 araç, 24 parça, orta, 10x | 8,5 → 9,1 | +7 | 15,0 → 14,6 | −3 | 9,3 → 8,9 |
| 200 araç, yakın, 10x | 10,5 → 11,1 | +6 | 21,7 → 21,3 | −2 | 7,4 → 7,3 |
| 200 araç, yakın, 1x | 8,5 → 8,8 | +3 | 11,0 → 11,5 | +5 | 7,2 → 7,1 |
| doğal koloni, 500k, 10x | 6,8 → 7,2 | +6 | 11,6 → 12,7 | +9 | 10,0 → 9,8 |
| yoğun şehir, orta, 10x | 6,8 → 7,2 | +6 | 11,7 → 12,6 | +8 | 10,0 → 9,7 |
| yoğun şehir, yakın, 10x | 9,2 → 9,3 | +1 | 19,0 → 18,4 | −3 | 7,6 → 7,6 |
| dağınık 200 araç, uzak, 10x | 10,9 → 11,4 | +4 | 15,7 → 17,6 | +12 | 10,1 → 9,8 |
| dağınık 200 araç, orta, 10x | 17,4 → 17,5 | +1 | 28,9 → 28,6 | −1 | 7,8 → 7,8 |
| dağınık 200 araç, yakın, 10x | 21,3 → 21,2 | −1 | 42,3 → 38,5 | −9 | 6,3 → 6,2 |
| dağınık 200 araç, orta, 1x | 11,8 → 12,0 | +2 | 23,2 → 27,2 | +17 | 8,3 → 8,3 |

**Harita çizimi biraz pahalandı:** ortalama %−1 – +7, p95 %−9 – +17. Hiçbir sahnede adım atlanmadı. En yüksek p95 artışı dağınık, orta, 1x sahnesindedir (23,2 → 27,2 ms); tekrar aralıkları orada örtüşüyor (22 – 26 ve 23 – 33).

**200 farklı tasarımın hepsi aynı anda ekranda** (oyunsuz yapay sahne, her karede 200 araç çizilir, `e2e/crowd.bench.mjs`, 5 tekrar, işlemci yavaşlatılmadan, ms). İlk kare boş önbellek, ortanca dolan önbellektir:

| Boy | Ortanca | p95 | İlk kare |
|---|---|---|---|
| uzak, 11 px | 3,5 → 3,5 | 32,0 → 33,0 | 50,1 → 53,1 |
| orta, 18 px | 26,7 → 26,8 | 49,5 → 49,9 | 58,2 → 58,2 |
| yakın, 32 px | 44,9 → 45,2 | 100,1 → 100,8 | 124,0 → 137,8 |
| yakın, duran | 19,3 → 19,5 | 90,5 → 93,0 | 116,6 → 117,3 |

Araç çiziminde güvenilir fark yok. Oyun haritasındaki sahnelerde 200 araç dünyada bulunur, ekrana yalnız görüş alanındakiler düşer; bu sahnelerde çizilen araç sayısı bu pakette yeniden sayılmadı (ARAÇ-TASARIM-3 ölçümü: uzakta 8 – 9, yakında 1).

## 12. Görüntüler

`docs/screenshots/LOJISTIK-1/` (emülasyon). Araç, araştırma ve stok bu sahnelerde hazır verildi; taşıma oyunun kendisidir.

| Konu | Görüntü |
|---|---|
| Otomatik üretim emri | [863×360](../screenshots/LOJISTIK-1/a1-order-863x360.png) |
| Panel, HUD %70 / %100 / %120 | 640×360: [70](../screenshots/LOJISTIK-1/b1-panel-hud70-640x360.png) [100](../screenshots/LOJISTIK-1/b1-panel-hud100-640x360.png) [120](../screenshots/LOJISTIK-1/b1-panel-hud120-640x360.png) · 863×360: [70](../screenshots/LOJISTIK-1/b1-panel-hud70-863x360.png) [100](../screenshots/LOJISTIK-1/b1-panel-hud100-863x360.png) [120](../screenshots/LOJISTIK-1/b1-panel-hud120-863x360.png) |
| Yarı otomatik ve elle | [yarı](../screenshots/LOJISTIK-1/b2-semi-863x360.png) · [elle](../screenshots/LOJISTIK-1/b3-by-hand-863x360.png) |
| Haritada yollar | [640](../screenshots/LOJISTIK-1/b4-map-ways-640x360.png) · [863](../screenshots/LOJISTIK-1/b4-map-ways-863x360.png) |
| Yük araçta | [kara](../screenshots/LOJISTIK-1/c1-aboard-land-863x360.png) · [sucul](../screenshots/LOJISTIK-1/c1-aboard-sea-863x360.png) · [hava](../screenshots/LOJISTIK-1/c1-aboard-air-640x360.png) · [biyoorganik](../screenshots/LOJISTIK-1/c1-aboard-land-bio-640x360.png) |
| Araçla giden yol, panelde | [kara](../screenshots/LOJISTIK-1/c2-lane-land-863x360.png) · [sucul](../screenshots/LOJISTIK-1/c2-lane-sea-863x360.png) · [hava](../screenshots/LOJISTIK-1/c2-lane-air-640x360.png) · [biyoorganik](../screenshots/LOJISTIK-1/c2-lane-land-bio-640x360.png) |
| Darboğaz: taşıyıcı yetmiyor, depo dolu | [taşıyıcı](../screenshots/LOJISTIK-1/d1-carriers-short-640x360.png) · [depo](../screenshots/LOJISTIK-1/d2-depot-full-640x360.png) |

## 13. Açık sorunlar (KI-0078)
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Panel, harita ve taşıma yalnız emülasyonda denendi.
- 3.000 kişilik kolonilerde araç emri çoğunlukla geç bitiyor (altı koloninin dördünde ortanca 33 → 104, 83 → 192, 3 → 95, 112 → 312 saat). Sanayi, taşıma ve şantiye aynı az işçiyi paylaşır (IND21-05).
- Sucul 3.000 kişilik bir kolonide (`l1-b`) ilk 40 günde üretilen ürün %20 az; 120 günde fark kapanıyor.
- Sucul 500.000 kişide kontrollü kıtlıkta bir yılda üretilen ürün %33 az; çelik 18, tel 24 saat sıfıra indi. Nedeni kanıtlanmadı.
- Kara 500.000 kişide çıkarılan maden %10 – %13 az; üretilen ürün aynı.
- Otomasyon daha seyrek geniş kompleks yapıyor: on iki doğal dünyanın yedisi yerine dördünde.
- Taşıyıcı yol üstünde yakıt almaz; bir depoyla gidip dönebildiği karolara çalışır (hazır uzun menzilli şablonla yaklaşık 4 karo). Ötesini ekipler taşır (IND21-07).
- YZ doğal koşularda hava taşıyıcısı seçmedi.
- Simülasyon adımı tabana göre ortalama %16 – %36 pahalı (0,002 – 0,009 ms; 5 çift).
- Harita çizimi ortalama en çok %7, p95 en çok %17 pahalı; 200 ayrı tasarımın birlikte çiziminde fark yok.
- Taşıma tek gezegen içindedir; gezegenler arası aktarma yoktur.

Açık tutulan bağımlılıklar: metan, fosfat ve cüruf (IND21-06), ileri malzemeler (VDES-07, IND2-08, IND2-10), bilim, yörünge ve uzay araçları (VDES-05), asteroit (AST-01 – AST-04), koloni. Gezegenler arası taşıma yoktur.

## 14. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; toplam stok aynı, varsa "miras deposu" görünüyor.
2. Araç emri iki dokunuşla veriliyor, taşıma için başka hiçbir şey yapılmadan tamamlanıyor.
3. Lojistik sekmesi HUD %70, %100 ve %120'de okunuyor, yazılar kesilmiyor.
4. Karo düğmeleri, süzgeç ve "Otomatik / Yarı / Elle" ilk dokunuşta çalışıyor.
5. Haritada yük simgesi ve ince yol çizgisi gerçekten giden yükü izliyor.
6. Depo dolunca üretim bekliyor, neden yazıyor; yer açılınca kendiliğinden sürüyor.
7. Taşıyıcı kilitlenince otomasyon ona dokunmuyor; kilit açılınca yeniden çalışıyor.
8. Yük yoldayken uygulama kapatılıp açılıyor; yük aynı yerden devam ediyor.
9. İki cihazla ağ oyununda rakip; stok, yük ve rota görmüyor, yalnız aracın kendisini görüyor.
10. 20 dakika çok kompleksli oyunda takılma ve ısınma not ediliyor.
