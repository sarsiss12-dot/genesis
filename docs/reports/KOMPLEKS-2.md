# KOMPLEKS-2 — Keşif, genişleme ve gerçek madencilik · Sonuç raporu

Tarih: 2026-12-23 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `e99b912` (KOMPLEKS-1.1 / TERRAIN-1 teslimi).
**Test edilen kod: `3de3410`** (verify, UI e2e, hız karşılaştırması). M1/M7, başlangıçlar ve doğal akışlar `61980e4` üzerinde koştu; ondan sonra yalnız damar çizimi (`veins.ts`, `render.ts`) değişti, simülasyon aynı. **Rapor commit'i** kodu değiştirmez.
İstem: [prompts/KOMPLEKS-2.md](../prompts/KOMPLEKS-2.md) · Kararlar: DEC-0062 – DEC-0066.
Main merge, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **KOMPLEKS-3 ve F7 başlatılmadı.** Android yalnız Chromium emülasyonu; **gerçek cihaz KOŞULMADI**.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| K2-0 denetim, tempo | TAMAMLANDI | `e342c0e` | hız artık km/oyun saati; gerçek varış süresi; kayıt v14 |
| K2-1 bilgi ve keşif | TAMAMLANDI | `6c4cf4d`, `b075f3c`, `266f85b`, `f4fc480` | otomatik keşif, ayrı yeraltı bilgisi, taralı "?", element rengi ve sembolü, bir kezlik bildirim, günlük |
| K2-2 karakol | TAMAMLANDI | `f8d88c7` | komşu boş karo, ücretli ve süreli iş emriyle alınır |
| K2-3 madencilik | TAMAMLANDI | `fc15a1c` | kompleks başına hedef, komşu karo erişimi, ortak saatlik zemin defteri |
| K2-4 sağ panel | TAMAMLANDI | `a18570d`, `61980e4` | görsel ve 2–4 sayı önde, ayrıntılar açılır bölümde |
| K2-5 kabul | KISMEN | `61980e4`, `3de3410`, rapor commit'i | bütün otomatik kabul testleri geçti. **Gerçek Android yok** |

## 2. Ne değişti

### Tempo
- Hız tek yerde (`src/sim/pace.ts`) ve gövdenin gerçek çevresine göre. Dünya ölçeğinde tam tur: yaya ekip 6–10 gün, kara/deniz aracı 3–6 gün, uçak 1–2 gün. Eskiden temel gözcü yaklaşık 22 oyun saatinde turluyordu.
- 1×/10× yalnız zamanı hızlandırır. İnşaat ekiplerinin hızı ayrı tutulur, yapım süreleri uzamadı.
- Yakıt gerçek kilometreden düşer; duran araç yakmaz. Sensör bataryası azalan araç limana döner.

### Keşif ve analiz
- "Otomatik keşif" hedefe en erken varacak boştaki birimi seçer, haritalar, numune alır. Aynı hedefe ikinci ekip gitmez.
- Dört bilgi düzeyi: bilinmiyor, belirti (taralı alan ve "?"), analizli (renk, kare sembol, yaklaşık ton), ölçülmüş (kesin ton).
- **Yüzey ve yeraltı ayrı.** Yüzey analizi yeraltını açmaz. Yeraltı için teknoloji, sondalı birim ve ayrı derin tarama; çıkarmak için ayrıca yeraltı madeni gerekir.
- Yeni element ilk kez tanımlanınca 3 saniyelik bronz kart çıkar; oyun ve kamera durmaz. "Yatağa git" damarı ekranda gösterir. Kayıt günlükte kalır; yükleme, tekrar analiz ve başka oyuncu bildirim üretmez.

### Genişleme
- Karakol yalnız keşfedilmiş, sahipsiz, komşu ve erişilebilir karoya kurulur. Malzeme ayrılır, depodan ekip gider; iptal kullanılmamış malzemeyi iade eder. Karo yalnız iş bitince sizin olur.
- Karakol depo, şebeke düğümü veya yapı yeri değildir. Dağ alınabilir, üstüne kompleks kurulmaz.
- YZ aynı komutu yalnız bir nedenle kullanır (yer, eksik maden, yol).

