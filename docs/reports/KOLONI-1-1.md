# KOLONİ-1.1 · Fiziksel muhasebe, hedeften sefere, koloni yaşamı

**Karar: TAMAMLANDI (emülasyon); saha kabulü BEKLİYOR.** Gemi yükü, evin deposu ve koloni artık aynı kilogramı sayıyor. Oyuncu gövdeye dokunup işi seçiyor; tek emir varışa kadar yürüyor. Üç biyoorganik gezegen kolonisi ilk gelişten sonra dörder yıllık ikmal penceresini yaşadı; ikisinde hiç kayıp olmadı. Düzeltmenin bedeli var: biyoorganik gemiler ağırlaştı, madenciler daha az cevher getiriyor ve `s5` dünyasındaki biyoorganik gezegen yolculuğu artık yapılamıyor. Kendi kendine yeten koloni hâlâ yok. **Gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI.**

- **Dal:** `claude/koloni-1-1`. **Taban:** `claude/koloni-1`, `5047a616d0abce385529de0a0426ebf140269bd0` (oyun kodu `74980d5`); üstüne yalnız plan commit'i `a6888a2`.
- **Test edilen son oyun kodu:** `e797ee78cc6402495fd200fda55c59ab59ea3629`. Oyun hesabı `3eecc59`'dan beri aynı; aradaki tek kaynak farkı bildirim yazısının dokunuşu geçirmesidir (`style.css`, 1 satır). Doğal koşular ve süre ölçümleri `3eecc59`, Vitest ve arayüz `e797ee7` üzerindedir.
- **İstem:** [KOLONI-1-1](../prompts/KOLONI-1-1.md). **Kararlar:** DEC-0153 – DEC-0159.
- **Sürümler:** kayıt ve şema **31 → 32**, protokol **28 → 29**. Eski kayıtlar 1..31 açılır; kaynak hediye edilmez.
- Merge, PR, rebase, zorla gönderme, deploy, Render değişikliği ve ücretli işlem yapılmadı. AG-02'nin dört dosyası (`baseArt.ts`, `moduleArt.ts`, `complexArt.ts`, `flora.ts`) değişmedi. UZAY-LOJİSTİK-1 ve AG-03 başlatılmadı.
- Çalışma ortamının varsayılan dalı `claude/inspiring-archimedes-ote1wf`; istem ayrı dal istediği için oraya dokunulmadı.

## Kabul matrisi

| Alt görev | Durum | Kanıt | Eksik kalan |
|---|---|---|---|
| **K11-01** · Fiziksel muhasebe | **TAMAM** (emülasyon) | §1, `tests/koloni11a`, `11m`, `11k`; `bench/koloni1-1/A`, `regression` | – |
| **K11-02** · Hedefe dokun, işi seç | **TAMAM** (emülasyon) | §2, `tests/koloni11b`; arayüz `gor`, `gornat` | Gerçek yeni oyuncu ve gerçek telefon denemedi |
| **K11-03** · Yaşam, ikmal, genişleme | **TAMAM** (emülasyon); KOL-03 **KISMEN** kalır | §3, `tests/koloni11c`; arayüz `yas`; `bench/koloni1-1/natural` | Kendi kendine yeten koloni yok; terk kuralı kararınızı bekliyor |
| **K11-04** · Regresyon ve kabul | **TAMAM** (emülasyon) | §4 – §6 | Gerçek Android, ağ, yeni oyuncu, Safari, Firefox KOŞULMADI |

| Kontrol noktası | Commit |
|---|---|
| A · Tek ağırlık, v31 → v32 | `b96e222` |
| B · Hedefe bağlı sefer akışı | `4800893` |
| C · Yaşam hattı, genişleme, ikmal | `446ff27`, `be77ca9`, `bf012dd`, `06f9183`, `b0d634a`, `6adcbeb`, `4e3348b`, `0cdb6b2`, `0199e33`, `942b8b5` |
| C · Serbest uçuş hesabı | `70ce942` |
| D · Biyoorganik araç boyu, son ölçümler | `3eecc59`, `0662382`, `a166c69`, `e797ee7` |

## 1. K11-01 · Bir kilogram her yerde bir kilogram

**Hata gerçekti.** Ambardaki bir porsiyon sıvı 3 kg tartılıyor, ama evin deposundan 1 ton düşüyordu: yaklaşık **333 kat**. Yolcuların ve kabin kumanyasının ağırlığı da uçuşta hiç yoktu.

