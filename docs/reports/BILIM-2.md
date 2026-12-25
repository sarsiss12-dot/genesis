# BİLİM-2 — Sonuç raporu

Tarih: 2026-12-25 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: BİLİM-1 (oyun kodu `a71ea68`, kapanış `156dd90`).
**Test edilen oyun kodu: `1b86f2c`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `078a18f`, B `c6dc441`, C `d4bc0c9`, D kod `b80979a`, `1b86f2c`. Her aşama bütün birim testlerini geçtikten sonra gönderildi.
İstem: [prompts/BILIM-2.md](../prompts/BILIM-2.md) (main) · Kararlar: DEC-0120 – DEC-0124
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A YZ başlangıcı ve besin (BIL1-08) | TAMAMLANDI | `078a18f` | 48 YZ kolonisinde çöken 12 → 0, aç geçen gün 1.387 → 0 (§3) |
| B gözlem çekirdeği | TAMAMLANDI | `c6dc441`, `1b86f2c` | tespit → yörünge → uzaktan tanıma; altı alet; örtülme, gece, hava, ufuk (§4) |
| B bilim dengesi (BIL2-02) | **KISMEN** | `c6dc441`, `b80979a` | puan artık birikmiyor; ama 50.000 kişi eski ağacı yine 3 – 4 haftada bitiriyor (§5) |
| C gökyüzü ekranı | TAMAMLANDI (emülasyon) | `d4bc0c9` | seçim, neden bekliyor, emir, otomasyon, ağaca bağlantı (§6) |
| C çizim gerilemesi (KI-0080) | TAMAMLANDI (emülasyon) | `d4bc0c9` | aynı karelerde fark yok; eski bulgu ölçüm oynaması (§7) |
| D kabul | TAMAMLANDI (emülasyon) | `1b86f2c` | vitest 1179/1179, arayüz 1025 geçti, 0 hata (§8, §10) |
| Kuyruklu yıldız, çoklu yıldız | **BEKLİYOR** | — | kuyruklu yıldız dünya üreticisinde yok, icat edilmedi; çoklu yıldız denenmedi |
| Gerçek Android, ağ, yeni oyuncu | **KOŞULMADI** | — | §13'teki liste |
| YÖRÜNGE-1 ve sonrası, sohbet | **BAŞLATILMADI** | — | istem gereği |

## 2. Oyuncu için ne değişti

**Gökyüzü artık baştan belli değil.** Başta yalnız yıldızı ve kendi gezegeninizi bilirsiniz. Kendi uydularınız "?" işaretli silüettir. Öbür cisimlerin varlığı, sayısı ve adı gizlidir.

**Gözlemevi gerçek bir alettir.** Bulunduğu karodan, kendi göğüne bakar. Gündüz, bulut, fırtına, ufuk, yıldızın parıltısı ve araya giren başka bir cisim gözlemi durdurur. İşçi veya enerji yoksa çalışmaz.

**Her cisim üç adımda öğrenilir:** tespit, yörünge, uzaktan tanıma. Uzaktan yalnız sınıf görünür: kaya veya gaz, yaklaşık sıcaklık ve basınç, sıvı. Maden yatağı, canlı ve arazi için oraya gitmek gerekir.

**Alet seçimi önemli.** Teleskop soluk uydulara, kızılötesi karanlık asteroitlere ulaşır. Radar gündüz ve bulutta da çalışır ve uzaklığı doğrudan ölçer. En uzak cisimler için iki ayrı karoda girişimölçer gerekir.

**Kendi hâline bırakabilir veya yönetebilirsiniz.** Arama ve takip kendiliğinden yürür. İsterseniz bir cisme "Önce bunu gözle" dersiniz ya da ikisini de kapatırsınız.

**Yeni gökyüzü ekranı** araştırma ekranının içindedir. Bilinen sistemi çizer; bekleyen her işin nedenini ve çaresini söyler.

**Kayıt ve ağ.** Kayıt ve şema 26, protokol 23. Eski kayıtlar açılır; duran gözlemevleri bir kez teleskopla gelir, eski erişim kaybolmaz.

## 3. A — YZ başlangıcı ve besin

**Kök neden:** ışıkla beslenen YZ türü loş gezegene yerleşiyordu. Tarla verimi ışıkla azaldığından besin, eldeki işgücünün iki-üç katını istiyordu. Ne inşa edilirse edilsin koloni eriyordu.

**Düzeltme:** türün besin yükü başlangıçta gerçek tarla formülüyle hesaplanır. YZ'nin türü ve gezegeni birlikte seçilir; yük işgücünün %65'ini aşarsa başka tür denenir. Stok, gizli üretim veya koruma verilmedi.

16 dünya, 48 YZ, 120 gün, eski ve yeni kod aynı tohumla:

| | BİLİM-1 | A sonrası | Son kod |
|---|---:|---:|---:|
| Yarıdan aza düşen koloni | 12 | 0 | 0 |
| Laboratuvarsız koloni | 14 | 1 | 1 |
| Rafinerisiz koloni | 13 | 0 | 0 |
| Aç geçen koloni-günü | 1.387 | 0 | 0 |