### Madencilik
- Her maden kompleksinin tek hedefi var: otomatik ya da seçtiğiniz element. Seçilen hedef tükenir veya stok dolarsa maden durur; "Bitince otomatiğe geç" açıksa sürer.
- Maden kendi karosuna tam, yandaki iki karoya %70 verimle ulaşır. Dağdaki damar yandaki düzlükten böyle işlenir.
- Aynı damarı kazan bütün tesis ve devletler tek saatlik kotayı paylaşır. Zeminden eksilen ton, stoka giren tona eşittir.

### Sağ panel
Mevcut kompleks görselleri korundu. Kart görsel, gerçek etkiler, kısa durum ve eylemlerle açılıyor; tekrarlanan metinler kaldırıldı ya da açılır bölümlere alındı.

| Kart (kara, 863×360) | Yükseklik (px) önce → sonra | Karakter önce → sonra |
|---|---|---|
| maden | 657 → 602 | 667 → 444 |
| lojistik | 688 → 463 | 764 → 329 |
| enerji | 624 → 419 | 643 → 275 |
| besin | 676 → 435 | 785 → 349 |

Maden kartında yeni hedef seçimi de var, bu yüzden az kısaldı. Sucul 640×360'ta yazısı azaldı (609 → 537) ama **boyu 622'den 654 px'e uzadı**.

### Kayıt
Sürüm 14. Eski kayıtlarda konum, hedef, görev, tasarım, yakıt ve emirler korunur; yalnız hız yeni tempoya geçer. Sahibinin yeraltında haklı olarak bildiği karolar bilinir kalır, yeni gizli bilgi eklenmez.

## 3. Kabul

| Kabul | Sonuç | Kanıt |
|---|---|---|
| Doğal zincir, gerçek dokunuşla: keşif → analiz → bildirim → karakol → maden → rafineri; kara ve sucul, 640 ve 863 | GEÇTİ (emülasyon) | `e2e/k2.e2e.mjs`, 68 kontrol |
| 6 doğal akış, 40 gün, yalnız komutla | GEÇTİ | `bench/k2-flow-*.json` |
| Bilinmeyen, analizsiz, yabancı, iki karo uzak, teknolojisiz, sondajsız | GEÇTİ (ret) | `k2know`, `k2mine` |
| Dağda normal inşa yok; yandaki düzlükten erişim var | GEÇTİ | `k2mine`, `k2` |
| Karakol: çakışma, iptal, iade | GEÇTİ | `k2claim`, `k2` |
| Aynı karoda iki kompleks, iki hedef | GEÇTİ | `k2mine` |
| Aynı damarda iki tesis ve iki plan, ortak kota | GEÇTİ | `k2mine` |
| Tükenme, dolu stok, dolu depo, enerjisiz, işçisiz | GEÇTİ | `k2mine` |
| Zemin = stok korunumu; önizleme durumu değiştirmez | GEÇTİ | `k2mine` |
| Derinlik bilgisi ve keşif kaydı kayıtta korunur, başka oyuncuya gitmez | GEÇTİ | `k2know` |
| Bildirim yalnız bir kez | GEÇTİ | `k2ui`, `k2` |
| 3k/50k/500k × 4 biyoloji × 5 tohum | GEÇTİ | `bench/k2-start.json`; 120 kayıt TERRAIN-1 ile birebir aynı |
| Eski v13 ve önceki göçler, klasik dünyalar | GEÇTİ | `k2tempo`, `k2know`, `terrain11`, `k1save`, `f63save` |
| HUD %70/100/120, bölümler, kaydırma, pinch | GEÇTİ (emülasyon) | `k2`, `k1`, `android`, `close` |
| M1/M7 | GEÇTİ, §4'teki çekincelerle | `bench/k2-scenarios-*.json` |
| Gerçek Android | **KOŞULMADI** | — |

