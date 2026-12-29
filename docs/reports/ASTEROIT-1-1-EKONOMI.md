# ASTEROİT-1.1 · Birleşik aday ve ekonomik denge raporu

**Karar: TAMAMLANDI (emülasyon); saha kabulü BEKLİYOR.** Birleşik aday geçidi temiz geçti. Asteroit madenciliği artık evde olmayan stratejik cevher için gerçek bir yol: mekanik ve biyoorganik birer koloni, gezegeninde hiç bulunmayan titanyumu hediyesiz getirip ileri alaşıma çevirdi. Evde bulunan her cevherde gezegen madeni açık farkla önde kaldı. AST-04 ve UZA1-08 **KISMEN** kalıyor. Gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI.

- **Dal:** `claude/asteroit-1-1-ekonomi`. **Taban:** `claude/asteroit-1`, `a3e69059a2aba43d482b6485bea15d7aba1d9f21` (oyun kodu `a939aba`).
- **İstem:** [ASTEROIT-1-1-EKONOMI](../prompts/ASTEROIT-1-1-EKONOMI.md).
- **Sürümler:** kayıt ve şema **30**, protokol **27**; değişmedi.
- Merge, PR, deploy, Render değişikliği ve ücretli işlem yapılmadı. Öteki dallar değişmedi.
- İstemin okunmasını istediği `AGENTS.md` depoda yok; yerine STATUS, yol haritası ve kararlar esas alındı.

| Kontrol noktası | Test edilen oyun kodu | Kanıt |
|---|---|---|
| A · Birleşik aday | `5bde12e5388e20138e448781dfe90f8d219117cc` | [GATE-A.md](../../bench/ast11/GATE-A.md) |
| B · Ekonomi analizi | `f6c90f39d49564aeb7ca827bbfae46bed717cb33` | [ANALIZ-B.md](../../bench/ast11/B/ANALIZ-B.md) |
| C · Dar uygulama | `f6c90f39d49564aeb7ca827bbfae46bed717cb33` | §3 – §5, DEC-0146 – DEC-0149 |
| D · Sözleşme | yalnız belge | [ASTEROIT-1-1_CONTRACTS.md](../design/ASTEROIT-1-1_CONTRACTS.md) |
| E · Kabul | `f6c90f39d49564aeb7ca827bbfae46bed717cb33` | §6 – §9, [bench/ast11/E](../../bench/ast11/E/) |

Analizin ilk ölçümleri değişiklikten önceki kodla yapıldı ve tenör kararını belirledi; belgedeki tablo son kodla yeniden koşuldu.

## 1. A · Birleşik aday

AG-02'nin dört görsel dosyası ASTEROİT-1 üzerine kondu (`09e8c72` ile bayt bayt aynı). Simülasyon, kayıt ve ağ dosyaları değişmedi.

- `npm ci` 0 açık, Vitest 1377/1377, derleme geçti, arayüz 33 bölümde 1401/1401.
- Doğal koşuların 88/88 satırı ve M1/M7'nin 4/4 dosyası tabanla aynı.
- Çizim ve tick, 22 sahne, iki sıra: p50 oranı 0,998, p95 1,006, p99 1,026. Anlamlı yeni yavaşlama yok. KI-0079 bu birleşmeyle iyileşmedi.
- **Geçit açık.**

## 2. B · Ekonomi analizi

Ayrıntılı tablo: [ANALIZ-B.md](../../bench/ast11/B/ANALIZ-B.md). Para birimi yok; bedel malzeme, iş, süre ve elektriktir.

| Bir sefer | Mekanik | Biyoorganik | Aynı işi yapan ev |
|---|---|---|---|
| İtici | 184 t yakıt (552 t karbon) | 260 t biyokütle | – |
| Yeni kalkış kademesi | 5 çelik, 2 parça; 390 iş | 7 kompozit, 2 silikat, 1 karbon; 450 iş | – |
| Getiri | 3 – 6 t | 2 – 5 t | maden modülü **saatte 20 t** |

- Evde bol cevherde gezegen önde: `s11` dünyasında ev 100 günde 5.000 t demir çıkardı, dört sefer 24 t getirdi.
- Evde hiç olmayan cevherde sefer tek yol: `q38` gezegeninin hiçbir karosunda titanyum, nikel, volfram ya da nadir toprak yok.
- Belirleyici engel motor ya da yakıt değildi, **tenördü**: olağan tenörde stratejik cevher saatte 2 – 7 kg çıkıyordu. Motor, yakıt ve kademe bedellerine dokunulmadı.

## 3. C · Asteroitlerin içeriği (DEC-0146)