- Sucul `s2` 50.000: 141 kişiye düşen koloni şimdi 56.371. Sucul `l1-a` 500.000: 1.462'ye düşen şimdi 645.300; aynı dünyada laboratuvar kurmayan ikinci koloni de beş laboratuvar kuruyor.
- Sorunsuz sekiz dünya A'dan sonra **birebir aynı** kaldı. Etkilenen dünyalarda YZ başka türdür; bu yüzden orada kişi kişi karşılaştırma yapılamaz.
- Kalan tek laboratuvarsız koloni (`w0`, 3.000 kişi): 57 karo ve 28 pilon işgücünün yarısını alıyor. Küçük koloni üretimi sorunu, açık (§12).
- Koloni başına satırlar: `bench/bilim2/ai/OZET.txt` ve `ai/son/`.

## 4. B — Gözlem

| Alet | Teknoloji | Ne yapar | Nerede durur |
|---|---|---|---|
| Düz gözlem aleti | Gözlem | yakın gezegenler, büyük uydular | gündüz, bulut |
| Optik teleskop | Optik algılama | soluk uydular; yakın gezegenin yüzünü haritalar | gündüz, bulut |
| Geniş alan kamerası | Göksel ölçüm | yalnız arama, çok hızlı | gündüz, bulut |
| Tayfölçer | Uzay bilimi | yalnız uzaktan tanıma | gündüz, bulut |
| Kızılötesi algılayıcı | Kızılötesi gökbilim (yeni) | karanlık asteroitler; bulutta ve gündüz yarım hızla | parıltı |
| Radar ve radyo çanağı | Radyo ve radar gözlemi (yeni) | uzaklığı doğrudan ölçer; gündüz, bulut, parıltı engellemez | yalnız yakın cisim |
| Girişimölçer ögesi | Girişimölçer dizisi (yeni) | en küçük ve en uzak cisimler | iki ayrı karo ister |

- Radar yoksa yörünge için en az üç günlük konum yayı gerekir. Beklerken gözlemevi başka cisme bakar.
- Yörüngesi ölçülmemiş cisim haritada **son görüldüğü yerde** durur; belirsizliği zamanla büyür.
- Üç yeni teknoloji **deney düzeneği** ister: gereken alet çalışan bir gözlemevinde takılı değilse araştırma başlamaz.
- **Dünya üreticisinin sınırı:** gezegen, uydu ve asteroit kuşağı var; kuyruklu yıldız yok. Üretici ikinci yıldız kurabiliyor, ama hazırlık ekranı bunu sunmuyor ve bu pakette denenmedi. Hiçbiri icat edilmedi.
- **Sömürü kapalı:** her cismin her adımı bir kez puan verir. Aynı ölçüm ikinci kez puan vermez.

## 5. B — Bilim dengesi

Doğal başlangıç; hiçbir şey verilmedi. Ok: BİLİM-1 → BİLİM-2, saat. "Öncelik" oyuncunun seçtiği ağaçtır. "En dolu havuz" koşunun son günündeki en yüksek kullanılmayan puandır.

