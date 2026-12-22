# KOMPLEKS-1.1 / TERRAIN-1 — Yerleşilebilir doğal arazi · Sonuç raporu

Tarih: 2026-12-22 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `1c391c3` (KOMPLEKS-1 teslimi).
**Test edilen kod: `8cb8073`** (verify, UI e2e, A/B). M1/M7 ve doğal akış `72a6ce0` üzerinde koştu; ondan sonra `src/` altında yalnız bir ayrıntı paneli davranışı (`game.ts`) değişti, simülasyon aynı. Önce/sonra kareleri `392f1b6` derlemesinden. **Rapor commit'i** kodu değiştirmez.
İstem: [prompts/KOMPLEKS-1.1-TERRAIN-1.md](../prompts/KOMPLEKS-1.1-TERRAIN-1.md) · Karar: DEC-0061.
Main merge, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **KOMPLEKS-2 başlatılmadı.** Android yalnız Chromium emülasyonu; **gerçek cihaz KOŞULMADI**.

## 1. Görev tablosu

| Görev | Durum | Kısa sonuç |
|---|---|---|
| T0 taban, kök neden | TAMAMLANDI | kök neden bulundu; 60 dünya × 2 devlet başlangıcı ölçüldü (`bench/t1-start-1c391c3.json`) |
| T1 doğal relief | TAMAMLANDI | ova, tepe, dağ, kanyon; deniz altında sahanlık, engebe, sırt, hendek. Yalnız yeni tür dünyaları |
| T2 ayak izi ve temel | TAMAMLANDI | metre cinsinden ortak sınır, dik binalar, küçük doğal dolgu, en yakın uygun yer önerisi |
| T3 sucul çapa | TAMAMLANDI | canlı ve birimler su sütununda; çizim, dokunma ve simge aynı noktayı kullanır |
| T4 kabul | KISMEN | bütün otomatik kabul testleri geçti. **Gerçek Android yok** |

## 2. Kök neden
- Haritada yükseklik, gövde yarıçapına göre yaklaşık 125 kata kadar abartılı çizilir. Eski arazide **her karoda** 380 m'lik küçük girinti-çıkıntı vardı; ekranda testere dişine dönüşüyordu.
- Yerleşim kuralı eğime tek tek örneklerle bakıyordu. Aynı girinti yapıyı engellemiyor, bina yamaca göre yatıyor ve altına büyük kama temel çiziliyordu.
- Sucul nüfus ve birimler deniz tabanına değil, görünen en üst yüzeye (su yüzüne) bağlanıyordu.

## 3. Ne yapıldı

### Arazi (T1)
- Önce eski üretim çalışır; kara/deniz dağılımı, deniz seviyesi ve diğer rastgele çekilişler aynı kalır. Sonra her gövdenin karoları kendi rastgele akışıyla yer şekillerine ayrılır: 2–4 karoluk ovalar, tepeler, dağlar, tek karoluk kanyonlar.
- Ova birkaç on metre dalgalanır. Dağ, karo başına tek büyük kütledir: merkez dışı zirve, içbükey yamaç, kırık sırtlar.
- Yükseklik sınıfları (derin, sığ, alçak kara, yüksek kara) ve kıyı karakteri korunur. Gaz gövdelerde zemin yoktur.
- Ev gezegenlerinde yaşanabilir karolardaki yuvaların **%80'i** kullanılabilir; kalanını dağ, yamaç ve kanyon gerçekten engeller. Tabanda bu oran %100'dü: hiçbir arazi engel değildi.

### Ayak izi ve temel (T2)
- 1/2/3 yuvalık yerin **tamamı** birlikte ölçülür: en yüksek ile en alçak nokta arasındaki fark 160 / 220 / 280 m'yi aşamaz. Küçük gövdelerde sınır genişliğin %3,5'i.
- Oyuncu, eski komut, plan, bölge otomasyonu ve YZ aynı `footBlock` denetimini kullanır. Karar yalnız metredir; zoom ve dönüş etkilemez.
- Ret nedeni sayı verir: "dağ: zemin fazla engebeli (1857 m fark, en çok 160 m)". Kart en yakın uygun yeri önerir ve dokununca oraya götürür.
- Binalar yerel dikeye göre durur. Altlarında arazi renginde ince bir dolgu vardır; kama temel çizimi kaldırıldı.
- **Bu gerçek kazı değildir:** simülasyondaki arazi değişmez, maliyet eklenmez. Sınırlı bir görsel platform ve uygunsuz arazinin reddidir.

