# KOMPLEKS-3.1 + ENDÜSTRİ-1 — Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `e1b147a` (KOMPLEKS-3 teslimi; oyun kodu `dbb81c4`).
**Test edilen oyun kodu: `eedd20d`**. Ondan sonraki commit'ler `src/` altını değiştirmez; arayüz turu aynı kodu içeren `bfd7026` ile koşuldu. A bölümünün ayrı checkpoint'i: `b298534` (kanıtı `956169f`).
İstem: [prompts/KOMPLEKS-3.1-ENDUSTRI-1.md](../prompts/KOMPLEKS-3.1-ENDUSTRI-1.md) · Kararlar: DEC-0079 – DEC-0087 · Katalog: [ORE_CATALOGUE](../design/ORE_CATALOGUE.md)
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A1 denetim ve yeniden ölçüm | TAMAMLANDI | `956169f` | 24 doğal akış, tick ve bekleme tabanı |
| A2 sucul derin maden | TAMAMLANDI | `052182f` | doğal uzun koşuda sucul koloni deniz altından maden çıkardı |
| A3 araç beklemesi | TAMAMLANDI | `52f16d8` | 2.224 → 192 araç-saat |
| A3 3k biyoorganik bilim uyarısı | TAMAMLANDI | `052182f` | nedeni açıklıyor, öncelik öneriyor; ayar oyuncuda |
| A4 keşif ve araştırma puanı | TAMAMLANDI | `052182f` | boş dolaşma yerine öneri; puan kaybı azaldı |
| A5 performans | KISMEN | `b298534` | simülasyon adımı K3'ten ucuz; gerçek Android yok |
| A6 regresyon | KISMEN | `956169f` | arayüz 593/0; gerçek ağ yok |
| B envanter, eşleme, kayıt 17 | TAMAMLANDI | `9caa229`, `eedd20d` | 14 eski kimlik korundu, 5 yeni eklendi |
| B 15 aile ve jeoloji | TAMAMLANDI | `9caa229` | 150 tohumda ölçüldü |
| B tenör, çok bileşenli yatak, yan ürün | TAMAMLANDI | `9caa229` | tek defter, kütle korunuyor |
| B arayüz ve bilgi sınırı | KISMEN | `4e08f25`, `688e949` | emülasyonda geçti; gerçek Android ve ağ yok |
| C ENDÜSTRİ-2 sözleşmesi | TAMAMLANDI (belge) | rapor commit'i | [ENDUSTRI-2_CONTRACT](../design/ENDUSTRI-2_CONTRACT.md) |
| D araç tasarımı ve asteroit kararları | TAMAMLANDI (belge) | rapor commit'i | DEC-0086, DEC-0087; kodlanmadı |
| E kabul ve teslim | KISMEN | `eedd20d`, `bfd7026` | otomatik kabul geçti; gerçek Android ve ağ yok |

## 2. A — KOMPLEKS-3.1

### Araç beklemesi
M1, 3 tohum, 36 koloni, 30 gün (`bench/k31/wait-*.json`):

| | K3 | K3.1 |
|---|---:|---:|
| Bekleyen araç-saati | 2.224 | **192** |
| — limanda şarj alamadan | 1.438 | 180 |
| — hedef menzil dışında, park | 786 | 0 |
| — liman şebeke dışında | 0 | 12 |
| Yol (km) | 763.355 | 1.390.261 |
| İkmal seferi | 110 | 238 |
| Çıkarılan maden (t) | 616.752 | 631.139 |

Kök neden iki taneydi: kısa şebekede sanayi bütün enerjiyi alıyordu; menzil dışındaki hedef yakıt eksikliği sayılıp aracı bağlıyordu. Enerji yine aynı şebekeden düşer. M7'de bekleme iki sürümde de 0.

### Sucul derin maden (doğal 200 gün, `bench/k31/deep-*.json`)

| Başlangıç | K3 | K3.1 |
|---|---|---|
| sucul 500k, %50 | maden yok | 48. günde maden, 38.355 t |
| sucul 50k, %100 | maden yok | 82. günde maden, 332 t |
| kara 500k, %50 | 30. gün, 14.973 t | 23. gün, 55.493 t |