`k2` e2e ve doğal akışlarda stok, teknoloji veya karo verilmez. e2e zamanı oturumun kendi tick'leriyle ilerletir ve uygun karoyu kartları okuyarak arar. `k2mine` ve `k2know` birim testleri ise yatak, teknoloji ve modül yerleştirir; bunlar yalıtım testidir, doğal oyun kanıtı değildir.

## 4. Testler ve ölçümler

### Birim ve arayüz
- `npm run verify`: **600/600**, 62 dosya; lint, tip denetimi ve derleme temiz.
- UI e2e: **500 geçti / 0 başarısız** (TERRAIN-1 432 + `k2` 68). Ham: `e2e/results/ui-results.json`.

`k2` testinin bulduğu ve düzeltilen hatalar:
- Dört etiket sınırı, yeni bulunan elementi haritada gösterilmeyenler arasında bırakabiliyordu.
- "Yatağa git" karoyu ortalıyor, damar alt çubuğun altında kalıyordu.
- Keşif kartı ve bildirimler açık karo kartının üstüne biniyor, küçük ekranda Onayla'yı örtüyordu.
- HUD %70'te kart "Üniteler" sekmesine değiyordu; %120'de sayılar ilk bakışta görünmüyordu.

Hız karşılaştırmasının bulduğu gerileme: uzak görünümde (high1x) taralı damarlar çizimi 4,83 → 6,15 ms'ye çıkarıyordu (`61980e4`, ham `bench/k2-ab/first-ab-*.json`). Uzakta damarlar artık kaynak başına tek, önbellekli şekil; §4'teki tablo düzeltmeden sonrasıdır.

Eski `k1` testi yeni panel metinlerine ve açılır bölüme uyarlandı.

### Doğal akışlar (oyun saati)
| Başlangıç | İlk keşif | İlk analiz | İlk yeni element | Karakol bitti | İlk rafine | 40. gün nüfus (T1 → K2) |
|---|---:|---:|---:|---:|---:|---|
| kara 3k | 2 | 12 | 72 | 144 | 186 | 3.326 → 3.326 |
| sucul 3k | 2 | 14 | 14 | 112 | 62 | 3.197 → 3.197 |
| kara 50k | 2 | 12 | 72 | 111 | 59 | 57.042 → 57.042 |
| sucul 50k | 2 | 14 | 14 | 111 | 59 | 54.159 → 54.159 |
| kara 500k | 47 | 9 | 206 | 111 | 59 | 568.552 → 570.428 |
| sucul 500k | 179 | 10 | 20 | 113 | 85 | 541.600 → 541.600 |

Altısında da kriz, geçersiz durum, defter uyuşmazlığı ve negatif stok yok. 90 güne uzatmak gerekmedi. Kara 3k'da ilk rafine diğerlerinden geç (186. saat).

### M1 (12 koloni, 30 gün, aynı tohumlar)
| | TERRAIN-1 | KOMPLEKS-2 |
|---|---:|---:|
| Rafine üreten koloni | 12/12 | 12/12 |
| Kriz / kıtlık | 0 / 0 | 0 / 0 |
| Toplam nüfus | 2.398.366 | 2.398.366 |
| Maden (t) | 93.944 | 98.457 |
| Rafine (t) | 11.840 | 12.460 |
| Tamamlanan iş emri | 141 | 155 |
| Keşfedilen karo | 393 | 400 |
| Analiz edilen karo | 67 | 533 |
| Araç sayısı | 20 | 22 |
| Araç yolu (km) | 330.648 | 287.042 |
| İkmal | 79 | 60 |
| Bekleyen araç-saati | 25 | **108** |