- Yeni oyunda bazı gezegen yakını gövdelerde en çok **bir** zengin damar vardır. Metalce zengin: nikel, titanyum, nadiren volfram. Kayalık: titanyum, nadir toprak, lityum. Karbonlu: nikel, bor, uranyum. Buzluda yok.
- Damar aynı sonlu rezervden düşer (50 – 6.000 t) ve yan ürünleriyle birlikte gelir. Sonlu ve sonsuz kaynak ayarı aynen çalışır.
- 200 tohumda stratejik damarı olan yakın asteroit **6 → 35** (60 içinde). Asteroit sayısı, ev zemini ve eski yataklar 200/200 aynı.
- Nadirlik sürüyor: başlangıç çevresinde alaşım cevheri olmayan 45 dünyanın yalnız 3'ünde yakın asteroit açığı kapatıyor (eskiden 2).
- **Eski kayıtlar:** ayar kayıtta yoksa zengin damar da yoktur. Eski kaydın zemini değişmez, göç gerekmez, sürüm artmadı.

## 4. C · Araç, görev ve YZ (DEC-0147, DEC-0149)

- **Biyoorganik madenci:** ağırlığın çoğu ikinci paraşüt ve kabuk gövdeydi. Mevcut parçalarla tek paraşütlü ve kompozit boylar eklendi. İniş hızı sınırı ve fizik aynı. `c5` ve `q2` biyoorganik kolonileri eskiden yola çıkamıyordu, şimdi üçer sefer yaptı.
- **YZ:** yalnız kritik eksik ve okunmuş bir yatak için sefer tekrarlar. Bilinmeyen asteroide tek keşif seferi yapar.

| YZ, 120 gün | ASTEROİT-1 | ASTEROİT-1.1 |
|---|---:|---:|
| Aynı sekiz dünya: teslim eden devlet / sefer / ton | 9 / 25 / 145 | 7 / 9 / 51 |
| Altı kıtlık dünyası (yeni ölçüm) | – | 9 / 21 / 103 |

Aynı dünyalarda ton düştü; amaç buydu. Eskiden evde bulunan alüminyum, silikat ve demir taşınıyordu. Şimdi bol cevherde tek keşifle duruluyor, `s18` gibi eksik cevherde tekrar ediliyor. `q0`'da bir YZ 30 t titanyum, `q33`'te 18 t titanyum ve demir getirdi.

- **Biyoorganik YZ:** başarısızlığın nedeni yük kapasitesi ve kompozit araştırmasının beklenmesiydi. `q38` dünyasında ilk kez bir biyoorganik YZ devleti hediyesiz teslimat yaptı: 3 t demir, 2.314. saat. Tek örnek ve stratejik cevher değil; bu yüzden **KISMEN**.
- **Çıkmaz düzeltildi:** araç atölyesine ulaşamayacağı bir karoya inip süresiz bekleyebiliyordu (`w125`, 1.631 saat). Görev artık önce ulaşılabilir karolara iner.

## 5. C · Görev ekranı

Aynı formun içine kısa bir karşılaştırma eklendi. Yeni panel ya da ipucu balonu yok.

- **Evde:** okunmuş ve erişilir mi, sahipsiz karoda mı, okunmamış mı, hiç yok mu.
- **Orada:** okunmuşsa ton, tenör, kazı süresi ve ışığın matkabı ne kadar beslediği. Okunmamışsa yalnız "belirsiz".
- **Bir sefer (tahmin):** itici, kademe, iş, rampa elektriği; yol denendiyse eve gelen ton başına itici.
- **Tekrar:** uygun mu, değilse neden. Engel yok; oyuncu yine de başlatabilir.
- Yük düşükse hafif aracın neden yapılamadığı ve ilgili araştırmanın düğmesi görünür.

| Önce | Sonra |
|---|---|
| ![](../screenshots/ASTEROIT-1-1/before-e2-form-640x360.png) | ![](../screenshots/ASTEROIT-1-1/e3-lacks-hud100-640x360.png) |
| ![](../screenshots/ASTEROIT-1-1/before-e2-form-863x360.png) | ![](../screenshots/ASTEROIT-1-1/e4-has-863x360.png) |

HUD %70 ve %120 ile öteki görüntüler [klasörde](../screenshots/ASTEROIT-1-1/). Bu ekranlarda teknoloji, stok ve okunmuş zemin **hazır sahnedir**; araç dokunuşla üretilir. Doğal arayüz akışı `astnat` bölümüdür.

## 6. E · Doğal kabul

Hepsi `f6c90f3` ile, hediyesiz.

