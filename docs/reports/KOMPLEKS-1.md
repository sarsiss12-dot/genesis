# KOMPLEKS-1 — Kompleks çekirdeği · Sonuç raporu

Tarih: 2026-12-22 · Dal `claude/inspiring-archimedes-ote1wf` · Taban `267b85e` (F6.3-CLOSE teslimi).
**Test edilen kod: `41b494e`** (verify, UI e2e ve görüntüler). A/B adayı `a24fb1a`. M1/M7 ve doğal akış `bb5eaf6` üzerinde koştu; ondan `41b494e`'e kadar `src/` altında yalnız çizim kodu (kompleks sprite önbelleği, ekran dışı eleme), HUD yerleşimi ve yorumlardaki karar numarası değişti; simülasyon kodu aynı. **Rapor commit'i** bu dosyayı ekler, kodu değiştirmez.
İstem: [prompts/KOMPLEKS-1.md](../prompts/KOMPLEKS-1.md) · Tasarım: [COMPLEX_ECONOMY_V1](../design/COMPLEX_ECONOMY_V1.md) · İnceleme: [reviews/F6.3-CLOSE](../reviews/F6.3-CLOSE.md) · Karar: DEC-0060.
Main merge, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **KOMPLEKS-2, BİLİM-1 ve F7 başlatılmadı.** Android yalnız Chromium emülasyonu; **gerçek cihaz KOŞULMADI**.

## 1. Görev tablosu

| Blok | Durum | Kısa sonuç | Commit |
|---|---|---|---|
| B0 denetim, taban, damar P0 | TAMAMLANDI | yapı mutasyonları denetlendi; 4 biyoloji × 3k/50k/500k başlangıç kiti ölçüldü; yetkisiz damar üretimi kapatıldı; kayıp 344 UI ham çıktısı geri getirildi | `79ebc54` |
| B1 yuva, kompleks, modül | TAMAMLANDI | 3 makro yuva; 1/2/3 bitişik yuva, 5/10/15 modül; kur, ekle, sök, büyüt, iptal, kapat; tek defter ve tek emir yolu | `5d73057` |
| B2 göç, başlangıç, otomasyon | TAMAMLANDI | kayıt v12, legal başlangıç kiti, bölge ve YZ aynı kurallarla. Doğal koşuda otomasyon 2–3 yuvaya büyütmedi (KI-0065) | `5d73057`, `bb5eaf6` |
| B3 karo paneli, görseller | TAMAMLANDI | 3 yuvalı kart, gerçek dokunuşla yerleştirme, geniş ırka özgü siluetler | `45ba0d2`, `bb5eaf6` |
| B4 doğrulama, rapor | KISMEN | verify 547/547, UI 400/0, M1/M7, doğal akış, A/B, görüntüler. **Gerçek Android yok** | `942395e`, `d817c3a`, `a24fb1a`, `41b494e`, rapor |

## 2. Ne yapıldı

### Alan
- Karo yayı üç makro yuvaya bölünür. Küçük gövde (yay 30/20/5 km altı), komşuya sarp yamaç veya fazla eğim yuvayı kilitler; neden kartta yazar.
- Kompleks 1, 2 veya 3 **bitişik** yuva kaplar. Ayrık iki boş yuva Gelişmiş kompleks kabul edilmez. Emir verildiği anda yuva ayrılır; aynı tick'teki ikinci emir reddedilir.

### Modül kataloğu ve kalibrasyon
| Boyut | Yuva | Modül | Gövde bedeli (yalnız eklenen yuva) | Gövde işi | Teknoloji |
|---|---:|---:|---|---:|---|
| Normal | 1 | 5 | 80 silikat | 6.000 kişi-dk | — |
| Gelişmiş | 2 | 10 | + 120 silikat, 40 çelik, 10 tel | + 12.000 | B_LOGISTICS |
| Mega | 3 | 15 | + 180 silikat, 80 çelik, 20 tel | + 18.000 | B_MATERIALS |

Modülün eski binaya eşdeğeri (standart / büyük): konut 3/15, tarla ve ahır 2/20, pompa 1/10, tank, güneş ve batarya 1/5, diğer işlevler 1. Maliyet, iş, kadro, güç ve çıktı bu sayıyla doğru orantılıdır; büyük kompleks bedava çarpan vermez.

Taslaktan iki sapma:
- **Tarla 4 yerine 2:** ölçülen karbon 3k kolonisinin ihtiyacı 2 tarladır.
- **"Büyük" modül eklendi:** 500k başlangıç ~620 konut ve 866'ya kadar tarla ister; yalnız standart modülle karo başına 15 sınırına sığmaz.

