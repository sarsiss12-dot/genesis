# KOLONİ-1 · Fiziksel kolonizasyon, ilk yerleşim ve kalıcı maden karakolu

**Karar: TAMAMLANDI (emülasyon); saha kabulü BEKLİYOR.** Oyuncunun türü artık başka gövdelere yerleşebiliyor. İnsanlar, kumanya ve malzeme gerçek bir gemiyle gidiyor; yerleşim ancak taşınan kit kurulunca doğuyor. Hediyesiz başlayan mekanik ve biyoorganik koloniler uyduya ve **başka bir gezegene** yerleşti, ikmal aldı; insansız karakolların cevheri eve ulaştı. Üç YZ devleti de kendi isteğiyle yerleşti. Kendi kendine yeten koloni henüz kanıtlanmadı: yerleşimler ikmalle yaşıyor. Gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI.

- **Dal:** `claude/koloni-1`. **Taban:** `claude/asteroit-1-1-ekonomi`, `17404881a786c41c34047d0d3b40e0e37144b052` (oyun kodu `f6c90f3`).
- **Test edilen son oyun kodu:** `74980d59242d698b3c88c32ea23a1f7bf0dc585d`. **Son arayüz testi commit'i:** `59c87d329cffbde1beb6284504bcb6584bcdf091`; aradaki fark yalnız test, ölçüm ve belge.
- **İstem:** [KOLONI-1](../prompts/KOLONI-1.md).
- **Sürümler:** kayıt ve şema **30 → 31**, protokol **27 → 28**. Eski kayıtlar 1..30 açılır; yükleme kişi, stok ya da yerleşim üretmez.
- Merge, PR, deploy, Render değişikliği ve ücretli işlem yapılmadı. AG-02'nin dört görsel dosyası değişmedi. AG-03'e başlanmadı.
- Çalışma ortamının varsayılan dalı `claude/inspiring-archimedes-ote1wf` idi; istem ayrı dal istediği için oraya dokunulmadı.
- Depoda `AGENTS.md` yok; STATUS, yol haritası ve kararlar esas alındı.

| Kontrol noktası | Commit | Kanıt |
|---|---|---|
| A · Taban geçidi | `40b06aa` | [GATE-A.md](../../bench/koloni1/GATE-A.md): 1389/1389, 88/88 doğal satır aynı |
| B · Hedef ve yer seçimi | `fc622d6`, `466ca97` | §1 |
| C · Fiziksel yük ve insan | `40b06aa`, `3127b7d` | §2 |
| D · İlk koloni ve ikmal | `4506bb6`, `473557f`, `7dbd9fc`, `74980d5` | §3 |
| E · Maden karakolu | `40b06aa`, `3127b7d` | §4 |
| F · YZ ve arayüz | `b4d4b97`, `1697436` | §5 |
| G · Kabul | `59c87d3` | §6 – §8 |

| Alt görev | Durum | Eksik kalan |
|---|---|---|
| KOL-01 · Hedef ve yaşanabilirlik | TAMAMLANDI (emülasyon) | – |
| KOL-02 · Gemi, nüfus, yük | TAMAMLANDI (emülasyon) | – |
| KOL-03 · Yerleşim, yaşam, ikmal | KISMEN | Kendi kendine yeten koloni doğal olarak görülmedi; biyoorganik gezegen yerleşimi iki ikmalle 210 gün yaşadı, sonra sıvısı bitti |
| KOL-04 · Kalıcı karakol | TAMAMLANDI (emülasyon) | Mürettebatlı asteroit karakolu yalnız hazır sahneyle; karakoldan kendiliğinden taşıma yok |
| KOL-05 · YZ ve arayüz | TAMAMLANDI (emülasyon) | YZ karakolu doğal olarak görülmedi; YZ yalnız uyduya yerleşti |

## 1. KOL-01 · Nereye gidilir?