| Aynen tekrarlanan koşu | ASTEROİT-1 | Şimdi |
|---|---|---|
| İlk yörünge | 18/18 | 18/18, satırlar aynı |
| Uyduya iniş | 18/18 | 18/18, satırlar aynı |
| Eve iniş | 7/7 | 7/7, satırlar aynı |
| Gidiş dönüş gemisi | 3/3 | 3/3, satırlar aynı |
| 16 maden koşusu, 100 gün | 7 teslim, 143 t | **11 teslim, 236 t** |
| M1/M7, 40 ve 120 gün | kriz 0, kıtlık 0 | kriz 0, kıtlık 0 |
| 12 YZ devleti, 120 gün | kriz 0 | kriz 0; tek araç sayımı farklı |

16 maden koşusunun ayrıntısı:

| Dünya | Eski kod | Yeni kod, eski zemin | Yeni kod, yeni zemin |
|---|---:|---:|---:|
| `k11` sucul mek. | 30 t Al | 36 t Si | 36 t Si |
| `s11` kara mek. | 24 t Fe | 24 t Fe | 24 t Fe |
| `s3` sucul mek. | 30 t Si | 30 t Si | 30 t Si |
| `k7` sucul biyo | 19 t Fe | 34 t Fe | 34 t Fe |
| `q22` sucul biyo | 15 t Al | 24 t Al | 22 t Al |
| `s19` kara biyo | 3 t Al | 4 t Mg | 4 t Mg |
| `a18` sucul biyo | 22 t Fe | 30 t Fe | 8 t Fe, 15 t Ni |
| `k7` kara mek. | – | – | 22 t Ti |
| `q1` sucul mek. | – | – | 24 t Ni |
| `c5` sucul biyo | – | 2 t Si, 6 t Al | 2 t Si, 6 t Al |
| `q2` sucul biyo | – | 11 t Fe | 2 t Fe, 7 t Ni |
| `s11` sucul biyo | boş | boş | boş |
| `s18`, `q2`, `a4` kara mek., `k11` kara biyo | asteroit yok | (yeniden koşulmadı) | asteroit yok |

Teslim eden koloni 7'den 11'e çıktı: ikisi araç ve görev değişikliğinden (`c5`, `q2`), ikisi zengin damardan (`k7` kara, `q1`).

**Kıtlığı kapatan iki örnek** ([scarce.jsonl](../../bench/ast11/E/scarce.jsonl), 120 gün):

| `q38`, 500.000 kişi | Seferler | Titanyum | İlk teslim | İlk ileri alaşım |
|---|---|---:|---:|---:|
| Sucul mekanik | 5, 6, 6, 6, 6 t | 29 t | 996. saat | 1.018. saat (42. gün) |
| Sucul biyoorganik | 4, 4, 5, 4 t | 17 t | 1.249. saat | 1.284. saat (54. gün) |

- Gezegende ileri alaşımın hiçbir tarifinin cevheri yok; ürün yalnız asteroit titanyumuyla yapıldı.
- 50.000 kişilik iki koloni de teslimat yaptı. 3.000 kişilik koloni 120 günde asteroit madenciliğine ulaşamadı.
- **Hedef olmayan dünya:** `w58`, `w125`, `w143` boş ve sağlam döndü ve bitti; `w88`'de araç hiç yapılmadı. Hiçbirinde kaynak verilmedi.
- **`k6` fırlatıcı:** iki koloni yine asteroit titanyumuyla fırlatıcı kurdu: 179. ve 221. gün. ASTEROİT-1'de 174. ve 203. gündü; **hızlanmadı, biraz yavaşladı**. Yatak karanlıkta ve fakirdir; dönüş saatleri yeni arama sınırıyla kaydı. Bu gezegende derinde 1.843 t volfram da vardır, koşuda kazılmadı.
- **Defter:** gövdeden düşen = depoya giren + araçta kalan. Kriz, eksi stok 0. Oyuncu koşularının hepsi yeniden oynatıldığında aynı sonucu verdi.
- M1'de 50.000 kişilik hibrit-formamid kolonisinin 120 günlük üretimi azaldı (5.878 → 3.544 t). Neden bulundu: eski YZ evde bulunan cevheri taşımak için yakıt üretiyordu; bu üretim artık yok. Nüfus, besin ve kriz aynı.

## 7. Performans

Taban `a939aba`, yeni `f6c90f3`. Aynı makine, başka yük yok, sıra taban-yeni-yeni-taban. Süreler bir oyun saatinin gerçek hesabıdır (ms). [Ham](../../bench/ast11/E/hour-times.txt).