### Ekonomi ve emirler
- `Sector.macro` tek gerçek yapı kaydıdır; `Sector.buildings` direkler dışında bunun izdüşümüdür. Yaşam, şebeke, tarif ve araç üretimi aynı sayıları okumayı sürdürür.
- Oyuncu paneli, eski `build` komutu, hazır planlar, bölge otomasyonu ve YZ aynı doğrulama, önizleme ve uygulama yolunu kullanır. Eski yoldan sınır aşılamaz.
- Malzeme emirle ayrılır; iptal kalan malzemeyi geri verir. Hasarlı işte malzeme yeniden harcanır. Modül sökümü yarısını geri verir; kritik yapıda ikinci onay istenir.
- Beş batarya geçerli bir komplekstir: depolar, üretmez, kadro istemez.
- Direkler makro yuva harcamaz; karo başına en çok 3.

### Damar P0
Ortak damarda yalnız **sahip olunan ve analiz edilmiş** üyeler sayılır ve tüketilir. Kilitli (nadir) kaynak araştırılmadan çıkarılmaz. İki sahibin birlikte damar sınırını aşmadığı testlidir. Global saatlik kota, maden hedefi ve jeoloji KOMPLEKS-2'dedir.

### Kayıt
- Sürüm 12. v9, v10 ve gerçek F6.2 v11 kayıtları göç testinde: yapı sayısı, nüfus, stok, şarj, bilgi, birim ve işler aynı; aynı eski kayıt her zaman aynı durumu veriyor.
- Süren her emir türü iş ve malzemesini koruyarak yeni modelde tamamlanıyor.
- Üç yuvaya sığmayan eski yapılar görünür `legacy` kompleks olarak kalır, yeni modül almaz.
- Klasik (türsüz) dünyalar değişmedi.

### Otomasyon ve YZ
Yer sırası: uygun kompleksteki boş modül → büyütme → yeni kompleks. Hedef stok, rezerv, iş gücü, enerji, bütçe ve bekleme sınırları korunur.

### Karo paneli
- Karo kartında üç yuva; 2 ve 3 yuvalık kompleks tek birleşik kart. Boş yuvada İnşa: aile, boyut, modül sayısı, hazır plan, maliyet, iş, süre, depo ve ret nedeni.
- Haritaya dokunmak hayaleti taşır; Onayla ve Vazgeç hep görünür. Dolu yuvada modül, kapasite, kadro, durum, ekle, sök, kapat, büyüt ve yık.
- Sol panelde kompleks listesi ve kuyruk. HUD ölçeği, kaydırma, iki parmakla kaydırma ve üniteler çekmecesi korunur.

### Görseller
- Kompleks, ayrılan yuvanın **%76'sı** genişliğinde tek yatay gövdedir. Hayalet, çizim ve dokunma alanı aynı yerleşimi kullanır.
- Ailenin blokları, ırkın mimari biçimi ve baz element malzemesi korunur; tohum sabittir. Deniz tabanında kazıkla oturur.
- Direkler boş aralıklarda durur; Mega gövdenin önünde değil.

## 3. Kabul

| Kabul | Sonuç | Kanıt |
|---|---|---|
| 3×1, 2+1, mega; ayrık yuva reddi | GEÇTİ | `k1core` |
| 6./11./16. modül reddi | GEÇTİ | `k1core`; 6. modül panelde de |
| Teknoloji, alan, sahiplik, aile reddi | GEÇTİ | `k1core` |
| Eşzamanlı ve yinelenen emir | GEÇTİ | `k1core` |
| Maliyet, iade, hasar | GEÇTİ | `k1core` |
| Göç, kayıt ve tekrar hash'i | GEÇTİ | `k1save`, `k1core` |
| 5 batarya, 0 üretim | GEÇTİ | `k1core` |
| Personel, enerji, stok, kapasite | GEÇTİ | `k1core`, `k1start` |
| YZ ve otomasyon sınırı | GEÇTİ (20 gün) | `k1core`, doğal akış |
| Kara ve deniz altı: gerçek dokunuşla kur, büyüt, iptal | GEÇTİ (emülasyon) | `e2e/k1.e2e.mjs`, 4 durum |
| 640×360 ve 863×360, HUD %70/100/120, 10x | GEÇTİ (emülasyon) | `e2e/k1.e2e.mjs` |
| 3k/50k/500k doğal akış, M1/M7 kıyas | GEÇTİ | §4 |
| Gerçek Android | **KOŞULMADI** | — |

**Beyan edilen test kurulumu:** `k1` e2e'de ilk kompleks koloninin kendi ekibi ve stoğuyla, durum değiştirilmeden kurulur. Gelişmiş ve Mega adımlarından önce iki teknoloji ve malzeme verilir; sonrası gerçek panel, komut ve tick'lerle yürür. Bu adımlar doğal oyun kanıtı değildir.

## 4. Testler ve ölçümler

