# ASTEROİT-1 · Sonuç raporu

Bir koloni artık yakınındaki asteroidi bulup ölçüyor, madenci üretip fırlatıyor, cevheri yerinde çıkarıyor ve yükle birlikte kendi karosuna inip depoya boşaltıyor. Sefer kendiliğinden tekrarlanıyor. Bunu hem mekanik hem biyoorganik koloniler, hazır teknoloji, araç ya da cevher verilmeden, normal emirlerle yaptı. Gerçek Android, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI.

- **Dal:** `claude/asteroit-1`. **Taban:** `codex/uzay-arac-1-1`, `87fb50f5296af6f0d037fd77355688f50cb05e4a`.
- **Test edilen oyun kodu:** `a939aba09d9556a06c81f00c6e396b8f21dcf9bc`. Doğal koşular, uzun koşular ve YZ koşuları `25bff0a` ile yapıldı; iki kod arasında yalnız bir arayüz dosyası (`src/app/hud.ts`) farklı, simülasyon aynı.
- **İstem:** [ASTEROIT-1](../prompts/ASTEROIT-1.md); `design/uzay-arac-plan-v2` dalından dosya olarak alındı.
- **Sürümler:** kayıt ve şema 29 → **30**, protokol 26 → **27**.
- Merge, PR, deploy, Render değişikliği ve ücretli işlem yapılmadı. Öteki dallar değişmedi.

## 1. Görev durumu

| Görev | Durum | Commit | Kalan |
|---|---|---|---|
| AST-01 · Gerçek asteroitler ve bilgi | TAMAMLANDI, emülasyon | `da14ea2`, `4743f4b` | Gerçek cihaz denemesi |
| AST-02 · Tarama, yaklaşma, tutunma, eve iniş | TAMAMLANDI, emülasyon | `2f6d95b`, `4a39bbc` | Gerçek cihaz denemesi |
| AST-03 · Çıkarım, taşıma, boşaltma | TAMAMLANDI, emülasyon | `2f6d95b`, `0c612ed`, `25bff0a` | Ayrı gemi rafinerisi yok; ayrıştırma matkabın içinde |
| IND2-12 · Kaynak ayrımının asteroide uygulanması | TAMAMLANDI, emülasyon | `2f6d95b` | Buzdan su ve yakıt |
| AST-04 · Otomatik görev | KISMEN | `4743f4b`, `4a39bbc` | Kalıcı üs, tanker, tersane, yörünge değiştirme (§9) |
| UZA1-08 · İleri alaşımın yeniden ölçümü | KISMEN | `25bff0a` | Alaşım çoğu dünyada hâlâ nadir (§5) |
| BIL2-03 · Kuyruklu yıldız | KISMEN | `da14ea2` | Kuyruklu yıldıza doğal uçuş, süblimleşme |
| UZA1-05 · Kabul | KISMEN | `a939aba` | Gerçek Android, ağ, yeni oyuncu |

GEN-EXP-02/03, GEN-SPACE-02/03/05/09 ve VDES-05 ilerledi, KISMEN kalıyor. Kararlar DEC-0140 – DEC-0145. Kalanlar KI-0083, KI-0084, KI-0085.

## 2. Asteroit dünyası (AST-01)

- İkinci bir sistem kurulmadı. Kuşaktaki gövdelere üç aile eklendi: gezegenin **yakaladığı** asteroit, **gezegen yakını** asteroit ve nadir **kuyruklu yıldız**. Hepsinin kütlesi, yörüngesi, dönüşü, zemini ve sonlu rezervi gerçektir.
- Eski tohumların gövdeleri, yatakları ve numaraları değişmedi. Eski kayda yeni gövde eklenmez. Asteroit sayısı 0 seçilirse bunlar da olmaz.
- Oyuncu bulmadığı gövdeyi ve kaç tane olduğunu göremez. Süs taşları seçilemez.

200 rastgele dünyada dağılım ([worlds.json](../../bench/ast1/worlds.json)):

| Durum | Dünya |
|---|---:|
| Ev gezegeninin yakaladığı asteroit var | 60 |
| Gezegen yakını asteroit var | 133 |
| Kuyruklu yıldız var | 42 |
| Hiçbiri yok | 19 |