Kriz yok. Nüfus kara 500k'da %9 fazla, sucul 500k'da %0,2 az.

### Keşif ve araştırma (8 tohum, `bench/k31/balance-*.json`)
Araştırma puanı, 12. gün: kara 358,5 → 372; sucul 204 → 253,5. 30. gün: kara aynı (598,5), sucul 553,5 → 570. İlk yeni element saati değişmedi.

### Simülasyon adımı
K3 ile dönüşümlü 7 tekrar, aynı donanım; tekrarların ortancası (`bench/e1/tick-final.tsv`, A ölçümü `bench/k31/tick-a*.tsv`). Çizim hariç.

| Dünya | Ortalama ms K3 → son kod | Ortanca ms | p95 ms | Yalnız A: ortalama / ortanca / p95, % |
|---|---|---|---|---|
| oyuncu 500k | 0,0157 → 0,0123 (−%22) | 0,0125 → 0,0095 (−%24) | 0,0283 → 0,0245 (−%13) | −23 / −28 / −18 |
| YZ 500k | 0,0240 → 0,0202 (−%16) | 0,0169 → 0,0145 (−%14) | 0,0721 → 0,0532 (−%26) | −14 / −17 / −18 |
| YZ 50k | 0,0133 → 0,0119 (−%11) | 0,0102 → 0,0097 (−%5) | 0,0285 → 0,0279 (−%2) | −24 / −22 / −12 |
| YZ 3k | 0,0103 → 0,0071 (−%31) | 0,0077 → 0,0052 (−%32) | 0,0212 → 0,0149 (−%30) | −28 / −16 / −20 |
| 4 YZ 500k | 0,0451 → 0,0340 (−%25) | 0,0317 → 0,0222 (−%30) | 0,1237 → 0,0962 (−%22) | −23 / −30 / −18 |
| 200 araç | 0,0577 → 0,0570 (−%1) | 0,0546 → 0,0538 (−%1) | 0,0801 → 0,0833 (+%4) | −10 / −10 / −16 |

A sürümü altı dünyada K3 ile aynı durum özetini verdi: hızlanma sonucu değiştirmedi. Son kodda dünyalar farklı olduğu için bu karşılaştırma iş yükünü de içerir. **200 araçta A'nın kazancı ENDÜSTRİ-1 ile geri gitti**: ortalama −%1, p95 +%4. Diğer dünyalar K3'ten %11 – %31 ucuz.

## 3. B — ENDÜSTRİ-1

### Ne değişti
- Yeni dünyaların zemini 15 cevher ailesinden kurulur. Gövdenin kayaç, metal, volkanik, okyanus ve buz özellikleri hangisinin çıkacağını etkiler.
- Bir yatak birden çok bileşen taşıyabilir: ana bileşen, yan bileşenler ve gang.
- "Yan ürün ayrıştırma" ve çalışan bir rafineri, aynı cevherden yan bileşeni de ayırır.
- Maden kartı cevherin adını, yöntemini, derinliğini, tenörünü, kütlesini ve yan bileşenlerini gösterir. Bilinmeyen bileşen "ayırt edilmedi" diye yazılır; kilitli teknoloji adıyla söylenir.
- Harita filtresinde yan bileşen de seçilebilir.
- Hafif alaşım artık magnezyumdan da yapılır.

Envanter, eşleme tablosu ve kurallar [ORE_CATALOGUE](../design/ORE_CATALOGUE.md) içinde.

### Kayıt geçişi (16 → 17)
Her eski yatağa tek bileşenli, olağan tenörlü cevher eklenir. Başka hiçbir şey değişmez. KOMPLEKS-3 koduyla yazılmış gerçek bir kayıtta (araç ve 3 inşa emri içeriyor) gövde, birim, stok ve kuyruk birebir aynı kaldı; ikinci geçiş aynı özeti verdi. v1, v8, v11, v14 ve v15 kayıtları arayüzden açılıyor. Ağ protokolü 14: eski istemci yeni sunucuya bağlanamaz.

### Kaynak tablosu
150 tohum, ana gezegen, %100 bolluk (`bench/e1/geology.json`). Yalnız üretim; oyun oynanmadı.