### Birim ve arayüz
- `npm run verify`: **547/547**, 55 dosya; lint, tip denetimi ve derleme temiz.
- Yeni `k1*` dosyaları 58 test. `f51sim`'de eski yerleşim modeline ait 2 test (tek yuva seçimi, komşudan kompleks oluşması) kaldırıldı; o davranış artık yok, yerini `k1core` aldı. F6.2/F6.3 kompleks ve kayıt testleri yeni modele uyarlandı.
- UI e2e: **400 geçti / 0 başarısız** (F6.3-CLOSE 344 + `k1` 56). Ham: `e2e/results/ui-results.json`; dosyada commit ve her grubun saati var. Takım artık bağımsız gruplara bölünüp yan yana koşabiliyor; `e2e/uiMerge.mjs` eksik ya da farklı commit'ten gelen parçayı reddediyor.
- F6.3-CLOSE'un kayıp 344'lük ham çıktısı: `e2e/results/raw/F6.3-CLOSE-69c45ae-ui-stdout.txt`.

Geliştirme sırasında testlerin bulduğu ve düzeltilen hatalar:
- Odak, yüksek arazide karoyu ekran dışında bırakıyordu; 640 px'te açık kart karoyu örtüyordu.
- Dağınık karadaki başlangıçta bazı karolar hiçbir depodan erişilemiyordu.
- İnşaat paneli dolu ya da yaşanmaz karoyu varsayılan seçiyordu.
- Elektrik direği Mega yapının önünde duruyordu.
- HUD %120 ve 640×360'ta karo kartı üst çubuğu örtüyor, üst çubuk değerleri taşıyordu. Test yakalamamıştı, görüntüden görüldü; düzeltildi ve kontrol teste eklendi.
- A/B ölçümü, 100'den fazla kompleks görünürken her karede hepsinin yeniden çizildiğini gösterdi (aşağıda).

### M1 (12 koloni, 30 gün, aynı tohumlar)
| | F6.3-CLOSE | KOMPLEKS-1 |
|---|---:|---:|
| Rafine üreten koloni | 12/12 | 12/12 |
| Kriz / kıtlık | 0 / 0 | 0 / 0 |
| Nüfus değişimi | — | aynı (hibrit 3k: 3.214 → 3.212) |
| Maden (t) | 82.764 | 93.158 |
| Rafine (t) | 11.356 | 11.718 |
| Araç yolu (km) | 219.187 | 268.328 |
| Hareket eden araç | 19/19 | 19/20 |
| Mahsur araç-saati | 10 | **25** |
| İkmal | 63 | 68 |
| Biten emir | 170 | 138 |

- Biten emir azaldı: bir büyük modül emri eskiden 10–20 ayrı emir olan işi yapıyor.
- Mahsur saat arttı: silisyum-metan 500k'da 17, karbon 500k'da 8 saat. Hareket etmeyen araç yeni: silisyum-metan 3k'nın ikinci aracı; oyunun verdiği neden, hedefin daha büyük depo istemesi (KI-0055).
- Başlangıç kitleri farklı dağıldığı için fark tek bir nedene bağlanamaz.

### M7 (biyo-organik deniz araçları)
Silisyum-metan 50k: 2.501 → 6.254 km, ikinci araç artık hareket ediyor. Bor 50k: 13.758 → 11.257 km. 3k kolonilerinde araç yine yok (biyokütle ya da tesis eksik).

### Doğal akış (40 gün, durum değiştirilmeden)
`bench/k1-flow-3000/50000/500000.json`; komutlar yalnız bölge otomasyonu ve önerilen araştırma.

| Başlangıç | Nüfus (0 → 40. gün) | Kompleks | Modül |
|---|---|---|---|
| kara 3k | 3.000 → 3.326 | 9 → 11 | 15 → 20 |
| sucul 3k | 3.000 → 3.197 | 8 → 8 | 12 → 14 |
| kara 50k | 50.000 → 57.042 | 15 → 18 | 34 → 50 |
| sucul 50k | 50.000 → 54.159 | 14 → 15 | 27 → 33 |
| kara 500k | 500.000 → 570.428 | 29 → 30 | 101 → 108 |
| sucul 500k | 500.000 → 541.600 | 34 → 36 | 109 → 120 |

Her örnekte sınır aşımı 0, defter uyuşmazlığı 0, geçersiz durum 0. Komplekslerin hepsi Normal boyda kaldı (KI-0065). Kara 500k'da besin fazlası 40. günde %1,5'e iniyordu; aynı tohum tabanla 90 gün karşılaştırıldı, ikisi de aynı dengeye geliyor (594.900 ve 594.000 nüfus).