### Sucul çapa (T3)
- Yüzen türlerin nüfusu ve kâşifleri tabanla yüzey arasında, yer ekipleri tabana yakın çizilir. Gemi yüzeyde, denizaltı ortada, uçak yukarıda kalır.
- Hareket, habitat ve teknoloji kuralları **değişmedi**.

### Kayıt
Sürüm 13. Eski kayıtların yüksekliği, kompleksleri ve emirleri bire bir korunur ve **eski arazi görünümünde kalırlar**; yeni arazi yalnız yeni dünyalarda. Eski arazide yapı silinmez, süren emirler tamamlanır.

### Başlangıç ve YZ
- Bütün oyuncu başlangıçları yasal zeminde kurulur; koloni, en az 9 boş yuva kalana dek komşu karolara yayılır. Bu, 500k başlangıcın ilk denemede yersiz kalıp durmasının düzeltmesidir.
- YZ, tesis karolarında depo yeri kalmayınca deposu olan başka karoda ikinci tesisi açar. Aksi hâlde M7 bor kolonisi araç üretemiyordu.

## 4. Kabul

| Kabul | Sonuç | Kanıt |
|---|---|---|
| Aynı tohum aynı arazi, farklı tohum farklı arazi | GEÇTİ | `terrain11` |
| Geniş ova, engelleyen dağ, testere dişi yok | GEÇTİ | `terrain11`, kareler |
| 4 habitat × 3k/50k/500k başlangıç | GEÇTİ | `terrain11`; ayrıca 5 tohum = 60 başlangıç, `bench/t1-start.json` |
| Normal/Gelişmiş/Mega: gerçek dokunuş, hayalet, bitmiş inşaat | GEÇTİ (emülasyon) | `e2e/t11.e2e.mjs`, kara ve deniz altı, 640 ve 863 |
| Dik dağ, sarp yamaç | GEÇTİ (ret) | `terrain11`; dağ ayrıca e2e |
| Ayrı yuvalar; birleşik geniş engebe | GEÇTİ (ret) | `terrain11` |
| Kıyı, sığ ve derin taban | GEÇTİ | `terrain11` |
| Küçük gövde, meteor krateri | GEÇTİ | `terrain11` |
| 0/360 dikişi, dönüş ve zoom | GEÇTİ | `terrain11` |
| Gerçek v12 kaydı ve eski göçler | GEÇTİ | `terrain11`, `k1save`, `f63save` |
| Sucul birim: seçim, hareket, 10x, zoom ve kaydırma | GEÇTİ (emülasyon) | `t11` |
| HUD %70/100/120, pinch ve kaydırma, odak | GEÇTİ (emülasyon) | `t11`, `k1`, `android`, `close` |
| 6 doğal akış, M1/M7 | GEÇTİ | §5 |
| Gerçek Android | **KOŞULMADI** | — |

**Beyan edilen test kurulumu:** `t11` e2e'de Gelişmiş ve Mega için iki teknoloji ve malzeme verilir; "önce/sonra" mega kareleri de böyledir. Yerleşim gerçek komut, ekip ve tick'lerle biter. Bunlar doğal oyun kanıtı değildir. Test, uygun kendi dağ karosu yoksa birini koloniye verebilir; bu koşuda gerekmedi.

## 5. Testler ve ölçümler

### Birim ve arayüz
- `npm run verify`: **566/566**, 56 dosya; lint, tip denetimi ve derleme temiz.
- UI e2e: **432 geçti / 0 başarısız** (KOMPLEKS-1 400 + `t11` 32). Ham: `e2e/results/ui-results.json`.
- Eski e2e gruplarında test kurulumu uyarlandı: `f63`, `k1` ve HUD testleri artık yuvası kilitli olmayan karo seçiyor. `close` testi rol simgesini ekranın boş yanına çeviriyor. Kontrol edilen koşullar gevşetilmedi.