| Aile | Ağırlık | Hiç yok | Yatak / 64 karo | t / karo | Yatak (t) P10 / P50 / P90 | Tenör P10 – P90 | Gömülü yatağın üstü P10 / P50 / P90 (m) | Yüzeyde |
|---|---:|---:|---:|---:|---|---|---|---:|
| Taş (silikat) | 100 | %0 | 6,35 | 4.266 | 14.483 / 31.890 / 98.624 | %67,5 – 94,0 | 250 / 850 / 2.420 | %60 |
| Demir | 85 | %0 | 5,73 | 2.666 | 5.000 / 20.629 / 76.912 | %38,6 – 62,6 | 270 / 880 / 2.390 | %56 |
| Silisyum | 80 | %0 | 4,03 | 2.176 | 8.412 / 26.635 / 76.199 | %49,7 – 90,5 | 200 / 660 / 2.210 | %44 |
| Alüminyum | 60 | %0 | 3,01 | 1.147 | 5.351 / 18.196 / 58.803 | %19,4 – 33,1 | 290 / 880 / 2.410 | %48 |
| Karbon | 45 | %0 | 3,52 | 786 | 2.800 / 7.594 / 36.831 | %54,5 – 83,8 | 240 / 930 / 2.500 | %64 |
| Magnezyum | 35 | %0,7 | 1,88 | 611 | 6.073 / 15.366 / 47.756 | %17,3 – 30,7 | 240 / 860 / 2.350 | %41 |
| Fosfat | 30 | %2,0 | 1,61 | 476 | 5.199 / 13.769 / 41.443 | %18,8 – 32,1 | 290 / 740 / 2.260 | %54 |
| Bakır | 25 | %0 | 2,67 | 558 | 3.200 / 3.200 / 38.417 | %1,03 – 1,46 | 240 / 650 / 2.280 | %69 |
| Nikel | 18 | %26,7 | 0,88 | 194 | 2.931 / 11.400 / 30.556 | %1,19 – 2,08 | 260 / 870 / 2.450 | %22 |
| Titanyum | 15 | %32,0 | 0,98 | 166 | 3.543 / 8.940 / 22.651 | %4,41 – 7,84 | 260 / 530 / 2.210 | %37 |
| Bor | 12 | %46,7 | 0,65 | 74 | 2.580 / 5.639 / 15.396 | %11,4 – 19,7 | 260 / 820 / 2.390 | %41 |
| Lityum | 8 | %59,3 | 0,51 | 21,8 | 1.245 / 1.989 / 6.035 | %0,88 – 1,70 | 230 / 550 / 2.270 | %28 |
| Nadir toprak | 6 | %74,7 | 0,28 | 13,0 | 1.293 / 2.380 / 5.814 | %2,19 – 3,68 | 250 / 580 / 2.270 | %19 |
| Volfram | 4 | %72,7 | 0,29 | 12,9 | 917 / 2.058 / 6.450 | %0,43 – 0,76 | 220 / 470 / 2.030 | %14 |
| Uranyum | 2 | %86,7 | 0,14 | 2,7 | 422 / 963 / 2.567 | %0,24 – 0,36 | 400 / 1.420 / 2.570 | %19 |

Yatak sayısı ağırlığı izler. Karbon ve bakır daha sık görünür, çünkü başlangıç yatakları sayıya dahildir. Altın, iridyum ve platin yalnız bileşen olarak çıkar.

Diğer gövdelerde yokluk daha yüksek: silikat %7,5, demir %13, bakır %43, nadir toprak %81, uranyum %94.

**Bolluk ayarı:** toplam rezervi ölçekler, yatak sayısını az değiştirir, sırayı bozmaz.

| | %50 | %100 | %200 |
|---|---:|---:|---:|
| Demir (t/karo) | 1.365 | 2.666 | 5.331 |
| Alüminyum (t/karo) | 573 | 1.147 | 2.293 |
| Lityum (t/karo) | 9 | 21,8 | 47,7 |
| Lityum hiç yok | %66,7 | %59,3 | %47,3 |
| Uranyum hiç yok | %90 | %86,7 | %82 |

### Doğal akışlar (24 × 40 gün, stok veya teknoloji verilmedi)
Hepsinde kriz, geçersiz durum, negatif stok ve defter uyuşmazlığı 0.