### Çizim ve hız A/B
`node e2e/ab.mjs`, taban `267b85e` ↔ aday `a24fb1a`, SwiftShader emülasyonu, 3 tekrarın medyanı. Ham: `bench/k1-ab/`. Test edilen `41b494e`'nin farkı yalnız HUD yerleşimi (CSS ve bir sınıf adı).

| Sahne | Çizim (ms) | Çizim p95 (ms) | FPS | Sim tick (ms) |
|---|---|---|---|---|
| high1x (uzak) | 4,12 → 3,83 | 6,8 → 6,8 | 20,9 → 21,7 | 0,079 → 0,082 |
| near2400 (yakın) | 13,35 → 9,74 | 27,7 → 22,1 | 6,0 → 7,3 | 0,317 → 0,153 |
| vehicles200 | 10,55 → 9,45 | 18,1 → 16,5 | 8,2 → 8,8 | 0,344 → 0,286 |
| stress10k | 14,70 → 10,44 | 25,5 → 19,5 | 7,4 → 7,8 | 0,308 → 0,189 |

- Düşen tick yok. **Tekrarlar arası oynama büyük** (near2400 tabanı 11,5–20,2 ms); makine bu koşuda önceki ölçümlerden yavaştı ve A/B sürerken kısa tip denetimleri de koştu. Güvenle söylenebilen: dört sahnede de gerileme görülmedi. Yüzde kazanç iddia edilmiyor.
- stress10k aynı iş değildir: eski sürüm binaları tek tek, yenisi üç yuvaya sığmayanları `legacy` komplekslerde çizer.
- **Ölçümün bulduğu hata:** ilk aday `c51440f` stress10k'da çizimi 11,7 ms'den 85 ms'ye çıkardı. 72 girişlik sprite önbelleği 108 kompleksi her karede yeniden çiziyordu; dolu bir gezegende de yaşanırdı. `a24fb1a` önbelleği piksel bütçesiyle sınırlıyor ve ekran dışını çizmiyor (`tests/k1art.test.ts`; ham `ab-stress10k-c51440f-before-cache-fix.json`).

## 5. Görüntüler
`docs/screenshots/KOMPLEKS-1/`, `41b494e` derlemesinden. Aynı tohum, tick, karo ve yakınlıkta önce/sonra:

| Önce (`267b85e`) | Sonra (`41b494e`) |
|---|---|
| [kara](../screenshots/KOMPLEKS-1/00-before-land-863x360.png) | [kara](../screenshots/KOMPLEKS-1/00-after-land-863x360.png) |
| [deniz altı](../screenshots/KOMPLEKS-1/00-before-subsea-863x360.png) | [deniz altı](../screenshots/KOMPLEKS-1/00-after-subsea-863x360.png) |

`01-ghost` yerleştirme · `02-site` inşaat · `03-grow` büyütme · `04-complex` kompleks kartı · `05-mega-ghost` ve `06-mega` · `07-hud70`, `07-hud120`. Her biri kara ve deniz altı, 640×360 ve 863×360.

## 6. Değişen dosyalar
- **Yeni sim:** `src/sim/macro.ts`, `src/sim/complexes.ts`, `src/sim/starter.ts`, `src/persist/macroMigration.ts`.
- **Yeni arayüz:** `src/app/tilePanel.ts`, `src/app/complexArt.ts`.
- **Uyarlanan sim ve kayıt:** `economy`, `commands`, `ai`, `life`, `meteor`, `veins`, `worldgen`, `events`, `types`, `sites` (yalnız eski kayıt göçü kaldı), `save`, `validate`, `net/view`.
- **Uyarlanan arayüz:** `render`, `game`, `hud`, `economyPanel`, `pick`, `activity`, `baseArt`, `main`, `style.css`.
- **Test ve ölçüm:** `tests/k1*.test.ts`, `bench/k1-ab/`, `e2e/k1.e2e.mjs`, `e2e/uiMerge.mjs`, `bench/k1b0.bench.ts`, `bench/k1flow.bench.ts`.

## 7. Açık kalanlar
1. **Gerçek Android KOŞULMADI** (KI-0001, KI-0063).
2. Otomasyon doğal akışta 2–3 yuvalık kompleks kurmuyor (KI-0065).
3. Karo devri/fetih olmadığı için komplekslerin el değiştirmesi denenmedi (KI-0066).
4. M1'de mahsur araç saati 10 → 25 (KI-0055).
5. Global damar kotası, maden hedefi, komşu karoya genişleme: KOMPLEKS-2 (KI-0049).
6. Modül doluluğunun görünüşü ve ileri görsel katalog: KOMPLEKS-3 (KI-0061).
7. F6.3-CLOSE raporundaki ikmal toplamı 64 → 63 düzeltildi (ham veri 63).

**Sonraki adım (başlatılmadı):** kullanıcının gerçek cihaz denemesi ve incelemesi, ardından ayrı talimatla KOMPLEKS-2.
