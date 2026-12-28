# UZAY-ARAÇ-1 · Sonuç raporu

Oyuncu artık araştırmadan başlayıp kendi kaynaklarıyla sonda kurabiliyor, fırlatabiliyor, uyduya gönderip yüzeye indirebiliyor. Bu yol hiçbir hediye verilmeden, ekrana dokunarak baştan sona denendi. Gerçek Android, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI.

- **Dal:** `codex/uzay-arac-1`. **Taban:** `codex/yorunge-1`, `3dbe530`.
- **Test edilen oyun kodu:** `23e13ed29fcc0b9f8265c340298c7cccd8e69302`
- **İstem:** [main üzerindeki belge](https://github.com/sarsiss12-dot/genesis/blob/85a559c/docs/prompts/UZAY-ARAC-1.md)
- **Dal seçimi:** bu ortam yalnız kendi dalına yazmaya izinliydi; belge ise Claude dalının değiştirilmemesini istiyor ve bu durum için `codex/uzay-arac-1` adını veriyor. `codex/yorunge-1`, Claude dalı, `design/ag-01` ve `main` değişmedi.
- **AG ile çakışma:** `baseArt.ts`, `moduleArt.ts`, `complexArt.ts` ve `flora.ts` değişmedi, AG kodu alınmadı. Uzay çizimi `spaceArt.ts` ve `orbitRender.ts` dosyalarında.
- Main merge, PR, deploy, Render değişikliği ve ücretli işlem yapılmadı.

## 1. Görev durumu

| Görev | Durum | Commit | Kalan |
|---|---|---|---|
| UZA1-01 · Sonda akışı, elektrik, performans | TAMAMLANDI, emülasyon | `853c483` | Yeni oyuncu denemesi |
| UZA1-02 · Modüler araçlar, enerji, yaşam desteği | TAMAMLANDI, emülasyon | `bc64be4`, `032bf95` | Tersane, tanker ve istasyon yalnız sözleşme (§10) |
| UZA1-03 · Dört fırlatma yolu | KISMEN | `b945494`, `032bf95` | Elektromanyetik fırlatıcı doğal oyunda çoğu dünyada kurulamıyor |
| UZA1-04 · Transfer ve kontrollü iniş | TAMAMLANDI, emülasyon | `fc352e7` | Filo manevrası, ikmal, kurtarma, hava freni |
| UZA1-05 · Kabul ve teslim | KISMEN | `23e13ed` | Gerçek Android, ağ, yeni oyuncu |

Eşleme: GEN-SPACE-01..06, GEN-SPACE-09, GEN-BLD-02/03, GEN-TECH-02, GEN-FLEET-01, VDES-05 ve F5-07 KISMEN. GEN-SPACE-07/08/10, GEN-FLEET-02 ve GEN-HIVE-02 BEKLİYOR. Kararlar DEC-0128 – DEC-0136, açık sorunlar KI-0083.

## 2. Oyuncu ne yapabiliyor

1. **Üniteler → Uzay** ekranı beş adımı sırayla gösterir: araştırma, tasarım, tesis, üretim, hazır araçlar. Eksik olan her şeyin nedeni ve doğru ekrana giden düğmesi vardır. Araştırma kartı ve karo kartı da buraya götürür.
2. Hazır şablonu seçer ya da yerel araç düzenleyicisiyle kendi aracını kurar. Kütle, yakıt, delta-v, enerji ve dayanım yalnız takılan parçalardan çıkar.
3. Araç atölyede (mekanik) veya biyolojik laboratuvarda (biyoorganik) kurulur. Malzeme iş bitince bir kez düşer. Biten araç bekler, taşınır, sökülür, yüklenir veya fırlatılır.
4. Fırlatma yolu seçilir. Her yolun yakıtı, enerjisi, hazırlık süresi ve uygun olmama nedeni yan yana görünür.
5. Araç kartında **Rota** açılır: bilinen gövde, yörünge ya da iniş ve karo seçilir. Plan gerekli, eldeki ve kalan delta-v'yi, süreyi, enerjiyi, dönüşün açık olup olmadığını gösterir ve haritada çizer.
6. İnen araç karoda durur; yakıtı varsa yeniden kalkar. Yükü yalnız kendi tesisinin bulunduğu karoda boşalır.

| Doğal akış | 863×360 kara | 640×360 sucul |
|---|---|---|
| Araştırma zinciri | ![](../screenshots/UZAY-ARAC-1/n-chain-863x360.png) | ![](../screenshots/UZAY-ARAC-1/n-chain-640x360.png) |
| Üretim | ![](../screenshots/UZAY-ARAC-1/n-build-863x360.png) | ![](../screenshots/UZAY-ARAC-1/n-build-640x360.png) |
| Rota | ![](../screenshots/UZAY-ARAC-1/n-route-863x360.png) | ![](../screenshots/UZAY-ARAC-1/n-route-640x360.png) |
| Uydu yörüngesi | ![](../screenshots/UZAY-ARAC-1/n-moon-orbit-863x360.png) | ![](../screenshots/UZAY-ARAC-1/n-moon-orbit-640x360.png) |
| İniş | ![](../screenshots/UZAY-ARAC-1/n-landed-863x360.png) | ![](../screenshots/UZAY-ARAC-1/n-landed-640x360.png) |

Diğer görüntüler [klasörde](../screenshots/UZAY-ARAC-1/): `a-` sonda akışı ve HUD %70/100/120, `b-` tasarım ve yükleme, `c-` fırlatma yolları, `d-` plan, düğümler, iniş. `n-` dışındakiler hazır test sahnesidir.

## 3. Kabul ölçütleri

| Ölçüt | Sonuç | Kanıt |
|---|---|---|
| Rehbersiz başlangıçtan araştırma, tesis, üretim, yörünge ve hedefe normal komutlarla ulaşma | TAMAMLANDI, emülasyon | `uzanat` arayüz bölümü 19/19; iki koloni de uyduya indi |
| Kaybolan tesis siparişi kilitlemez; bedava iade ve çift tüketim yok | TAMAMLANDI | `tests/uzay1a.test.ts` |
| Batarya, dayanım, uyku, bitince fiziksel uçuş | TAMAMLANDI | `tests/uzay1a.test.ts`, §6 |
| Gerçek son yörünge, yakıt, delta-v; iptal ve kaza tamamlanmış sayılmaz | TAMAMLANDI | `tests/uzay1a.test.ts`, §6 |
| Fiziksel uçuşun maliyetini azaltma | TAMAMLANDI | §8 |
| Modüllerden türeyen değerler; iki üretim tarzı gerçekten farklı | TAMAMLANDI | `tests/uzay1b.test.ts` |
| Yıldız ışığı, gölge, uzaklık; besin ve yaşam rezervi | TAMAMLANDI | `tests/uzay1b.test.ts` |
| YZ'nin aynı kural ve bedelle uzaya ilk erişimi | TAMAMLANDI (tek öncü sonda) | §7 |
| Dört yolun gerçek uçuşla karşılaştırılması; uygun olmayanın gerekçeli reddi | TAMAMLANDI | `tests/uzay1c.test.ts`, §5 |
| Dört yolun doğal oyunda kurulması | KISMEN | rampa, kapsül rampası ve mancınık evet; elektromanyetik fırlatıcı §6 |
| Üç nüfus, üç yaşam alanı, iki üretim tarzı | KISMEN | 18 rampa koşusunun 17'si yörüngede; 3.000 kişilik sucul biyoorganik koloni kalkamadı (§6) |
| Hareketli uyduya ve başka gezegene transfer; ölçülmemiş hedef kullanılmaz | TAMAMLANDI | `tests/uzay1d.test.ts`, §4 |
| Çok düğümlü plan; 1x/10x açıkken onay; iptal; bayat, çift, yetkisiz, bozuk emir reddi | TAMAMLANDI | `tests/uzay1d.test.ts`, `uza1d` |
| İnişte gerçek temas hızı; kaza ile iniş ayrı; yük korunur | TAMAMLANDI | `tests/uzay1d.test.ts`, §4 |
| Uydudan geri dönüş | KISMEN | Test aracı dönebiliyor; doğal ilk sondanın yakıtı yetmiyor |
| Toplu görevde her aracın yeterliliği | TAMAMLANDI (yalnız uygunluk ve tek tek emir) | `uza1d` |
| Kayıt sürümü 1 – 27; bekleme, yanma, süzülme ve inişte kaydet/yükle; aynı sonuç | TAMAMLANDI | `tests/bilim1c.test.ts`, `tests/uzay1d.test.ts`, `tests/uzay1e.test.ts` |
| Rakibin planı, yükü, stoku ve bilinmeyen gövde sızmaz | TAMAMLANDI (süreç içi ağ) | `tests/uzay1b.test.ts`, `tests/uzay1d.test.ts`, `b2` sızıntı kontrolü |
| 40/120 gün M1/M7 ve YZ besini | TAMAMLANDI | §7 |
| Gerçek Android, gerçek ağ, yeni oyuncu, Safari ve Firefox | KOŞULMADI | KI-0001, KI-0002, KI-0004 |

## 4. Fizik

- **Tahmin ve gerçek:** tahmin uçuşun kendi koduyla hesaplanır. Ölçülen bütün gezegen ve iniş görevlerinde harcanan yakıt kilogramına kadar plana eşit çıktı. Üç uydu görevinde yörüngenin en alçak noktası da planla aynıydı.
- **Bağımsız karşılaştırma:** araç bir anda tek gövde tarafından çekilir. Gövde ile uydunun çekimini birlikte hesaplayan ayrı çözümden, uydunun etki alanına girişte ayrılma şöyle:

| Dünya | Yol (km) | Süre (saat) | Konum farkı (km) | Yolun yüzdesi | Hız farkı (m/s) |
|---|---:|---:|---:|---:|---:|
| `c` | 83.443 | 11,3 | 901 | 1,1 | 117 |
| `f` | 61.509 | 6,2 | 1.869 | 3,0 | 322 |
| `s2` | 59.185 | 6,2 | 1.428 | 2,4 | 269 |

  Bu, seçilen modelin bilinen sınırıdır; oyundaki plan ve uçuş aynı modeli kullandığı için birbirini tutar.
- **Gezegen görevleri:** `k21` dünyasında bir yıldızla 286 gün ve 5,57 km/s, iki ve üç yıldızla 251 gün ve 6,46 km/s. `c` dünyasında bir yıldızla 320 gün ve 5,79 km/s. Aynı dünyanın iki ve üç yıldızlı halinde hiçbir gezegene yakıt yetmedi; oyun bunu açıkça yazdı.
- **İnişler:** yedi gövdenin yedisinde iniş başarılı. Temas hızı 2,3 – 6,2 m/s.

| Gövde | Yerçekimi (m/s²) | Hava | İniş Δv (km/s) | Temas (m/s) |
|---|---:|---|---:|---:|
| `k21` Planet 1 I | 1,02 | yok | 0,92 | 6,0 |
| `c` Home I | 1,57 | yok | 1,37 | 5,9 |
| `k21` Planet 1 II | 2,64 | yok | 2,30 | 6,2 |
| `k21` Planet 2 | 8,80 | var | 0,20 | 2,9 |
| `k21` Home | 9,80 | var | 0,62 | 2,3 |
| `c` Home | 9,80 | var | 0,57 | 2,6 |
| `k21` Planet 1 | 10,08 | var | 0,41 | 3,9 |

- **Eski kayıt:** ilk yanması bitmiş, ikincisini bekleyen gerçek YÖRÜNGE-1 kaydı yeni sürümde devam etti. Yakıt aynı, son yörünge eskisinden en çok 10 m, konum 50 m farklı.
- YÖRÜNGE-1'in dört gezegen, eliptik gövde, eski uydu ve meteor çarpması testleri değişmeden geçiyor.

Ham sonuç: [physics.json](../../bench/uzay1/physics.json).

## 5. Fırlatma yolları

Bütün değerler oyun dengesi için seçilmiş, değiştirilebilir sayılardır. "Kalan", yörüngedeki kullanılabilir yakıttır.

| Yol | En çok ağırlık | Verdiği hız | Sefer bedeli | Ara | Güçlü yanı | Sınırı |
|---|---:|---:|---|---:|---|---|
| Fırlatma rampası | 2.000 t | 0 | araçtaki yakıt | 0 | ağır ve mürettebatlı araç | en çok yakıt |
| Kapsül rampası | 14 t | 2,8 km/s | yakıt | 12 saat | ucuz tesis | yalnız dayanıklı, insansız yük |
| Elektromanyetik fırlatıcı | 60 t | 4,5 km/s | yalnız elektrik | 4 saat | büyük yük, az yakıt | pahalı, 900 kW, yüzer kurulmaz |
| Tendon mancınığı | 12 t | 2,0 km/s | biyokütle | 60 saat | neredeyse metalsiz | seyrek ve az isabetli |

| Kalan yakıt (kg) | Sonda, rampa (100 t) | Sonda, EM (56 t) | Kapsül, rampa | Kapsül, kapsül rampası | Kapsül, EM | Kapsül, mancınık |
|---|---:|---:|---:|---:|---:|---:|
| Ana gezegen, 9,8 m/s² | 9.904 | 11.271 | kalkamaz | 2.074 | 3.864 | 832 |
| Planet 1, 10,08 m/s² | 9.368 | 11.484 | kalkamaz | 1.938 | 3.904 | 723 |
| Uydu, 1,57 m/s² | 71.607 | 54.259 | 8.207 | 10.608 | 11.598 | 8.745 |

Fırlatıcı hiçbir zaman tek başına yörünge vermez. Motorsuz kapsül geri düşer.

## 6. Doğal koşular

Standart başlangıç kiti, yalnız normal oyuncu emirleri; hediye teknoloji, malzeme veya araç yok. Kara `c`, sucul ve amfibi `s2` dünyası. Saatler oyun saatidir. 27 koşuluk tablo, 10 dünyalık fırlatıcı taraması ve 120 günlük 4 bekleme koşusu (toplam 41) kriz ve eksi stok olmadan bitti; altı koşunun komut günlüğü yeniden oynatıldığında aynı durumu verdi.

**Rampayla ilk sonda:**

| Koloni | Nüfus | Mekanik: kalkış | Mekanik: uyduya iniş | Biyoorganik: kalkış | Biyoorganik: uydu yörüngesi |
|---|---:|---:|---:|---:|---:|
| Kara | 3.000 | 1.501 | 1.630 | 1.354 | 1.515 |
| Kara | 50.000 | 507 | 531 | 500 | 515 |
| Kara | 500.000 | 708 | 1.354 | 636 | 1.672 |
| Sucul | 3.000 | 1.565 | 1.810 | kalkamadı | – |
| Sucul | 50.000 | 487 | 506 | 414 | 425 |
| Sucul | 500.000 | 435 | 455 | 439 | 449 |
| Amfibi | 3.000 | 1.377 | 1.484 | 1.425 | 1.435 |
| Amfibi | 50.000 | 472 | 490 | 410 | 420 |
| Amfibi | 500.000 | 545 | 563 | 553 | 564 |

- 18 koloninin 17'si yörüngeye ulaştı. Mekanik 9 sondanın 9'u uyduya indi (temas 5,2 – 6,2 m/s). Biyoorganik 8 sondanın 8'i uydu yörüngesine girdi, ama hiçbirinin inmeye yakıtı yetmedi.
- 3.000 kişilik sucul biyoorganik koloni aracı 1.200. saatte bitirdi, fakat 2.400. saate kadar depoyu dolduracak biyokütleyi biriktiremedi.
- 500.000 kişilik kara kolonisinde gecikmenin nedeni uçuş değil, uydunun ölçülmesi: gözlem 1.300. saati geçti.

**Diğer yollar (500.000 kişi):**

| Yol | Kara | Sucul | Amfibi |
|---|---|---|---|
| Kapsül rampası | 640. saat, uydu yörüngesi | 643. saat, yörünge | 789. saat, yörünge |
| Tendon mancınığı | 562. saat, yörünge | 350. saat, yörünge | 372. saat, yörünge |
| Elektromanyetik fırlatıcı | 100 günde kurulamadı | kurulamadı | kurulamadı |

- Mancınık biyoorganik kolonide rampadan önce hazır: sucul kolonide rampadan 89 saat önce kalktı. Kapsülün taşıdığı az yakıt karşılığında.
- Elektromanyetik fırlatıcı 12 dünyadaki 13 koşunun yalnız birinde (`k21`) kurulabildi: ileri alaşım 906. saatte, fırlatıcı 1.351. saatte, kalkış 1.550. saatte. Diğer 12 koşuda ileri alaşım hiç bulunmadı veya yetmedi.

**120 gün yörüngede bekleyen sonda.** Dört koloni sondasını park yörüngesinden yukarı aldı ve bekletti:

| Koloni | Hedef | 40. gün en alçak / en yüksek (km) | 120. gün en alçak / en yüksek (km) | Yakıt (kg) 40 → 120 | En düşük batarya | 120. günde emir alıyor |
|---|---:|---:|---:|---:|---:|---|
| Kara mekanik 50.000 | 248 | 247,91 / 248,07 | 247,91 / 248,07 | 9.865 → 9.865 | %99,9 | evet |
| Sucul mekanik 50.000 | 246 | 245,88 / 246,02 | 245,88 / 246,02 | 7.675 → 7.675 | %99,5 | evet |
| Amfibi biyoorganik 50.000 | 246 | 245,96 / 246,09 | 245,96 / 246,09 | 5.510 → 5.510 | %99,9 | evet |
| Kara biyoorganik 500.000 | 245 | 244,92 / 245,08 | 244,92 / 245,08 | 7.556 → 7.556 | %99,9 | evet |

Bu sondalar ışıkla beslenir. Yalnız bataryalı eski sondada bataryanın bittiği gün önceden doğru söylenir; araç uyur, sonra kumandasını kaybeder ve yörüngede kalır (`tests/uzay1a.test.ts`).

Ham sonuç: [27 koşu ve dünya taraması](../../bench/uzay1/natural.jsonl) · [120 gün bekleme](../../bench/uzay1/natural-120days.jsonl).

## 7. Uzun koşular ve YZ

M1 (12 başlangıç) ve M7 (4 sucul/amfibi biyoorganik başlangıç), oyuncu yerine YZ denetiminde. Taban sonuçları YÖRÜNGE-1 paketinde aynı kodla ölçülmüştü.

| Senaryo | Son nüfus | Kriz ve kıtlık | Biten araştırma | Karo analizi |
|---|---:|---:|---:|---:|
| M1 · 40 gün | 2.461.871 → 2.461.871 | 0 → 0 | 321 → 345 | 543 → 544 |
| M1 · 120 gün | 2.914.769 → 2.903.960 | 0 → 0 | 376 → 412 | 577 → 570 |
| M7 · 40 gün | 116.076 → 116.076 | 0 → 0 | 102 → 108 | 212 → 212 |
| M7 · 120 gün | 139.385 → 139.381 | 0 → 0 | 124 → 136 | 212 → 212 |

120 günde M1 nüfusu %0,4 düşük; fark iki büyük kolonide. Olası neden, YZ'nin rampa ve sonda için malzeme ve işgücü ayırması; ayrıca sınanmadı. Araştırma sayısı arttı, çünkü ağaca üç uzay teknolojisi eklendi; ağacın erken bitmesi (KI-0081) çözülmedi.

**YZ'nin uzaya ilk adımı.** Dört dünyada 12 YZ devleti, 120 gün:

| Dünya | Yörüngeye ulaşan | Saat |
|---|---|---|
| `s2`, 50.000 sucul | 3'te 2 | 1.255 ve 1.666 |
| `l1-a`, 500.000 kara | 3'te 1 | 854 |
| `k21`, 50.000 kara | 3'te 3 | 787, 1.158 ve 1.190 |
| `c`, 500.000 kara | 3'te 2 | 1.561 ve 1.973 |

12 devletten **8'i** yörüngeye ulaştı. İkisi rampayı geç kurdu, ikisi hiç başlamadı. Aç gün, kriz, eksi stok ve reddedilen emir 0. Önceki paketlerde çöken iki dünya sağlam: `s2`'nin sorunlu kolonisi 56.371, `l1-a`'nınkiler 631.800 – 658.800 kişi.

Ham sonuç: [bench/uzay1](../../bench/uzay1/) (`uzay-*-scenarios-*.json`, `ai-*.json`).

## 8. Performans

Aynı tohum (`perf500k`), 200 yerel araç ve aynı konumdaki 50 veya 200 sonda. Taban `3dbe530`, son `032bf95`. İki sıra da ölçüldü.

**Simülasyon adımı (Node, milisaniye).** Maliyet yaklaşık yarıya indi:

| Uzay aracı | p50 | p95 | 10x, on adım p50 | 10x, on adım p95 |
|---|---:|---:|---:|---:|
| 0 | 0,011 → 0,010 | 0,022 → 0,021 | 0,12 → 0,11 | 5,1 → 4,9 |
| 50 | 0,133 → 0,065 | 0,305 → 0,108 | 1,56 → 0,69 | 6,6 → 5,7 |
| 200 | 0,449 → 0,230 | 0,92 → 0,42 | 4,97 → 2,43 | 10,4 → 7,4 |

A aşamasının sonunda kazanç daha büyüktü (50 araçta 0,047 ms). Enerji, yaşam ve etki alanı denetimi bunun bir kısmını geri aldı. Dünyanın kurulması 27 – 84 ms ve ilk adım 1,4 – 3,5 ms; ikisi de tabanla aynı düzeyde. Eşiğim "tabandan pahalı olmamak"tı; karşılandı.

**Çizim (aynı 800 kare, piksel okunarak, milisaniye):**

| Görünüm | 50 araç p50 | 50 araç p95 | 200 araç p50 | 200 araç p95 |
|---|---:|---:|---:|---:|
| Uzak | 19,4 → 19,8 | 20,9 → 22,7 | 20,0 → 21,5 | 23,5 → 30,2 |
| Orta | 23,5 → 23,8 | 25,9 → 26,7 | 24,9 → 24,4 | 32,0 → 32,5 |
| Yakın | 30,4 → 30,2 | 34,6 → 33,8 | 32,5 → 33,6 | 47,3 → 48,3 |

Uzak görünümde 200 araçla ortalama kare %14 uzadı. Bu karelerde çizilen araç resmi 13'ten 41'e çıkıyor: eskiden küçük bir kare olan sonda artık kendi biçimiyle çiziliyor. 50 araçta fark %3.

**Canlı 10x oyun (Pixel 7 yatay emülasyonu, işlemci 4 kat yavaş, kare/saniye):**

| Görünüm | Araç | Taban → son | Ters sıra: taban → son |
|---|---:|---:|---:|
| Uzak | 50 | 7,2 → 6,9 | 4,8 → 6,6 |
| Orta | 50 | 5,7 → 4,6 | 5,6 → 5,6 |
| Yakın | 50 | 3,6 → 4,4 | 4,5 → 4,5 |
| Orta | 200 | 4,9 → 5,6 | 5,0 → 5,7 |

Düşen adım 0. Canlı ölçüm sıraya duyarlı; sürümler arasında kesin bir fark göstermiyor. Mutlak hız hâlâ düşük: bu, 200 yerel aracın çiziminden geliyor (KI-0079) ve gerçek telefonu temsil etmez.

Görev planı hesaplamak ölçülen örneklerde 3 – 50 ms, yol bulunamadığında yaklaşık 500 ms sürer.

Ham sonuçlar: [adım](../../bench/uzay1/) (`tick-son-*.json`), [çizim](../../bench/uzay1/draw/).

## 9. Testler

Ortam: Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0, Chromium 158.0.8127.88.

| Koşu | Taban `3dbe530` | Son `23e13ed` |
|---|---|---|
| Vitest | 1201 / 1201 | 1273 / 1273 |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz, dokunmatik emülasyon | 22 bölüm, 1047 / 0 hata (YÖRÜNGE-1 raporu) | 27 bölüm, 1184 / 0 hata |

Arayüz koşusu `032bf95` üzerinde yapıldı. `23e13ed` yalnız ağ protokolü numarasını değiştirdi; üretilen uygulama dosyası bayt bayt aynı çıktı, bu yüzden sonuç geçerli. İlk tam koşuda 26 bölüm hatasız geçti, `uza1c` 4 hata verdi: hazır test sahnesi kapsülün yeni malzemesini içermiyordu. Sahneye 10 ton refrakter eklendi ve bölüm yeniden koşuldu: 25/25. Oyun kodu bu nedenle değişmedi.

**Doğal ve hazır sahne ayrımı.** Yalnız `uzanat` bölümü ve §6 – §7 doğaldır. `uza1`, `uza1b`, `uza1c` ve `uza1d` bölümleri ile `tests/uzay1*.ts` hazır teknoloji ve malzemeyle başlar; bunu dosyalarında bildirir. `uzanat` içinde bölge otomasyonu ve araştırma odağı komutla verildi; araştırma zinciri, tasarım, tesis, üretim, taşıma, kalkış, hedef, plan ve onay dokunuşla yapıldı. Oyun kodunda test için kestirme yol yok.

**Değişen eski beklentiler.** Hiçbir eşik gevşetilmedi, hiçbir test atlanmadı veya silinmedi.

- Kayıt ve şema 27 → 28: 26 test dosyası ve `e1`, `e2`, `v1`, `k3`, `k21` arayüz bölümleri.
- Ağ protokolü 24 → 25: `tests/l1view.test.ts`.
- Teknoloji sayısı 38 → 41: `tests/bilim1.test.ts` ve `b1` bölümü. Yeni donanımlar için test deposuna dört malzeme eklendi; kilitli kartın açtığı şeyler arasında donanım da kabul ediliyor.
- `probeOrder` yerine montaj avlusu: `tests/yorunge1probe.test.ts`. Aynı davranış yeni alanlardan okunuyor.
- Her kayıt sürümünden örnek 1 – 25 → 1 – 27: gerçek v26 ve v27 kayıtları eklendi.

**KOŞULMADI:** gerçek Android, gerçek ağ, yeni oyuncu, Safari, Firefox.

Ham sonuç: [ui-results.json](../../bench/uzay1/ui-results.json).

## 10. Sonraki işler için veri sözleşmesi

Aşağıdakiler yapılmadı ve oyunda çalışıyormuş gibi görünmez. Bugünkü verinin bunları nasıl taşıyacağı:

- **Yörünge tersanesi ve istasyon:** montaj avlusu bugün `Colony.yard` içinde karo numarasıyla durur. Yörünge avlusu aynı `YardOrder` ve `ReadyCraft` kaydını kullanır, karo yerine istasyon birimine bağlanır. Malzeme yalnız istasyona yanaşan aracın yükünden gelir; bedava yörünge üretimi olmaz.
- **Büyük modüler gemi:** aynı tasarım defteri ve parça yuvaları. Eksik olan, birden çok gövdenin birleşmesi.
- **Tanker ve çekici:** yük bugün tam ton olarak `CraftData.cargo` içinde. Yakıt aktarımı iki aracın aynı gövdede, yakın ve düşük bağıl hızda olmasını ve aynı itici türünü ister; toplam kütle korunur.
- **Filo:** her araç kendi planını taşır. Ortak emir, en zayıf üyeyi gösterip açık onay ister.
- **Başka gövdede ikmal ve madencilik:** inen araç karoya bağlıdır (`landed.sector`). Yakıt üretimi KOLONİ ve ASTEROİT paketlerinin işidir.
- **Sonraki fırlatma yolları:** hidrotermal destek, hava taşıyıcısı, yeniden kullanılan kademeler, bağ ve asansör. `LAUNCHER` tablosuna yeni satır olarak eklenir.

## 11. Kullanıcı kararını bekleyenler

1. **İleri alaşım:** elektromanyetik fırlatıcının malzemesi hafifletilsin mi, yoksa nadir kalıp ticaret ve asteroit madenciliğine mi bırakılsın? Önerim: asteroit paketine kadar böyle kalsın, çünkü ucuz üç yol zaten açık.
2. **3.000 kişilik biyoorganik sucul koloni:** ilk sondanın yakıtı veya montaj işi küçültülsün mü? Asıl eksik montaj işçisi değil, depoyu dolduran biyokütle; küçük koloni üretiminin parçası.
3. **Cisim adları (BIL2-04):** "Planet 5 II" gibi adlar bulunan cismin sırasını söylüyor. Bu pakette değiştirilmedi.
4. **Denge sayıları:** §5'teki değerler ilk ayardır.

Sonraki paket ASTEROİT. Başlatılmadı.