| 24 akış toplamı | K3 | K3.1 (A) | ENDÜSTRİ-1 |
|---|---:|---:|---:|
| Nüfus | 4.024.092 | 4.024.092 | 4.024.092 |
| Maden (t) | 270.241 | 270.221 | 288.252 |
| Rafine (t) | 46.447 | 46.447 | 46.789 |

Maden artışı zengin tenörlü yatakların hızlı verimi ve daha çok bulunan elementten geliyor. Kara 50k akışında analiz edilen karo 37 → 17: gözcüler daha uzak izlere gitti. Sekiz tohumun ortalamasında fark yok (37,3).

**İlk yeni element, 8 tohum, 30 gün:**

| | K3.1 | ENDÜSTRİ-1 |
|---|---|---|
| kara: bulan / ortanca / en geç saat | 4/8 · 61 · 140 | 8/8 · 43 · 122 |
| sucul: bulan / ortanca / en geç saat | 5/8 · 103 · 155 | 7/8 · 67 · **341** |

Daha çok aile olduğu için bir şey bulmak kolaylaştı. Tek sucul tohumda bekleme uzadı.

### Yapay zekâ, 120 gün (3 tohum × 3 YZ devleti, %50 ve %100)
Kriz, geçersiz durum ve negatif stok yok. Nüfus devletlerin çoğunda K3 ile aynı; en büyük düşüş k1-flow · 2'de %6,6 (108.000 → 100.905, %100 bolluk). Aynı devlet %50 bollukta %3,6 az. Neden: gereken cevher yakında olduğu için bu YZ 14 yerine 12 karo aldı ve yer sınırına 10 gün erken dayandı; besin ve stoklar dolu. A sürümünde bu devlet K3 ile aynı (108.000). Maden K3'e göre −%8 ile +%11 arasında; rafine üretim devlete göre −%36 ile +%21 arasında. Altı koşunun beşinde doğal yeraltı madeni kuruldu; K3'te hiç kurulmamıştı.

### 365 gün, doğal, %50 bolluk (biri %100)

| Koloni | Maden (t) | Son nüfus | Kendi yüzeyinde tükenen (gün) | Yeraltı madeni | Yan ürün |
|---|---:|---:|---|---:|---|
| kara 500k | 97.976 | 841.393 | bakır 18, karbon 19, silikat 31 | 3 | 6 t altın |
| sucul 500k | 75.258 | 826.329 | demir 13, karbon 17 | 3 | — |
| kara 50k | 35.928 | 163.377 | bakır 235, karbon 239, silikat 284 | 2 | — |
| bor 50k | 28.342 | 127.129 | demir 12, bakır 322 | 1 | 114 t demir |
| sucul 3k | 9.226 | 5.332 | — | 0 | — |
| kara 3k, %100 | 7.554 | 8.041 | — | 0 | — |

Hiçbirinde temel malzeme (silikat, demir, karbon, bakır, çelik, tel) bir saat bile sıfıra inmedi. Kriz, NaN ve negatif stok 0. Kayıt ve yükleme aynı özeti verdi.

### Kontrollü kıtlık (365 gün) — **doğal oyun değildir**
%50 bolluklu dünyanın bütün yatakları başta beşte bire indirildi (`bench/e1/scarce-*.json`).

Bu test gerçek bir kilitlenme buldu: 500 binlik iki YZ kolonisi son çeliği bileşene çeviriyor, yeni maden kuramıyor ve yaklaşık 350 gün duruyordu. Düzeltme `eedd20d` (DEC-0084); 24 doğal akışın 23'ü birebir aynı kaldı, biri maden ve rafineride 6 tonluk fark gösterdi.

| Koloni | Maden (t) önce → sonra | Telsiz saat önce → sonra | Son nüfus önce → sonra |
|---|---|---|---|
| kara 500k | 6.868 → 37.308 | 8.431 → 0 | 588.600 → 637.200 |
| sucul 500k | 3.560 → 25.639 | 8.506 → 0 | 572.400 → 658.800 |
| kara 50k | 12.639 → 12.639 | 0 → 0 | 89.100 → 89.100 |
| bor 50k | 23.354 → 23.354 | 0 → 0 | 127.129 → 127.129 |