Artık tek birim kilogramdır ([sözleşme](../design/KOLONI-1-1_CONTRACTS.md)): porsiyon 3 kg, tayın 1 kg, yolcu 80 kg, kabinde kişi başına günde 1,6 kg. Geri kazanım yalnız bir kez sayılır. İtici ayrı bir stoktur; yaşam sıvısından iki kez düşmez.

| Örnek | Eski | Yeni |
|---|---|---|
| 100 kişi-gün sıvı yüklemek (100 t stok) | evden 100 t çıkar | evden **300 kg** çıkar: 100 → 99,7 t |
| Geminin ağırlaşması | 300 kg | 300 kg |
| Boşaltınca hedefe giren | sayı 100, ekranda "100 t" | 300 kg = 0,3 t |
| 100 t mal | 100 t | 100 t |
| Canlı geminin 150 günlük kumanyası | ağırlıksız | 1.440 kg, yolda eriyerek azalır |
| 8 yolcu | ağırlıksız | 640 kg |

- Bütün sefer tek defterde toplanır: **başlangıç = tüketilen + kaybolan + kalan.** Test kalkış, uçuş, iniş, yerleşim, kısmi boşaltma, yeniden yükleme, iptal ve araç kaybını iki yapıda da kilogramla kapatır. Eksi, NaN, taşma ve çift emir reddedilir.
- **Eski kayıt:** kitte yaşayan koloninin stoğu aynı gün sayısını korur (sayı porsiyondu, 3 kg'dan kütleye çevrilir). Pompalı kolonide ve evde sayı baştan beri tondu, ton kalır. Evin eskiden fazla ödediği geri verilmez; kayıtta kaynağı yok. Yoldaki gemi yolunu eski ağırlığıyla bitirir.

### Bunun bedeli

Mekanik araçlar değişmedi. Biyoorganik gemiler artık kendi kumanyasını taşıdığı için aynı yükle kalkamadı. Eşik, fizik ya da parça bedeli gevşetilmedi; hazır araçlar **daha büyük boy** seçiyor ve oyuncu o boyun gerçek bedelini ödüyor.

| Biyoorganik hazır araç, `s2` dünyası | Boş ağırlık | İş-saat | İnişten sonra kalan |
|---|---|---|---|
| Uydu iniş sondası | 5,0 → 7,4 t | 1.720 → 2.230 | 0,72 → 0,36 km/s |
| Eve dönen gemi | 9,2 → 9,3 t | 2.610 → 2.540 | 0,88 → 0,06 km/s |
| İkmal gemisi | 7,7 → 16,7 t | 2.380 → 3.970 | 0,79 → 2,87 km/s |

`Malzeme fiziği` araştırılınca yerleşim ve ikmal gemilerine kompozit gövde seçeneği gelir; gerçek kompozit ister ([bedeller](../../bench/koloni1-1/cost.json), [bütün araçlar, altı dünya](../../bench/koloni1-1/A/)).

### Ölçerken bulunan ikinci hesap hatası

Yoldaki ikmal gemileri bazen "yol bozuldu" diyor, geç kalıyor ya da kayboluyordu. Serbest uçuş hesabı doğru yeri bulup sonra yuvarlama yüzünden bırakıyordu (UZAY-ARAÇ-1'den beri; 20.000 rastgele düşüşün 5'i). Düzeltildi (DEC-0158). Aynı plan her saat okunduğunda eski kod 90'ın 27'sinde "varır" diyordu, yeni kod 90'ın 90'ında.

## 2. K11-02 · Hedefe dokun, işi seç

Eskiden sonda göndermek için gökyüzünü bırakıp Araçlar → Uzay → Üretim yolunu bulmak gerekiyordu. Şimdi:

1. Bir gövdeye dokunun. Kart yalnız orada anlamlı işleri gösterir: **Sonda gönder, Yörünge keşfi, Yüzeye iniş, Maden karakolu, Koloni kur, İkmal gönder, Maden seferi.**
2. İşi seçin. Hedef hazır gelir. İlk engel tek satırda yazar ve onu açan ekrana götürür (araştırma, tesis, araç).
3. "Yolu dene" gerçek bedeli, süreyi, pencereyi, kalan iticiyi ve tek yön uyarısını yazar.
4. Onaylayın. Tek emir yapım, fırlatma, yol ve inişi yürütür; aynı kart hangi adımda olduğunu gösterir. Varınca sıradaki iş önerilir.

- Hazır duran araç yeniden kullanılır; ikincisi yapılmaz. Çift dokunuş ikinci emir vermez. İptalde geri ödeme yoktur, araç yerinde kalır.
- Ölçülmemiş gövdenin cevheri, uygunluğu ve sahibi yazılmaz.
- 640×360 ve 863×360'ta, HUD %70, %100 ve %120'de, ayrıca 1280 masaüstünde sınandı. `gornat` hediyesiz normal başlangıçla bütün yolu dokunarak yürür.

| Önce | Sonra |
|---|---|
| [uzay ekranı](../screenshots/KOLONI-1-1/once1-uzay-ekrani-640.png), [uydu kartı](../screenshots/KOLONI-1-1/once2-uydu-karti-640.png) | [kart](../screenshots/KOLONI-1-1/p1-card-hud100-640.png), [iş](../screenshots/KOLONI-1-1/p2-task-hud100-640.png), [yolda](../screenshots/KOLONI-1-1/p3-under-way-640.png), [indi](../screenshots/KOLONI-1-1/p4-landed-640.png) |

Hediyesiz tam akış: [ölçülmemiş](../screenshots/KOLONI-1-1/t1-unmeasured-640.png) → [kilitli iş ve nedeni](../screenshots/KOLONI-1-1/t2-locked-640.png) → [iş](../screenshots/KOLONI-1-1/t3-task-640.png) → [plan](../screenshots/KOLONI-1-1/t4-plan-640.png) → [yapım](../screenshots/KOLONI-1-1/t5-building-640.png) → [uçuş](../screenshots/KOLONI-1-1/t6-flight-640.png) → [varış](../screenshots/KOLONI-1-1/t7-arrived-640.png) → [sıradaki](../screenshots/KOLONI-1-1/t8-next-640.png).

**Gerçek bir yeni oyuncu denemedi: KOŞULMADI.** Akışı bir test sürücüsü yürüdü.

## 3. K11-03 · Koloni yaşamı

**`s5`'in gerçek nedeni:** sıvı birimi değil, tek seferlik hazırlıktı. İlk pencerede hazırlanan iki ikmal ~210 gün yetti; oyun sonraki pencereyi ve o güne kadar eksik kalacağı söylemiyordu, sürücü de yeni ikmal emretmedi.

Artık sefer emrinden **önce** ve yerleşim kartında sürekli yazar: inişte kaç günlük stok olacağı, kişi başına kullanım, sonraki geminin en erken varışı, o güne kadar eksik kalan tayın, sıvı ve bakım parçası, gereken gemi sayısı. Tarih "bugünkü hesap" diye işaretlidir, söz değildir. "Sonraki pencereye hazırla" aynı formu eksiklerle doldurur; **emri yine oyuncu verir**, kendiliğinden tekrar yoktur.

Doğal koşular on bir ayrı neden gösterdi, hepsi giderildi: kit parçasızlıktan duruyordu, rampada geçen aylar sayılmıyordu, canlı ikmal gemisi koloninin kumanyasını yiyordu, dolacak yataklar sayılmıyordu, ağır gemi tek yanmada itici yitiriyordu, varıştaki uydular görülmüyordu, kıl payı gemi öneriliyordu, yabancı toprağa iniliyordu, 100'ün altındaki eksik sıfır yazıyordu, gemi dolmama nedenini söylemiyordu, serbest uçuş hesabı kayıyordu (DEC-0155 – DEC-0158).

### Doğal koşular (hediyesiz normal başlangıç, son kod)

Pencere yılda yaklaşık bir açılır, yol 137 – 165 gün sürer. Bir test sürücüsü yalnız oyuncunun verebildiği komutları verir. [Ham satırlar](../../bench/koloni1-1/natural/).

| Dünya · tür | Yerleşim | Yıllık ikmal varışı | Süre | Sonuç |
|---|---|---|---|---|
| **`s46` · kara, biyoorganik** | başka gezegen, 12.245. saat | 1 + sonraki **4 pencere** | 1.480 gün | **8 kişi, hiç kayıp yok**, evde uyarı 0 |
| **`s40` · kara, biyoorganik** | başka gezegen, 16.137 | 1 + **4** (8 gemi) | 1.480 gün | **8 kişi, hiç kayıp yok** |
| `s3` · sucul, biyoorganik | başka gezegen, 10.760 | 1 + **4** (6 gemi) | 1.480 gün | ilk pencerede gemi ~23 gün geç kaldı, **1 kişi öldü**; doğumla yeniden 8 |
| `s2` · kara, mekanik | başka gezegen, 12.325 | 1 + **4** (8 gemi) | 1.480 gün | 8 kişi, kayıp yok |
| `s11` · kara, mekanik | uydu, 1.014; ikinci kit 1.410 | 27 gemi (çoğu yapı malzemesi) | 710 gün | **16 kişi**, komşu karo alındı |
| `k7` · sucul, biyoorganik | uydu, 2.044 | 1 | 245 gün | 8 kişi, 135 günlük stok |
| `s11` · sucul, biyoorganik | uydu, 2.302 | 1 | 245 gün | 8 kişi, 136 günlük stok |
| `s2` · kara, biyoorganik, kompozit | uydu, 1.886 | 1 | 245 gün | 8 kişi, 139 günlük stok |
| `s2` · kara, biyoorganik, kompozitsiz | **yerleşemedi** | – | 700 gün | 635 denemenin hepsi "iniş yakıtı yetmiyor" |

İstenen "en az iki ardışık ikmal döngüsü" biyoorganik iki gezegende dörder pencereyle kanıtlandı. Eksi stok bütün koşularda 0. Evdeki yaşam uyarılarının hepsi önlendi, ölüm yok. Ara kodla alınan **başarısız** koşular da [duruyor](../../bench/koloni1-1/natural/OZET.txt).

Kendi kendine yeterlilik yok: gemiler gelmezse kiler ekranda yazan günde biter ve insanlar ölür. Bunu ayrı bir test doğrular.

### Büyüme sırası

Tek kit 8 yatak ve 80 t depodur; komşu karo 140 t malzeme (120 silikat, 20 çelik) ister. Bu yüzden kart sırayı baştan söyler: **ikinci kit → yatak ve depo → malzeme → komşu karo.** Fiyat ve kapasite değişmedi. [Büyüme kartı](../screenshots/KOLONI-1-1/y3-buyume-640.png), [komşu karo](../screenshots/KOLONI-1-1/y4-komsu-karo-863.png), [ömür çizelgesi](../screenshots/KOLONI-1-1/y1-gezegen-omur-hud100-640.png), [sonraki pencere](../screenshots/KOLONI-1-1/y2-koloni-pencere-640.png).

**Doğal kanıt (`s11` mekanik):** ikinci kit 1.410. saatte kuruldu, nüfus 8 → 16 oldu; malzeme gemilerle taşındı, komşu karo 3.312. saatte emredildi ve 3.720. saatte alındı. Bu karo 23 malzeme gemisi istedi: ilk genişleme gerçekten pahalıdır.

### Terk kuralı: kararınız gerekiyor

Bugünkü geçici kural (DEC-0151) değişmedi:

- İçinde insan olan karo bırakılamaz. Boş karoyu "Karoyu bırak" ile, ikinci onaydan sonra bırakabilirsiniz.
- Bırakılan karo sahipsiz kalır; kit ve depodaki bütün mal (kit başına en çok 80 t) **kayıp** yazılır, kimseye geçmez, geri alınmaz.
- Herkes ölürse karo ve mal sizin kalır, tesis durur. Oradaki malı eve taşıyacak bir yol bugün yok; tek seçenek yeni yerleşimci göndermek.

## 4. Gerileme

Son kodda bütün taban koşuları tekrarlandı. [Satır satır önce / sonra](../../bench/koloni1-1/regression/TABLO.md), [nedenler](../../bench/koloni1-1/regression/README.md).

| Koşu | KOLONİ-1 | KOLONİ-1.1 |
|---|---|---|
| İlk yörünge | 18 / 18 | 18 / 18; 15'inde uyduya itici yetmiyor, tabanda da 15 |
| Uyduya iniş | 18 / 18 | **18 / 18** |
| Eve iniş | 7 / 7 | **7 / 7** |
| Gidiş dönüş (ev yörüngesine) | 3 / 3 | **3 / 3** |
| Doğal asteroit madeni | 11 / 16 teslim, 236 t | **11 / 16 teslim, 201 t** |
| Titanyum → alaşım → fırlatıcı | 2 / 2 | 2 / 2 |
| YZ madenciliği, 20 devlet | – | 15 satır birebir aynı; toplam teslim aynı |
| YZ koşuları `c`, `l1-a`, `s2`, `k21` | – | üçü aynı; `k21`'de günlük küçük kayma |
| M1 ve M7, 40 ve 120 gün | – | alan alan aynı |
| Eksi stok / kriz | 0 / 0 | 0 / 0 |

**Maden neden 236 → 201 t?** Mekanik toplam aynı (136 t). Fark biyoorganikte: 100 → 65 t. Madenci 576 kg kumanyasını artık gerçekten taşıyor ve bu kadar az cevher kaldırıyor. `c5` dünyasında hiçbir hazır biyoorganik madenci 1 t yükle dönemiyor (8 → 0 t); `s11`'de ise ilk kez döndü (0 → 4 t). Sayıyı geri getirmek için bir ayar yapılmadı.

KOLONİ-1'in kendi doğal yerleşim ve YZ koşuları:

| Koşu | KOLONİ-1 | KOLONİ-1.1 |
|---|---|---|
| `s11` kara · amfibi · 3 bin, mekanik | uydu 972 · 1.129 · 2.723. saat | 1.023 · 1.132 · 2.723 |
| `k7` 50 bin mekanik · 3 bin biyoorganik | uydu 876 · 3.230 | 876 · 3.226 |
| `k7` · `s11` sucul biyoorganik | uydu 1.596 · 1.996 | 1.599 · 2.029 |
| İnsansız karakol `s11` · `k7` | 1.118 · 921; cevher eve indi | 1.172 · 954; cevher eve indi |
| `s5` mekanik, başka gezegen | 15.438; 256 gün izlendi, 236 günlük stok | 15.456; **591 gün izlendi, 8 kişi, 450 günlük stok** |
| **`s5` biyoorganik, başka gezegen** | 15.556; ~210 gün sonra 1 kişi | **gidemiyor:** 762 denemede itici yetmiyor |
| `k4` kapalı kitle gezegen | gidemiyor | gidemiyor |
| YZ `c8` · `k12` · `s5`, 600 gün | 8'er kişi; 260 · 306 · 309 günlük stok | 8'er kişi; 260 · 306 · 308 günlük stok, kriz 0 |

**`s5` biyoorganik gerçek bir kayıptır.** KOLONİ-1'deki yolculuk 8 kişiyi ve kumanyalarını ağırlıksız taşıdığı için mümkündü. Gerçek ağırlıkla en hafif gövdede bile yörüngede yaklaşık 5,0 km/s kalıyor ve bu o gezegene inmeye yetmiyor. Kolaylaştırılmadı.

## 5. Performans

Taban KOLONİ-1 `74980d5`, yeni `3eecc59`. Aynı makine, başka yük yok, sıra taban-yeni-yeni-taban. Bir oyun saatinin hesap süresi, ms, iki koşunun ortalaması. [Ham](../../bench/koloni1-1/perf/hour-times.txt).

| İş yükü | p50 | p95 | p99 | En yavaş saat |
|---|---:|---:|---:|---:|
| `s28` mekanik, zor dönüş yolu | 4,7 → 4,6 | 72 → 72 | 383 → 393 | 738 → 714 |
| `s28` biyoorganik | 6,3 → 6,2 | 94 → 92 | 380 → 395 | 786 → 818 |
| `s16`, düzenli maden seferi | 5,8 → 5,6 | 24,5 → 28,9 | 65 → 85 | 139 → 132 |
| `k6`, 4 YZ, 100 gün | 6,1 → 6,1 | 22,0 → 22,1 | 30 → 30 | 261 → 266 |
| `s11`, 4 YZ, 100 gün | 6,4 → 6,5 | 24,1 → 23,8 | 33 → 32 | 159 → 152 |
| `s0`, YZ, 150 gün | 2,4 → 2,4 | 39 → 34 | **326 → 96** | **1.001 → 519** |
| `c8`, YZ, 150 gün, yerleşen devlet | 2,4 → 2,4 | 23,6 → 26,3 | 44 → 34 | 100 → 104 |

- `s0`'daki takılma yarıya indi; serbest uçuş hesabı artık daha az adımda bitiyor. Bitmedi: KI-0085 açık.
- Yerleşim sayısı 0 → 1 → 6: p95 1,7 → 2,1 → 2,6 ms.
- **Yeni yavaş saatler:** yıllık pencere haftalarında bekleyen gemi günde en çok bir kez gerçek kalkışını dener. `s46` koşusunda ~2.000 günde 35 saat 350 ms'yi geçti, en kötüsü 1,1 s. Ekran çizilirken ya da her tick'te yol hesabı yapılmaz.

**Bellek** (zorunlu temizlikten sonra, 10x'te 1 dakika, ikişer kez A-B-B-A): 5,7 → 5,7 MB; 1 yerleşim 8,0, 6 yerleşim 8,2 MB. [Ham](../../bench/koloni1-1/perf/heap.jsonl).

**Çizim**, bir karenin süresi (ms), aynı dünya, kamera ve tick; iki sıra, 22 sahne ([özet](../../bench/koloni1-1/draw/SUMMARY.txt)):

| Sahne | p50 | p95 | p99 | En yavaş kare |
|---|---:|---:|---:|---:|
| Yakın, 200 + 200 araç, Faaliyet açık | 29,3 → 29,4 | 40,6 → 45,5 | 46 → 50 | 52 → 54 |
| Orta, 200 + 200, açık | 22,4 → 22,4 | 26,1 → 25,8 | 31 → 29 | 35 → 34 |
| Uzak, 200 + 200, açık | 20,2 → 20,0 | 30,1 → 22,7 | 31 → 26 | 33 → 28 |
| Asteroitte 50 madenci, açık | 5,6 → 5,5 | 7,5 → 9,4 | 8,3 → 9,8 | 8,6 → 10,9 |

- 22 sahnenin ortalama oranı (yeni / taban): p50 0,999, p95 0,988, p99 0,976. Genel yavaşlama yok.
- Yakın 200 + 200 sahnesinde p95'in yönü sıraya bağlı: ilk sırada 37 → 50, ters sırada 44 → 41. Aynı yapı iki sırada %47'ye kadar oynuyor; KOLONİ-1'in 63 → 73 farkı da bu gürültünün içindedir. KI-0079 açık kalır.
- Sayılar KOLONİ-1 raporundakinden düşük çünkü makine bu kez daha hızlıydı. Yalnız aynı satırdaki iki değer karşılaştırılabilir.

## 6. Testler

Linux bulut, 4 işlemci, Node 22, Playwright 1.63.0, Chromium. Android ekranları **emülasyondur**. [Ham çıktılar](../../bench/koloni1-1/tests/).

| Koşu | KOLONİ-1 | KOLONİ-1.1 |
|---|---|---|
| Vitest | 1445 / 1445 | **1512 / 1512** (67 yeni) |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz e2e | 36 bölüm, 1508 / 1508 | **39 bölüm, 1644 / 1644** |

- **`e2heap`** (sınır 20 s, değişmedi), 2 işçiyle ikişer kez: taban 16,5 ve 15,3 s; yeni 16,6 ve 15,2 s. Tam takım hem 2 işçiyle hem varsayılan `npm run verify` ile geçti.
- **Yük altında bir takılma:** başka bir ağır koşuyla aynı anda çalışan bir Vitest koşusunda `f61labor` testinin süre karşılaştırması takıldı (41 ms, sınır 35 ms). Boş makinede iki tam koşuda geçti. Test ve sınır değişmedi; [çıktısı duruyor](../../bench/koloni1-1/tests/vitest-yuk-altinda.txt).

- **Son koşunun bulduğu hata:** 39 bölümün ilk tam koşusunda `gor` bölümü bir denetimde takıldı (1643 geçti, 1 hata). Gözlemevinin 3,5 saniyelik bildirimi 863 px ekranda, HUD %120'de `Seferi başlat` düğmesinin üstüne geliyor ve dokunuşu yutuyordu. Bildirim artık dokunuşu geçirir (`e797ee7`). Denetim bildirimi her ölçekte bilerek çıkarır; eski yapıda takılır, yenisinde geçer. Tabloda bu commit'le baştan koşulan 39 bölüm var. [İlk koşu](../../bench/koloni1-1/tests/ui-ilk-kosu.txt).

**Değiştirilen eski denetimler** (atlanan ya da gevşetilen yok):

- 29 test dosyasında ve arayüzde sabit yazılmış kayıt sürümü 31 → 32, protokol 28 → 29. `bilim1c` örnek kayıt listesine v31 eklendi.
- `uzay11a`: test küçük karınlı iniş sondasını sınar; hazır boy büyüdüğü için artık onu adıyla ister. Ağırlık karşılaştırmasında kumanya ayrı düşülür.
- `koloniYard` yardımcısı yerleşim gemisini 8 yolcuyla tartar.
- `ast` ve `kol` arayüz bölümleri yeni iş düğmelerine dokunur; eski düğmeler kalktı.
- `ast1nat` ölçücüsü ambarı en dolu anında okur; eskiden boşaltma ortasında okuyup 6 t yerine 4 t görüyordu. `kolai` ölçücüsü sıvıyı kilogramdan okur.

**Hazır sahneyle sınananlar (doğal kanıt değildir):** `gor`, `yas` ve `kol` arayüz bölümleri, kilerin bitmesi ve ölüm, araç kaybı, 1 ve 6 yerleşimli performans dünyaları.

**KOŞULMADI:** gerçek Android, gerçek ağ ve çok oyunculu, yeni oyuncu, Safari, Firefox.

## 7. Açık kalanlar

1. Kendi kendine yeten koloni kanıtlanmadı; KOL-03 KISMEN. Koloniler ikmalle yaşar ve her pencere için oyuncunun emri gerekir.
2. Terk kuralı geçici; kararınızı bekler.
3. `s5` biyoorganik gezegen yolculuğu ve `c5` biyoorganik madenciliği gerçek ağırlıkla yapılamıyor; `s2` biyoorganik uydu yerleşimi kompozit ister.
4. İlk pencere kayarsa kiler birkaç gün kısa kalabilir (`s3`: 1 ölüm). Ekran riski yazar, engellemez.
5. Pencere haftalarında tek tek yavaş saatler (en kötüsü 1,1 s) ve yakın kalabalık çizim (KI-0085, KI-0079).
6. Gemiler tek yön; tahliye ve kurtarma yok.

Tam liste [KI-0088](../KNOWN_ISSUES.md). KI-0079, KI-0085 ve KI-0087 açık kalır.

## 8. UZAY-LOJİSTİK-1 için bağımlılık ve öneri

Başlatılmadı; onayınızı ister. Bağlı olduğu parçalar: kilogram defteri (`solventKg`, `fuelKg`), pencere hesabı (`lifeline.ts`) ve eksik listesi. Önerim ilk iş olarak **tekrarlayan ikmal rotası**: bugün oyuncunun her yıl elle verdiği emir odur ve doğal koşulardaki kayıpların çoğu tek bir pencerenin kaçmasından geldi. Kurtarma gemisi ve tanker ondan sonra gelmeli.

## 9. Değişen dosyalar

Taban `a6888a2`'ye göre 45 kaynak dosyası. Başlıcaları:

- **Muhasebe:** `src/sim/hold.ts`, `settle.ts`, `yard.ts`, `larders.ts`, `habitat.ts`, `life.ts`, `craft.ts`, `fluids.ts`, `src/persist/save.ts`, `validate.ts`, `src/net/protocol.ts`
- **Uçuş ve araç:** `kepler.ts`, `transfer.ts`, `flightTick.ts`, `spaceflight.ts`, `spaceDesign.ts`, `missionFit.ts`
- **Sefer ve yaşam hattı:** `voyages.ts`, `errands.ts` (yeni), `lifeline.ts` (yeni), `sight.ts`, `aiSettle.ts`
- **Arayüz:** `errandPanel.ts` (yeni), `lifePlan.ts` (yeni), `settlePanel.ts`, `skyPanel.ts`, `spacePanel.ts`, `discovery.ts`, `hud.ts`, `style.css`
- **Testler:** `tests/koloni11a`, `11b`, `11c`, `11k`, `11m`; `e2e/gor.e2e.mjs`, `e2e/yas.e2e.mjs`

**AG-02 çakışma denetimi:** dört görsel dosya tabanla birebir aynı. `codex/ag-02-visual` dalının (`09e8c72`) kaynakta değiştirdiği dosyalar yalnız bu dördü; bu paketin değiştirdiği dosyalarla **ortak dosya yok**. Çizim dosyalarına dokunulmadı.