| Koloni (tohum) | Öncelik | Göksel ölçüm | Hafif alaşım | Uçuş | Eski ağaç biter, gün | Kızılötesi / Radyo, gün | En dolu havuz | İlk cisim, gün | Yörünge / tanıma |
|---|---|---|---|---|---|---|---|---:|---|
| Kara 3.000 (s1), 120 gün | Gezegen | 1.093 → 1.128 | 730 → 731 | 1.264 → 1.302 | 53 → 54 | 57 / 59 | 10.030 → 1.109 | 42 | 8 / 1 (14 cisimlik dünya) |
| Kara 3.000 (s1), 120 gün | Uzay | 569 → 539 | 1.170 → 1.137 | 1.158 → 1.241 | 62 → 64 | 66 / 62 | 9.688 → 1.076 | 34 | 6 / 1 (14 cisimlik dünya) |
| Kara 3.000 (s1), 120 gün | Yaşam | 812 → 765 | 1.033 → 1.139 | 1.378 → 1.361 | 57 → 57 | 59 / 60 | 9.468 → 1.110 | 42 | 7 / 1 (14 cisimlik dünya) |
| Kara 3.000 (s3), 365 gün | Uzay | 592 → 626 | 1.719 → 1.795 | 1.431 → 1.736 | 81 → 88 | 91 / 87 | 22.218 → 1.688 | 33 | 13 / 8 (17 cisimlik dünya) |
| Kara 50.000 (s1) biyoorganik, 120 gün | Gezegen | 467 → 467 | 250 → 250 | 554 → 571 | 23 → 24 | 24 / 24 | 11.041 → 1.256 | 15 | 9 / 4 (14 cisimlik dünya) |
| Kara 50.000 (s1) biyoorganik, 120 gün | Uzay | 166 → 166 | 352 → 367 | 440 → 437 | 24 → 25 | 26 / 24 | 12.066 → 1.232 | 15 | 10 / 3 (14 cisimlik dünya) |
| Kara 50.000 (s1) biyoorganik, 120 gün | Yaşam | 261 → 261 | 381 → 381 | 531 → 535 | 22 → 22 | 28 / 23 | 11.087 → 1.271 | 18 | 9 / 4 (14 cisimlik dünya) |
| Kara 50.000 (s1), 120 gün | Gezegen | 467 → 467 | 250 → 250 | 554 → 571 | 23 → 24 | 24 / 24 | 11.041 → 1.264 | 15 | 9 / 4 (14 cisimlik dünya) |
| Kara 50.000 (s1), 120 gün | Uzay | 166 → 166 | 352 → 367 | 440 → 437 | 24 → 25 | 26 / 24 | 12.066 → 1.232 | 15 | 10 / 3 (14 cisimlik dünya) |
| Kara 50.000 (s1) kıt, 365 gün | Uzay | 166 → 166 | 352 → 367 | 440 → 437 | 24 → 25 | 26 / 24 | 25.418 → 1.817 | 15 | 11 / 6 (14 cisimlik dünya) |
| Kara 50.000 (s1), 120 gün | Yaşam | 261 → 261 | 381 → 381 | 531 → 535 | 22 → 22 | 28 / 23 | 11.087 → 1.271 | 18 | 9 / 4 (14 cisimlik dünya) |
| Kara 50.000 (s2), 365 gün | Uzay | 186 → 183 | 311 → 298 | 368 → 371 | 22 → 23 | 25 / 21 | 28.235 → 1.913 | 6 | 17 / 9 (19 cisimlik dünya) |
| Kara 500.000 (s1), 60 gün | Gezegen | 469 → 469 | 374 → 374 | 638 → 730 | 27 → 30 | 31 / — | — → 903 | 53 | 0 / 0 (14 cisimlik dünya) |
| Kara 500.000 (s1), 60 gün | Uzay | 211 → 211 | 610 → 513 | 591 → 613 | 40 → 42 | 44 / 41 | — → 938 | 43 | 2 / 0 (14 cisimlik dünya) |
| Kara 500.000 (s1), 60 gün | Yaşam | 494 → 518 | 561 → 568 | 924 → 895 | 39 → 39 | 40 / 41 | — → 871 | — | 0 / 0 (14 cisimlik dünya) |
| Sucul 3.000 (s1), 120 gün | Gezegen | — → 1.386 | — → 1.048 | — → 1.723 | — → 72 | 76 / 74 | — → 943 | 57 | 1 / 1 (18 cisimlik dünya) |
| Sucul 3.000 (s1), 120 gün | Uzay | — → 968 | — → 1.328 | — → 1.726 | — → 76 | 75 / 68 | — → 945 | 46 | 1 / 1 (18 cisimlik dünya) |
| Sucul 3.000 (s1), 120 gün | Yaşam | — → 1.339 | — → 1.338 | — → 1.800 | — → 75 | 74 / 71 | — → 948 | 43 | 1 / 1 (18 cisimlik dünya) |
| Sucul 3.000 (s2) biyoorganik, 120 gün | Gezegen | 818 → 809 | 590 → 590 | 993 → 1.005 | 41 → 42 | 43 / 44 | 11.997 → 1.083 | 27 | 4 / 1 (19 cisimlik dünya) |
| Sucul 3.000 (s2) biyoorganik, 120 gün | Uzay | 506 → 509 | 778 → 793 | 988 → 1.027 | 44 → 46 | 46 / 40 | 11.903 → 1.076 | 22 | 4 / 1 (19 cisimlik dünya) |
| Sucul 3.000 (s2) biyoorganik, 120 gün | Yaşam | 637 → 715 | 838 → 878 | 1.020 → 1.116 | 42 → 46 | 41 / 45 | 11.733 → 1.084 | 30 | 4 / 1 (19 cisimlik dünya) |
| Sucul 50.000 (s1), 120 gün | Gezegen | 414 → 414 | 217 → 217 | 536 → 538 | 22 → 22 | 22 / 30 | 5.331 → 1.099 | 11 | 3 / 1 (18 cisimlik dünya) |
| Sucul 50.000 (s1), 120 gün | Uzay | 182 → 181 | 354 → 319 | 530 → 544 | 23 → 24 | 23 / 20 | 5.615 → 1.118 | 7 | 3 / 1 (18 cisimlik dünya) |
| Sucul 50.000 (s1), 120 gün | Yaşam | 243 → 243 | 332 → 333 | 521 → 557 | 22 → 23 | 20 / 22 | 5.658 → 1.117 | 11 | 3 / 1 (18 cisimlik dünya) |
| Sucul 50.000 (s2), 365 gün | Uzay | 207 → 207 | 350 → 350 | 509 → 561 | 23 → 24 | 24 / 21 | 25.082 → 1.913 | 10 | 17 / 5 (19 cisimlik dünya) |
| Sucul 500.000 (s2), 60 gün | Gezegen | 330 → 330 | 260 → 260 | 381 → 399 | 16 → 17 | 19 / 19 | — → 959 | 12 | 1 / 1 (19 cisimlik dünya) |
| Sucul 500.000 (s2), 60 gün | Uzay | 192 → 190 | 352 → 364 | 542 → 598 | 25 → 27 | 24 / 25 | — → 1.113 | 9 | 9 / 4 (19 cisimlik dünya) |
| Sucul 500.000 (s2), 60 gün | Yaşam | 249 → 258 | 358 → 359 | 545 → 574 | 23 → 24 | 21 / 23 | — → 928 | 11 | 1 / 1 (19 cisimlik dünya) |
| Bor (amfibi) 3.000 (s1), 120 gün | Gezegen | — → 1.978 | — → 1.636 | — → 2.511 | — → 105 | 108 / 105 | — → 885 | 98 | 1 / 1 (18 cisimlik dünya) |
| Bor (amfibi) 3.000 (s1), 120 gün | Uzay | — → 1.168 | — → 2.331 | — → 2.237 | — → 117 | 117 / 113 | — → 831 | 82 | 1 / 0 (18 cisimlik dünya) |
| Bor (amfibi) 3.000 (s1), 120 gün | Yaşam | — → 1.734 | — → 1.735 | — → 2.185 | — → 97 | 94 / 97 | — → 896 | 72 | 1 / 1 (18 cisimlik dünya) |
| Bor (amfibi) 50.000 (s1), 120 gün | Gezegen | 427 → 427 | 259 → 259 | 533 → 535 | 22 → 22 | 23 / 38 | 12.169 → 1.112 | 11 | 4 / 1 (18 cisimlik dünya) |
| Bor (amfibi) 50.000 (s1), 120 gün | Uzay | 182 → 180 | 306 → 318 | 386 → 407 | 24 → 25 | 25 / 22 | 12.406 → 1.169 | 10 | 5 / 1 (18 cisimlik dünya) |
| Bor (amfibi) 50.000 (s1), 365 gün | Uzay | 182 → 180 | 306 → 318 | 386 → 407 | 24 → 25 | 25 / 22 | 24.819 → 1.929 | 10 | 13 / 5 (18 cisimlik dünya) |
| Bor (amfibi) 50.000 (s1), 120 gün | Yaşam | 276 → 276 | 296 → 298 | 494 → 488 | 21 → 22 | 22 / 22 | 12.935 → 1.163 | 11 | 4 / 1 (18 cisimlik dünya) |