Testlerin bulduğu ve düzeltilen hatalar:
- Açık birim paneli, sonra dokunulan karonun kartını örtüyordu.
- Bunun ilk düzeltmesi masaüstünde sağ tıkla açılan karo ayrıntısını kapatıyordu. `core` grubu iki koşuda yakaladı; ilkinde yük kaynaklı sanmıştım, değildi. Artık yalnız birim paneli kapanıyor.
- Yamaçtaki direkler havada ya da toprağın içinde duruyordu; seçim çizgisi dağın üstünde kopuyordu.

### Doğal akış (40 gün, durum değiştirilmeden)
`bench/t1-flow-*.json`; K1 sütunları `bench/k1-flow-*.json`.

| Başlangıç | 40. gün nüfus K1 → T1 | Kompleks K1 → T1 | Modül K1 → T1 | Boş yuva K1 → T1 |
|---|---|---|---|---|
| kara 3k | 3.326 → 3.326 | 11 → 11 | 20 → 19 | 85 → 67 |
| sucul 3k | 3.197 → 3.197 | 8 → 8 | 14 → 14 | 31 → 19 |
| kara 50k | 57.042 → 57.042 | 18 → 17 | 50 → 45 | 78 → 61 |
| sucul 50k | 54.159 → 54.159 | 15 → 15 | 33 → 33 | 24 → 12 |
| kara 500k | 570.428 → 568.552 | 30 → 33 | 108 → 121 | 75 → 59 |
| sucul 500k | 541.600 → 541.600 | 36 → 45 | 120 → 121 | 18 → 14 |

Sınır aşımı, defter uyuşmazlığı ve geçersiz durum her örnekte 0. Kompleksler doğal akışta yine Normal boyda kaldı (KI-0065).

### M1 (12 koloni, 30 gün, aynı tohumlar)
| | KOMPLEKS-1 | TERRAIN-1 |
|---|---:|---:|
| Rafine üreten koloni | 12/12 | 12/12 |
| Kriz / kıtlık | 0 / 0 | 0 / 0 |
| Toplam nüfus | 2.398.366 | 2.398.366 |
| Maden (t) | 93.158 | 93.944 |
| Rafine (t) | 11.718 | 11.840 |
| Araç yolu (km) | 268.328 | 330.648 |
| Hareket eden araç | 19/20 | 19/20 |
| Mahsur araç-saati | 25 | 25 |
| İkmal | 68 | 79 |

Keşfedilen karo 418 → 393, ölçülen karo 69 → 67. Araç yolundaki artışın çoğu tek koloniden gelir (silisyum-metan 50k); kazanç olarak sunulmuyor.

### M7 (biyo-organik araçlar)
Silisyum-metan 50k: 6.254 → 15.635 km. **Bor 50k: 11.257 → 6.433 km**; YZ bu kez deniz yerine kara aracı kurdu. 3k kolonilerinde araç yine yok, nedenler aynı.

### Çizim ve hız A/B
`node e2e/ab.mjs`, taban `1c391c3` ↔ aday `8cb8073`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, 3 tekrarın medyanı. Ölçüm tek başına koştu. Ham: `bench/t1-ab/`.

| Sahne | Çizim (ms) | Çizim p95 (ms) | FPS | Sim tick (ms) |
|---|---|---|---|---|
| high1x (uzak) | 4,40 → 4,34 | 7,2 → 6,9 | 19,9 → 19,2 | 0,084 → 0,088 |
| near2400 (yakın) | 10,41 → 10,90 | 24,2 → 22,2 | 6,8 → 7,2 | 0,151 → 0,163 |
| vehicles200 | 9,16 → 10,07 | 17,2 → 16,5 | 9,4 → 9,3 | 0,266 → 0,288 |
| stress10k | 8,78 → 9,15 | 15,5 → 15,8 | 9,5 → 9,6 | 0,156 → 0,169 |