- Her gövde dört hükümden birini alır: **açık havada yaşanır, kapalı habitatla yaşanır, uygun değil, bilinmiyor.** Hüküm türün kimyasına, çözücüsüne, sıcaklığına, basıncına, çekimine ve habitatına bakar.
- Ekran yalnız ölçülmüş bilgiyi kullanır; ölçülmeyene "bilinmiyor" yazar ve ne yapılacağını söyler (gözlemle, sonda gönder, teknolojiyi aç). Sunucu kararı gerçek koşulla ayrıca denetler.
- Karo kartı yüzey, eğim, cevher, güneş ve sıvıyı gösterir. "Araç seçer" seçeneği inişe en uygun karoyu bulur.
- Uzak sıcaklık okuması yaklaşıktır. Kitin sınırına düşen dünyaya insan gönderilmez, önce sonda istenir.
- Dört dünyada her gövde beş tür için ölçüldü ([ham](../../bench/koloni1/worlds.tsv)): **bütün uydular havasız**, açıkta yaşanan gezegen dünya başına en çok bir. Bu yüzden ilk yerleşim çoğunlukla uyduya ve kapalı kitle olur.

## 2. KOL-02 · Gemi, insan ve yük

Üç yeni hazır araç, iki yapı için ayrı parçalarla: yerleşim gemisi, insansız karakol gemisi, ikmal gemisi. İstenirse editörde değiştirilir. Hepsi **tek yöndür**; oyuncu bunu kutuyla onaylar.

| Bedel ([ham](../../bench/koloni1/cost.json)) | Mekanik | Biyoorganik |
|---|---|---|
| Yerleşim gemisi, 8 kişi | 31 – 32 çelik, 19 – 25 bileşen, 2 – 4 tel; 4.640 – 5.200 iş-saat; 500 – 560 t itici | 79 – 93 biyokütle, 9 – 12 karbon, 3 bileşen, 5 silikat; 5.410 – 6.040 iş-saat; 520 – 580 t itici |
| Karakol gemisi, en küçük | 17 çelik, 14 bileşen, 2 tel; 2.770 iş-saat; 172 t | 44 biyokütle, 5 silikat, 3 bileşen, 1 karbon; 3.330 iş-saat |
| İkmal gemisi, en küçük | 14 çelik, 7 bileşen, 1 tel; 12 t yük | 36 biyokütle, 4 silikat, 1 bileşen, 1 karbon; 10 t yük |
| Yerleşim kiti (gemi bedeline dahil) | 4 çelik, 4 bileşen, 1 tel; 80 t depo; 900 iş-saat kurulum | 8 biyokütle, 2 karbon, 1 bileşen; 80 t depo; 1.400 iş-saat |
| İnsansız karakol kiti (dahil) | 3 çelik, 4 bileşen, 1 tel; 60 t depo; 240 iş-saat | 7 biyokütle, 1 silikat, 1 bileşen; 45 t depo; 420 iş-saat |

- **Kişi defteri:** yolcular emirle ayrılır, kalkış dakikasında evin nüfusundan bir kez düşer, yolda araçtadır, kit kurulunca karonun nüfusu olur. Uçuş mürettebatı ayrıdır. Araç kaybolursa insanlar geri gelmez.
- **Mal defteri:** kumanya, sıvı ve malzeme de aynı yolu izler. Bütün doğal koşularda eksi stok 0; kişi ve ton hesabı kapandı.
- **Kurulum:** iniş tek başına hiçbir şey kurmaz. Karo, robotların ve yolcuların gerçek işiyle, geminin gerçek elektriğiyle kurulum bitince sizin olur. Elektrik yetmezse kurulum bekler; iptal edilirse karo sahipsiz kalır.
- **Yeniden dengelenen eski araçlar:** yok. Eski parçalarla uyduya en çok 4 – 6 t (mekanik) iniyordu, hiçbir gezegene yerleşim yükü inmiyordu; bu yüzden yeni ağır kademe ve yerleşimci gövdesi eklendi.

## 3. KOL-03 · Yerleşim, yaşam ve ikmal

- Devletin her gövdede ayrı tek defteri vardır. Başlangıç hediyesi ve kuruluş payı verilmez; evin yardımı başka gövdeye ışınlanmaz.
- **Yaşam desteği gerçektir.** Kapalı kit 8 kişilik yataktır, güneşten dolan bataryayla çalışır, gece payını ayırır. Elektrik ya da kumanya biterse rezerv düşer, uyarı çıkar, sağlık bozulur, insanlar ölür.
- Doğum yalnız boş yatak, sağlık, yiyecek ve sıvı varsa olur. Tek kit doluyken doğum olmaz; ikinci kitle büyüme testte görüldü.
- Komşu karoyu almak oradaki depodan 120 silikat ve 20 çelik ister. Tek kitin deposu 80 t olduğu için ilk genişleme **ek kit** iledir.