Evdeki 60 asteroitte en sık görülenler su buzu (30), silisyum (26), alüminyum, silikat (24'er) ve demirdir (23). Titanyum 5, nikel 3, volfram 1 dünyada var.

## 3. Araçlar, tutunma ve eve iniş (AST-02)

| Hazır araç | Üretim | Boş kütle | İtici | Yük | Malzeme | Montaj işi |
|---|---|---:|---:|---:|---|---:|
| Tarama sondası (tek yön) | mekanik | 4.210 kg | 112 t | – | 8 çelik, 9 parça, 1 tel | 1.500 |
| Tarama sondası (tek yön) | biyoorganik | 5.020 kg | 112 t | – | 25 biyokütle, 2 silikat, 2 parça, 1 karbon | 1.860 |
| Hafif madenci, orta boy | mekanik | 8.100 kg | 184 t | 6 t | 16 çelik, 14 parça, 1 tel, 1 refrakter | 2.630 |
| Hafif madenci, orta boy | biyoorganik | 9.610 kg | 200 t | 5 t | 49 biyokütle, 5 silikat, 2 parça, 2 karbon | 3.110 |
| Eve inen gemi | mekanik | 7.910 kg | 240 t | – | 13 çelik, 9 parça, 1 tel, 1 refrakter | 2.150 |
| Eve inen gemi | biyoorganik | 9.240 kg | 240 t | – | 44 biyokütle, 4 silikat, 1 parça, 2 karbon | 2.610 |

- Hiçbiri ileri alaşım istemez. Kalkış kademesi her seferde kopar ve bedeliyle yenilenir. Işığın az olduğu yerde kanat yerine batarya takılır.
- Zayıf çekimde ayak tutmaz; araç kıskaçla tutunur. En çok 2 m/s temas hızı, en çok 0,9 eğim ve kopmayacak kadar yavaş dönüş aranır. Uymazsa nedeni uçuştan önce yazar.
- Yük kalkışı, menzili ve paraşütle iniş hızını değiştirir. Dönüş her seferinde gerçek ağırlıkla yeniden hesaplanır.

**Uydu yörüngesinden dönüp kendi karosuna inen gemi: 7/7 doğal koşu** ([ham](../../bench/ast1/natural-sp_home.jsonl)). Bu, 1.1'de açık kalan yumuşak inişi kapatır. Havasız gezegende önerilmez.

| Koloni | Fırlatma saati | Uydu yörüngesi | Eve iniş |
|---|---:|---:|---:|
| Sucul biyoorganik 3.000 | 1.578 | 1.590 | 2.014 |
| Sucul biyoorganik 500.000 | 572 | 583 | 1.111 |
| Amfibi biyoorganik 500.000 | 536 | 547 | 1.144 |
| Kara biyoorganik 500.000 | 827 | 1.265 | 1.467 |
| Amfibi mekanik 500.000 | 1.021 | 1.031 | 1.068 |
| Sucul mekanik 50.000 | 553 | 564 | 1.241 |
| Kara mekanik 500.000 | 766 | 1.648 | 2.013 |

Araç tek bir karoya indiği için uygun geçişi yörüngede uzun süre bekleyebilir. Uydunun **yüzeyinden** dönüş yok.

## 4. Doğal maden seferleri (AST-03, AST-04)

16 dünya, 100 gün, 500.000 kişi, yeni oyun ekranının kendi ayarları. Hediye yok; emirler oyuncunun ekranda verebildiği emirler. **7 koşu teslimat yaptı** (3 mekanik, 4 biyoorganik; 5 sucul, 2 kara).

| Dünya | Koloni | Asteroit | İlk teslim (saat) | Sefer | Depoya giren | Gövdeden düşen | Araçta | Yapılan ürün |
|---|---|---|---:|---:|---|---:|---:|---|
| `k11` | sucul mekanik | karbonlu | 787 | 5 | 30 t alüminyum | 36 | 6 | tel |
| `s11` | kara mekanik | metalce zengin | 915 | 4 | 24 t demir | 30 | 6 | çelik |
| `s3` | sucul mekanik | metalce zengin | 898 | 5 | 30 t silisyum | 30 | 0 | yarı iletken |
| `k7` | sucul biyoorganik | metalce zengin | 627 | 9 | 19 t demir | 19 | 0 | çelik |
| `a18` | sucul biyoorganik | metalce zengin | 937 | 6 | 22 t demir | 22 | 0 | çelik |
| `q22` | sucul biyoorganik | kayalık | 947 | 7 | 15 t alüminyum | 18 | 3 | tel |
| `s19` | kara biyoorganik | karbonlu | 1.384 | 1 | 3 t alüminyum | 7 | 4 | tel |

- **Defter kapanıyor:** gövdeden düşen = depoya giren + araçta kalan. `q22` ve `s19` gövdesinden başka YZ devletleri de 24 ve 5 t çıkardı; tabloda yalnız oyuncunun payı var.
- Yük yalnız iniş ve boşaltmadan sonra stoka girer. Ürün, cevherin tesiste işlenmeye başlamasından sonra görüldü. Tesis aynı metalin evden gelen kısmını da kullanır.
- Koşularda kriz ve eksi stok 0. Bütün koşular yeniden oynatıldığında aynı sonucu verdi.
- Sefer başına gerçek yakıt: orta boy mekanik madencide 184 t, biyoorganik madencide boya göre 200 ya da 240 t. Biyoorganik kolonide seferlerin çoğu bu dolumu bekler.

**Teslimat olmayan 9 koşu:**

| Dünya | Neden |
|---|---|
| `k7` kara mekanik, `q1` sucul mekanik, `s11` sucul biyoorganik | Tutundu, okudu, kazılabilir yatak bulamadı; boş ve sağlam döndü |
| `s18`, `q2`, `a4` kara mekanik, `k11` kara biyoorganik | 100 günde ölçülmüş yakın asteroit yok |
| `c5`, `q2` sucul biyoorganik | Asteroit ölçüldü, ama hesap yük getirilemeyeceğini gösterdi; araç yapılmadı |

Ham sonuç: [natural-mining.jsonl](../../bench/ast1/natural-mining.jsonl).

**Tam dokunmatik doğal akış** (`astnat`, 36 denetim, hediyesiz): gökyüzünde bul → ölç → araştır → madenciyi yap → görevi başlat → kaz → teslim et → ikinci sefer. İki dünyada, 863×360 mekanik ve 640×360 biyoorganik.

| 863×360 sucul mekanik | 640×360 sucul biyoorganik |
|---|---|
| ![](../screenshots/ASTEROIT-1/n6-mines-form-863x360.png) | ![](../screenshots/ASTEROIT-1/n6-mines-form-640x360.png) |
| ![](../screenshots/ASTEROIT-1/n8-digging-863x360.png) | ![](../screenshots/ASTEROIT-1/n8-digging-640x360.png) |
| ![](../screenshots/ASTEROIT-1/n9-delivered-863x360.png) | ![](../screenshots/ASTEROIT-1/n9-delivered-640x360.png) |

Öteki görüntüler [klasörde](../screenshots/ASTEROIT-1/). `a*` görüntüleri ile HUD %70 ve %120 görüntüleri hazır sahnedendir.

**YZ:** aynı bedel ve emirlerle, 120 günde sekiz dünyanın altısında 9 devlet cevher getirdi: toplam 25 sefer, 145 t. Hepsi mekanik; biyoorganik YZ madencisi görülmedi. Kriz 0. [Ham sonuç](../../bench/ast1/ai-mining.jsonl).

## 5. İleri alaşım ve elektromanyetik fırlatıcı (UZA1-08)

`k6` dünyasında titanyum yalnız asteroitten geldi. İki amfibi koloni de bununla ileri alaşım yapıp elektromanyetik fırlatıcıyı kurdu ([ham](../../bench/ast1/natural-driver.jsonl)).

| Koloni | Seferler | Titanyum | İleri alaşım | Fırlatıcı siparişi | Tamamlanma |
|---|---|---:|---:|---:|---:|
| Mekanik | 6 + 6 + 6 t | 18 t | 36 t | 3.960. saat | 4.171. saat (173,8. gün) |
| Biyoorganik | 1 + 4 + 4 + 2 + 3 t | 14 t | 28 t | 4.656. saat | 4.869. saat (202,9. gün) |

- UZAY-ARAÇ-1'de 12 dünyada 100 günlük 13 koşunun birinde fırlatıcı kurulmuştu. O koşularla doğrudan karşılaştırılamaz: burada tek bir elverişli dünya seçildi ve süre daha uzun. O 13 koşu bu paketle yeniden yapılmadı.
- Asteroit yeni bir kapı açıyor, ama nadirliği kaldırmıyor: 200 dünyanın yalnız 5'inde evdeki asteroitte titanyum var.
- Alaşımı günlük parça üretimi de harcar. Koşularda bunu önlemek için oyuncunun normal rezerv emri verildi.

## 6. Tabanın korunması

- **18'lik yörünge dizisi 18/18, uyduya iniş 18/18** (biyoorganik 9/9). 3.000 kişilik sucul biyoorganik koloni yine 1.432. saatte yörüngede, 1.493. saatte uyduda. İki farklı saat var: 500.000 kişilik amfibi biyoorganik koloni yörüngeye 1 saat erken, uyduya 5 saat geç ulaştı (580 → 585).
- Eski gidiş dönüş gemisi 3/3 yine ana gezegenin yörüngesinde, inişsiz.
- **12 YZ devleti, 120 gün:** yine 8'i yörüngeye ulaştı. Kriz, eksi stok ve reddedilen araştırma emri 0.

| Senaryo | Son nüfus, taban → son | Kriz, kıtlık |
|---|---:|---:|
| M1 · 12 başlangıç, 40 gün | 2.461.871 → 2.461.871 | 0 |
| M1 · 120 gün | 2.901.948 → 2.911.224 | 0 |
| M7 · 4 sucul/amfibi başlangıç, 40 gün | 116.076 → 116.076 | 0 |
| M7 · 120 gün | 139.381 → 139.381 | 0 |

**Bu pakette düzeltilen eski hata (DEC-0145):** taşıyıcı, yüklü dönüşe yetmeyecek bataryayla yola çıkıp yükün başında kalabiliyordu. LOJİSTİK-1.1'den kalma bu hata, taşıma sırası değişince eski `l11` arayüz testinde ortaya çıktı. Kök neden düzeltildi, teste gevşetme yapılmadı.

## 7. Performans

Taban `87fb50f` ile aynı oyun kodu olan `d2b2ab3`; yeni kod `4a39bbc`. Sonraki değişiklikler yalnız taşıyıcının enerji hesabı, bir metin, bir simge ve bir kartın kapanmasıdır; süreler bunlardan sonra **yeniden ölçülmedi**. Aynı tohum, iş yükü, kamera ve yakınlık; iki sıra. Android emülasyondur.

**Simülasyon adımı, 200 yerel araçla (ms, iki sıra):**

| İş yükü | p50 taban | p50 yeni | p95 taban | p95 yeni |
|---|---:|---:|---:|---:|
| 50 uzay aracı | 0,074 / 0,072 | 0,071 / 0,071 | 0,158 / 0,155 | 0,150 / 0,150 |
| 200 uzay aracı | 0,270 / 0,265 | 0,255 / 0,261 | 0,479 / 0,453 | 0,372 / 0,471 |
| 200 uzay aracı, 6 asteroit | 0,258 / 0,247 | 0,254 / 0,257 | 0,475 / 0,497 | 0,420 / 0,633 |
| 200 uzay aracı, 100 asteroit | 0,258 / 0,247 | 0,247 / 0,258 | 0,492 / 0,476 | 0,463 / 0,506 |
| 200 uzay aracı, 200 asteroit | 0,255 / 0,241 | 0,245 / 0,256 | 0,465 / 0,358 | 0,352 / 0,456 |

- 10x hızda on adımın p95'i iki kodda da 8,0 – 8,8 ms. Saat başı adımın p95'i 0,42 – 1,02 ms (taban 0,45 – 0,78).
- 176 gözlemevli dört devlette saat başı p50 6,8 / 6,3 → 6,3 / 6,8 ms: fark ölçüm sapması içinde.
- Bellek 37 – 55 MB, iki kodda aynı aralıkta. Kayıt 374 → 379 kB (6 asteroit), 900 → 904 kB (200 asteroit).

**Yalnız yeni kod, hazır stres sahnesi:**

| Madenci | p50 | p95 | Saat başı p95 | En yavaş adım |
|---|---:|---:|---:|---:|
| 20 | 0,085 / 0,082 | 0,231 / 0,230 | 0,29 / 0,30 | 79 / 81 ms |
| 50 | 0,159 / 0,155 | 0,691 / 0,595 | 0,87 / 0,63 | 126 / 119 ms |

En yavaş adım, dönüş yolunun arandığı adımdır. Doğal oyuncu koşularında en yavaş oyun saati 52 – 415 ms sürdü. Dört koşu yan yana çalışırken kalabalık bir YZ dünyasında 1,8 s görüldü.

**Çizim (aynı kareler, ortalama ve p95, ms, taban → yeni):**

| Görünüm | Faaliyet kapalı | p95 | Faaliyet açık | p95 |
|---|---:|---:|---:|---:|
| Uzak, 50 uzay aracı | 29,8 → 30,1 | 32,5 → 33,4 | 30,2 → 30,2 | 32,4 → 32,7 |
| Uzak, 200 | 30,3 → 30,3 | 33,5 → 33,7 | 31,0 → 31,2 | 33,8 → 34,3 |
| Orta, 50 | 35,4 → 34,9 | 41,8 → 38,2 | 35,2 → 35,2 | 38,8 → 39,5 |
| Orta, 200 | 35,1 → 35,3 | 39,2 → 39,4 | 38,2 → 36,6 | 47,0 → 42,9 |
| Yakın, 50 | 44,7 → 44,8 | 49,0 → 49,6 | 45,2 → 45,2 | 50,2 → 50,1 |
| Yakın, 200 | 44,4 → 44,6 | 48,3 → 48,2 | 46,1 → 46,3 | 51,8 → 51,0 |
| Kuşak uzaktan, 100 asteroit | 3,0 → 1,2 | 3,5 → 1,6 | – | – |
| Kuşak uzaktan, 200 asteroit | 4,9 → 1,4 | 5,4 → 2,0 | – | – |
| Asteroit yakından, 200 | 10,2 → 10,3 | 11,5 → 11,6 | – | – |
| Asteroitte 20 / 50 madenci (yalnız yeni) | 8,7 / 9,3 | 9,2 / 10,0 | 8,4 / 9,0 | 8,9 / 9,6 |

**Canlı 10x, işlemci 4 kat yavaş (kare/saniye, üç tekrar):**

| Sahne | Taban | Yeni |
|---|---|---|
| Dolu şehir, 200 uzay aracı | 3,3 · 2,7 · 3,2 | 3,3 · 3,1 · 3,1 |
| Kuşak, 200 asteroit | 25,0 · 26,5 · 25,5 | 49,6 · 49,9 · 50,3 |
| Asteroit yakından | 12,5 · 12,1 · 13,3 | 12,8 · 13,2 · 13,2 |
| 50 madenci | – | 14,1 · 13,3 · 12,8 |

Düşen adım 0. Dolu şehirde mutlak hız hâlâ çok düşük; bu paket onu ne kötüleştirdi ne iyileştirdi. Ham sonuçlar: [bench/ast1](../../bench/ast1/).

## 8. Testler

Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0, Chromium. `npm ci` temiz, `npm run verify` temiz.

| Koşu | Taban | Son `a939aba` |
|---|---|---|
| Vitest | 1329 / 1329 | 1377 / 1377 |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz, dokunmatik emülasyon | 31 bölüm, 1311 / 0 hata | 33 bölüm, 1401 / 0 hata |

Yeni bölümler: `astnat` (doğal akış) ve `ast` (54 denetim; HUD %70/100/120, kaydırma, kıstırma, uzun basma, kart, Faaliyet, kuşak; **hazır sahne**).

**Yolda çıkan hatalar**

- İlk tam arayüz koşusunda (`4a39bbc`) 9 bölüm düştü. Çoğu eski sayıyı bekleyen denetimdi. İkisi gerçek kusurdu ve düzeltildi: taşıyıcı hatası (§6) ve iki araştırmanın aynı simgeyi taşıması.
- `25bff0a` koşusunda `android` bölümü bir kez yarıda kaldı. Dünya her koşuda rastgeledir; seçilen karo depo menzilinin dışındaysa test dokunacak kurulabilir bina bulamıyordu. Test artık o durumda kilitli satıra dokunup aynı denetimi yapıyor. Oyun kodu bu nedenle değişmedi.
- Son koşuda (`a939aba`) `uza1d` bir kez düştü: test, emri verip duraklatana kadar kaç yanma kaldığına güveniyordu ve makine yük altındaydı. Bekleme koşulu irtifaya bağlandı, denetimler aynı kaldı; ardından 9/9 temiz. Yalnız bu bölüm yeniden koşuldu.
- `25bff0a` turunda ekran görüntüsünden bir kusur bulundu: araç avluya alınınca haritada boş bir kart kalıyordu. Düzeltildi, `astnat` akışına denetimi eklendi.

**Değişen eski beklentiler.** Hiçbir test atlanmadı veya silinmedi, hiçbir eşik gevşetilmedi.

- Kayıt sürümü 29 → 30, protokol 26 → 27; her sürümden örnek 1 – 28 yerine 1 – 29. Eski sürüm örnekleri aynen açılıyor. v29 örneği taban koduyla, yolda bir araç varken üretildi.
- Teknoloji sayısı 41 → 42 (asteroit madenciliği); hazır uzay aracı sayısı 6 → 9.
- `spin`: en eski dünya imzası, yeni küçük gövdeler kapalıyken karşılaştırılıyor. Yeni gövdelerin eskileri değiştirmediğini ayrı bir test gösteriyor.
- `uzay1d`: dolu depoya yük artık kaybolmadan bekliyor; test bunu da sınıyor.

**Gizlilik.** Başka oyuncunun bulduğu asteroit, taraması, görevi ve gövde sayısı gönderilmiyor. Bu, süreç içi ağda sınandı.

**KOŞULMADI:** gerçek Android, gerçek ağ, yeni oyuncu, Safari, Firefox.

Ham sonuç: [ui-results.json](../../bench/ast1/ui-results.json).

## 9. Sonraki paketlere sözleşme (AST-04 kalanı)

Aşağıdakilerin hiçbiri uygulanmadı.

| İş | Üzerine kurulacağı veri | Önce gereken |
|---|---|---|
| Kalıcı maden üssü | Gövde karosu, yatak ve ortak rezerv; sahiplik kuralı ayrı kalmalı | KOLONİ-1 |
| Yörüngede ikmal, tanker | Araç itici defteri ve yük bölmesi; ton bir kez düşer kuralı | KOLONİ-1, UZAY-LOJİSTİK-1 |
| Buzdan su ve yakıt | Okunan buz yatağı, aynı çıkarım çekirdeği | Yerinde işleme tesisi |
| Filo yükü | Maden görevi (`runs`) kaydı; saat başı tek emir kuralı | UZAY-LOJİSTİK-1 |
| Yörünge tersanesi, büyük madenci | Parça listesi ve araç tasarımı | YÖRÜNGE-ALTYAPI-1 |
| Asteroit yörüngesini değiştirme | Gövde yörüngesi bugün sabittir; kayıt ve host kuralı ister | Hepsinden sonra |

## 10. Dosya çakışması ve görsel dal

- `baseArt.ts`, `moduleArt.ts`, `complexArt.ts` ve `flora.ts` dosyalarına dokunulmadı. Asteroit çizimi ayrı dosyalarda: `stoneArt.ts` ve `minerArt.ts`.
- `codex/ag-02-visual` (`09e8c72`) ile ortak değişen dosya yok. Deneme birleştirmesi, hiçbir dal değiştirilmeden hesaplandı ve çakışmasız çıktı. İki işin birlikte çalışması sınanmadı.

## 11. Açık kalanlar

- **Küçük yük:** sefer başına 1 – 6 t, sefer süresi 8 – 47 gün. Asteroit, evde bulunmayan bir maden için değerlidir; bol maden için değil.
- **Keşif riski:** üç koşuda madenci boş döndü.
- **Ekrandaki yol denemesi** yalnız o anki konumu hesaplar. Görev uygun saati kendisi bekler.
- **Yol aramasında takılma:** zayıf telefonda hissedilebilir; gerçek cihazda ölçülmedi.
- Kuyruklu yıldıza uçulmadı. Biyoorganik YZ madencisi görülmedi.

Tam liste KI-0085'te. Sonraki geliştirme paketi **KOLONİ-1**; başlatılmadı, kullanıcı onayı bekliyor. Görsel iş Codex dalında ayrı yürüyor.
