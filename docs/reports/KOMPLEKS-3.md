# KOMPLEKS-3 — Görsel kimlik, modüler mimari ve otomasyon · Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `2ff1549` (KOMPLEKS-2.1 teslimi).
**Test edilen oyun kodu: `dbb81c4`**; sonraki commit yalnız belge ve test kaydı ekler. **Rapor commit'i** kodu değiştirmez.
İstem: [prompts/KOMPLEKS-3.md](../prompts/KOMPLEKS-3.md) · Kararlar: DEC-0074 – DEC-0078.
Main merge, PR, deploy, Render değişikliği ve ücretli işlem **yok**. F7 ve kapsamlı bilim ağacı başlatılmadı. Android yalnız Chromium emülasyonu; **gerçek cihaz KOŞULMADI**. **Gerçek ağ KOŞULMADI**.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| K3-0 denetim | TAMAMLANDI | `3d79cae` | belgeler alındı, K2.1 tabanı ölçüldü |
| K3-1 ünite yönü | TAMAMLANDI | `07fbd3f` | birimler gittikleri yöne bakıyor |
| K3-1 keşif dengesi | TAMAMLANDI | `07fbd3f` | 393 saatlik örnek 135 saat; jeoloji ve rezerv aynı |
| K3-1 YZ derin maden | KISMEN | `8ba80af` | zincir yalıtım testinde tam; doğal koşularda galeri kurulduğu görülmedi, sucul koloni deniz dibini kazamıyor |
| K3-1 MP derin belirti | KISMEN | `8ba80af` | ağ görünümünde var, sızıntı testi geçti; gerçek ağ yok |
| K3-2 görsel kimlik katmanları | TAMAMLANDI | `92f3a09` | bağımsız eksenler, kalıcı ırk imzası, kayıt 16 |
| K3-3 doğal çevre | TAMAMLANDI | `ed1e6a1` | 28 büyüme biçimi, kara ve deniz dibi ayrı |
| K3-4 ırka özgü mimari | TAMAMLANDI | `f9f50cd` | iki ayrı geometri ailesi, ırka göre silüet, yabancı koloni |
| K3-5 fiziksel modüller | TAMAMLANDI | `f9f50cd` | 1/3/5/10/15 modülde büyüyen gövde |
| K3-6 otomasyon | TAMAMLANDI | `264786c`, `0672d7d` | 2–3 yuvaya büyüme, ortak bölge planı, 3k biyoorganik araçlar |
| K3-7 performans | KISMEN | `5a2e859` | emülasyonda ölçüldü; gerçek Android yok; simülasyon adımı %6 – 28 pahalı |
| K3-8 kabul | KISMEN | `5a2e859`, `216740d`, `0096b5e`, `0672d7d`, `dbb81c4` | otomatik testler geçti; gerçek Android ve gerçek ağ yok |
| K3-9 teslim | TAMAMLANDI | rapor commit'i | rapor, görüntüler, yol haritası |

## 2. Ne değişti

### Birimler ve keşif
- Birimin baktığı yön artık son gerçek hareketinden geliyor ve durunca korunuyor. Eski kod yönü yüzeye dik doğrultudan okuyordu; gezegenin bazı yerlerinde birim geri geri gidiyor görünüyordu.
- Otomatik keşif önce bilinen yüzey izlerine, sonra bilinmeyen zemine gider. Yeni maden eklenmedi, rezerv artırılmadı.

İlk yeni elementin bulunduğu saat, 12 tohum, ortanca (en geç):

| Başlangıç | K2.1 | K3 |
|---|---|---|
| sucul 500k | 235 (266) | 103 (183) |
| sucul 3k | 238 (533; bir dünyada hiç) | 144 (183) |
| kara 500k | 96 (223) | 56 (146) |
| kara 3k | 96 | 61 |
| bor 500k | 105 | 62 |
| bor 3k | 72 (228) | 62 (242) |

**Bedeli:** gözcüler daha uzağa gittiği için başta daha az karo analiz ediyor (3 dünyada 12 günde 17 – 27 → 13 – 20) ve erken araştırma puanı azalıyor (12. günde biyolojik + teknik toplam %8 – %15 az).

12 kara dünyasının 5'inde ve 12 sucul dünyanın 3'ünde yürüyerek ulaşılabilen yeni yüzey elementi yok; bu, seyrek jeolojinin sonucu ve değiştirilmedi.