**Ne düzeldi**
- **Puan birikmiyor.** 120. günde en dolu havuz 5.300 – 12.900 iken şimdi 800 – 1.300; bir yılda 22.000 – 28.000 iken 1.700 – 1.900. Kimsenin beklemediği bilimin laboratuvarı dinlenir, işçisi başka işe geçer.
- **Gözlem uzun süre sürüyor:** ağaç bittiğinde cisimlerin çoğu daha ölçülmemiş oluyor.
- Kriz, kıtlık olayı ve eksi stok: 35 koşuda 0.

**Ne düzelmedi (KISMEN)**
- 50.000 kişi eski ağacı yine 22 – 25 günde bitiriyor. Üç yeni teknoloji bunu pek uzatmıyor. Fiyatları topluca yükseltmedim; istem bunu yasaklıyor.
- Girişimölçer ikinci bir gözlemevi karosu ister; otomasyon bunu kurmaz. Bilinçli oyuncu yatırımıdır.

**Fırsat maliyeti:** atmosferik uçuş ölçülen koşuların çoğunda en çok %10 geç. En kötü iki ölçüm: kara 500.000 gezegen önceliği 638 → 730 saat (+%14) ve kara 3.000 (`s3`) uzay önceliği 1.431 → 1.736 saat (+%21). Neden: eskiden boşta biriken uzay puanı artık birikmiyor, laboratuvar da dinleniyor.

**Malzeme fiziği istisnası:** `B_MATERIALS` tek kural dışı teknolojidir. Yaşam ve İleri Bilimler ağacındadır, ama fiyatında teknik puan baskındır (105 biyolojik, 230 teknik; kendi payı %31). İleri fizik doğası gereği teknik ağırlıklıdır; bu pakette değiştirilmedi.

**Mekanik ve biyoorganik** 50.000 kişilik kara kolonide aynı araştırma sürelerini veriyor; fark araç ve taşımadadır (IND21-10).

## 6. C — Gökyüzü ekranı

- **Yol:** Araştırma → "Gökyüzü". Laboratuvar satırından, teknoloji kartından ve cisim ayrıntısından da açılır; geri düğmesi aynı yere döner.
- **Grafik:** ölçülmüş yörünge çizgi, ölçülmemiş yer kesik bant, bilinmeyen uydu "?" halkası. Bir parmakla kayar, iki parmakla yakınlaşır. Oyun saati görünümü oynatmaz.
- **Cisim kartı:** üç adım ve ilerlemesi, son gözlem, belirsizlik, kazanılacak puan ve **neden bekliyor**: teknoloji, gözlemevi yok, kadro, enerji, onarım, kapalı, eksik donanım, gündüz, hava, ufuk, parıltı, örtülme, plan kapalı, yay kısa. Çaresi varsa düğme oraya götürür.
- **Gizlilik:** bulunmamış cisim sayfada, haritada ve ağ paketinde yoktur. Uydusu bulunan ama kendisi bulunmamış gezegenin kimliği paketten çıkarıldı.

## 7. C — Çizim gerilemesi (KI-0080)

BİLİM-1 raporu "uzak ve orta görünümde olasılıkla %7 – %11 yavaş" demişti. O ölçüm serbest akan oyunu karşılaştırıyordu; aynı sürümün kendi tekrarları bile %40 oynuyordu.