| İş yükü | p50 | p95 | En yavaş saat |
|---|---:|---:|---:|
| `s28` mekanik, zor dönüş yolu | 4,8 → 4,9 | 282 → 85 | **3.850 → 858** |
| `s28` biyoorganik, zor dönüş yolu | 6,5 → 6,5 | 381 → 106 | **15.740 → 932** |
| `s16`, düzenli sefer | 6,4 → 6,3 | 26,8 → 23,2 | 168 → 152 |
| `s11` 4 YZ, 100 gün | 7,5 → 7,0 | 26,8 → 25,4 | 346 → 146 |
| `q22` 4 YZ, 100 gün | 7,1 → 6,6 | 25,1 → 24,6 | 186 → 105 |
| `k6` 4 YZ, 100 gün | 6,7 → 6,6 | 24,1 → 23,9 | 88 → **292** |

- Aynı dönüş yolunun tekrar hesaplanması kalktı; sonuç bit bit aynı. Ayrıca haftalar süren yollardan en çok ikisi denenir (eskiden dört). Bu ikinci sınır davranışı değiştirir ve kalkış saatini kaydırabilir (DEC-0148).
- `k6`'da en yavaş saat uzadı: araç başka saatte dönüyor ve o arama daha uzun. p50 ve p95 aynı.
- 0,9 s'lik takılma telefonda hâlâ görülebilir. **KI-0085 iyileşti, kapanmadı.**
- Çizim kodu A geçidinden sonra değişmedi; A'daki çizim ölçümü geçerlidir ve yeniden yapılmadı. **KI-0079 iyileşmedi, açık.**

## 8. Testler

Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0, Chromium. Android ekranları **emülasyondur**.

| Koşu | ASTEROİT-1 | Son `f6c90f3` |
|---|---|---|
| Vitest | 1377 / 1377 | 1389 / 1389 |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz | 33 bölüm, 1401 / 0 hata | 34 bölüm, 1424 / 0 hata |

Yeni: `tests/asteroit11.test.ts` (12 test) ve `ast11` arayüz bölümü (23 denetim; 640×360 ve 863×360, HUD %70/100/120).

**Değişen eski beklentiler.** Hiçbir test atlanmadı, hiçbir eşik gevşetilmedi.

- `asteroit1b`: iki biyoorganik madenci boyu artık tek paraşütlü.
- `asteroit1d`: YZ okunmamış asteroide giden ilk görevi tekrarsız başlatır.
- `tests/helpers.ts`: eski sürüm kayıt örnekleri `richStones` alanı olmadan karşılaştırılır.
- `core` arayüz bölümü: kuyruğun boşalmasını en çok 30 sn bekler; ölçüt aynı (A'da).
- `ast1ai` ölçümü: ambar dolunca yerde kalan yan ürün fazla sayılıyordu. Eşitlik, alt ve üst sınıra çevrildi. Bu bir ölçüm betiğidir, oyun testi değildir.

**Ayrım.** Hazır sahne: birim testleri, `ast`, `ast11`. Doğal arayüz: `astnat`. Doğal simülasyon: §6.

**Gizlilik.** Okunmamış asteroidin cevheri, tenörü ve tonu ekranda (`ast11`) ve başka oyuncuya gönderilen görünümde (`asteroit11`, süreç içi ağ) yok. Başka oyuncunun zemini "evde var" sayılmaz.

**KOŞULMADI:** gerçek Android, gerçek ağ, yeni oyuncu, Safari, Firefox.

## 9. Görev durumu

| Görev | Durum | Kalan |
|---|---|---|
| Birleşik aday (A) | TAMAMLANDI, emülasyon | Kullanıcının gerçek telefonda bakması |
| Ekonomi analizi (B) | TAMAMLANDI | – |
| Dar uygulama (C) | TAMAMLANDI, emülasyon | KI-0086 |
| Sonraki paket sözleşmeleri (D) | yalnız PLAN | Uygulanmadı |
| AST-04 | KISMEN | Kalıcı üs, tanker, tersane, yörünge değiştirme |
| UZA1-08 | KISMEN | Alaşım çoğu dünyada nadir; fırlatıcı hızlanmadı |
| Biyoorganik YZ'nin doğal madenciliği | KISMEN | Tek teslimat, stratejik cevher değil |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | Saha kabulü |

## 10. Sonraki paket

Öneri: **KOLONİ-1** (asteroitte kalıcı maden karakolu); sınırları [sözleşmede](../design/ASTEROIT-1-1_CONTRACTS.md). Kullanıcı onayı olmadan başlatılmaz. AG-03 ve KOLONİ-1'e başlanmadı.