### Yapay zekâ ve yeraltı
Bilinen yüzey madeni azalınca YZ sırayla araştırma, derin tarama, galeri ve yeraltı madeni ister. Her adım oyuncunun da verebildiği bir komuttur ve YZ yalnız kendi taramasını okur. Test, taranmamış cevheri değiştirince kararın değişmediğini doğrular.

### Görsel kimlik
Yapının görünümü birbirinden bağımsız katmanlardan oluşur: işlev, mekanik veya biyoorganik aile, baz element, çözücü, ırk imzası, yerel çevre ve modüller.
- Irk imzası beden planı, uzuv, simetri, örtü ve başlangıç gövdesinden türeyen tek sayıdır. Yapı kurulurken saklanır; kayıtta, yüklemede ve ağ görünümünde aynı kalır.
- Mimari aile pregame'de "Üretim ve mimari" ile seçilir. Üretim, kapasite, kadro ve maliyet bu seçimi mimari için okumaz.
- Eski kayıtlarda imza, sahibinin türünden eklenir.

### Doğal çevre
Karbon dünyalar dallı ve lifli, silisyum dünyalar kristal ve levha, bor dünyalar gözenekli ve zar benzeri yaşam taşır. Deniz dibinin kendi biçimleri var. Çözücü, sıcaklık, atmosfer ve dünya tohumu aynı baz elementli dünyaları da ayırır. Uydurma yaşamdır, bilimsel iddia yoktur. Rezerv, arazi ve inşaat kuralı değişmedi.

### Mimari ve modüller
- 18 modül türünün her biri iki ayrı çizime sahip: mekanikte panel, kafes, sondaj kulesi, reaktör, tank; biyoorganikte kabuk, kese, damar, kök sondajı, zar.
- Aynı türler tek banka hâlinde büyür. Bir modülü çıkarıp geri eklemek birebir aynı resmi verir.
- Yabancı koloni yerli zeminin üstünde soluk, getirilmiş bir yatakta durur; yerli doğa değişmez.
- 3 yuva, 5/10/15 kapasite, ayak izi ve inşaat kuralları aynı.

### Otomasyon
Genişlememenin kök nedenleri:
1. Varsayılan stok hedefi 3.000 ve 500.000 kişilik kolonide aynıydı; büyük koloni on binlerce boş işçiyle "ihtiyaç yok" diyordu. Hedefler artık nüfusla büyür, elle girilen hedef değişmez.
2. Her tam otomatik bölge yalnız kendi karosunu görüp yeni küçük kompleks kuruyordu. Artık zeminlerini birlikte planlar.
3. Yeni kompleksler komşusunun tek büyüme yuvasını alıyordu. Artık boş bırakılır.
4. Genişlik teknolojileri geç geliyordu. Dolu kompleksin yanında boş yer varsa öneriliyor.
5. Hizmet alan karolar dolunca elektrik isteyen yapı hiç kurulmuyordu. Artık önce hat çekiliyor.

**3k biyoorganik araç yokluğu:** mekanik koloni atölyeyle, biyoorganik koloni laboratuvarsız başlıyor. YZ laboratuvarı kursa da kadrosu 0 kalıyordu, çünkü boşta duran sanayi son işçileri tutuyordu. YZ artık laboratuvarı erken kurar ve araçlar büyüyene kadar bilime geçici öncelik verir. Kapsamlı araç sistemi gerekmedi. **Oyuncunun yönettiği küçük biyoorganik kolonide bilim önceliğini oyuncu vermelidir.**

### Kabul koşularının bulduğu gerileme (düzeltildi, `0672d7d`)
120 günlük doğal koşuda 500 binlik bir YZ kolonisi 24 – 44. günler arasında hiçbir şey kurmadı ve %3,7 az nüfusla bitirdi. Neden K3-1'di: YZ yeraltı zincirini 0. günde araştırmaya alıyor, laboratuvarsız kolonide bu yavaş araştırma karaya çıkma teknolojisini 21. günden 44. güne itiyordu. Zincir artık besin ve yer açma ihtiyaçlarından sonra ve yalnız laboratuvar varken başlıyor. Rafineri yeniden 22 – 24. günde kuruluyor. Kalıcı testi `k3auto` içinde.