### Doğal koşular (hediyesiz normal başlangıç)

Ham veri: [bench/koloni1/natural](../../bench/koloni1/natural/). "Saat" oyun saatidir. Oyuncunun yerini bir test sürücüsü alır; oyuncunun kullanabileceği komutlardan başkasını vermez.

| Dünya · tür · başlangıç | Yerleşim | İkmal indi | Sonuç |
|---|---|---|---|
| `s11` · kara, mekanik · 500 bin | uydu, 972. saat | 1.863 | 8 kişi, kriz 0; alüminyum kazıp çelik yaptı |
| `k7` · sucul, biyoorganik · 500 bin | uydu, 1.596 | 2.860 | 8 kişi, 233 günlük stok |
| `s11` · sucul, biyoorganik · 500 bin | uydu, 1.996 | 3.421 | 8 kişi, 90 günden uzun |
| `s11` · amfibi, mekanik · 500 bin | uydu, 1.129 | 2.061 | 8 kişi, kriz 0 |
| `k7` · kara, mekanik · 50 bin | uydu, 876 | 2.059 | 168 gün sonra 8 kişi, kriz 0 |
| `s11` · kara, mekanik · 3 bin | uydu, 2.723 | – | 8 kişi |
| `k7` · kara, biyoorganik · 3 bin | uydu, 3.230 | – | 8 kişi |
| **`s2` · kara, mekanik · 500 bin** | **başka gezegen, 12.203** | 12.263, 12.286 | 256 gün sonra 8 kişi, kriz 0; 47 günlük stok kaldı |
| **`s5` · kara, mekanik · 500 bin** | **başka gezegen, 15.438** | 15.441 (iki araç) | 256 gün sonra 8 kişi, kriz 0; 236 günlük stok kaldı |
| **`s5` · sucul, biyoorganik · 500 bin** | **başka gezegen, 15.556** | 15.561 (iki araç) | ~210 gün 8 kişi; sonra sıvı bitti, 4 kriz, **1 kişi kaldı** |

- **Gezegenler arası sorun ve çözümü:** pencere yılda yaklaşık bir açılıyor, yol 137 – 148 gün sürüyor. Yerleşimden sonra emredilen ikmal, kumanya bittikten sonra varıyordu (`s5`: 50. günde açlık). Artık ikmal yerleşimcilerle aynı pencereye hazırlanabiliyor; onlardan sonra kalkıyor, erken varırsa yörüngede bekliyor.
- **Biyoorganik gezegen yerleşimi KISMEN:** yerleşti ve ikmal aldı, ama sürücü yeni ikmal emretmeyince tükendi. O karoda kazılacak cevher yok ve çiftlik 50 t silikat istiyor. Oyuncunun bir sonraki pencere için de ikmal hazırlaması gerekiyor.
- `k4` dünyasında kapalı kitle gezegene gidiş **başarılamadı:** 700 günlük koşuda sefer başlamadı; bütün seferler ya itici ya da pencere yüzünden reddedildi. Sonuç gizlenmedi, başarı sayılmadı. Aynı koşuda ev dört kez kaynak krizi uyarısı aldı; kimse ölmedi. (Son kodda 300 günlük tekrar da aynı nedenle sefersiz bitti.)
- 3.000 kişilik başlangıçlar da yerleşti, ama iki – üç kat geç. Kimse zorlanmadı.

## 4. KOL-04 · Kalıcı maden karakolu

