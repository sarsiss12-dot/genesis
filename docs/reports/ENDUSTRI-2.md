# ENDÜSTRİ-2 — Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ENDÜSTRİ-1 teslimi `7b2b00a` (oyun kodu `eedd20d`).
**Test edilen oyun kodu: `c2571c2`**. Sonraki commit'ler `src/` altını değiştirmez. Uzun koşular `0c6e01d` ile alındı; aradaki tek kod farkı bir hızlandırmadır ve on dünyada durum özeti birebir aynıdır. Ayrı checkpoint'ler: 2A `d95534d`, 2B `b195a19`.
İstem: [prompts/ENDUSTRI-2.md](../prompts/ENDUSTRI-2.md) · Kararlar: DEC-0088 – DEC-0092 · Sözleşme: [ENDUSTRI-2_CONTRACT](../design/ENDUSTRI-2_CONTRACT.md)
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| 2A-1 tarifler veri biçiminde (IND2-01, 02) | TAMAMLANDI | `7a782f6` | aynı tohum aynı durum özeti |
| 2A-2 çevresel kaynaklar (IND2-11) | TAMAMLANDI | `2508d74`, `d95534d` | üç rejim, çevre toplayıcı, harita ve kart |
| 2A-3 12 sınıf, tarifler, kalite (IND2-03, 04, 07, 09) | TAMAMLANDI | `2508d74`, `d95534d` | 40 tarif, tercih, reaktör |
| 2B artık, geri kazanım (IND2-05) | TAMAMLANDI | `b195a19` | karo başına tek yığın |
| 2B sıvıdan mineral, biyolojik toplama (IND2-06) | TAMAMLANDI | `b195a19` | magnezyum, çok az lityum, yabani biyokütle |
| Mekanik / biyoorganik eşdeğer (IND2-08) | KISMEN | `2508d74` | yapı çizimleri ayrı; malzeme adları ortak |
| Kabul ve ölçümler | KISMEN | `0c6e01d`, `c2571c2` | otomatik kabul geçti; gerçek Android ve ağ yok |

## 2. Ne değişti

**Çevresel kaynaklar.** Damar bulmadan da toplanabilir. Üç rejim haritada ve kartta ayrı işaretlidir: ∞ çevresel, ↻ yenilenebilir, ◆ sonlu yatak. Uygunluk ve verim gezegenin kendi verisinden gelir; ırkın baz elementi zemini belirlemez. Karo başına en çok 3 toplayıcı çalışır. Bakır ve nadirler çevresel değildir; bolluk ayarı (%50 – %200) yalnız sonlu yatakları etkiler.

**İşlenmiş malzemeler.** Eski altı ürün aynı kaldı; sekiz sınıf eklendi: inşaat bloğu, dayanımlı alaşım, ısıya dayanıklı, yarı iletken, seramik, kompozit, enerji hücresi, nükleer yakıt. Hiçbir bina bunları şart koşmaz. Donatım olarak %8 – %20 katkı verirler. Oyuncu ucuz, hafif, dayanıklı veya tek tarif seçebilir.

**Artık ve geri kazanım.** Çıkarılan her ton ya stoka girer ya karonun yığınında kalır. Ayrılmamış bileşen, teknoloji açılınca yığından geri alınabilir. Aynı ton iki kez kazanılamaz.

**Kayıt ve ağ.** Kayıt ve şema 18, protokol 15. Eski dünyaların yatakları ve kuyrukları değişmez; eski istemci yeni sunucuya bağlanamaz.

## 3. Tarif, kütle ve enerji
Tam tablolar koddan üretilir: [40 tarif](../../bench/e2/processes.md) · [31 gövdede çevresel verim](../../bench/e2/surroundings.md). Seçme:

| Sınıf | Tarif | Girdi → çıktı + artık (t) | kWh/t | kişi-sa/t | Göreli maliyet |
|---|---|---|---:|---:|---:|
| Yapısal alaşım | Karbon çeliği | 2 demir + 1 karbon → 2 + 1 | 18,8 | 31,3 | 4 |
| | Demir-silisyum (karbonsuz) | 2 demir + 1 silisyum → 2 + 1 | 28,1 | 46,9 | 5 |
| | Alüminyum profil (karbonsuz) | 5 alüminyum → 2 + 3 | 37,5 | 62,5 | 9,5 |
| İletken | Bakır | 3 bakır → 2 + 1 | 18,8 | 31,3 | 5,5 |
| | Grafit (geçici çare) | 3 karbon → 1 + 2 | 56,3 | 93,8 | 9 |
| Yakıt | Karbondan | 3 karbon → 1 + 2 | 37,5 | 62,5 | 8 |
| | Metan ve oksitleyici | 2 metan → 1 + 1 | 1.800 | 3.000 | 96 |
| | Su elektrolizi | 3 su → 1 + 2 | 2.100 | 3.500 | 112 |
| Yarı iletken | Silisyum yonga | 4 silisyum → 1 + 3 | 150 | 250 | 20 |
| Nükleer yakıt | Uranyum | 4 uranyum → 1 + 3 | 225 | 375 | 112 |