**Kalan:** sucul 500k koloni karbonu bitirince çelik üretemiyor ve büyümesi duruyor (KI-0071). Besin ve nüfus sürüyor.

### M1 ve M7, son kod
30 gün, `bench/e1/final-scenarios-*.json`; hiçbir şey verilmedi.

| | M1 K3 | M1 son kod | M7 K3 | M7 son kod |
|---|---:|---:|---:|---:|
| Araçlı koloni | 12/12 | 12/12 | 4/4 | 4/4 |
| Araç | 24 | 24 | 8 | 8 |
| Kriz | 0 | 0 | kaydedilmiyor | kaydedilmiyor |
| Maden (t) | 197.447 | 202.834 | 36.955 | 36.242 |
| Keşfedilen / analizli karo | 399 / 544 | 399 / 522 | 175 / 157 | 177 / 188 |
| Araç yolu (km) | 365.270 | 540.492 | 130.692 | 164.743 |
| İkmal | 90 | 211 | 61 | 68 |
| Bekleyen araç-saati | 375 | 47 | 0 | 0 |
| Yolda mahsur | 0 | 0 | 0 | 0 |

## 4. Testler

- `npx vitest run`: **77 dosya, 699/699** (KOMPLEKS-3: 72 dosya, 668).
- Arayüz e2e, 13 bağımsız bölüm: **631 geçti, 0 hata** (`bfd7026`; KOMPLEKS-3: 593). Ham: `e2e/results/ui-results.json`. Yeni `e1` bölümü 38 kontrol: 4 durum (kara, deniz dibi × 863×360, 640×360) ve gerçek v15 kaydı.
- **Önceki tam arayüz koşusu temiz değildi** (`688e949`): 5 hata eski kayıt testlerinin şema 16 beklemesinden, 7 hata `close` dokunuş testinin rastgele dünyada birime denk gelmesinden. İkisi de test sorunuydu; aşağıda açıklandı.

**Test değişiklikleri ve gerekçesi**
- Sürüm sayıları 16 → 17 (birim testleri, `k21` ve `k3` eski kayıt kontrolleri).
- `k21geo`: eski kayıtta cevher eklenmesi beklenen fark; test eklenen şeyin düz cevher olduğunu ayrıca denetliyor. Zengin dünyadaki geniş damar, içindeki başlangıç yatağını kapsayabilir; örnek tohum değişti.
- `f40sim`: üretim üst sınırı ×1,3, çünkü zengin tenör verimi en çok %30 artırıyor.
- `k2mine`: beklenen saatlik plana `sep: 0` alanı eklendi.
- `close`: dokunuş testi rastgele dünya açıyor. 106 dünyanın 3'ünde hedef karoda birim duruyordu ve dokunuş haklı olarak birimi seçiyordu. Test artık birim olmayan karo seçiyor; beklenen sonuç aynı.

**Hazırlanmış sahneler:** `e1` arayüz testi başlangıç demirine iki bileşen yazar, teknolojileri verir ve bir rafineri modülü ekler. `e1ore` birim testleri kendi yatağını ve rafinerisini kurar. Doğal akış, YZ ve 365 günlük koşularda hiçbir şey verilmez.

## 5. Çizim
`node e2e/ab.mjs`, K3 (`e1b147a`) ↔ son kod, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, 5 dönüşümlü tekrarın ortancası. Ham: `bench/k31-ab/`.

| Sahne | Çizim ms | Çizim p95 ms | FPS |
|---|---|---|---|
| high1x (1x) | 3,9 → 3,9 | 5,6 → 5,3 | 21,9 → 21,9 |
| yakın (10x) | 11,5 → 9,7 | 23,5 → 20,4 | 7,0 → 7,6 |
| yoğun şehir, yakın | 10,8 → 10,8 | 24,3 → 22,5 | 6,8 → 6,9 |
| yoğun şehir, orta | 8,8 → 9,3 | 15,0 → 16,8 | 8,5 → 8,0 |
| 10.000 bina | 11,7 → 11,2 | 23,2 → 23,8 | 7,8 → 8,0 |
| 200 araç | 11,5 → 11,1 | 18,5 → 19,2 | 8,2 → 8,0 |
| maden katmanı, yakın (11 tekrar) | 10,7 → 11,0 | 22,1 → 23,4 | 7,3 → 7,3 |