### Test sırasında bulunan iki eski hata
- Pregame'de mimari üslup, tükenme, üretim ve başlangıç haritası satırları dokununca ayarı değiştiriyor, ama eski düğme seçili görünmeye devam ediyordu (`216740d`; `k3` testi denetliyor).
- Ekonomi panelinin inşa listesi, üstteki kartlara "sektör dolu" satırı eklenince bazen 47 px sıçrıyordu; yanlış karta dokunmaya yol açabilirdi. Panel artık okunan satırı yerinde tutuyor (`dbb81c4`; `android` testi denetliyor).

## 3. Kabul

| Kabul | Sonuç | Kanıt |
|---|---|---|
| Birim yönü: kara, deniz, farklı bölgeler, durma, dönüş | GEÇTİ | `k3face` |
| Keşif: 393 saatlik örnek, uç dünyalar | GEÇTİ | `k3explore`, `bench/k3/explore-*.json`, `flow-aquatic-500000-*.json` |
| YZ yeraltı zinciri ve bilgi sınırı | GEÇTİ (yalıtım testi) | `k3deep` |
| Ağ görünümünde sızıntı yok | GEÇTİ (bellek içi taşıma) | `k3signal`, `k3mark` |
| Mekanik ≠ biyoorganik: her işlev ve baz element | GEÇTİ | `k3arch` |
| Aynı biyokimyada dört beden planı, renksiz silüet | GEÇTİ | `k3arch`, [silüetler](../screenshots/KOMPLEKS-3/20-same-boron-four-peoples.png) |
| 1/3/5/10/15 modül, ekle, çıkar, büyüt | GEÇTİ | `k3arch`, `k3` |
| Ayak izi dışına ve komşu yuvaya taşma yok | GEÇTİ | `k3arch` |
| Yakın, orta, uzak; HUD %70/100/120; 640×360 ve 863×360 | GEÇTİ (emülasyon) | `k3`, `k21` |
| 24 doğal akış × 40 gün, %50/100/200 | GEÇTİ | `bench/k3/flow-*.json` |
| M1, M7, 120 gün YZ | GEÇTİ, §4'teki çekincelerle | `bench/k3-scenarios-*.json`, `ai120-*.json` |
| Otomasyon: 2–3 yuva, yıkım döngüsü yok, bütçe, işgücü | GEÇTİ | `k3auto`, `auto-*120-*.json` |
| v15 ve eski kayıtlar | GEÇTİ | `k3mark`, `k3` legacy, `k21` legacy (v1, v8, v11, v14) |
| Kayıt ve yüklemede aynı kimlik, modül ve resim | GEÇTİ | `k3` |
| Gerçek Android | **KOŞULMADI** | — |
| Gerçek ağ üzerinden çok oyunculu | **KOŞULMADI** | — |

Doğal akış, M1/M7 ve YZ koşularında stok, teknoloji veya sahiplik verilmez. `k3deep` yüzey yataklarını siler, `k3auto` yalıtım testleri kompleks ve teknoloji yerleştirir; `k3` arayüz testi 15 modüle çıkabilmek için iki teknoloji ve malzeme verir. Hepsi dosyalarında yazılıdır. `f50sim` testinde gözcünün bekleme süresi uzatıldı, çünkü keşif sırası değişti.

## 4. Testler ve ölçümler

- `npm run verify`: **72 dosya, 668/668**, çıkış 0 (`dbb81c4`; KOMPLEKS-2.1: 627).
- UI e2e, 12 bağımsız grup: **593 PASS / 0 FAIL** (`dbb81c4`; KOMPLEKS-2.1: 556). Ham: `e2e/results/ui-results.json`.
- **Önceki üç tam arayüz koşusu temiz değildi:**
  - `216740d`, 6 FAIL: `k2` 4 (başlangıç düzeni değişince testin dokunuşu yanlış komplekse gidiyordu; artık karo kartındaki düğmeyle açıyor), `f63` 2 (yavaşlayan makinede otomatik kalite renk derecelendirmeyi kapatıyordu; test kaliteyi sabitliyor). Test sorunları.
  - `0672d7d`, 1 FAIL: `k21` maden filtresi. Test, yüklü makinede kare çizilmeden bakıyordu; artık en çok 5 sn bekliyor. Test sorunu.
  - `ac533f7`, 1 FAIL: `android` inşa listesi. Gerçek hata, düzeltildi (§2). Test artık okunan satırın yerini ölçüyor; ham kaydırma değerinin de aynı kalması şartı kaldırıldı, çünkü üstteki içerik haklı olarak uzayabiliyor. Beş paralel yüklü koşuda 5/5 temiz.