- **Kütle:** her tarifte girdi = çıktı + artık; birim testi 40 tarifin hepsini denetler. Tarif zincirleri kendi girdisini çoğaltamaz.
- **Enerji:** yakıt 1.200 kWh/t geri verir. Su, metan ve amonyaktan yakıt bundan çok elektrik ister; bedava enerji döngüsü yok. Karbondan yakıt ucuzdur, çünkü enerjisi karbondan gelir; oyunda yakıtı elektriğe çeviren yapı da yoktur.
- **Yatak daha ucuz:** çevresel taş madenin 2,5 – 5 katı, çevresel karbon ve bor 20 katından fazla maliyetlidir.
- **Uygun olmayan dünya:** havasız gövdede hava karbonu, sıvısız gövdede deniz tuzu 0'dır. Metan denizinde tuz çözünmez. Asteroitler aynı arayüzü kullanır, ama oraya uçuş bu pakette yok.
- Biyolif ve yaşam kimyaları kurgudur; ton sayıları oyun dengesidir.

## 4. Doğal koşular
Stok, teknoloji veya bina verilmedi. Karşılaştırma ENDÜSTRİ-1 ile aynı tohumlarda.

### 24 akış × 40 gün (`bench/e2/flows/`)
3k / 50k / 500k; kara, sucul, bor ve derin başlangıç; %50 / 100 / 200. Tek komut tam otomasyon bölgesi ve önerilen araştırmadır. Kriz, geçersiz durum, negatif stok ve defter uyuşmazlığı 0.

| 24 akış toplamı | ENDÜSTRİ-1 | ENDÜSTRİ-2 |
|---|---:|---:|
| Nüfus | 4.024.092 | 4.017.238 (−%0,2) |
| Maden (t) | 288.252 | 320.237 (+%11) |
| Rafine (t) | 46.789 | 53.116 (+%14) |

- İlk yeni elementin bulunduğu saat ve analiz edilen karo hiçbir akışta değişmedi.
- **Gerileme:** kara 500k, %100 ve %200'de nüfus %0,6 az (570.428 → 567.000). %200'de çıkarılan maden de az (36.187 → 30.583 t), rafine ürün fazla.

### Yapay zekâ, 120 gün (3 tohum × 3 YZ devleti, %50 ve %100)
Kriz, geçersiz durum ve negatif stok yok. 18 devletin 14'ünde nüfus aynı, 4'ünde fazla; hiçbirinde az değil. Maden −%5 ile +%15 arasında; rafine ürün bütün devletlerde %5 – %38 fazla.

Bu koşu gerçek bir hata buldu. Otomatik inşa, güneş şebekesinin her gece açığını yeni panelle kapatmaya çalışıyordu; bir YZ devleti arazisini panelle doldurup büyümeyi bıraktı. Düzeltme `0c6e01d` (DEC-0092): gündüz üretim yetiyorsa batarya istenir.

| `k1-flow`, 2. YZ devleti, 120. gün nüfusu | ENDÜSTRİ-1 | düzeltmeden önce | son kod |
|---|---:|---:|---:|
| %100 bolluk | 100.905 | 90.545 | 110.628 |
| %50 bolluk | 101.478 | 96.199 | 110.681 |

### 365 gün (%50 bolluk, son satır %100)

| Koloni | Nüfus E1 → E2 | Maden (t) E1 → E2 | Çevreden (t) | Geri kazanım (t) | Yığın / geri doldurulan (t) |
|---|---|---|---:|---:|---|
| kara 500k | 841.393 → 861.300 | 97.976 → 98.745 | 16.036 | 0 | 474.413 / 243.000 |
| sucul 500k | 826.329 → 854.451 | 75.258 → 73.293 | 23.244 | 15 | 204.903 / 45.000 |
| kara 50k | 163.377 → 163.442 | 35.928 → 40.415 | 0 | 33 | 187.129 / 42.000 |
| bor 50k | 127.129 → 127.167 | 28.342 → 29.829 | 0 | 267 | 183.621 / 45.000 |
| sucul 3k | 5.332 → 5.331 | 9.226 → 9.759 | 0 | 0 | 102.621 / 0 |
| kara 3k | 8.041 → 8.064 | 7.554 → 8.763 | 0 | 0 | 281.573 / 0 |