**Yeni yöntem** (`AB_REPLAY`): dünya aynı saatte dondurulur, bütün sürümler **birebir aynı kareleri** çizer, piksel okunarak çizimin bittiği beklenir. Sürümler dönüşümlü ölçülür, blok sırası her turda ters çevrilir. Çizilen nesne sayıları eşit çıktı; birkaç sahnede bir canlı veya bitki fark etti.

| Sahne | Blok sırası | Kod | LOJİSTİK-1.1 ort./p50/p95 | BİLİM-1 ort./p50/p95 | BİLİM-2 ort./p50/p95 | BİLİM-1 → 2, p50 |
|---|---|---|---|---|---|---:|
| 200 araç, uzak | düz | son | 22,7 / 22,2 / 27,4 | 22,3 / 21,6 / 26,4 | 22,9 / 21,7 / 33,3 | %0 |
| 200 araç, uzak | ters | son | 22,5 / 22,1 / 25,5 | 22,4 / 22,1 / 25,3 | 23,9 / 22,3 / 35,4 | +%1 |
| 200 araç, uzak | düz | son, uzun | — | 20,6 / 20,0 / 25,1 | 20,2 / 19,8 / 23,2 | −%1 |
| 200 araç, uzak | ters | son, uzun | — | 21,6 / 21,0 / 26,2 | 21,2 / 20,9 / 25,3 | %0 |
| 200 araç, orta | düz | C | 26,7 / 26,3 / 30,1 | 26,6 / 26,3 / 29,7 | 26,6 / 26,4 / 29,8 | %0 |
| 200 araç, orta | düz | son | 28,3 / 27,2 / 38,0 | 30,2 / 27,6 / 40,9 | 29,9 / 27,7 / 38,4 | %0 |
| 200 araç, yakın | düz | C | 39,0 / 37,0 / 55,5 | 38,1 / 36,8 / 49,8 | 36,5 / 35,5 / 42,5 | −%4 |
| 200 araç, yakın | düz | son | 36,2 / 35,0 / 46,5 | 36,7 / 35,8 / 48,2 | 40,0 / 36,7 / 52,9 | +%3 |
| 200 araç, yakın | düz | son, uzun | — | 34,6 / 33,8 / 42,7 | 36,1 / 33,9 / 50,4 | %0 |
| 200 araç, yakın | ters | son, uzun | — | 33,2 / 31,6 / 48,9 | 33,1 / 32,1 / 47,6 | +%2 |
| 200 araç dağınık, uzak | düz | C | 26,7 / 25,9 / 33,9 | 28,2 / 26,0 / 37,9 | 29,4 / 26,3 / 40,9 | +%1 |
| 200 araç dağınık, uzak | ters | son | 27,8 / 25,9 / 37,0 | 26,5 / 23,7 / 35,9 | 25,9 / 24,2 / 35,0 | +%2 |
| 200 araç dağınık, orta | düz | C | 30,0 / 28,9 / 36,9 | 33,7 / 31,4 / 43,9 | 30,8 / 29,7 / 40,4 | −%5 |
| 200 araç dağınık, orta | ters | son | 31,0 / 29,3 / 40,9 | 30,3 / 28,6 / 39,8 | 31,3 / 29,0 / 47,8 | +%1 |
| 200 araç dağınık, yakın | düz | C | 37,3 / 36,5 / 46,8 | 37,6 / 35,6 / 50,6 | 36,5 / 36,1 / 41,4 | +%1 |
| 200 araç dağınık, 1x | düz | C | 29,1 / 27,8 / 40,0 | 27,9 / 26,8 / 36,8 | 28,5 / 27,4 / 37,3 | +%2 |
| Donanımlı şehir, yakın | ters | C | 35,8 / 34,0 / 46,6 | 34,3 / 34,1 / 38,1 | 34,8 / 33,7 / 45,0 | −%1 |
| Donanımlı şehir, orta | ters | C | 27,1 / 25,1 / 37,4 | 26,0 / 25,4 / 31,2 | 29,5 / 25,2 / 44,3 | −%1 |
| Donanımlı şehir, orta | düz | C | 25,5 / 25,0 / 30,5 | 25,7 / 25,3 / 29,1 | 25,2 / 24,9 / 28,6 | −%2 |

Ortalama, ortanca (p50) ve p95 milisaniyedir. "Kod" sütununda C = `d4bc0c9`, son = `1b86f2c`; arada çizim kodu değişmedi. Kısa satırlar 180 – 420, uzun satırlar 640 – 800 karedir.

- **Tekrarlanabilir gerileme yok; kod değiştirmek gerekmedi.** BİLİM-1'e göre ortanca kare süresi satırlarda −%5 ile +%3 arasında oynuyor, satırların ortancası yaklaşık +%0,5. Bu ölçüm %2'den küçük bir farkı ayıramaz.
- **p95 kısa ölçümde güvenilmez.** "200 araç, uzak" kısa ölçümde iki sırada da %26 – %40 yüksek çıktı; 800 karelik iki yinelemede %3 – %8 düşük. "Yakın" uzun ölçümünde bir sırada +%18, öbüründe −%3.
- Donanımla doldurulmuş şehir üç sürümde de aynı sürüyor; haritada görünen donanım parçaları neden değil.
- Zamanın %80'den fazlası çizilen piksellerin kendisidir (bu ortamda ekran kartı yok). Oyun kodunun payı kare başına 2 – 4 ms.
- Görsel kalite veya simülasyon düşürülmedi.

