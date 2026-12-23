# KOMPLEKS-2.1 — Doğal jeoloji, görsel maden katmanı ve maden bolluğu · Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `4dffe84` (KOMPLEKS-2 teslimi, test kodu `3de3410`).
**Test edilen kod: `d5c7959`** (UI e2e; `npm run verify` yalnız test süresi sınırının değiştiği `0aeb9a1`'de, §4). Doğal akışlar, M1/M7 ve 120 günlük YZ koşuları `081cae8` simülasyonunda yinelendi: 32 sonuç dosyası önceki koşuyla birebir aynı; sonrasında simülasyon değişmedi. 30 günlük YZ ve jeoloji ölçümleri `b14d17e` kodundan. **Rapor commit'i** kodu değiştirmez.
İstem: [prompts/KOMPLEKS-2.1.md](../prompts/KOMPLEKS-2.1.md) · Tasarım: [DEPOSIT_GEOMETRY_AND_MINERAL_VISUALS](../design/DEPOSIT_GEOMETRY_AND_MINERAL_VISUALS.md) · Kararlar: DEC-0067 – DEC-0073.
Main merge, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **KOMPLEKS-3 ve F7 başlatılmadı.** Android yalnız Chromium emülasyonu; **gerçek cihaz KOŞULMADI**.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| K21-0 denetim, taban | TAMAMLANDI | `37141bb` | eski dünyalarda boş karo yoktu; taban ölçüldü |
| K21-1 jeoloji, pregame, başlangıç rezervi | TAMAMLANDI | `37141bb`, `b14d17e` | seyrek damarlar, %50–200 ayarı, başlangıç tabanı, kayıt v15 |
| K21-2 derinlik bilgisi, görsel | TAMAMLANDI | `0f643ec` | etiketsiz normal görünüm, maden katmanı, karanlık yeraltı, 16–17 px semboller |
| K21-3 kabul | KISMEN | `633282a`, `b14d17e`, `263a468`, `f842b74`, `081cae8`, `d5c7959`, rapor commit'i | otomatik kabul testleri geçti. **Gerçek Android yok** |

## 2. Ne değişti

### Yeni dünyalarda jeoloji
Ortalama değerler, 64 karoluk başlangıç gövdesi. "Eski" 5 tohum, "yeni" %100 ayarında 32 dünya (8 tohum × 4 tür).

| | Eski | Yeni |
|---|---:|---:|
| Hiç madeni olmayan karo | 0 | 28,1 |
| Yüzeyde madenli karo | 64 | 18,6 |
| Yeraltında madenli karo | 64 | 28,8 |
| Damar sayısı | 224–268 | 34,0 |

- Kabuk kayadır, rezerv değildir. Yalnız damarın geçtiği karoda çıkarılacak maden var. Damarlar gövdenin birkaç cevher bölgesi çevresinde toplanır.
- Bir damar 1–4 karo sürer; derinlik aralığı ve biçimi (mercek, tabaka, dallı, dik damar, küme) kayıtlıdır. Aynı tohum ve ayar aynı dünyayı verir.
- Ton yine tek zemin defterinde. Biçim görseldir, **maden erişimi karo çözünürlüğündedir**.
- Klasik dünyalar ve eski kayıtlar değişmez.

### Maden bolluğu ayarı
Pregame → Gezegen → "Maden bolluğu": **%50–200, %25 adım, varsayılan %100**. Yalnız başlangıç gövdesini etkiler; aynı gövdedeki oyuncular tek zemini paylaşır.

| Ayar | Dünya | Yüzeyde madenli karo | Yeraltında madenli karo | Boş karo | Damar | Toplam rezerv (t) |
|---|---:|---:|---:|---:|---:|---:|
| %50 | 32 | 15,3 | 23,0 | 34,0 | 28,1 | 422.687 |
| %75 | 8 | 16,4 | 25,6 | 31,9 | 30,9 | 606.017 |
| %100 | 32 | 18,6 | 28,8 | 28,1 | 34,0 | 840.190 |
| %125 | 8 | 19,9 | 30,3 | 26,0 | 35,6 | 1.009.022 |
| %150 | 8 | 20,4 | 32,1 | 25,1 | 37,6 | 1.212.317 |
| %175 | 8 | 21,1 | 33,3 | 23,6 | 39,0 | 1.417.105 |
| %200 | 32 | 22,5 | 34,2 | 22,4 | 41,3 | 1.685.497 |

%75, %125, %150 ve %175 yalnız kara türüyle ölçüldü; satırlar arasında küçük kaymalar bundan.
- Rezerv ayarla doğru orantılı, damar sayısı daha az artar. Düşük ayardaki damarların hepsi yüksek ayarda da aynı yerdedir.
- En yüksek ayarda bile karoların en az %60'ı yüzeyde, %45'i yeraltında boş kalır.

**Başlangıç rezervi** (ilk madenin eriştiği yatak, t):

| | Taban (%50'de) | Normal (%100) |
|---|---:|---:|
| Silikat | 9.000 | 15.000 |
| Demir | 4.000 | 5.000 |
| Karbon | 2.200 | 2.800 |
| Bakır | 2.600 | 3.200 |

**Silikat bu fazda yeniden kalibre edildi** (önce 6.000 / 7.500). Gerekçe: 120 günlük YZ koşusunda 50.000 nüfuslu bir koloni silikatı 60. günde bitirdi, konut yapamadı ve nüfusu 94.500'de durdu (eski jeolojide 110.681).

### Bilgi ve derinlik
- Yüzey analizi ve teknoloji yeraltını göstermez. Yeraltı, yalnız kendi derin taramanızın geçtiği karoda açılır.
- Normal derin tarama **1.200 m**'ye kadar okur. Daha derindeki damar tek, adsız bir belirtidir; kazılamaz. "Bilimsel aletler" araştırmasından sonra aynı karo yeniden taranınca **3.000 m**'ye kadar okunur.
- Okunmamış karoya uzanan damar, orada biten damarla aynı görünür; şekil sır vermez.
- Ağ görünümü dünya tohumunu, okunmamış damarı, üyelerini ve derinliğini göndermez.

### Görünüm
- Normal görünümde maden etiketi yok; yalnız açığa çıkan cevherin küçük izleri var. "Maden" düğmesi katmanı açar (eski adı "Kaynak").
- Katmanda her damara tek küçük kare sembol: 16 px, seçiliyken 17 px. Yakınlaştırınca büyümez. Uzakta her element en çok bir kez adlandırılır.
- Dokunma hedefi 44 px; en yakın sembol seçilir. Ton ve derinlik haritada değil, karo kartında yazar.
- Yeraltı taranmamışsa karanlıktır. Tükenen damar kesik çizgili boş yatak olarak kalır.

### Maden kurarken
- Çoğu karo artık boş olduğu için kurulum kartı, madenin erişeceği elementleri ve tonlarını yazar. Bilinen yatak yoksa uyarır.
- Karo ve iki komşusu analiz edilmiş ve boşsa maden kurulamaz; neden yazılır. Analizsiz zemin hakkında ipucu verilmez.

### Yapay zekâ
Damarlar seyrekleşince iki sorun çıktı: YZ rezerv bitmeden yenisini aramıyor, komşusu boşsa uzaktaki bilinen damara yönelmiyordu. Artık temel madenlerden biri bir tam stoktan az kalınca, en çok 10 karo ötedeki **analiz edilmiş** en yakın damara karakol karakol ilerler. Bilmediği veya başkasına ait zemine yönelmez.

### Düzeltilen eski hata: "Devam Et"
Gövde sayısı menünün varsayılan dünyasından farklı olan kayıtlar "Devam Et" ile açılınca oyun çöküyor ya da oyuncu yanlış devletin başına geçiyordu. KOMPLEKS-2 derlemesinde de aynıydı. Artık kayıt kendi oyuncusunu ve ana gezegenini getirir. Yeni testte v1, v8, v11 ve v14 kayıtları menüden açılıyor.

## 3. Kabul

| Kabul | Sonuç | Kanıt |
|---|---|---|
| Aynı tohum ve ayar aynı, farklı tohum farklı; gerçek boş karolar | GEÇTİ | `k21geo`, `bench/k21-geology.json` |
| %50/%100/%200 oranı; başlangıç tabanı; monoton artış | GEÇTİ | `k21geo` |
| Uydu veya başka başlangıç gövdesi; diğer gövdeler ayardan etkilenmez | GEÇTİ | `k21geo`, `bench/k21-bodies.json` |
| Aynı gövdeyi paylaşan devletler tek rezerv | GEÇTİ (bellek içi taşıma; gerçek ağ yok, KI-0002) | `k21geo` |
| v14 ve eski kayıtlar; göç | GEÇTİ | `k21geo` (gerçek v14), `k21` legacy, önceki göç testleri |
| Yeniden yüklemede aynı görünüm | GEÇTİ | `k21view`, `k21` |
| Doğal üretim zinciri, 24 akış × 40 gün | GEÇTİ | `bench/k21/flow-*.json` |
| M1 / M7 | GEÇTİ | `bench/k21-scenarios-*.json` |
| YZ: üretim, erişim, yer seçimi | GEÇTİ, §4'teki çekinceyle | `bench/k21/ai-*.json`, `ai120-*.json` |
| Bilgi, katman, teknoloji, sahiplik | GEÇTİ | `k21view`, `k21geo`, `k21` |
| Boş zemine maden reddi, analizsiz zeminde ipucu yok | GEÇTİ | `k21view` |
| Haritaya tek dokunuş tek işlem, yavaş cihazda da | GEÇTİ (emülasyon) | `k21` |
| Aynı damara iki kompleks, tükenene kadar kütle korunumu | GEÇTİ | `k21view` |
| Semboller: boyut, çakışma, dokunma, filtre; HUD %70/100/120 | GEÇTİ (emülasyon) | `k21` |
| Hız karşılaştırması, near2400 ve stress10k dahil | GEÇTİ (emülasyon): kalıcı gerileme görülmedi | §4, `bench/k21-ab/` |
| Gerçek Android | **KOŞULMADI** | — |

Doğal akışlarda ve `k21` arayüz testinde stok, teknoloji veya karo verilmez. `k21` testi yalnız **hangi kendi karosunun taranmaya değer olduğuna** tam durumdan bakar. `k21view` birim testleri bilgi, teknoloji, yatak ve modül yerleştirir; bunlar yalıtım testidir.

## 4. Testler ve ölçümler

- `npm run verify`: **64 dosya, 627/627**, çıkış 0 (`0aeb9a1`; KOMPLEKS-2: 600).
- UI e2e, 11 bağımsız grup: **556 PASS / 0 FAIL** (KOMPLEKS-2: 500). Ham: `e2e/results/ui-results.json`.
- **Test süresi sınırı 5 sn'den 20 sn'ye çıkarıldı.** Bütün bir ayı koşan iki test (`f41sim`, `f30sim`) birer kez yalnız süre sınırına takıldı; `d5c7959` verify koşusu bu yüzden 626/627 bitti. Beklentiler değişmedi. Oyun yavaşlamadı: KOMPLEKS-2 ile altı dönüşümlü koşuda ortalama 3,14 → 3,16 sn ve 3,90 → 3,77 sn; KOMPLEKS-2 de 4,9 sn'ye çıktı.

Testlerin bulduğu ve düzeltilen hatalar:
- Maden bolluğu satırı 640×360'ta pregame ekranını yana taşırıyordu.
- Aynı oyun saatindeki başka bir kayıt yüklenince haritada önceki dünyanın damarları kalabiliyordu.
- "Devam Et" çökmesi (§2).
- Uzak görünümde kare hızı düşüşü (aşağıda).
- Panel, erişiminde hiç maden olmayan karoya maden kurduruyor ve "+20 t/sa" yazıyordu (`k2` testi buldu).
- **Bu fazdan önce de var olan dokunma hatası:** yavaşlayan cihazda dar ekranda (640) haritaya tek dokunuş, açılan kartın parmağın altına gelen düğmesine de basıyor, bazen "Ekonomi" panelini açıyordu. Tam arayüz koşusu `081cae8` bunu bir kez yakaladı (`k1`, 2 FAIL); neden olay kaydıyla bulundu, düzeltildi ve yavaş cihaz taklidiyle kalıcı kontrol eklendi. Kontrol düzeltmesiz sürümde FAIL, düzeltmeyle PASS veriyor.

`k2` testi yeni zemine uyarlandı: maden yerini kartta yazan elementlere göre seçiyor ve stoku dolu olan elementi hedeflemiyor.

### Doğal akışlar (40 gün, yalnız oyuncu komutları)
Kara ve sucul × 3k/50k/500k, ayrıca bor ve derin deniz 50k; her biri %50, %100 ve %200 ile. **24 akışın hepsinde** kriz, geçersiz durum, negatif stok ve defter uyuşmazlığı 0; başlatılan bütün karakollar tamamlandı.

| Başlangıç (%100) | Nüfus K2 → K2.1 | Maden (t) K2 → K2.1 | Rafine (t) K2 → K2.1 | İlk rafine (sa) | İlk yeni element (sa) K2 → K2.1 |
|---|---|---|---|---:|---|
| kara 3k | 3.326 → 3.326 | 5.400 → 5.253 | 758 → 758 | 186 | 72 → 108 |
| sucul 3k | 3.197 → 3.197 | 4.693 → 5.035 | 810 → 810 | 62 | 14 → 173 |
| kara 50k | 57.042 → 57.042 | 6.450 → 6.369 | 1.036 → 966 | 59 | 72 → 108 |
| sucul 50k | 54.159 → 54.159 | 5.367 → 5.969 | 936 → 1.006 | 59 | 14 → 173 |
| kara 500k | 570.428 → 570.428 | 9.789 → 10.244 | 1.346 → 1.096 | 59 | 206 → 141 |
| sucul 500k | 541.600 → 541.600 | 7.222 → 7.564 | 796 → 796 | 85 | 20 → **393** |
| bor 50k | — → 55.472 | — → 5.978 | — → 954 | 59 | — → 120 |
| derin 50k | — → 56.140 | — → 5.785 | — → 830 | 59 | — → 105 |

- **Bolluk ayarı ilk 40 günde üretimi değiştirmiyor.** Başlangıç rezervi bu süreye yettiği için %50, %100 ve %200 aynı üretimi verdi; fark toplam zeminde ve uzun oyunda.
- **İlk yeni element çoğu başlangıçta daha geç bulunuyor.** Sucul 500k'da 20. saatten 393. saate kaydı. Seyrekliğin doğal sonucu, ama erken oyunda ödül azalıyor (KI-0069).
- **Kara 500k'da rafine ürün %19 azaldı** (1.346 → 1.096 t). Eski dünyada başlangıç toprağında alüminyum ve titanyum vardı ve alaşım yapılıyordu; yenisinde bunları önce bulmak gerekiyor. 40. günde çelik, tel ve bileşen stokları iki dünyada da hedefinde, alaşım 100 → 0 t.

### M1 ve M7
| | M1 K2 | M1 K2.1 | M7 K2 | M7 K2.1 |
|---|---:|---:|---:|---:|
| Rafine üreten koloni | 12/12 | 12/12 | 4/4 | 4/4 |
| Kriz | 0 | 0 | 0 | 0 |
| Maden (t) | 98.457 | 94.250 | 30.888 | 28.416 |
| Rafine (t) | 12.460 | 12.364 | 3.504 | 3.378 |
| Keşfedilen / analizli karo | 400 / 533 | 400 / 534 | 177 / 176 | 177 / 176 |
| Araç yolu (km) | 287.042 | 300.818 | 42.510 | 41.889 |
| Bekleyen araç-saati | 108 | 107 | 7 | 7 |

Nüfus 12 kolonide de aynı. Maden M1'de %4, M7'de %8 az.

### Yapay zekâ (3 tohum × 3 YZ devleti)
30 gün: her YZ maden çıkarıyor ve rafine ediyor, kriz ve geçersiz durum yok, üretim eskiye yakın. 120 gün, maden (t) / nüfus:

| Dünya · YZ | Eski jeoloji | Yeni %50 | Yeni %100 |
|---|---|---|---|
| k21 · 1 | 12.592 / 94.558 | 12.825 / 94.558 | 12.825 / 94.558 |
| k21 · 2 | 18.696 / 110.700 | 18.421 / 110.700 | 18.421 / 110.700 |
| k21 · 3 | 10.263 / 74.244 | 10.823 / 74.244 | 10.823 / 74.244 |
| k1-flow · 1 | 14.376 / 98.210 | 13.656 / 97.606 | 13.656 / 97.606 |
| k1-flow · 2 | 20.664 / 110.681 | **15.134 / 105.300** | 21.466 / 110.700 |
| k1-flow · 3 | 11.315 / 70.775 | 11.174 / 70.775 | 11.328 / 70.775 |
| t1-b · 1 | 10.510 / 70.775 | 12.868 / 70.775 | 12.868 / 70.775 |
| t1-b · 2 | 9.945 / 60.574 | 9.763 / 60.574 | 9.763 / 60.574 |
| t1-b · 3 | 14.851 / 100.083 | 13.031 / 100.083 | 15.730 / 100.083 |

- Düzeltmeden önce k1-flow · 2, %100'de 13.529 t ve 94.500 nüfusta kalmıştı.
- **%50'de aynı devlet hâlâ %5 az nüfusla bitiriyor.** Kıt ayarın beklenen etkisi, ama YZ yeraltını taramadığı için yüzeyi bitince seçeneği az (KI-0068).

### Çizim ve hız A/B
`node e2e/ab.mjs`, taban KOMPLEKS-2 (`3de3410`) ↔ aday, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, medyan. Karşılaştırma sırasında başka ağır iş koşmadı. Ham: `bench/k21-ab/`.

| Sahne | Tekrar | Çizim (ms) | Çizim p95 (ms) | FPS | Sim tick (ms) |
|---|---:|---|---|---|---|
| high1x (uzak) | 5 | 4,41 → 3,68 | 7,7 → 5,5 | 19,9 → 22,7 | 0,061 → 0,077 |
| near2400 (yakın) | 3 | 14,11 → 11,94 | 31,2 → 27,3 | 6,0 → 6,5 | 0,202 → 0,190 |
| stress10k | 3 | 13,06 → 10,21 | 23,6 → 21,6 | 7,0 → 9,0 | 0,216 → 0,211 |
| vehicles200 | 3 | 10,43 → 11,99 | 19,7 → 21,1 | 8,7 → 7,9 | 0,287 → 0,357 |
| vehicles200, ikinci koşu | 3 | 14,81 → 12,64 | 34,2 → 21,1 | 6,9 → 7,7 | 0,414 → 0,355 |
| maden katmanı açık, yakın | 3 | 15,76 → 15,47 | 37,1 → 38,7 | 5,4 → 5,9 | 0,230 → 0,233 |
| maden katmanı açık, uzak | 3 | 8,84 → 8,07 | 15,1 → 13,0 | 8,8 → 9,4 | 0,213 → 0,209 |

- **Bulunan ve düzeltilen gerileme:** ilk ölçümde high1x'te FPS iki ayrı koşuda düşüktü (21,6 → 15,3 ve 18,3 → 14,5; ham `first-*.json`). Uzaktan görünmeyen küçük cevher izleri bütün gezegen halkası boyunca dolduruluyordu. Artık uzakta çizilmiyor. high1x satırı düzeltilmiş `f842b74` koduyla, diğer satırlar `263a468` ile ölçüldü. Sonraki değişiklikler yalnız uzak görünümü, maden kurulum kartını ve dokunma olayını etkiler; A/B son commit'te yinelenmedi.
- **Makine gürültülü:** aynı derleme stress10k'da 8,3 ile 14,2 ms arasında oynadı. Beş tekrarında da aynı yönü gösteren tek sahne high1x; diğerlerinden kazanç veya kayıp çıkarılamaz.
- vehicles200 iki koşuda ters yöne gitti (KI-0064). Düşen tick yok.

## 5. Görüntüler
`docs/screenshots/KOMPLEKS-2.1/`, hepsi Android yatay **emülasyonu**. 00–11 arası her adım kara ve deniz altı, 863×360 ve 640×360.

Önce (KOMPLEKS-2) ve sonra, aynı tohum, gün ve karo. Yeraltı görüntülerinde taranmış karolar **görüntü için elle açıldı**:

| Görünüm | Kara önce → sonra | Deniz altı önce → sonra |
|---|---|---|
| normal, yakın | [önce](../screenshots/KOMPLEKS-2.1/30-land-normal-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-land-normal-after.png) | [önce](../screenshots/KOMPLEKS-2.1/30-aqua-normal-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-aqua-normal-after.png) |
| maden, yakın | [önce](../screenshots/KOMPLEKS-2.1/30-land-mineral-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-land-mineral-after.png) | [önce](../screenshots/KOMPLEKS-2.1/30-aqua-mineral-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-aqua-mineral-after.png) |
| maden, uzak | [önce](../screenshots/KOMPLEKS-2.1/30-land-mineral-far-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-land-mineral-far-after.png) | [önce](../screenshots/KOMPLEKS-2.1/30-aqua-mineral-far-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-aqua-mineral-far-after.png) |
| yeraltı, orta | [önce](../screenshots/KOMPLEKS-2.1/30-land-deep-mid-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-land-deep-mid-after.png) | [önce](../screenshots/KOMPLEKS-2.1/30-aqua-deep-mid-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-aqua-deep-mid-after.png) |
| yeraltı, uzak | [önce](../screenshots/KOMPLEKS-2.1/30-land-deep-far-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-land-deep-far-after.png) | [önce](../screenshots/KOMPLEKS-2.1/30-aqua-deep-far-before.png) → [sonra](../screenshots/KOMPLEKS-2.1/30-aqua-deep-far-after.png) |

Doğal oyundan (derin tarama gerçek araştırma ve emirle, elle açma yok):

| Adım | Kara 863 | Deniz altı 640 |
|---|---|---|
| maden bolluğu ayarı | [00](../screenshots/KOMPLEKS-2.1/00-pregame-abundance-land-863x360.png) | [00](../screenshots/KOMPLEKS-2.1/00-pregame-abundance-subsea-640x360.png) |
| maden katmanı | [03](../screenshots/KOMPLEKS-2.1/03-mineral-near-land-863x360.png) | [03](../screenshots/KOMPLEKS-2.1/03-mineral-near-subsea-640x360.png) |
| sembole dokunma, karttaki ton | [06](../screenshots/KOMPLEKS-2.1/06-tapped-land-863x360.png) | [06](../screenshots/KOMPLEKS-2.1/06-tapped-subsea-640x360.png) |
| demir filtresi | [07](../screenshots/KOMPLEKS-2.1/07-filter-iron-land-863x360.png) | [07](../screenshots/KOMPLEKS-2.1/07-filter-iron-subsea-640x360.png) |
| HUD %70 | [08](../screenshots/KOMPLEKS-2.1/08-hud70-land-863x360.png) | [08](../screenshots/KOMPLEKS-2.1/08-hud70-subsea-640x360.png) |
| HUD %120 | [08](../screenshots/KOMPLEKS-2.1/08-hud120-land-863x360.png) | [08](../screenshots/KOMPLEKS-2.1/08-hud120-subsea-640x360.png) |
| taranmamış yeraltı | [09](../screenshots/KOMPLEKS-2.1/09-under-dark-land-863x360.png) | [09](../screenshots/KOMPLEKS-2.1/09-under-dark-subsea-640x360.png) |
| taranmış karolar | [10](../screenshots/KOMPLEKS-2.1/10-under-scanned-land-863x360.png) | [10](../screenshots/KOMPLEKS-2.1/10-under-scanned-subsea-640x360.png) |
| derin damar, yakın | [11](../screenshots/KOMPLEKS-2.1/11-under-near-land-863x360.png) | [11](../screenshots/KOMPLEKS-2.1/11-under-near-subsea-640x360.png) |

Eski v14 kaydı yeni sürümde: [normal](../screenshots/KOMPLEKS-2.1/20-legacy-v14-normal.png), [maden](../screenshots/KOMPLEKS-2.1/20-legacy-v14-mineral.png), [uzak](../screenshots/KOMPLEKS-2.1/20-legacy-v14-mineral-far.png). Eski yoğun yatakları korunur, yeni dille çizilir.

## 6. Değişen dosyalar
- **Yeni:** `src/sim/geology.ts`, `src/app/veinShape.ts`; `tests/k21geo.test.ts`, `tests/k21view.test.ts`, gerçek v14 kayıt fikstürü; `e2e/k21.e2e.mjs`; `bench/k21geo.bench.ts`, `bench/k21ai.bench.ts`.
- **Simülasyon ve kayıt:** dünya üretimi, bilgi, keşif, `claim`, `ai`, `mining`, `complexes`, tür tanımları, kayıt göçü ve doğrulaması, ağ görünümü.
- **Arayüz:** `veins` (yeniden yazıldı), `tilePanel`, `overlays`, `render`, `hud`, `game`, `labels`, `pregame`, `style.css`.
- **Ham sonuçlar:** `bench/k21-*.json`, `bench/k21/`, `bench/k21-ab/`.

## 7. Açık kalanlar
1. **Gerçek Android KOŞULMADI** (KI-0001, KI-0063). Küçük sembollerin telefonda okunurluğu denenmedi.
2. Erken keşif ödülü seyrekleşti; alaşım için alüminyum ve titanyum artık başlangıçta hazır değil (KI-0069).
3. Bolluk ayarının etkisi ilk 40 günde görülmüyor (KI-0069).
4. YZ yeraltını taramıyor ve kazmıyor (KI-0068).
5. Adsız derin belirti çok oyunculu ağ görünümünde gönderilmiyor (KI-0069).
6. Damar biçimi görseldir; verim karo çözünürlüğünde kalır.
7. Eski kayıtlar eski yoğun jeolojiyi korur; yeni dağılım yalnız yeni dünyalarda.
8. 3k biyo-organik kolonilerde araç yok (KI-0055); otomasyon 2–3 yuvaya büyümüyor (KI-0065).

**Sonraki adım (başlatılmadı):** gerçek telefonda yeni bir dünyayla deneme, ardından ayrı talimatla KOMPLEKS-3.