Hiçbirinde temel malzeme bir saat bile sıfıra inmedi. Kriz, NaN ve negatif stok 0; kayıt ve yükleme aynı özeti verdi. **Çevre toplayıcı doğal oyunda yalnız 500k kolonilerde kuruldu**; küçük koloniler bilinen yataklarıyla yetindi. Deniz tuzu bu koşularda hiç kullanılmadı.

### M1 ve M7 (30 gün, `bench/e2/final-scenarios-*.json`)
M1: karbon–su, silisyum–metan, bor–amonyak ve hibrit–formamid türleri, üç nüfusta. M7: silisyum–metan ve bor–amonyak, araç senaryosu.

| | M1 E1 | M1 E2 | M7 E1 | M7 E2 |
|---|---:|---:|---:|---:|
| Araçlı koloni | 12/12 | 12/12 | 4/4 | 4/4 |
| Araç | 24 | 24 | 8 | 8 |
| Kriz | 0 | 0 | kaydedilmiyor | kaydedilmiyor |
| Maden (t) | 202.834 | 211.844 | 36.242 | 36.979 |
| Rafine (t) | 29.710 | 35.508 | 4.211 | 4.715 |
| Keşfedilen / analizli karo | 399 / 522 | 399 / 522 | 177 / 188 | 177 / 188 |
| Araç yolu (km) | 540.492 | 556.138 | 164.743 | 167.383 |
| Bekleyen araç-saati | 47 | 55 | 0 | 0 |

## 5. Kontrollü kıtlık, 365 gün — **doğal oyun değildir**
%50 bolluklu dünyanın bütün yatakları başta beşte bire indirildi (`bench/e2/scarce-*.json`).

| Koloni | Son nüfus E1 → E2 | Maden (t) E1 → E2 | Çevreden (t) | Çeliksiz / telsiz saat |
|---|---|---|---:|---|
| kara 500k | 637.200 → 861.300 | 37.308 → 35.681 | 79.210 | 0 / 0 |
| sucul 500k | 658.800 → 854.880 | 25.639 → 31.809 | 65.903 | 0 / 0 |
| kara 50k | 89.100 → 163.442 | 12.639 → 11.915 | 39.029 | 0 / 0 |
| bor 50k | 127.129 → 127.167 | 23.354 → 24.096 | 9.091 | 10 / 2 |

ENDÜSTRİ-1'de karbonu biten sucul koloni çelik üretemiyordu (KI-0071). Şimdi yerli çökelden karbon alıyor ve alüminyum profil yapıyor: 5.978 t karbon çeliği, 156 t alüminyum profil. Zengin yataklı aynı dünyada koloni çevreden 23.244 t aldı, kıtlıkta 65.903 t: yatak varken yatak seçiliyor. Kara 50k koloninin nüfusu zengin dünyadakiyle aynı.

## 6. Testler

- `npx vitest run`: **79 dosya, 742/742** (ENDÜSTRİ-1: 77 dosya, 699). Yeni: `e2env` 29, `e2heap` 14 durum.
- Arayüz e2e, 14 bağımsız bölüm: **693 geçti, 0 hata** (`c2571c2`; `0c6e01d` ile de aynı; ENDÜSTRİ-1: 631). Ham: `e2e/results/ui-results.json`. Yeni `e2` bölümü 62 kontrol: 4 durum (kara ve deniz dibi, mekanik ve biyoorganik, 863×360 ve 640×360) ve gerçek v17 kaydı.
- Eski kayıtlar: v1, v8, v11, v14, v15, v16, v17 birim testlerinde ve arayüzde. Ağ gizliliği ve determinizm bellek içi taşımayla denendi.

**Test değişiklikleri ve gerekçesi**
- Sürüm sayıları 17 → 18.
- `e1ore`, `k21geo`, `k3mark`: eski kayıtta beklenen fark olarak gövdenin jeoloji özellikleri eklendi; başka hiçbir alanın değişmediği yine denetleniyor.
- `e1ore`: boş kalan rafineri artık fazla taştan blok dökebilir. Test, demir, karbon ve bakır tabanına dokunulmadığını denetliyor.
- `f41sim`: "yakıt tarifleri F5'i bekler" yerine "yakıt tarifleri yakıt teknolojisini bekler"; tarifler artık gerçek.
- `f50sim`, `e1ore`: `recipeLock` ve tarif listesi yeni modülden okunuyor.