- Düşen tick yok; FPS ve p95'te gerileme görülmedi.
- **vehicles200 çizimi yaklaşık %10 arttı**, üç tekrarın üçünde de. İşlemci profilinde arazi ve çapa hesabı ihmal edilebilir; süre tarayıcının çizim tarafında geçiyor. Düz arazide kameraya giren nesneler de farklı (4 yerine 5 araç modeli). Kesin neden ayrıştırılmadı (KI-0064).
- near2400 ve stress10k'da %4–5 artış var, tekrarlar arası oynamanın içinde. Kazanç iddia edilmiyor.

## 6. Görüntüler
`docs/screenshots/TERRAIN-1/`. Önce (`1c391c3`) ve sonra: aynı tohum, tick, karo ve zoom.

| 863×360 | Önce | Sonra |
|---|---|---|
| ova, kara | [önce](../screenshots/TERRAIN-1/00-before-plain-land-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-plain-land-863x360.png) |
| ova, deniz altı | [önce](../screenshots/TERRAIN-1/00-before-plain-subsea-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-plain-subsea-863x360.png) |
| dağ engeli, kara | [önce](../screenshots/TERRAIN-1/00-before-mountain-land-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-mountain-land-863x360.png) |
| deniz sırtı | [önce](../screenshots/TERRAIN-1/00-before-mountain-subsea-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-mountain-subsea-863x360.png) |
| mega, kara | [önce](../screenshots/TERRAIN-1/00-before-mega-land-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-mega-land-863x360.png) |
| mega, deniz altı | [önce](../screenshots/TERRAIN-1/00-before-mega-subsea-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-mega-subsea-863x360.png) |
| sucul birim | [önce](../screenshots/TERRAIN-1/00-before-unit-subsea-863x360.png) | [sonra](../screenshots/TERRAIN-1/00-after-unit-subsea-863x360.png) |

Aynı kareler `640x360` adıyla da var. `01`–`06`: e2e sırasında birim, mega hayaleti ve yapısı, dağ, dağ kartı, dağda ret.

## 7. Değişen dosyalar
- **Yeni:** `src/sim/landform.ts`, `tests/terrain11.test.ts`, `tests/fixtures/save-v12-k1-species*.json`, `e2e/t11.e2e.mjs`, `bench/t1start.bench.ts`.
- **Simülasyon ve kayıt:** `terrainQuery`, `macro`, `worldgen`, `starter`, `ai`, `types`, `save`, `validate`, `net/view`.
- **Arayüz:** `render`, `scale`, `pick`, `mapSymbols`, `tilePanel`, `game`, `main`.
- **Ham sonuçlar:** `bench/t1-*.json`, `bench/t1-ab/`, `e2e/results/ui-results.json`.

## 8. Açık kalanlar
1. **Gerçek Android KOŞULMADI** (KI-0001, KI-0063).
2. Eski kayıtlar bilerek eski, testere dişli arazide kalır; yeni araziyi görmek için yeni dünya gerekir.
3. Temel dolgusu görseldir; kazı ve tesviye maliyeti yok (KI-0067).
4. Bazı kolonilerin kendi toprağında Mega için bitişik üç yuva yok: 60 oyuncu başlangıcının 8'i, tabanla aynı sayı (KI-0067).
5. Çok küçük uydulardaki YZ başlangıçlarının 6/60'ı hâlâ yuvaya sığmayan `legacy` kompleksle başlar; tabanla aynı.
6. Otomasyon doğal akışta 2–3 yuvaya büyümüyor (KI-0065); uzak hedefte ikmal sınırı sürüyor (KI-0055).
7. 200 araçlı sahnede çizim ~%10 yavaşladı (KI-0064).
8. Karo kartının küçük yuva düğmelerinde ret nedeni kısalıyor; tam metin hemen altındaki satırda.

**Sonraki adım (başlatılmadı):** kullanıcının gerçek cihazda yeni bir dünyayla denemesi, ardından ayrı talimatla KOMPLEKS-2.