- İnsansız kit asteroide kıskaçla tutunur ya da uyduya ayakla iner, kendi kurulur, kendi güneşiyle kazar. Otonom kontrol için asteroit teknolojisi (`C_ASTEROID`) gerekir. Doğum, işçi ve araştırma vermez, kumanya istemez.
- Gövdenin **aynı damarından** kazar; yanında kazan araçla saatlik tavanı paylaşır. Depo dolunca, batarya bitince ya da kit aşınınca durur.
- **Doğal kanıt:** `s11` mekanik karakol 1.118. saatte kuruldu, madenci onun deposundan yükleyip **6 t demiri** 1.580. saatte eve indirdi. `k7` biyoorganik karakol 921. saatte kuruldu, **5 t demir** 1.367. saatte evdeydi. Sonra depolar doldu (59 t ve 44 t) ve kazı kendiliğinden durdu.
- **Gezegen madeni önde kalır:** `s11` karakolu saatte yaklaşık 75 kg demir çıkardı; evdeki bir maden modülü saatte 20 t çıkarır. Karakol evde olmayan cevher içindir. Asteroit yatırımı kimseye zorunlu değildir.
- **En küçük mürettebat:** insansız kitte 0, yerleşim kitinde kurulumu bitirecek en az bir yolcu. Kapasite ve bedel yukarıdaki tablodadır; seçilen değerler parça kütlesi ve güneş/batarya hesabından gelir ([gece ölçümü](../../bench/koloni1/night.txt)).
- **Sahiplik (geçici, açık karar):** oyuncu karoyu bırakırsa karo sahipsiz kalır, oradaki mal kayıp yazılır, hiçbir şey başka devlete geçmez. Hasar, elektriksizlik ya da ölüm sahipliği değiştirmez; tesis durur. El koyma kuralı savaş paketine kaldı. Bu kuralı onaylamanız ya da değiştirmeniz gerekiyor.

## 5. KOL-05 · YZ ve arayüz

**YZ, 600 gün, hediyesiz, YZ'ye özel komut yok.** Yalnız "büyüme" stratejisindeki devletler, evi rahatken ve hedefi ölçmüşken yerleşir.

| Dünya | Yapı | Yerleşim | 600. gün | En yavaş saat |
|---|---|---|---|---:|
| `c8` | mekanik | ana uydu | 8 kişi, 260 günlük stok, kriz 0 | 248 ms |
| `k12` | mekanik | ana uydu | 8 kişi, 306 günlük stok, kriz 0 | 260 ms |
| `s5` | biyoorganik | ana uydu | 8 kişi, 309 günlük stok, 40 t demir, kriz 0 | 263 ms |

Üçü de ikmali kendisi yeniledi. `s0` (tutumlu strateji) yerleşmedi; bu beklenen davranış.

**Arayüz:** Araçlar → Uzay → **Yerleşimler ve seferler.** Tek form: iş, hedef, karo, kişi, kumanya, yük. "Yolu dene" gemiyi, süreyi, yedek yakıtı, yaşam desteğini ve gerçek bedeli yazar. Tek emir yapımdan boşaltmaya kadar yürür; seçimler oyun ilerlerken kaybolmaz. Her yerleşimin kendi kartı var: kişi, yaşam, kalan gün, enerji, depo, kazı, inşaat, rota ve en acil ihtiyaç. Üst çubuk seçili gövdenin yerel değerlerini gösterir.

Ekranlar: [yol denemesi](../screenshots/KOLONI-1/n3-plan-640x360.png), [yerleşim kartı](../screenshots/KOLONI-1/n6-colony-card-863x360.png), [önden giden ikmal](../screenshots/KOLONI-1/f8-supply-ahead-640x360.png), [uydudaki yerleşim](../screenshots/KOLONI-1/n7-ground-863x360.png), [asteroitteki karakol](../screenshots/KOLONI-1/f5-post-ground-863x360.png).

## 6. Gerileme

ASTEROİT-1.1'in 88 doğal satırından **85'i aynı.** Kalan üçü ve M1 senaryosu YZ kararlarının değişmesinden geliyor:

- `s2`, `k21` YZ koşuları ve M1'in bir devleti: birkaç araştırma birkaç gün kaydı. Nüfus ve ekonomi aynı düzeyde, kriz yok.
- `q10`: madencinin 3 ve 6 t teslimatı aynı saatte. Bir devlet ayrıca yerleşim gemisi hazırladı; içindeki 1 t evin malıydı ve ölçüm onu cevher sanıyordu. Sayım yalnız madenciye bakacak biçimde düzeltildi. Sınır gevşetilmedi.
- M7 (40 ve 120 gün) tabanla aynı.
- Yörünge 18, uydu inişi 18, eve iniş 7, gidiş dönüş 3 ve doğal maden 16 satırın hepsi aynı (11 teslim, 236 t).