Maden katmanı ilk 5 tekrarda yavaş göründü (10,9 → 16,6 ms). İki ek turda fark tekrarlanmadı ve K3 de bir kez 19,5 ms'ye çıktı; makine gürültüsü. Hiçbir sahnede güvenilir kazanç veya kayıp yok; düşen tick 0.

## 6. Görüntüler
`docs/screenshots/KOMPLEKS-3.1-ENDUSTRI-1/` (45 görüntü, emülasyon).

| Konu | Kara 863×360 | Deniz dibi 640×360 |
|---|---|---|
| Analiz edilmiş, bileşen bilinmiyor | [01](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/01-ore-analysed-land-863x360.png) | [01](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/01-ore-analysed-subsea-640x360.png) |
| Ölçülmüş, yan ürün kilitli | [02](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/02-ore-measured-locked-land-863x360.png) | [02](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/02-ore-measured-locked-subsea-640x360.png) |
| HUD %70 / %120 | [70](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/03-hud70-land-863x360.png), [120](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/03-hud120-land-863x360.png) | [70](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/03-hud70-subsea-640x360.png), [120](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/03-hud120-subsea-640x360.png) |
| Yan ürün geliyor | [04](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/04-by-product-land-863x360.png) | [04](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/04-by-product-subsea-640x360.png) |
| Bileşene göre filtre | [05](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/05-filter-titanium-land-863x360.png) | [05](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/05-filter-list-subsea-640x360.png) |
| Karo kartı | [06](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/06-tile-card-land-863x360.png) | [06](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/06-tile-card-subsea-640x360.png) |
| Uzak / orta / yakın | [uzak](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/07-minerals-far-land-863x360.png), [orta](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/07-minerals-mid-land-863x360.png), [yakın](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/07-minerals-near-land-863x360.png) | [orta](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/07-minerals-mid-subsea-640x360.png) |
| Eski v15 kaydı | [10](../screenshots/KOMPLEKS-3.1-ENDUSTRI-1/10-legacy-v15.png) | — |

## 7. Açık sorunlar
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002, KI-0063).
- Yeni ailelerin çoğunun henüz kullanım alanı yok; yan ürün doğal oyunda az görülüyor; ayrılmayan bileşen geri kazanılamıyor (KI-0071).
- Sıvıdan ayrıştırma, biyolojik toplama ve asteroit madeni yalnız veri satırı; çalışmaz.
- Aşırı kıtlıkta karbonsuz kalan koloninin büyümesi durur (KI-0071).

## 8. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; maden, araç ve inşa kuyruğu yerinde.
2. Yeni oyunda bir madene dokun: cevher adı, tenör ve derinlik okunuyor, kart ekrandan taşmıyor (HUD %70, %100, %120).
3. Ölçüm araştırmasından önce yan bileşen adı görünmüyor; sonra payı ve kütlesiyle görünüyor.
4. Harita → Maden: element düğmeleri parmakla seçiliyor; filtre yalnız o elementi bırakıyor.
5. "Yan ürün ayrıştırma" ve çalışan rafineriyle yan ürün stoka giriyor.
6. Sucul koloni deniz dibinde galeri ve maden kurabiliyor.
7. Araçlar limanda uzun süre boş beklemiyor.
8. 20 dakika oyunda ısınma, takılma ve pil tüketimi not ediliyor.
9. İki cihazla ağ oyununda rakibin bilinmeyen cevher bileşeni görünmüyor.

## 9. ENDÜSTRİ-2 önerisi
Önce davranışı değiştirmeyen iki adım: sınıf kimlikleri (IND2-01) ve tariflerin yeni veri biçimine taşınması (IND2-02). Aynı tohum aynı özeti vermeli. Ardından yarı iletken, seramik, kompozit ve ısıya dayanıklı sınıflar (IND2-03) gelir; silisyum, bor, fosfat ve nadir toprak ilk gerçek kullanımını burada bulur. Başlamadan önce saha kabulünün (§8) yapılması önerilir.