**Hazırlanmış sahneler:** `e2` arayüz testi başlangıç kompleksine toplayıcı ve rafineri ekler, teknolojileri açar ve yığına 90.400 t (400 t'si titanyum) koyar. `e2heap` ve `e2env` kendi yatağını, tesisini ve şebekesini kurar. Bölüm 4'teki koşularda hiçbir şey verilmez.

## 7. Performans
### Simülasyon adımı
ENDÜSTRİ-1 (`eedd20d`) ↔ son kod (`c2571c2`), Node, çizim hariç, 10 dönüşümlü çift. Milisaniyeler tekrarların ortancası; yüzdeler aynı turdaki çiftlerin oranı. Ham: `bench/e2/tick-c2571c2.tsv`.

| Dünya | Ortalama ms | Ortanca ms | p95 ms | Çift farkı: ortalama / ortanca / p95, % |
|---|---|---|---|---|
| oyuncu 500k | 0,0152 → 0,0154 | 0,0142 → 0,0137 | 0,0261 → 0,0297 | +5 / +6 / +13 |
| YZ 500k | 0,0230 → 0,0245 | 0,0177 → 0,0188 | 0,0600 → 0,0635 | +6 / +6 / +9 |
| YZ 50k | 0,0138 → 0,0152 | 0,0119 → 0,0132 | 0,0306 → 0,0345 | +11 / +9 / +13 |
| YZ 3k | 0,0085 → 0,0089 | 0,0074 → 0,0078 | 0,0184 → 0,0193 | +5 / +9 / +3 |
| 4 YZ 500k | 0,0380 → 0,0429 | 0,0263 → 0,0306 | 0,1162 → 0,1272 | +10 / +19 / +7 |
| **200 araç** | 0,0678 → 0,0573 | 0,0605 → 0,0516 | **0,1025 → 0,0892** | **−19 / −21 / −14** |

- **200 araç ucuzladı.** `0c6e01d` ölçümünde p95 %9 pahalıydı (`bench/e2/tick-0c6e01d-paired.tsv`). Liman araçlarının depo listesi her saat baştan kuruluyordu; `c2571c2` bunu tek geçişe indirdi. On dünyada durum özeti aynı kaldı.
- **Diğer beş dünya ENDÜSTRİ-1'den ortalama %5 – %11 pahalı.** Artış her saat 40 tarif arasında seçimden, çevre ve artık hesabından geliyor; profilde tek bir israf noktası yok. En yavaş dünyada saatlik blokların p95'i tick başına 0,13 ms.
- Sunucu paylaşımlı; aynı ölçüm turdan tura %10 oynuyor. Bu yüzden tek tek ms yerine çift farkına bakılmalı.

### Çizim
`node e2e/ab.mjs`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci; tekrarların ortancası. Ham: `bench/e2/ab/`. Düşen tick 0. **Gerçek cihaz değildir.**

| Sahne | Kod, tekrar | Çizim ms | Çizim p95 ms | FPS |
|---|---|---|---|---|
| yoğun şehir, orta | `c2571c2`, 9 | 8,2 → 8,4 | 14,3 → 15,4 | 8,8 → 8,9 |
| yakın (10x) | `c2571c2`, 9 | 10,0 → 10,4 | 21,0 → 22,6 | 7,5 → 7,4 |
| 200 araç | `c2571c2`, 9 | 11,0 → 10,7 | 18,6 → 17,9 | 8,2 → 8,5 |
| high1x (1x) | `bad30f0`, 5 | 3,8 → 3,6 | 5,3 → 4,9 | 23,9 → 23,7 |
| yoğun şehir, yakın | `bad30f0`, 5 | 13,4 → 11,3 | 34,2 → 23,8 | 6,2 → 6,9 |
| 10.000 bina | `bad30f0`, 5 | 9,7 → 9,6 | 17,0 → 17,8 | 9,0 → 8,9 |
| maden katmanı, yakın | `bad30f0`, 5 | 11,9 → 11,0 | 24,8 → 23,9 | 6,9 → 7,3 |

İlk üç sahne `bad30f0` ile 5 tekrarda %9 – %27 yavaş görünmüştü; 9 tekrarda fark %2 – %5'e indi, araçlarda tersine döndü. Tekrar aralıkları örtüşüyor: güvenilir bir kazanç veya kayıp yok. `bad30f0` ile son kod arasında çizim kodu değişmedi, yalnız simülasyon değişti.

## 8. Görüntüler
`docs/screenshots/ENDUSTRI-2/` (emülasyon; kara ve deniz dibi, mekanik ve biyoorganik).

| Konu | Kara 863×360 | Deniz dibi 640×360 |
|---|---|---|
| Çevre toplayıcı kartı | [01](../screenshots/ENDUSTRI-2/01-collector-land-863x360.png) | [01](../screenshots/ENDUSTRI-2/01-collector-subsea-640x360.png) |
| HUD %70 / %120 | [70](../screenshots/ENDUSTRI-2/03-collector-hud70-land-863x360.png), [120](../screenshots/ENDUSTRI-2/03-collector-hud120-land-863x360.png) | [70](../screenshots/ENDUSTRI-2/03-collector-hud70-subsea-640x360.png), [120](../screenshots/ENDUSTRI-2/03-collector-hud120-subsea-640x360.png) |
| Harita uzak / orta / yakın | [uzak](../screenshots/ENDUSTRI-2/04-map-far-land-863x360.png), [orta](../screenshots/ENDUSTRI-2/04-map-mid-land-863x360.png), [yakın](../screenshots/ENDUSTRI-2/04-map-near-land-863x360.png) | [uzak](../screenshots/ENDUSTRI-2/04-map-far-subsea-640x360.png), [orta](../screenshots/ENDUSTRI-2/04-map-mid-subsea-640x360.png), [yakın](../screenshots/ENDUSTRI-2/04-map-near-subsea-640x360.png) |
| Tarif karşılaştırma | [05](../screenshots/ENDUSTRI-2/05-recipes-steel-land-863x360.png) | [05](../screenshots/ENDUSTRI-2/05-recipes-steel-subsea-640x360.png) |
| Artık yığını | [08](../screenshots/ENDUSTRI-2/08-tailings-land-863x360.png) | [08](../screenshots/ENDUSTRI-2/08-tailings-subsea-640x360.png) |
| Üretim akışı | [09](../screenshots/ENDUSTRI-2/09-flow-land-863x360.png) | [09](../screenshots/ENDUSTRI-2/09-flow-subsea-640x360.png) |
| Deniz tuzu | — | [11](../screenshots/ENDUSTRI-2/11-brine-subsea-640x360.png) |
| Eski v17 kaydı | [10](../screenshots/ENDUSTRI-2/10-legacy-v17.png) | — |

## 9. Açık sorunlar (KI-0072)
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002, KI-0063).
- Fosfatın hâlâ kullanım alanı yok.
- Doğal bir yılda çevre toplayıcı yalnız büyük kolonilerde görüldü; deniz tuzu ve lityum hiç kullanılmadı.
- Artık yığını haritada çizilmiyor; yalnız kart ve panelde. Tesis cürufundaki bileşenler geri kazanılamaz.
- Biyoorganik kolonide malzeme adları mekanik kolonidekiyle aynı (IND2-08).
- Simülasyon adımı araçsız dünyalarda ortalama %5 – %11 pahalı.
- Kara 500k başlangıçta ilk 40 günde nüfus %0,6 az.
- Nano, süperiletken, meta ve akıllı malzeme açılmadı (IND2-10).

## 10. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; maden, araç, kuyruk ve stok yerinde.
2. Damarsız bir karoda toplayıcı kurulabiliyor; kart kaynağı, rejim işaretini ve maliyeti gösteriyor.
3. Harita → çevre katmanında ∞, ↻ ve ◆ işaretleri ayırt ediliyor (HUD %70, %100, %120).
4. Tarif karşılaştırması kaydırılarak okunuyor; "hafif" ve "dayanıklı" seçimi üretimi değiştiriyor.
5. Artık yığını kartı ve üç atık yolu parmakla seçiliyor.
6. Üretim akışı paneli ekrandan taşmıyor.
7. Sucul kolonide deniz tuzu yalnız teknoloji açılınca seçilebiliyor.
8. 20 dakika oyunda ısınma, takılma ve pil tüketimi not ediliyor.
9. İki cihazla ağ oyununda rakibin yığını ve bilinmeyen bileşeni görünmüyor.

## 11. Sonraki adım önerisi
Önce saha kabulü (§10). Ardından ortak araç tasarım verisi (VDES-01): malzemelerin kütle, dayanım ve ısı farkı orada oyuncuya doğrudan görünür olur. F7 ve asteroit uçuşu başlatılmadı.