### Doğal akışlar (40 gün, yalnız oyuncu komutları)
**24 akışın hepsinde** kriz, geçersiz durum, negatif stok ve defter uyuşmazlığı 0. Nüfus her başlangıçta K2.1 ile aynı.

| Başlangıç (%100) | Maden (t) K2.1 → K3 | Rafine (t) K2.1 → K3 | İlk yeni element (sa) K2.1 → K3 |
|---|---|---|---|
| kara 3k | 5.253 → 5.280 | 758 → 800 | 108 → 79 |
| sucul 3k | 5.035 → 5.035 | 810 → 810 | 173 → 135 |
| kara 50k | 6.369 → 9.960 | 966 → 1.510 | 108 → 79 |
| sucul 50k | 5.969 → 9.372 | 1.006 → 1.546 | 173 → 135 |
| kara 500k | 10.244 → 28.635 | 1.096 → 4.422 | 141 → 79 |
| sucul 500k | 7.564 → 16.114 | 796 → 4.030 | **393 → 135** |
| bor 50k | 5.978 → 9.502 | 954 → 1.507 | 120 → 85 |
| derin 50k | 5.785 → 9.253 | 830 → 1.364 | 105 → 71 |

- Üretim artışının nedeni nüfusla büyüyen stok hedefi. Hedefe gelince durur.
- **Aynı üretim rezervi daha hızlı tüketir.** Kara 500k'da 40 günde maden 2,8 katına çıktı. Uzun oyunda yeni yatak bulma ihtiyacı öne gelir; 120 gün üstü denenmedi.

### M1 ve M7 (30 gün)
| | M1 K2.1 | M1 K3 | M7 K2.1 | M7 K3 |
|---|---:|---:|---:|---:|
| Araçlı koloni | 11/12 | 12/12 | 2/4 | 4/4 |
| Araç | 22 | 24 | 4 | 8 |
| Kriz | 0 | 0 | 0 | 0 |
| Maden (t) | 94.250 | 197.447 | 28.416 | 36.955 |
| Keşfedilen / analizli karo | 400 / 534 | 399 / 544 | 177 / 176 | 175 / 157 |
| Araç yolu (km) | 300.818 | 365.270 | 41.889 | 130.692 |
| Bekleyen araç-saati | 107 | **375** | 7 | 0 |

- 3k biyoorganik: silisyum 0 → 2 araç (22.899 km), bor 0 → 2 araç (8.756 km).
- **Bekleyen araç-saati M1'de 3,5 katına çıktı** (107 → 375; 24 araç × 720 saatin %2,2'si). Araçlar %21 fazla yol yaptı, ikmal 53 → 90. İncelenen koloni limanda batarya bekliyordu; tek tohumda denendi, kök nedeni kapatılmadı. Yolda kalan araç yok.
- **Bor 3k kolonisi daha az rafine ediyor** (852 → 254 t): sıfır araçtan ikiye ve bilime işçi ayırıyor. Kriz ve kıtlık yok.
- Analizli karo M7'de %11 az.

### Yapay zekâ (120 gün, 3 tohum × 3 devlet, %50 ve %100 bolluk)
- Hiçbir koşuda kriz veya geçersiz durum yok. Her devlet K2.1'den fazla maden çıkardı (%17 – %64) ve fazla rafine etti.
- 9 devletin 8'inde nüfus K2.1 ile aynı veya biraz fazla. k1-flow · 2'de %100 bollukta %2,4 az (110.700 → 108.000), %50'de aynı. İki sürüm de aynı 14 karoluk adada yer sınırına dayanıyor; fark bir konut modülü.
- **Doğal koşularda galeri kurulmadı.** Yüzey madeni 120 gün yetti. Yeraltı zinciri yalnız yalıtım testinde görüldü.

### Otomasyon (120 gün, 8 doğal dünya)
| Dünya · otomasyonu yöneten | Yeni kompleks K2.1 → K3 | 2–3 yuvalık |
|---|---|---|
| kara 50k · oyuncu | 7 → 3 | 0 → 1 |
| kara 50k (ikinci tohum) · oyuncu | 3 → 2 | 0 → 1 |
| kara 500k · oyuncu | 8 → 4 | 0 → 1 |
| kara 500k · YZ | 12 → 17 | 3 → 4 (ikisi 3 yuvalık) |
| sucul 500k · oyuncu | 6 → 4 | 0 → 0 |
| sucul 50k · YZ | 7 → 4 | 2 → 0 |
| kara 3k · YZ | 2 → 1 | 0 → 1 |
| diğer 3k | değişmedi veya az | 0 |