**Oyun içi FPS** (serbest akış, 4 kat yavaşlatılmış işlemci, 200 araç, 10x, sıra başına 3 çift, ortanca; BİLİM-1 → BİLİM-2):

| Sahne | FPS, düz sıra | FPS, ters sıra | Çizim ort. ms, düz | Çizim ort. ms, ters | p95 ms, düz | p95 ms, ters |
|---|---|---|---|---|---|---|
| 200 araç, uzak | 6,5 → 6,5 | 5,3 → 6,3 | 13,2 → 12,7 | 15,8 → 12,8 | 21,4 → 22,5 | 27,8 → 20,8 |
| 200 araç, orta | 4,3 → 5,3 | 5,8 → 5,1 | 20,6 → 17,3 | 15,4 → 18,0 | 36,0 → 35,3 | 33,0 → 30,7 |
| 200 araç, yakın | 4,9 → 5,1 | 5,0 → 4,4 | 18,3 → 18,7 | 18,0 → 21,9 | 39,1 → 40,7 | 36,0 → 40,9 |

Sıra ters çevrilince fark da yön değiştiriyor: ikinci ölçülen sürüm çoğunlukla hızlı çıkıyor. İki sıranın ortalamasında uzak görünüm biraz hızlı, orta görünüm eşit, yakın görünüm biraz yavaş. Bu ölçüm sürümleri ayırmaya yetmez; karar yukarıdaki aynı kare ölçümüne dayanır.

## 8. Kabul ölçümleri