## 7. Performans

Taban `f6c90f3`, yeni `74980d5`. Aynı makine, başka yük yok, sıra taban-yeni-yeni-taban. Bir oyun saatinin gerçek hesap süresi, ms. [Ham](../../bench/koloni1/hour-times.txt).

| İş yükü | p50 | p95 | En yavaş saat |
|---|---:|---:|---:|
| `s28` mekanik, zor dönüş yolu | 4,9 → 5,0 | 86 → 86 | 871 → 863 |
| `s28` biyoorganik, zor dönüş yolu | 6,4 → 6,6 | 108 → 107 | 939 → 920 |
| `s16`, düzenli maden seferi | 6,3 → 6,5 | 23,6 → 26,1 | 163 → 165 |
| `k6` 4 YZ, 100 gün | 6,5 → 6,4 | 23,5 → 24,2 | 294 → 296 |
| `s11` 4 YZ, 100 gün | 7,3 → 7,2 | 27,2 → 26,9 | 155 → 165 |
| `s0` YZ, 150 gün | 3,0 → 2,8 | 51 → 50 | **1.326 → 1.267** |
| `c8` YZ, 150 gün; yeni kodda yerleşir | 3,1 → 3,2 | **10,6 → 30,7** | 132 → 137 |

| Aynı dünya, evden ayrı yerleşim sayısı | p50 | p95 | En yavaş saat |
|---|---:|---:|---:|
| 0 | 0,9 | 2,2 | 23 |
| 1 | 1,2 | 2,7 | 33 |
| 6 | 1,5 | 3,8 | 37 |

- Yerleşimi olmayan oyunda ölçülebilir fark yok. Her ek yerleşim bir oyun saatine yaklaşık 0,1 ms ekliyor.
- Sefer hazırlayan YZ, yol denediği saatlerde daha çok iş yapar: `c8`'de p95 üç katına çıktı, ama en yavaş saat aynı kaldı.
- `s0`'da 1,3 s'lik takılma **tabanda da var**; bu paket getirmedi ve gidermedi (KI-0085).

**Çizim**, bir karenin süresi (ms), aynı dünya, kamera, tick ve arayüz; iki sıra. 22 sahne: 50 / 200 uzay aracı + 200 yerel araç, 6 / 100 / 200 asteroit, yakın / orta / uzak, Faaliyet açık / kapalı. [Özet](../../bench/koloni1/draw/SUMMARY.txt).

| Sahne | p50 | p95 | p99 | En yavaş kare |
|---|---:|---:|---:|---:|
| Yakın, 200 + 200 araç, Faaliyet açık | 49,3 → 49,5 | 63 → 73 | 70 → 84 | 80 → 95 |
| Orta, 200 + 200, açık | 39,0 → 39,3 | 52 → 51 | 56 → 58 | 58 → 61 |
| Uzak, 200 + 200, açık | 34,4 → 33,3 | 42 → 44 | 54 → 49 | 56 → 51 |
| 200 asteroitlik kuşak | 1,9 → 1,9 | 2,8 → 2,9 | 3,3 → 3,5 | 5,6 → 5,7 |
| Asteroitte 50 madenci, açık | 9,8 → 9,6 | 11,5 → 11,1 | 12,8 → 12,6 | 14,1 → 12,9 |