Kendi kendine yıkım 0. Kara 500k YZ kolonisi 642.098 → 638.649 nüfusla bitiyor ve silikatı neredeyse tükeniyor (157 t): daha çok yapı kuruyor. **Büyüme ihtiyaca bağlı:** ihtiyacı olmayan koloni genişlemez, bu yüzden sucul dünyalarda geniş kompleks görülmedi. Dolu bir kompleksin genişlemesi ayrıca `k3auto` ile kilitli.

### Çizim ve hız A/B
`node e2e/ab.mjs`, K2.1 (`2ff1549`) ↔ K3, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, medyan. İki tur: ilkinde K2.1, ikincisinde K3 önce koştu. Ham: `bench/k3-ab/`.

| Sahne | Çizim ms, tur 1 | Çizim ms, tur 2 | FPS, tur 1 | FPS, tur 2 |
|---|---|---|---|---|
| high1x | 6,08 → 5,39 | 5,92 → 5,74 | 14,9 → 15,7 | 15,4 → 15,8 |
| near2400 | 10,95 → 11,51 | 18,15 → 16,73 | 7,1 → 6,8 | 5,1 → 5,5 |
| yoğun şehir, yakın | 10,91 → 11,29 | 15,06 → 16,18 | 7,1 → 6,9 | 5,7 → 5,4 |
| yoğun şehir, orta | 10,59 → 12,67 | 11,04 → 13,07 | 7,7 → 6,6 | 7,2 → 6,0 |
| stress10k | 15,64 → 15,38 | 15,78 → 14,99 | 6,4 → 6,6 | 6,5 → 6,1 |
| vehicles200 | 14,84 → 12,91 | 15,91 → 16,23 | 6,9 → 7,5 | 6,5 → 6,2 |
| maden katmanı, yakın | 12,47 → 12,12 | 13,90 → 16,75 | 6,7 → 6,7 | 6,0 → 5,4 |

- **Yoğun şehir, orta** iki turda da yavaş göründüğü için ayrıca incelendi: dengeli sırayla 8 tekrar **11,79 → 11,02 ms**, p95 22,3 → 19,6 ms, FPS 7,25 → 7,05 (`city1100-balanced.json`). İki sürüm kare başına aynı sayıda kompleks çizdi. Fark tekrarlanmadı, gerileme sayılmadı.
- Makine gürültülü: aynı derleme aynı sahnede 9,5 ile 17,7 ms arasında oynadı. **Hiçbir sahneden kesin kazanç veya kayıp çıkarılamaz.** Düşen tick yok.
- Tur 1 simülasyon hızlandırmasından önceki, tur 2 `216740d` derlemesiyle ölçüldü. Çizim kodu `0672d7d` ile aynı; o commit yalnız YZ araştırma sırasını değiştirir. `dbb81c4` yalnız ekonomi panelini değiştirir; ikisinde de A/B yinelenmedi.
- **Simülasyon adımı K2.1'den pahalı** (ms, 5 dönüşümlü tekrarın en iyisi, `dbb81c4`, `bench/k3-tick.tsv`): oyuncu 500k 0,0307 → 0,0342 (%11); YZ 3k 0,0183 → 0,0197 (%8); YZ 500k 0,0332 → 0,0352 (%6); YZ 50k 0,0177 → 0,0226 (%28). İlk hâli YZ'de %20 – 37 pahalıydı, sonuçları değiştirmeden hızlandırıldı. YZ 50k'da araçlar daha çok sürüyor. "Tick gerilemesi yok" şartı **karşılanmadı**; mutlak değer küçük, 10× hızda düşen tick yok.

## 5. Görüntüler
`docs/screenshots/KOMPLEKS-3/`. Hepsi emülasyon; 20–22 geliştirme sayfasından alınmış çizim karşılaştırmasıdır.