**Simülasyon adımı** (iki set, 7'şer dönüşümlü çift; ms; `b80979a` ile ölçüldü, sonra yalnız parıltı ve gündüz formülü değişti):

| Dünya | Ortalama ms (iki set) | Fark | p95 ms |
|---|---|---|---|
| Oyuncu 500.000 | 0,027 → 0,028 | +%3, +%4 | 0,046 → 0,050 |
| 1 YZ 500.000 | 0,047 → 0,047 | +%7, −%5 | 0,121 → 0,123 |
| 1 YZ 50.000 | 0,033 → 0,032 | −%2, −%5 | 0,080 → 0,077 |
| 1 YZ 3.000 | 0,020 → 0,018 | −%10, −%6 | 0,045 → 0,042 |
| 4 YZ 500.000 | 0,093 → 0,097 | +%7, +%1 | 0,230 → 0,227 |
| 200 araç | 0,101 → 0,098 | −%5, −%1 | 0,139 → 0,139 |
| 200 farklı tasarım | 0,109 → 0,102 | −%5, −%7 | 0,147 → 0,132 |

Setler arası oynama farklardan büyük. 4 YZ'li dünyada küçük bir artış olası (en çok 0,007 ms). YZ dünyalarının bir bölümünde YZ artık başka tür, bu yüzden karşılaştırma tam eşit değil.

**40 günlük doğal akış** (hepsinde kriz 0, eksi stok 0, geçersiz durum 0):

| Koloni, 40 gün | Son nüfus | Karo | Çıkan t | Üretilen t |
|---|---|---|---|---|
| Sucul 3.000 | 3.203 → 3.202 | 15 → 15 | 5.968 → 5.764 | 1.276 → 1.198 |
| Sucul 50.000 | 54.159 → 54.159 | 15 → 15 | 10.758 → 10.786 | 2.195 → 2.207 |
| Bor (amfibi) 50.000 | 55.472 → 55.472 | 34 → 34 | 13.356 → 13.387 | 2.378 → 2.390 |
| Derin deniz 50.000 | 56.140 → 56.140 | 35 → 35 | 10.676 → 10.676 | 1.657 → 1.657 |
| Kara 3.000 | 3.326 → 3.326 | 36 → 36 | 6.434 → 6.413 | 1.035 → 1.055 |
| Kara 50.000 | 57.042 → 57.042 | 36 → 36 | 12.122 → 12.209 | 2.200 → 2.208 |

Sucul 3.000 kişi 40 günde %6 az üretiyor; 120 günlük sucul 3.000 koşularında bu fark yok.

**120 günlük muhasebe** (her malzeme için: gelen = kullanılan + duran + yolda + şantiyede). 12 koloninin hepsinde **fark 0 t, kayıp 0, kriz 0**:

| Koloni (tohum) | Çıkan t | Üretilen t | Taşıma, kişi-saat | Bina emri p50/p95 saat | Araç emri p50/p95 saat |
|---|---|---|---|---|---|
| Sucul 3.000 (k21) | 8.111 → 8.237 | 1.896 → 1.980 | 37.580 → 38.800 | 49/68 → 49/68 | 32/92 → 32/92 |
| Sucul 3.000 (l1-b) | 9.004 → 8.965 | 1.978 → 1.976 | 75.000 → 74.580 | 72/120 → 72/120 | 76/288 → 76/288 |
| Sucul 50.000 (t1-b) | 18.617 → 18.852 | 4.765 → 4.976 | 243.430 → 249.700 | 54/102 → 52/102 | 16/43 → 16/43 |
| Sucul 500.000 (l1-a) | 62.207 → 63.916 | 10.248 → 10.258 | 1.345.690 → 1.119.980 | 51/341 → 52/348 | 15/61 → 15/61 |
| Bor (amfibi) 3.000 (e21) | 8.745 → 8.866 | 2.059 → 2.141 | 75.600 → 77.000 | 49/105 → 44/105 | 57/103 → 57/103 |
| Bor (amfibi) 3.000 (l1-a) | 8.573 → 8.684 | 2.071 → 2.153 | 51.140 → 51.760 | 50/74 → 50/74 | 23/60 → 23/60 |
| Bor (amfibi) 50.000 (k1-flow) | 19.365 → 19.850 | 3.147 → 3.229 | 316.700 → 319.040 | 64/78 → 64/78 | 13/35 → 13/35 |
| Kara 100.000 (l1-c) | 30.180 → 30.310 | 5.585 → 5.814 | 260.860 → 255.860 | 38/354 → 37/354 | 21/40 → 25/40 |
| Kara 3.000 (f40-s) | 8.157 → 8.196 | 1.925 → 1.961 | 41.940 → 43.560 | 57/120 → 58/120 | 45/96 → 45/96 |
| Kara 3.000 (l1-a) | 7.738 → 7.862 | 1.666 → 1.754 | 26.000 → 27.160 | 45/63 → 45/63 | 33/75 → 33/75 |
| Kara 50.000 (k21) | 19.298 → 19.433 | 3.304 → 3.394 | 237.180 → 236.980 | 52/78 → 53/78 | 12/44 → 12/44 |
| Kara 500.000 (t1-b) | 73.795 → 72.382 | 11.694 → 11.783 | 2.008.590 → 2.030.660 | 33/313 → 33/315 | 44/67 → 44/67 |

Çıkan ve üretilen miktar BİLİM-1'in %5 yakınında. Taşıma işi −%17 ile +%4 arasında değişti.

**M1 ve M7** hatasız bitti. M1 (30 gün, YZ): 3.000 → 3.241 kişi, kriz ve kıtlık 0. M7 (sucul, biyoorganik araçlar): 38 karo keşfedildi, 45 analiz, mahsur kalan araç 0.

**YZ, 120 gün:** §3. **Kayıt:** sürüm 1 – 25'in hepsi açılıyor; aynı tohum ve emirler ara kayıtla da aynı dünyayı veriyor.

## 9. Kabulde bulunan ve düzeltilen hatalar

1. **Soğuk dünyalar gezegen bulamıyordu.** Yıldızdan uzak dünyalarda (metan türleri) bütün iç gezegenler sürekli "parıltıda" sayılıyordu. Sucul 50.000 (`s1`) 120 günde yalnız kendi uydusunu biliyordu. Parıltı ve gündüz artık o dünyanın aldığı ışıkla küçülür: aynı koloni 120 günde artık 18 cisimden 7'sini biliyor (`1b86f2c`).
2. **Uçuş gecikiyordu.** Öneri, puanı yeni gözlem teknolojilerine harcıyordu; Uzay öncelikli 500.000 kişi uçuşu 591 yerine 780 saatte alıyordu. Öneri artık onları sona koyuyor, havuz 400 yerine 800'de doluyor (`b80979a`).
3. Uydusu bulunan ama kendisi bulunmamış gezegenin kimliği ağ paketinde gidiyordu (`d4bc0c9`).
4. Gözlemevi, yayı daha kısa olan bir yörüngeye üç gün boş bakıyordu; artık başka cisme geçer (`c6dc441`).
5. HUD %70'te gökyüzü ekranında bir düğme 24 pikselden küçüktü (`d4bc0c9`).

## 10. Testler ve değişen eski beklentiler

- `npx vitest run`: **1179/1179**, 100 dosya (BİLİM-1: 1134). Yeni: `bilim2a`, `bilim2b`, `bilim2c` ve BİLİM-1 koduyla yazılmış gerçek kayıt.
- Arayüz e2e, 21 bağımsız bölüm: **1025 geçti, 0 hata** (BİLİM-1: 972). Yeni bölüm: `b2`.

| İstenen test | Nerede |
|---|---|
| Doğal tesis inşası, donanım takma | `bilim2b` "natural flow, nothing given"; e2e `b2` akışları (640 kara, 863 sucul) |
| Enerjisiz, işçisiz, kapalı durma | `bilim2b`, `bilim2c`, `b2` |
| Hedef takibi, örtülme, parıltı, bilgi aşamaları | `bilim2b` |
| İki devlet bilgi izolasyonu, yanlış ve çift emir | `bilim2b`, `b2` sızıntı işi (süreç içi ağ benzetimi) |
| Eski kayıt, deterministik ilerleme, bilim sömürüsü | `bilim2b`, `bilim1c` |
| YZ hayatta kalma | `bilim2a`, `bench/bilim2/ai/` |

Donanım ve teknoloji **verilen** denemeler test içinde "declared set-up" diye işaretlidir; doğal akış kanıtı sayılmadı.

| Değişen test | Eski → yeni | Neden |
|---|---|---|
| Sürüm sayıları (24 dosya, 5 e2e bölümü) | 25/22 → 26/23 | kayıt ve protokol |
| `bilim1`, `b1` | 35 → 38 teknoloji | üç yeni teknoloji |
| YZ araç tasarımı sınırı | en çok 4 → 5 sürüm | A sonrası bu dünyada YZ başka tür; keşif aracının deposunu dört kez büyütüyor. **Gevşetildi** |
| `bilim2b` doğal akış | radar öneriyle → oyuncunun seçimiyle | öneri artık radarı uçuştan sonraya koyuyor (bu paketin kendi testi) |

## 11. Görüntüler

`docs/screenshots/BILIM-2/` (emülasyon).

| Konu | Görüntü |
|---|---|
| Başlangıç | [kara 640](../screenshots/BILIM-2/gok-baslangic-640x360.png) · [sucul 863](../screenshots/BILIM-2/gok-baslangic-863x360-sea.png) |
| Özet ve bilinen cisimler | [640](../screenshots/BILIM-2/gok-ozet-640x360.png) · [863](../screenshots/BILIM-2/gok-ozet-863x360-sea.png) |
| Hedef ve üç adım | [640](../screenshots/BILIM-2/gok-hedef-640x360.png) · [863](../screenshots/BILIM-2/gok-hedef-863x360-sea.png) |
| Neden bekliyor | [enerji](../screenshots/BILIM-2/gok-neden-enerji-640x360.png) · [donanım](../screenshots/BILIM-2/gok-neden-donanim-640x360.png) |
| Deney düzeneği | [640](../screenshots/BILIM-2/gok-duzenek-640x360.png) |
| Harita | [863](../screenshots/BILIM-2/gok-harita-863x360-sea.png) · [son görülen yer](../screenshots/BILIM-2/gok-harita-son-gorulen-863x360.png) |
| HUD 640 | [%70](../screenshots/BILIM-2/gok-hud70-640x360.png) · [%100](../screenshots/BILIM-2/gok-hud100-640x360.png) · [%120](../screenshots/BILIM-2/gok-hud120-640x360.png) |
| HUD 863 | [%70](../screenshots/BILIM-2/gok-hud70-863x360-sea.png) · [%100](../screenshots/BILIM-2/gok-hud100-863x360-sea.png) · [%120](../screenshots/BILIM-2/gok-hud120-863x360-sea.png) |

## 12. Açık sorunlar (KI-0081)

1. **Ağaç hâlâ erken bitiyor** (§5). Yeni paketlerin teknolojileri gerekiyor; toplu fiyat artışı önerilmez.
2. **Üretilmiş adlar ipucu veriyor:** "Planet 5 II" bulunan cismin sırasını söyler, yani bulunmamış başka gezegenler olduğunu düşündürür. Adın keşif sırasına göre verilmesi eski kayıt ve testleri etkiler; karar kullanıcıda.
3. **500.000 kişilik kara kolonisi az gözlem yapıyor:** ilk iki ayda enerji uyarısı uzun sürüyor (BİLİM-1'de de aynı); ilk cisim 40. günden sonra bulunuyor.
4. Kuyruklu yıldız yok; çoklu yıldız denenmedi (§4).
5. Biyoorganik taşıyıcı (IND21-10), YZ hava taşıyıcısı, yatırım tahmini (IND21-09) ve küçük koloni üretimi açık kaldı; bu pakette değiştirilmedi.
6. 200 aracın yakın çizimi bu ortamda hâlâ ağır (KI-0079).
7. Gökyüzü grafiğinde ev gezegeni ile uydusunun adı üst üste gelebiliyor; yakınlaşınca ayrılır.
8. Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (BIL2-05).

Sonraki paketler: YÖRÜNGE-1 → UZAY-ARAÇ-1 → ASTEROİT → KOLONİ. Bu pakette hiçbiri başlatılmadı.

## 13. Saha kabul listesi (gerçek Android, yatay)

1. Araştırma → Gökyüzü açılıyor; bir parmakla kayıyor, iki parmakla yakınlaşıyor.
2. Oyun hızı 10x iken görünüm kendiliğinden kaymıyor.
3. Başta yalnız yıldız, ev ve "?" uydular görünüyor.
4. İlk gözlemevi yardım almadan kurulabiliyor; ekran neyin eksik olduğunu söylüyor.
5. "Önce bunu gözle" ve "Hedefi bırak" anlaşılıyor.
6. Bekleme nedeni okunuyor ve düğmesi doğru ekrana götürüyor.
7. HUD %70, %100 ve %120'de hiçbir düğme kesilmiyor.
8. BİLİM-1 kaydı "Devam Et" ile açılıyor; bilinen cisimler ve araştırmalar aynı.
9. İki cihazla ağ oyununda rakibin bulduğu cisimler ve gözlem planı görünmüyor.

## 14. Ham veriler

`bench/bilim2/`: `ai/` (eski, A sonrası, son kod), `strategy/` (`b-ilk`: ilk B denemesi; `son`: son kod), `flows/`, `books/`, `b2-scenarios-M*.json`, `draw/` (aynı kare ve FPS), `tick-set*.tsv`. Arayüz sonuçları: `e2e/results/`.