- Analiz artışı, ekiplerin artık numuneyi otomatik almasından gelir.
- **Bekleme 25 → 108 saate çıktı.** Bunlar uyarılı bekleme saatleridir; yolda mahsur kalma 0 saat (`strandedH`; TERRAIN-1'de bu ayrım ölçülmüyordu). Saat saat incelenen silisyum-metan 500k'da (54 saat) hepsi limanda batarya şarjı beklemesiydi; diğer 54 saat tek tek incelenmedi.
- İlk üretim saati 12 koloninin 10'unda aynı; silisyum-metan 3k'da 134 → 141, bor 3k'da 90 → 85.

### M7 (biyo-organik araçlar)
Toplam yol 22.068 → 42.510 km, analiz 10 → 176 karo, rafine üreten 4/4. Yolda mahsur 7 araç-saati (TERRAIN-1'de bekleyen toplam da 7). **İki 3k kolonisinde araç yine yok** (KI-0055).

### Çizim ve hız A/B
`node e2e/ab.mjs`, taban TERRAIN-1 (`8cb8073`) ↔ aday `3de3410`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, 3 tekrarın medyanı. Karşılaştırma tek başına koştu. Ham: `bench/k2-ab/ab-*.json`.

| Sahne | Çizim (ms) | Çizim p95 (ms) | FPS | Sim tick (ms) |
|---|---|---|---|---|
| high1x (uzak) | 5,97 → 5,93 | 10,0 → 11,5 | 15,1 → 15,4 | 0,113 → 0,096 |
| near2400 (yakın) | 11,07 → 12,93 | 25,0 → 27,5 | 6,9 → 5,9 | 0,169 → 0,196 |
| vehicles200 | 15,80 → 12,97 | 29,0 → 25,9 | 6,3 → 7,2 | 0,440 → 0,323 |
| stress10k | 10,83 → 11,60 | 17,4 → 20,0 | 7,8 → 7,6 | 0,198 → 0,203 |

- Düşen tick yok. Makine bu kez gürültülüydü: aynı TERRAIN-1 derlemesi iki koşuda near2400'de 14,56 ve 11,07 ms verdi.
- **near2400** ve **vehicles200** iki koşuda ters yönlere gitti (near2400 önce %20 düştü, sonra %17 arttı). Buradan ne kazanç ne gerileme çıkarılabilir.
- **stress10k** iki koşuda da yaklaşık %7 yavaş (12,16 → 13,10 ve 10,83 → 11,60). Yakın görünümdeki damar çizimi olası neden, ayrıştırılmadı (KI-0064).

## 5. Görüntüler
`docs/screenshots/KOMPLEKS-2/`; her adım kara ve deniz altı, 863×360 ve 640×360.

| Adım | Kara 863 | Deniz altı 640 |
|---|---|---|
| taralı "?" ve analizli karo | [01](../screenshots/KOMPLEKS-2/01-start-land-863x360.png) | [01](../screenshots/KOMPLEKS-2/01-start-subsea-640x360.png) |
| otomatik keşif | [02](../screenshots/KOMPLEKS-2/02-auto-explore-land-863x360.png) | [02](../screenshots/KOMPLEKS-2/02-auto-explore-subsea-640x360.png) |
| ilk element bildirimi | [03](../screenshots/KOMPLEKS-2/03-discovery-land-863x360.png) | [03](../screenshots/KOMPLEKS-2/03-discovery-subsea-640x360.png) |
| adlandırılmış damarlar | [04](../screenshots/KOMPLEKS-2/04-named-land-863x360.png) | [04](../screenshots/KOMPLEKS-2/04-named-subsea-640x360.png) |
| karakol önerisi | [05](../screenshots/KOMPLEKS-2/05-claim-offer-land-863x360.png) | [05](../screenshots/KOMPLEKS-2/05-claim-offer-subsea-640x360.png) |
| alınan karo | [07](../screenshots/KOMPLEKS-2/07-claimed-land-863x360.png) | [07](../screenshots/KOMPLEKS-2/07-claimed-subsea-640x360.png) |
| inşa paneli | [08](../screenshots/KOMPLEKS-2/08-build-panel-land-863x360.png) | [08](../screenshots/KOMPLEKS-2/08-build-panel-subsea-640x360.png) |
| maden hedefi | [10](../screenshots/KOMPLEKS-2/10-mine-target-land-863x360.png) | [10](../screenshots/KOMPLEKS-2/10-mine-target-subsea-640x360.png) |
| rafineri | [12](../screenshots/KOMPLEKS-2/12-refinery-land-863x360.png) | [12](../screenshots/KOMPLEKS-2/12-refinery-subsea-640x360.png) |

Panel önce (TERRAIN-1) ve sonra, aynı tohum, tick ve karo:

| Kart | Önce | Sonra |
|---|---|---|
| maden, kara 863 | [önce](../screenshots/KOMPLEKS-2/00-before-mine-land-863x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-mine-land-863x360.png) |
| lojistik, kara 863 | [önce](../screenshots/KOMPLEKS-2/00-before-logistics-land-863x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-logistics-land-863x360.png) |
| enerji, kara 863 | [önce](../screenshots/KOMPLEKS-2/00-before-energy-land-863x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-energy-land-863x360.png) |
| inşa, kara 863 | [önce](../screenshots/KOMPLEKS-2/00-before-build-land-863x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-build-land-863x360.png) |
| maden, sucul 640 | [önce](../screenshots/KOMPLEKS-2/00-before-mine-aqua-640x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-mine-aqua-640x360.png) |
| besin, sucul 640 | [önce](../screenshots/KOMPLEKS-2/00-before-food-aqua-640x360.png) | [sonra](../screenshots/KOMPLEKS-2/00-after-food-aqua-640x360.png) |

## 6. Değişen dosyalar
- **Yeni:** `src/sim/pace.ts`, `claim.ts`, `mining.ts`, `src/persist/k2Migration.ts`, `src/app/discovery.ts`, `effects.ts`, `mineCard.ts`, `veins.ts`; `tests/k2*.test.ts` (6 dosya) ve gerçek v13 kayıt fikstürü; `e2e/k2.e2e.mjs`; `bench/k2flow.bench.ts`.
- **Simülasyon ve kayıt:** `economy`, `assign`, `explore`, `knowledge`, `vehicles`, `units`, `teams`, `ai`, `commands`, `complexes`, `types`, `worldgen`, `save`, `validate`, `net/view`.
- **Arayüz:** `hud`, `tilePanel`, `economyPanel`, `overlays`, `render`, `unitsDrawer`, `vehiclePanel`, `progress`, `game`, `style.css`.
- **Ham sonuçlar:** `bench/k2-*.json`, `bench/k2-ab/`, `e2e/results/ui-results.json`. `bench/k2c-*` ve `k2d-*` ara ölçümlerdir.

## 7. Açık kalanlar
1. **Gerçek Android KOŞULMADI** (KI-0001, KI-0063).
2. Araçların bekleme süresi arttı: M1'de 25 → 108 araç-saati. İncelenen örnekte neden limandaki batarya şarjı (KI-0068).
3. 3k biyo-organik kolonilerde araç yok; uzak hedefte ikmal sınırı sürüyor (KI-0055).
4. 80 başlangıcın 4'ünde gözcünün ulaşabileceği keşif hedefi yok (iki yanı su). Neden kartta yazıyor (KI-0068).
5. YZ yeraltını taramıyor ve kazmıyor (KI-0068).
6. Derin tarama ile analizi tek adımdır. Maden erişimi karo çözünürlüğündedir; damarın karo içindeki yeri hesaba katılmaz.
7. Aynı saatte biten iki karakoldan düşük sıradaki devletinki geçerli olur.
8. Bor oyunda ayrı bir kaynak değil, bu yüzden sembolü yok. Uygulamada ses altyapısı olmadığından bildirim sessiz.
9. Otomasyon hâlâ 2–3 yuvaya büyümüyor (KI-0065); 10.000 binalı sahnede çizim yaklaşık %7 yavaş (KI-0064).

**Sonraki adım (başlatılmadı):** kullanıcının gerçek cihazda yeni bir dünyayla denemesi, ardından ayrı talimatla KOMPLEKS-3.