- Yeni / taban oranı, 22 sahne ortalaması: p50 1,005, p95 1,011, p99 1,016. Aynı yapının iki sırası arasında p95 zaten ortalama %15 oynuyor; ortalamada yavaşlama yok. Yakın kalabalıkta 200 araçla p95 63 → 73 çıktı, 50 araçla 63 → 58 indi: bu ölçüm o farkı gürültüden ayıramıyor.
- 1 yerleşimden 6'ya: p50 ortalama %2, p95 %12 yüksek; sıralar arası oynama %10. Uydu sahnesi ilk ölçümde iki ayrı uyduyu karşılaştırıyordu (11,4 → 20); sahne düzeltilip yeniden ölçüldü (11,8 → 12,3). Ev sahnesinin bir satırı ilk ölçümde p95 35 → 50 verdi; dört ek tekrarla 43 → 49 oldu, özet altısını da içerir.
- 10x canlı akış, yazılımla çizen emülatörde: 200 + 200 araçlık kalabalıkta 1,8 – 2,8 FPS, madencili sahnede yaklaşık 11 FPS; tabanla aynı düzey. Bu sayılar gerçek telefonu göstermez.
- Bellek (zorunlu temizlikten sonra, 10x'te 1 dakika): taban 5,6 MB, yeni 5,6 – 5,7 MB; 1 yerleşim 7,9, 6 yerleşim 8,0 – 8,1 MB. [Ham](../../bench/koloni1/heap.jsonl).
- **KI-0079 iyileşmedi, açık.**

## 8. Testler

Linux bulut, 4 işlemci, Node 22, Playwright 1.63.0, Chromium. Android ekranları **emülasyondur**.

| Koşu | ASTEROİT-1.1 | KOLONİ-1 |
|---|---|---|
| Vitest | 1389 / 1389 | **1445 / 1445** (56 yeni) |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz e2e | 34 bölüm, 1424 / 1424 | 36 bölüm, **1508 / 1508** |
| Doğal yerleşim akışı, dokunmatik arayüz | – | 640×360 biyoorganik ve 863×360 mekanik geçti |
| HUD %70, 100, 120 | – | iki ekranda geçti |

**Değiştirilen eski denetimler:** ilk koşuda 13 sonuç takıldı. Dokuzu sabit yazılmış kayıt sürümünü (30), dördü hazır uzay aracı sayısını (9) bekliyordu; ikisini de bu paket bilerek değiştirdi. Beklentiler 31 ve 12 yapıldı ve 36 bölüm baştan koşuldu. Atlanan ya da gevşetilen test yok.

**Zaman sınırındaki test:** `tests/e2heap.test.ts` içindeki "won back once" testi 20 s sınırına yakındır. `npm run verify` bu oyun koduyla önce 1445/1445 geçti. Gün sonunda makine yavaşladı (aynı iş yükü 1,7 kata kadar uzun sürdü) ve 4 işçiyle yapılan üç tam koşuda yalnız bu test 21 – 23 s ile zaman aşımına uğradı; **değişmemiş taban da** aynı anda aynı testte takıldı (1388/1389, 20,3 s). 2 işçiyle, aynı sınırla son koşu 1445/1445. Sınır değiştirilmedi. Yeni kod bu testi %7 – 20 uzatıyor, çünkü o dünyadaki YZ artık sefer planlıyor. Yavaş bir makinede yeniden takılabilir (KI-0087).

**Hazır sahneyle sınananlar (doğal kanıt değildir):** mürettebatlı küçük gövde, yaşam desteği kesintisi, araç kaybı, ikinci kit ve doğum, komşu karo alma, çok yerleşimli performans sahnesi, `kol` arayüz bölümü.

**KOŞULMADI:** gerçek Android, gerçek ağ, yeni oyuncu, Safari, Firefox. Yabancı oyuncunun ne gördüğü yalnız süreç içi görünümle denendi; bu bir ağ testi değildir.

## 9. Açık kalanlar

1. Kendi kendine yeten koloni kanıtlanmadı; yerleşimler ikmalle yaşar (KI-0087).
2. Biyoorganik gezegen yerleşimi iki ikmalden uzun yaşamadı.
3. Gemiler tek yöndür. Tahliye ve kurtarma yok; UZAY-LOJİSTİK-1'in işi.
4. Terk kuralı geçicidir ve kararınızı bekler.
5. KI-0079 (yakın çizim) ve KI-0085 (yol araması takılması) açık.
6. Bir birim testi zaman sınırına yakın (§8); yavaş makinede takılabilir.

Büyük gemi, istasyon, tanker, otomatik taşıma ağı, toplu göç, bağımsız devlet ve savaş yapılmadı; [sözleşmede](../design/KOLONI-1_CONTRACTS.md) plan olarak durur. Sonraki paket **UZAY-LOJİSTİK-1** ve AG-03 ayrı onay ister; ikisine de başlanmadı.