| Konu | Görüntü |
|---|---|
| Aynı bor biyokimyası, dört ırk, iki mimari, renksiz silüetler | [20](../screenshots/KOMPLEKS-3/20-same-boron-four-peoples.png) |
| Her işlev mekanik ve biyoorganik | [21](../screenshots/KOMPLEKS-3/21-mechanical-organic-by-function.png) |
| 1/3/5/10/15 modül | [22](../screenshots/KOMPLEKS-3/22-growth-1-3-5-10-15.png) |
| Doğa ve mimari, element ve çözücüye göre | [23](../screenshots/KOMPLEKS-3/23-nature-by-element.png) |
| Bor doğa, bor yerli, karbon yabancı koloni | [yakın](../screenshots/KOMPLEKS-3/31-boron-natives-carbon-colony-near.png), [orta](../screenshots/KOMPLEKS-3/31-boron-natives-carbon-colony-mid.png), [uzak](../screenshots/KOMPLEKS-3/31-boron-natives-carbon-colony-far.png) |
| Karbon-su kara | [yakın](../screenshots/KOMPLEKS-3/30-carbon-water-land-near.png), [orta](../screenshots/KOMPLEKS-3/30-carbon-water-land-mid.png), [uzak](../screenshots/KOMPLEKS-3/30-carbon-water-land-far.png) |
| Karbon-su deniz | [yakın](../screenshots/KOMPLEKS-3/30-carbon-water-sea-near.png), [orta](../screenshots/KOMPLEKS-3/30-carbon-water-sea-mid.png), [uzak](../screenshots/KOMPLEKS-3/30-carbon-water-sea-far.png) |
| Önce ve sonra, kara (aynı test sahnesi) | [önce](../screenshots/KOMPLEKS-3/40-land-near-before.png) → [sonra](../screenshots/KOMPLEKS-3/40-land-near-after.png); orta [önce](../screenshots/KOMPLEKS-3/40-land-mid-before.png) → [sonra](../screenshots/KOMPLEKS-3/40-land-mid-after.png) |
| Önce ve sonra, deniz altı | [önce](../screenshots/KOMPLEKS-3/40-subsea-near-before.png) → [sonra](../screenshots/KOMPLEKS-3/40-subsea-near-after.png); orta [önce](../screenshots/KOMPLEKS-3/40-subsea-mid-before.png) → [sonra](../screenshots/KOMPLEKS-3/40-subsea-mid-after.png) |
| Oyunda modül ekleme ve çıkarma, HUD %70/%120, v15 kaydı | [ui/](../screenshots/KOMPLEKS-3/ui/) |

31 numaralı sahne **görüntü için elle kuruldu**: kompleksler dolduruldu ve yarısı yabancı koloniye verildi. Doğal oyunda başka biyokimyalı koloni kurma yolu henüz yok (KI-0066, KI-0070).

## 6. Teknik borç ve açık kalanlar
1. **Gerçek Android KOŞULMADI** (KI-0001, KI-0063). **Gerçek ağ KOŞULMADI** (KI-0002).
2. Simülasyon adımı K2.1'den %6 – 28 pahalı (KI-0070).
3. M1'de araçların batarya bekleme süresi arttı (KI-0070).
4. Sucul YZ deniz dibinde derin maden kazamıyor (KI-0068).
5. Yürüyerek ulaşılabilen yeni yüzey elementi olmayan dünyalar var (KI-0069).
6. Erken araştırma puanı K2.1'den biraz az (KI-0069).
7. Kaydında 15'ten fazla modül olan eski komplekslerin fazlası yalnız panelde sayı olarak görünür.
8. Hibrit mimari, araç, gemi, şehir ve istasyon için katmanlar genişletilebilir, ama hiçbiri yeniden tasarlanmadı.

## 7. Saha kabulü (kullanıcıda)
Gerçek telefonda, yeni bir dünyayla:
- Pregame'de aynı ırkı bir kez mekanik, bir kez biyoorganik başlat: yapılar renge bakmadan ayrılıyor mu?
- Bir enerji kompleksine 1'den 5'e modül ekle: büyüme normal zoomda görünüyor mu?
- Karbon ve bor dünyalarının doğası, kara ve deniz dibi ayrılıyor mu?
- Birimler gittikleri yöne bakıyor mu?
- Tam otomatik bölgeyle 500 bin nüfusta kompleksler genişliyor mu, akıcılık yeterli mi?

**Sonraki bağımlılıklar (başlatılmadı):** gerçek Android ve ağ denemesi → fetih/devir (KI-0066), yabancı koloninin doğal oyunda görünmesi için → ayrı talimatla bilim ağacı ve F7.
