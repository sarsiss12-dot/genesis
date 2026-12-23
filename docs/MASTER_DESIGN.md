# GENESIS — Ana Tasarım Belgesi (MASTER_DESIGN)

Sürüm: 0.3 (F1.0 teslimatı) · Tarih: 2026-12-20
Kaynaklar: [FOUNDATION.0](prompts/FOUNDATION.0.md) · [F1.0](prompts/F1.0.md) · tasarım ekleri [01](DESIGN_ADDENDUM_01.md) · [02](DESIGN_ADDENDUM_02.md) · [03](DESIGN_ADDENDUM_03.md) · [04](DESIGN_ADDENDUM_04.md) · [05](DESIGN_ADDENDUM_05.md) · [06](DESIGN_ADDENDUM_06.md). Belirsizlik olduğunda kaynak belge geçerlidir; ekler çakışan eski tasarımı geçersiz kılar (çözümler §2.7 ve DEC-0012). Bu belge kaynakları yorumlar ve genişletir, hiçbir gereksinimi düşürmez.
İlgili belgeler: [ROADMAP](ROADMAP.md) · [STATUS](STATUS.md) · [DECISIONS](DECISIONS.md) · [KNOWN_ISSUES](KNOWN_ISSUES.md) · [TEST_REPORT](TEST_REPORT.md) · [CHANGELOG](CHANGELOG.md)

> Bu belgede tarif edilen şeylerin çoğu **tasarımdır, uygulama değildir**. Neyin uygulandığı ve test edildiği yalnızca [STATUS](STATUS.md) ve [TEST_REPORT](TEST_REPORT.md) içinde, kanıtıyla birlikte kayıtlıdır.

## 1. Kapsam ve ilkeler

- Bağımsız, Android öncelikli, **yatay (landscape)** çalışan bir PWA; PC desteği de var.
- Gerçek zamanlı; duraklatma ve hız ayarı var.
- **Yalnızca tek yıldız sistemi**: sistemde tekli, ikili veya çoklu yıldız olabilir; gezegen ve uydu sayısı ayarlanabilir; asteroit ve kuyruklu yıldızlar var. **Galaksi haritası ve yıldızlar arası genişleme yok.**
- En son verilen kararlar eski fikirleri geçersiz kılar (bkz. [DECISIONS](DECISIONS.md)).
- Paralı servis kullanılmaz. Çekirdek simülasyon ağa bağımlı değildir.
- STARS projesine/varlıklarına dokunulmaz (bu depo dışında; bu pakette hiçbir şekilde kullanılmaz).

## 2. Gereksinim kataloğu (izlenebilirlik)

Her gereksinimin kararlı bir kimliği vardır ve [ROADMAP](ROADMAP.md) içinde bir göreve eşlenir. Hiçbir gereksinim sessizce düşürülemez; ertelenen veya değişen gereksinim [DECISIONS](DECISIONS.md) içinde kayıt altına alınır.

### 2.1 Ürün temeli (REQ-P)

| ID | Gereksinim | Görev(ler) |
|---|---|---|
| REQ-P01 | Bağımsız, Android öncelikli, yatay PWA; PC desteği | F0-02, F0-06, F10-04 |
| REQ-P02 | Gerçek zamanlı akış, duraklatma ve hız ayarı | F0-03, F0-06, F8-03 |
| REQ-P03 | Tek yıldız sistemi: tekli/ikili/çoklu yıldız, ayarlanabilir gezegen/uydu, asteroit/kuyruklu yıldız. Galaksi haritası ve yıldızlar arası genişleme yok | F0-05 (prototip), F1-01 |
| REQ-P04 | Başlangıç: tarımsal, yerleşik uygarlık. Nüfus 3.000–500.000 arasında, devlet ya da gezegen toplamı olarak ayarlanabilir | F0-03 (yapılandırma ve doğrulama), F2-08, F4-01 |
| REQ-P05 | Uzaya görece erken erişim. Normal hızda Ay'a iniş için önerilen süre 60–90 dk; oyun testleriyle doğrulanacak | F5-07, F10-01 |
| REQ-P06 | SimCity tarzında küresel yüzeyin her yerine inşa **yok** | Tasarım kısıtı (tüm fazlar) |
| REQ-P07 | Orbital Empire'dan esinlenen 2B simülasyon düzlemi; küresel görünümlü, dönen gezegenler | F0-05, F0-06 |
| REQ-P08 | Binalar çevre boyunca sembolik ve gruplanmış miktarlarla gösterilir | F0-06, F3-12 |
| REQ-P09 | Kara birlikleri çevre boyunca, uçaklar atmosfer halkalarında hareket eder; uydular ve gemiler yörüngede döner ve transfer yapar | F0-05, F0-06, F5-07 |
| REQ-P10 | Katmanlar: okyanus, yüzey, yeraltı, yapay üst katmanlar, atmosfer, yörünge | F0-05, F9-01 |
| REQ-P11 | Bölgesel sektörler gerçek sahiplik, arazi, kaynak ve hasar bilgisini korur | F0-05, F0-07 |
| REQ-P12 | Uzun basma ile ayrıntı/bağlam menüsü; iki parmakla yakınlaştırma; dokunarak kaydırma; yatay arayüz | F0-06 |
| REQ-P13 | Meteor çarpması gövdeyle fiziksel olarak kesişir; yerel sektörleri, binaları, nüfusu ve araziyi/kraterleri etkiler | F0-07 |
| REQ-P14 | Çarpma, bileşime bağlı nadir malzemeleri açığa çıkarabilir veya bırakabilir; değişiklikler kalıcıdır | F0-07 |
| REQ-P15 | Sonraki fazlar: meteor tespiti, saptırma ve madenciliği | F1-10, F5-08, F3-15 |
| REQ-P16 | Her çarpma otomatik olarak nadir ganimet **vermez** | F0-07 |

### 2.2 Temel (Foundation) yürütme gereksinimleri (REQ-F)

| ID | Gereksinim | Görev(ler) |
|---|---|---|
| REQ-F01 | Önce basit bir Canvas 2D veya WebGL renderer, ölçülmüş prototipe dayalı; varsayılan olarak tam 3B motor yok | F0-06, F0-09 |
| REQ-F02 | TypeScript/Vite ve test koşucusu öneriliyor; alternatifler belgelenir | F0-02, DEC-0003 |
| REQ-F03 | Çekirdek simülasyon ağa bağımlı değil | F0-03 |
| REQ-F04 | Sabit simülasyon zamanı, kare hızından ve kameradan bağımsız | F0-03, F0-06 |
| REQ-F05 | Yalnızca tohumlu RNG; kararlı sıralama; belgelenmiş sayısal hassasiyet | F0-03 |
| REQ-F06 | Sunum, simülasyon, kalıcılık, komutlar ve taşıma katmanları ayrı | F0-03, F0-04, F0-08 |
| REQ-F07 | Görsel ölçek fiziksel birimlerden ayrı | F0-05, F0-06 |
| REQ-F08 | Açı ve katmanla tanımlı sektör modeli; arazi/sahiplik/kaynak defteri | F0-05 |
| REQ-F09 | Yörünge prototipi önce analitik dairesel yörünge kullanabilir; bu açıkça yaklaşık olarak etiketlenir; tam gerçekçi fizik iddia edilmez | F0-05 |
| REQ-F10 | Çarpışma tespiti yüksek hızda süpürülmüş (swept) hareketi işler; çarpma olayı bir kez uygulanır; krater ve birikintiler kaydet/yükle sonrasında korunur; kaynak çıkarımında korunum testleri | F0-07 |
| REQ-F11 | Tüm backlog değil, küçük ve oynanabilir bir teknik demo | F0-06 |
| REQ-F12 | Çalıştırma komutlarını içeren README | F0-02 |
| REQ-F13 | F0'da durulur ve rapor verilir; yeni talimat olmadan sonraki fazlar uygulanmaz | Süreç |

### 2.3 Kabul kriterleri (REQ-A) — FOUNDATION.0

| ID | Kriter | Görev | Test kanıtı (bkz. TEST_REPORT) |
|---|---|---|---|
| REQ-A01 | Temiz kurulum, build, tip kontrolü ve testler | F0-02 | `npm ci && npm run verify` |
| REQ-A02 | Aynı tohum ve komut günlüğü aynı kanonik durum hash'ini verir | F0-03, F0-04 | `replay.test.ts` |
| REQ-A03 | Kaydet/yükle ile devam etmek, kesintisiz çalıştırmaya eşittir | F0-04 | `save.test.ts` |
| REQ-A04 | Açısal sarma (wrap) ve gezegen dönüşü test edilir | F0-05 | `coords.test.ts` |
| REQ-A05 | Meteorun isabet etmesi ve ıskalaması, hasarın yerelliği, birikinti tekrarı olmaması, kalıcı krater testleri | F0-07 | `meteor.test.ts` |
| REQ-A06 | Duraklatma/hız ve kamera bağımsızlığı | F0-03, F0-06 | `loop.test.ts`, `camera.test.ts` |
| REQ-A07 | Dokunmatik kontroller ve yatay arayüz | F0-06 | `e2e/ui.e2e.mjs` (masaüstünde emülasyon; gerçek cihaz değil) |
| REQ-A08 | Simüle edilen iki istemci tutarlı ve yetkili durum alır; geçersiz komutlar reddedilir | F0-08 | `net.test.ts` |
| REQ-A09 | Ortam ve iş yüküyle birlikte ölçülmüş FPS, kare süresi ve tick süresi; uydurma ölçüm yok | F0-09 | `e2e/perf.e2e.mjs` |
| REQ-A10 | Eksik gerçek cihaz ve ağ testleri kayıt altında | F0-09 | KNOWN_ISSUES |

### 2.4 Süreç gereksinimleri (REQ-W)

REQ-W01 Önce depo ve dal incelenir; mevcut çalışma korunur. REQ-W02 Yedi takip belgesi senkron tutulur. REQ-W03 Her görevin kimliği, bağımlılıkları, durumu (BEKLİYOR / DEVAM EDİYOR / KISMEN / TAMAMLANDI / BLOKE), kabul kriterleri, kanıtı, kalan işi ve commit referansı olur. REQ-W04 Test edilmemiş öğeler açıkça işaretlenir. REQ-W05 Her tutarlı kilometre taşı, ayrı geliştirme dalına commit ve push edilir; force push yok, onaysız merge yok, ücretli servis yok, STARS'ta değişiklik yok. REQ-W06 Raporda dal, SHA, testler, hatalar ve sonraki görev yer alır. REQ-W07 Kesinti olursa çalışma ve durum checkpoint'lenir. REQ-W08 Masaüstü emülasyonundan gerçek Android doğrulaması iddia edilmez.

### 2.5 Tasarım ekleri (GEN-*) — DESIGN_ADDENDUM_01..14

`main` dalındaki ekler bu dala merge edilmeden, dosya olarak alındı: 01..06 F1.0'da (DEC-0012), 07..14 ile `DESIGN_DISCIPLINARY_RESEARCH`, `DESIGN_NONLINEAR_PROGRESSION` ve `ROADMAP_PRIORITY_V2` F2.0'da (DEC-0018). Ekler tasarımdır; bir kimlik ancak bir paket onu uygulayıp test kanıtı ürettiğinde BEKLİYOR'dan çıkar. Aşağıda 64 kimlik vardır. "Bağımlılık" önkoşul görev veya gereksinimdir; "Eşlenen görev" ROADMAP'teki faz veya paket görevidir. Bir aralık olarak verilen kimlikler (GEN-BIO-01–04, GEN-ART-01–03, GEN-HIVE-01–02) tek tek kimliklere bölündü (DEC-0012). Ek 13 ve 14'teki iyileştirmeler yeni kimlik açmaz: GEN-START-01 (ek 12) satırına, GEN-SPACE-01/09/10 ve GEN-TECH-01 satırlarının kabulüne eklenir (DEC-0018). Tüm sistemler **tek yıldız sistemi** kapsamındadır (REQ-P03; sistemde birden fazla yıldız olabilir, yıldızlar arası yolculuk yok).

| ID | Ek | Gereksinim (özet) | Bağımlılık | Eşlenen görev | Durum |
|---|---|---|---|---|---|
| GEN-DESIGN-01 | 07 | Oyun öncelikli, bilimden esinlenen strateji; bilimsel simülatör değil. Eğlence, netlik, tempo ve performans için fizik/biyoloji basitleştirilir; anlamlı ödünleşimler, tutarlı kurallar, isteğe bağlı ayrıntılı planlama; rutin hesaplar otomatik; spekülatif mekanikler gerçek bilimden açıkça ayrılır | — | Tümü (kesişen ilke) | BEKLİYOR |
| GEN-START-01 | 12 | Örgütlü erken tarım uygarlığı başlangıcı (mağara/tarih öncesi veya sanayi/uzay çağı değil): küçük yaşayabilir yerleşim, temel konut, türe uygun besin üretimi, çıkarım, depo, yönetim, işçiler, temel askeri güç; ek 13/14: temel metal işleme, gözlemevi ve kısa açılımla ilkel uzay erişimi; zorunlu insan tarihi çağları yok; ayarlanabilir nüfus 3000–500000 | GEN-WORLD-01, GEN-BIO-01 | F2-08, F3-12, F2.0-04 | KISMEN |
| GEN-BIO-01 | 01 | Karbon tabanlı biyokimya. BIO-01..04 için ortak kurallar: çözücü, metabolizma, anatomi, habitat ve bilinç ayrı eksenlerdir; önerilen çözücüler su/amonyak/metan/formamid, kombinasyonlar doğrulanır; mineral/kristal/enerji/atmosferik/sentetik başlangıç türü yok (sentetik dönüşüm sonra); kanat bir habitat değil, hareket biçimidir; habitatlar kara/su/amfibi/yeraltı | F1-02, GEN-WORLD-04 | F2-01, F2-02, F2-03 | KISMEN |
| GEN-BIO-02 | 01 | Silisyum tabanlı biyokimya (SPEKÜLATİF etiketli) | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-03 | 01 | Karbon-silisyum melez biyokimya (SPEKÜLATİF etiketli) | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-04 | 01 | Bor tabanlı biyokimya (SPEKÜLATİF); dördüncü seçeneğin kesin hali denge bekliyor | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-05 | 07 | Oyun öncesi editörde isteğe bağlı basit olumlu/olumsuz pasif tür özellikleri; anatomi, biyokimya ve siyasi/kültürel doktrinden ayrı; puan bütçesi, uyumsuz çiftler, olumsuz özellik puan verir; kararlı kimlikler, host doğrulaması, YZ aynı kurallar; savaş eğilimi ayrı | GEN-BIO-01, F2-04 | F2-04, F2.0-03 | KISMEN |
| GEN-WORLD-01 | 01 | Tür ↔ anagezegen iki yönlü uyumluluk; sürdürülebilir tarımsal başlangıç ekosistemi ve erişilebilir temel kaynaklar; uyumsuz kombinasyon reddedilir veya açık düzeltme önerilir, oyuncu seçimi sessizce değiştirilmez | GEN-BIO-01..04, GEN-WORLD-04 | F1-01, F1-02, F2-02 | KISMEN |
| GEN-WORLD-02 | 01 | Tohumlu yerli flora/fauna/mikroplar ve besin ağları; yerel biyokimyayla uyumlu; bölgesel adaptasyon; uyumsuz dünyada keyfi Dünya organizması yok; spekülatif kimya etiketli | GEN-WORLD-01 | F4-08, F1-03 | KISMEN |
| GEN-WORLD-03 | 01 | Deterministik üretim ve kayıt kalıcılığı; uyumluluk, besin zinciri, başlangıç kaynağı, tohum tekrarı, koloni ikmal ihtiyacı ve YZ türü üretimi testleri | GEN-WORLD-01, GEN-WORLD-02, F0-04 | F1-01, F1-09 | KISMEN |
| GEN-WORLD-04 | 02 | Yıldız parlaklığı, yörünge mesafesi, atmosfer, basınç, sıcaklık ve çözücü uyumu birlikte üretilir; sera ve jeotermal/gelgit ısınması basit modelde; manuel düzenleme doğrulanır; tek yıldız sistemi | F1-01 | F1-01, F1-02 | KISMEN |
| GEN-WORLD-05 | 06 | Her gövde yaşanabilir veya zengin değil: çorak aylar, kayalık dünyalar, katı yüzeysiz gaz devleri, buz dünyaları, isteğe bağlı dağınık gaz/toz bölgeleri (gezegen değil); türe özgü doğal yaşanabilirlik; her gövdede nadir yatak garantisi yok; stratejik değer konumdan da doğabilir | GEN-WORLD-04 | F1-01, F1-02, F1-08 | BEKLİYOR |
| GEN-WORLD-06 | 09 | Fiziksel yarıçap, kullanılabilir arazi, katman ve altyapıyla ölçeklenen büyük gezegen inşa kapasitesi; küçük dünyada daha az kapasite ama düşük fırlatma delta-v'si olabilir; görsel/fiziksel ölçek ayrımı; binlerce bina için bölgesel toplamlar ve gruplanmış simgeler | F1-02, GEN-BLD-04 | F3-12, F9-01 | KISMEN |
| GEN-WORLD-07 | 10 | Çevre boyunca tohumlu fiziksel arazi profili: dağ, tepe, vadi, ova, kumsal, sığ deniz, derin okyanus, hendek ve uygun yerde mağara; deniz tabanı yüksekliği, sıvı yüzeyi ve derinlik ayrı; uzak LOD yaklaşık dairesel, yakın zoom gerçek rölyef; arazi verisi çarpışma, inşa, hareket ve kaynak için yetkili | F1-03, F1.0-02 | F1-03, F9-01 | BEKLİYOR |
| GEN-WORLD-08 | 12 | YZ türü/anagezegeni oyuncuyla aynı uyumluluk kurallarıyla tohumlu birlikte üretilir (atmosfer, basınç, sıcaklık, çözücü, habitat, besin, enerji, yerçekimi, temel kaynaklar); sınırlı yeniden üretim veya uyumlu yedek, imkânsızsa açık hata; farklı stratejik güçler serbest, imkânsız başlangıç yok | GEN-WORLD-01, GEN-BIO-01 | F2-02, F6-01, F2.0-05 | KISMEN |
| GEN-ECO-01 | 01 | Su ve diğer çözücüler, gazlar ve besinler fiziksel yerel kaynaklardır: taşıma, depolama, geri dönüşüm ve kıtlık var; kolonilere bedava ikmal yok | F3-01, GEN-ECO-03 | F3-01, F3-07, F3-09, F3-13 | KISMEN |
| GEN-ECO-02 | 01 | Bağımsız şirketler yalnızca geç oyunda (erişilebilir gezegenler arası iletişim, lojistik ve ticaretten sonra), isteğe bağlı politika ve uyumlu bilinçle; tam kovan zihinleri şirket kuramaz | GEN-ECO-01, F5-10, GEN-HIVE-01 | F3-11, F6-04 | BEKLİYOR |
| GEN-ECO-03 | 02 | Sınırlı gerçek kaynak kataloğu (önerilen 10 metal: demir, bakır, alüminyum, titanyum, nikel, tungsten, altın, lityum, uranyum, platin; diğerleri: karbon, silisyum, bor, kükürt, fosfor, taş, kömür, petrol, su, amonyak, metan, formamid, endüstriyel gazlar, biyokütle, yiyecek); başlangıç kapsamında kurgusal element yok; aşamalı keşif, otomatik lojistik, ayrı cevher doku/damar/ikonları; meteor birikintileri gerçek malzeme | F3-01 | F3-03, F3-04, F3-05, F3-09 | KISMEN |
| GEN-ECO-04 | 06 | Kolonisiz çıkarım: fiziksel atmosfer toplayıcılı yörünge istasyonları, robotik yüzey madenciliği, sonra yüzen tesisler; yoğunluk, bileşim, enerji, ekipman ve taşımaya bağlı; bedava kaynak yok; gaz devi ile dağınık bulut ayrımı | GEN-ECO-03, F5-10 | F3-14, F9-09 | BEKLİYOR |
| GEN-ECO-05 | 10 | Su ekolojisi, yenilenebilir balıkçılık, türe uygun besin, sürdürülebilir hasat ve tükenme, deniz tabanı yatakları, açık deniz platformları, hidrotermal enerji; limanlar deniz araçları üretir; su sütunu ve taban kademeli keşfedilir, oyuncu başı bilgi | GEN-ECO-01, GEN-WORLD-07 | F3-07, F3-14, F4-08 | BEKLİYOR |
| GEN-ECO-06 | 11 | Jeneratör, dağıtıcı, sınırlı kapsama ve kapasite, iletim hatları, depolama, acil yedekli yerel fiziksel enerji ağları; bağlantısız yerleşim yerel üretim veya bağlantı ister; basitleştirilmiş ağ grafiği, toplam yük, öncelikli kesinti, arızalar | GEN-BLD-04 | F3-08, F9-07 | KISMEN |
| GEN-ECO-07 | 11 | Önerilen basitleştirilmiş zincir: ham cevher → rafine malzeme → ileri bileşen; çok tarifli genel tesisler uzman tesislerden önce; bazı hammaddeler (taş) doğrudan kullanılır; fiziksel stok ve taşıma | GEN-ECO-03 | F3-06 | KISMEN |
| GEN-TECH-01 | 02 | Geniş modüler araştırma grafiği: dallar arası önkoşullar, biyolojiye özgü alternatif yollar, paralel araştırma, pratik açılımlar (araştırma → altyapı → faaliyet → sonuç) | F2-02, F3-06 | F4-01, F4-02 | BEKLİYOR |
| GEN-TECH-02 | 05 | Biyolojik ve elektromanyetik fırlatıcılar için ayrı yükseltme yolları (yay, hız, yük, isabet, bekleme, verim); yalnızca kovan bilincinden keyfi bonus yok | GEN-BLD-03, GEN-TECH-01 | F4-02 | BEKLİYOR |
| GEN-RES-01 | 01 | Alternatif araştırma yolları | GEN-TECH-01 | F4-01, F4-02 | BEKLİYOR |
| GEN-HIVE-01 | 01 | Kolektif araştırma; hayatta kalma, büyüme ve adaptasyonla motive | GEN-RES-01 | F4-01, F2-06 | BEKLİYOR |
| GEN-HIVE-02 | 01 | Uygun olduğunda organik kapsül fırlatma; gerçek enerji ve yaşam desteği kısıtlarıyla | GEN-SPACE-01, GEN-BLD-03 | F5-05 | BEKLİYOR |
| GEN-EXP-01 | 01 | Katmana özgü sis; suda yaşayan uygarlıklar kara ve gök bilgisi olmadan başlar; keşif uygun sensör ve araştırmayla | F1-12 | F1-06, F1-12, F8-05 | BEKLİYOR |
| GEN-EXP-02 | 02 | Gözlemevi araştırması (inşa ve işletme kaynak ve gözlem süresi ister); çıplak gözle ay farkındalığı yalnızca habitat ve duyular izin verirse; bilgi düzeyleri: varlık, tahmini yörünge, yüzey haritası, atmosfer, kaynak taraması, kesin bilgi | GEN-EXP-01, GEN-TECH-01 | F1-06, F4-02 | BEKLİYOR |
| GEN-EXP-03 | 02 | Gözlemci geometrisi, görüş hattı, dönüş, aydınlanma ve sensöre göre kısmi yüzey keşfi; zaman damgalı son gözlem; bilinmeyen/eski/güncel ayrımı; gelgit kilidi uzak yüzü gizler; host yetkili oyuncu-başı bilgi; snapshot/UI/navigasyon/kayıt üzerinden sızıntı yok | GEN-EXP-02, F0-08 | F1-06, F1-12, F8-05 | BEKLİYOR |
| GEN-UI-01 | 02 | Yakın gezegen görünümünde kenar yön göstergeleri (ana gezegen, yıldız, bilinen gövdeler, izlenen kendi araçları); mesafe yalnızca biliniyorsa; dokununca odak; filtre ve gruplama; keşfedilmemiş gövde gösterilmez | GEN-EXP-03 | F1-12, F10-02 | BEKLİYOR |
| GEN-UI-02 | 02 | Filolar ve araç türleri için kompakt hızlı seçim; tek dokunuş kamera sıçratmadan seçer, çift dokunuş odaklar (öneri); sıralama, HUD konumu/opaklığı, oyuncu başına tercih kalıcılığı, geçersiz kayıt temizliği, MP sahiplik denetimi | F5-01, F0-06 | F5-01, F10-02 | BEKLİYOR |
| GEN-ART-01 | 01 | Oyun öncesi mimari şablonlar | F2-01 | F3-12 | KISMEN |
| GEN-ART-02 | 01 | Deterministik, prosedürel, devlete özgü bina varyasyonu; kaliteli modüler varlıklar veya render edilmiş sprite'lar; kaba nihai sanat yok | GEN-ART-01 | F3-12, F10-05 | KISMEN |
| GEN-ART-03 | 01 | YZ devletlerinin ayırt edilebilir görünümü | GEN-ART-02 | F6-01 | KISMEN |
| GEN-BLD-01 | 01 | Habitata ve topluma özgü işlevsel binalar (yalnızca görünüm değişikliği değil) | GEN-BIO-01, GEN-ART-01 | F3-12, F9-08 | KISMEN |
| GEN-BLD-02 | 04 | Coğrafi konumlu fırlatma altyapısı; sektör dönüşü ve yerel ortam fırlatma penceresini etkiler; önerilen: elektromanyetik kütle sürücü, biyolojik spor fırlatıcı (spekülatif), hidrotermal yüzey fırlatma kompleksi, yörünge transfer halkası; gerçek enerji ve maliyetler | GEN-SPACE-02, GEN-SPACE-06, F3-12 | F3-12, F5-07, F9-03 | BEKLİYOR |
| GEN-BLD-03 | 05 | Elektromanyetik fırlatıcı: geniş ayarlanabilir yay, yüksek malzeme maliyeti; biyolojik mancınık: dar yay, düşük inşa maliyeti, biyokütle ve metabolik enerji; ayrı bakım, yenilenme, yük ve isabet; açılar ve maliyetler denge bekliyor | GEN-BLD-02 | F3-12, F9-08 | BEKLİYOR |
| GEN-BLD-04 | 07 | Modüler gezegen bina kataloğu: sanayi, nüfus/yaşam desteği, bilim, taşıma/lojistik, kültür/mutluluk, enerji, yönetim, yeraltı altyapısı; habitat ve uygarlığa özgü işlevsel alternatifler, fiziksel maliyet ve önkoşullar, gruplanmış kenar simgeleri ve yeraltı katmanları; liste öneridir | GEN-BLD-01, F3-12 | F3-12, F9-08 | KISMEN |
| GEN-BLD-05 | 09 | Manuel, yarı otomatik ve tam otomatik gezegen inşası; bitişik yüzey/yeraltı sektörlerine tarım, madencilik, araştırma, savunma, konut, sanayi, lojistik, koruma veya karma bölge atama; bölge katmanı yalnızca yönetim modunda | GEN-BLD-04, GEN-WORLD-06 | F3-12 | KISMEN |
| GEN-BLD-06 | 10 | Araziye duyarlı yerleşim alanları, erişilebilir kıyıda liman, su altı/deniz tabanı binaları, tüneller, maliyetli kazı ve tesviye, basınç/derinlik kısıtları; su uygarlıkları deniz tabanında işlevsel şehir kurabilir | GEN-WORLD-07, GEN-BLD-05 | F3-12, F9-01 | KISMEN |
| GEN-BLD-07 | 11 | Bölge, katman, bina türü ve filtreyle toplu seçim/yıkım; sayı, hurda, maliyet ve sonuç önizlemesi, onay, korumalı yapılar ve sahiplik denetimi; yürütmeden önce iptal; bedava kaynak çoğaltma yok | GEN-BLD-05 | F3-12, F9-10 | KISMEN |
| GEN-DEF-01 | 07 | Bölgesel yüzey duvarları, kapılar, kaleler, sığınaklar, garnizonlar, hava ve yörünge savunması, kalkanlar, biyolojik kuleler, yörünge savunma platformları; duvarlar düşman kara hareketini sektör boyunca fiziksel engeller; dost kapı erişimi, HP/zırh, onarım, gedik; enerji/mühimmat/ikmal maliyeti, kalıcı hasar | GEN-BLD-04, F7-01 | F7-05 | BEKLİYOR |
| GEN-SPACE-01 | 01 | Habitata özgü erken uzay erişimi; hidrotermal enerjili yüzey fırlatma altyapısı; erken tek yönlü sonda/kapsül; sınırlı rota düzeltme; hareketli hedef; türe özgü yaşam desteği; doğal bacalar tek başına yörüngeye fırlatamaz | GEN-SPACE-02, GEN-BLD-02 | F5-07 (REQ-P05) | BEKLİYOR |
| GEN-SPACE-02 | 03 | KSP esinli basitleştirilmiş yörünge mekaniği: yakıtsız süzülme, fırlatma/transfer/düzeltme/yakalama/iniş için sonlu yanmalar; araç başına kütle, yakıt, itki, delta-v, güç, yaşam desteği; hareketli hedef, transfer pencereleri, kütleçekim yardımı, atmosferik frenleme | F1-01, F5-01 | F5-06, F5-07 | BEKLİYOR |
| GEN-SPACE-03 | 03 | Araç ve filo için çok düğümlü manevra planlayıcı (2B bileşenler, sonlu yanma, tahmini yörünge, uyarılar, belirsizlik ayrımı, güvenli/hızlı/ekonomik alternatifler, ışınlanma yok, yalnızca bilinen gözlemler) | GEN-SPACE-02, GEN-EXP-03 | F5-07 | BEKLİYOR |
| GEN-SPACE-04 | 03 | Yakıtı biten araç fiziksel yörüngesinde devam eder; kurtarma, çekme, tanker, imdat, yaşam desteği takibi; rastgele yer değiştirme veya otomatik durma yok | GEN-SPACE-02 | F5-03, F5-07 | BEKLİYOR |
| GEN-SPACE-05 | 03 | Deterministik ve yetkili manevra yürütme; yanma/süzülme ortasında kaydet/yükle; kararlı düğüm ID'leri; MP doğrulaması; 50 araçlık karışık filo testi ve benchmark | GEN-SPACE-03, GEN-SPACE-04, GEN-FLEET-02, F0-08 | F5-07, F8-06 | BEKLİYOR |
| GEN-SPACE-06 | 04 | Canlı saatten bağımsız gelecek zaman planlama kaydırıcısı: gövde konumu, dönüş, sektör yönü, aydınlanma ve araç yörüngeleri tahmini; yürütmeyle aynı deterministik fizik; sızıntı yok | GEN-SPACE-03 | F5-07 | BEKLİYOR |
| GEN-SPACE-07 | 04 | Güçlü ve güçsüz kapsüller için kütleçekim yardımı planlama; çarpışma açıklığı; yakalama/iniş uygunluğu; sınırlı maliyetli basit 2B kütleçekim modeli | GEN-SPACE-06 | F5-07 | BEKLİYOR |
| GEN-SPACE-08 | 04 | Kaçan araç yaşam döngüsü: bağlı mahsur, kurtarılabilir kaçış, kurtarılamaz kayıp; uyarı ve kurtarma; sınır aşılınca aktif simülasyondan çıkarma ve kalıcı tarihçe kaydı; tekrarlı kayıp/kaynak yok; yıldızlar arası yolculuk yok | GEN-SPACE-04 | F5-07, F1-11 | BEKLİYOR |
| GEN-SPACE-09 | 05 | Fırlatma yükleri: işçi, grup nüfus, askeri birim, kargo, gemi, koloni kapsülü, sonda; canlı yük için koza veya biyolojik adaptasyon, ivme toleransı, yaşam desteği; nüfus/kargo korunumu | GEN-BLD-03, F2-08 | F5-10, F2-09 | BEKLİYOR |
| GEN-SPACE-10 | 06 | Hedefe özgü koloni gemisi/kapsülü tasarımı (taranmış hedef koşulları ve tahmini varış); bilinmeyenler açıkça işaretli; şablonlar; fiziksel inşa ve fırlatma; varışta otomatik koloni yok; biyolojik kapsül ve konvansiyonel gemi | GEN-EXP-03, GEN-SPACE-06, GEN-BLD-02, GEN-WORLD-01 | F5-01, F6-03 | BEKLİYOR |
| GEN-FLEET-01 | 03 | Heterojen filo uygunluğu (araç ve manevra başına); sınırlayan araç özeti; toplu düşük yakıt bildirimleri; bekle/ikmal/rota/ayır/riski kabul et; araç asla sessizce terk edilmez | GEN-SPACE-03 | F5-06, F5-10 | BEKLİYOR |
| GEN-FLEET-02 | 03 | Uyumlu yakın araçlar arasında fiziksel yakıt transferi; korunum; uyumsuz yakıt karıştırma ve bedava yakıt yok; transfer önizlemesi | GEN-FLEET-01, F5-06 | F5-06 | BEKLİYOR |
| GEN-UNIT-01 | 10 | Yüzey gemileri, denizaltılar ve amfibi araçlar derinlik, kaldırma, basınç, arazi ve rota kısıtlarına uyar (basitleştirilmiş); batan gemiler yüzer, batar veya parçalanır; gerçek konum ve derinlikte kalıcı enkaz, kurtarma ve geri dönüşüm | GEN-WORLD-07, GEN-ECO-05 | F5-04, F7-01 | BEKLİYOR |
| GEN-AI-01 | 12 | YZ her yeni oyun sistemini tanıtıldığı anda etkin kullanır; ortak doğrulanmış komutlar, gizli bilgi ve bedava kaynak yok; stratejik/operasyonel/taktik katmanlar; ağırlıklı kişilik tercihleri | F6-01 | F6-01, F6-02 (kesişen) | BEKLİYOR |
| GEN-REL-01 | 08 | İsteğe bağlı ayrıntılı oyun öncesi din editörü (tür/devletten bağımsız): ad, simge, inanç temeli (dinsiz dahil), doktrinler, tapınak mimarisi, ritüeller, yasalar, hoşgörü, din değiştirme politikası; tür ve devlet başına çok din; zorunlu din yok | F2-01 | F4-04 | BEKLİYOR |
| GEN-REL-02 | 08 | Ayrı dini ilerleme ağacı; puanlar gerçek katılım, ritüel, eğitim ve kurumlardan gelir; azalan getiri ve fiziksel maliyet; anlamlı ama dengeli etkiler | GEN-REL-01, GEN-TECH-01 | F4-01, F4-04 | BEKLİYOR |
| GEN-REL-03 | 08 | İşlevsel türbe, tapınak, akademi, manastır, hac merkezi, yörünge sığınağı ve kutsal megayapılar; tür/habitat mimarisi, personel, bakım, yerel kapsama, kalıcı hasar; bağımsız dini kurumlar yasalara bağlı mülk edinebilir | GEN-REL-01, GEN-BLD-04 | F4-04, F9-03 | BEKLİYOR |
| GEN-REL-04 | 08 | Fiziksel temas, göç, ticaret, misyoner, iletişim, hac ve diplomasiyle türler/devletler arası dini yayılma; kohortlar bağlılık, laiklik, mezhep ve yoğunluğu ayrı izler; anında din değiştirme veya gizli bilgi yok | GEN-REL-02, F2-08 | F4-03, F4-04 | BEKLİYOR |
| GEN-REL-05 | 08 | Din isteğe bağlı stratejik araç: ittifak, meşruiyet, yumuşak güç, yaptırım, propaganda, moral, kutsal savaş gerekçesi, iç hizipler; zorlamanın direniş ve istikrar maliyeti; din değiştirme toprak kontrolü vermez | GEN-REL-04, F6-05 | F4-04, F6-05, F7-02 | BEKLİYOR |
| GEN-DIP-01 | 13 | Aşamalı ilk temas: gözlenen yapay sinyal/yapı/araçtan gözleme, sinyal alışverişi, dil/kimlik ve diplomasiye; iki tarafın bağımsız bilgi ve algılaması; anında her şeyi bilme yok; YZ kişiliğine göre tepki | GEN-EXP-03, F6-05 | F6-05, F8-05 | BEKLİYOR |
| GEN-DIP-02 | 13 | Önerilen bölgesel egemenlik (tüm gezegenin otomatik sahipliği yok); aynı dünyada çok devlet/tür; sahipsiz, talep edilmiş ve işgal edilmiş ayrımı; iniş/yerleşim hakları ve tartışmalı talepler; boş arazi sahipsiz sayılmaz | GEN-DIP-01, GEN-WORLD-01 | F6-03, F7-02 | BEKLİYOR |

Kabul kriterleri: her ekin "Acceptance" paragrafı ilgili kimliklerin kabul kriteridir ve faz başladığında ROADMAP'te ayrıntılandırılır. Ortak kabul ilkeleri: aynı tohum ve komut geçmişi aynı sonucu verir; kaydet/yükle ve çok oyunculu mod oyuncu başına bilgi sınırını korur; gizli veri snapshot, UI, navigasyon veya kayıt üzerinden sızmaz; kaynaklar korunur (bedava kaynak/yakıt/nüfus yok); kesin denge değerleri ayrıca belirlenir.

### 2.6 F1.0 paketi gereksinimleri

Kaynak: [F1.0](prompts/F1.0.md). Paket görevleri `F1.0-00..06` kimlikleriyle ROADMAP'te izlenir. Bu kimlikler F1 faz backlog'undaki `F1-01..12` kimliklerinden **ayrıdır** (DEC-0012).

| ID | Gereksinim (özet) |
|---|---|
| F1.0-00 | Kapsam ve temel: ekleri entegre et, F0 saha kanıtını kaydet, görüntü oranı sorununu yeniden üretmeden kök neden varsayma |
| F1.0-01 | Tam ekran ve mobil görünüm: kompakt tam ekran düğmesi, kullanıcı jestiyle istek, olay/hata işleme, özellik tespiti, desteklenmiyorsa PWA kurulum rehberi (sahte başarı yok); dinamik viewport, güvenli alanlar, yeniden boyutlandırma; her en-boy oranında ve DPR'de daire gövdeler |
| F1.0-02 | Organik gezegen görselleri: sektör verisinden türetilen tohumlu, düzensiz kıta/okyanus/ada/dağ/çöl/buz/bulut; önbelleğe alınmış prosedürel doku; yıldıza göre aydınlatma; tür paletleri (havasız uydu, katı yüzeysiz gaz devi); gizli veri gösterilmez; LOD ve kalite/DPR denetimi |
| F1.0-03 | Yüzey ve yeraltı sunumu: merkezden kenara dilim yok; seçili sektör kısa kenar yayı; isteğe bağlı hata ayıklama sektör katmanı; sektörle dönen gruplanmış binalar; yüzey/yeraltı/yörünge katman denetimleri; istenince kesit; uyumluysa minimal kazılmış yeraltı yuvası prototipi (sürümlü migrasyonla) |
| F1.0-04 | Kalıcı çarpmalar ve yaşayan sistem: kraterler organik arazide yerel ve kalıcı; yıldıza göre gece/gündüz; yumuşak kamera geçişleri; görsel ve fiziksel ölçek ayrımı; manevra planlayıcı yok |
| F1.0-05 | Regresyon ve performans: npm ci, verify, e2e, bench; 86 birim ve 21 UI temel kontrolü korunur; yeni testler (doku↔sektör determinizmi, en-boy/DPR, tam ekran yedeği, kamera/dokunma eşleme, katman seçimi, krater kalıcılığı, kaydet/yükle replay hash'i, MP sahiplik/bilgi sınırı); eski kayıtlar yüklenebilir |
| F1.0-06 | Teslimat: `npm ci && npm run build` ile statik dist (Node ≥ 22.12); Render canlı dalı değişmez; aday dal/commit, build ayarları, ekran görüntüleri, Android kabul listesi; yedi belge güncel; F1.0'da durulur |

### 2.7 Çakışma ve tekrar çözümleri (ayrıntı: DEC-0012)

1. **Kimlik ad alanı:** `F1.0-xx` paket görevleri ≠ `F1-xx` faz backlog görevleri. F1.0-04 yalnızca yıldıza göre görsel gece/gündüz yapar; F1-04'ün mevsim ve gelgit kilidi kısmı BEKLİYOR kalır.
2. **Aralıklı GEN kimlikleri** (BIO-01–04, ART-01–03, HIVE-01–02) §2.5'teki gibi bölündü. Çift tanımlı GEN kimliği bulunmadı.
3. **Kurgusal malzemeler:** GEN-ECO-03 başlangıç kapsamında kurgusal elementi dışlar. F3-04 "kurgusal malzemeler" kısmı başlangıç kapsamından çıkarıldı; yalnızca ayrı bir kararla geri gelebilir. F1-08'deki "kurgusal profil" anahtarı kaynak kataloğuna kurgusal element eklemez.
4. **Yörünge fiziği:** F5-07'deki "sıkıştırılmış gerçekçi yörünge hesapları", GEN-SPACE-02'nin "KSP esinli basitleştirilmiş" modeliyle değiştirildi. Gövdeler raylarda (DEC-0007 dairesel yörünge) kalabilir; araçlar sonlu yanma ve süzülme kullanır.
5. **Şirketler:** F3-11 ve F6-04'teki şirketler GEN-ECO-02'ye göre yalnızca geç oyunda; tam kovan zihinleri şirket kuramaz.
6. **Ekoloji:** F4-08 (onay bekliyor) yerli biyosfer üretimi kısmı GEN-WORLD-02 ile tanımlandı; evcilleştirme ve simbiyoz kısmı onay beklemeye devam ediyor. F4-09..11 değişmedi.
7. **Gaz devleri:** F9-09 "gaz devi habitatları", GEN-WORLD-05/GEN-ECO-04'e göre yüzen veya yörünge tesisleri anlamına gelir; sıradan yüzey kolonisi yoktur. F1.0-02 gaz devlerinde sahte katı arazi çizmez.
8. **Keşif ve sis:** F1-06, F1-12 ve F8-05'in ayrıntısı GEN-EXP-01..03'tür. Mevcut F0 UI'ı tüm gövdeleri gösterir (sis yok); bu, GEN-EXP-03 uygulanana kadar bilinen bir boşluktur (KI-0016).
9. **Meteor malzemeleri:** F0 meteor bileşimi `silicate` (element değil, mineral sınıfı) ve önerilen katalogda olmayan `iridium` içerir. GEN-ECO-03 kataloğu F3'te kesinleşene kadar F0 kaynak adları korunur (KI-0017).
10. **Iskalayan meteorlar:** KI-0006'daki meteor silme yalnızca meteorlar için bir prototip sadeleştirmesidir. GEN-SPACE-08'in "araç her zaman hesapta tutulur" ilkesi araçlar içindir ve bununla çakışmaz.
11. **Sanat:** GEN-ART-01..03 "kaba nihai sanat yok" der. F0/F1.0 bina ve birim simgeleri prototip yer tutucularıdır. F1.0-02'deki organik gezegen dokusu bina sanatını karşılamaz.
12. **Çoklu yıldız:** Eklerdeki "tek yıldız sistemi" REQ-P03 ile uyumludur; bir sistemde ikili veya çoklu yıldız olabilir. GEN-WORLD-04 yıldız parlaklığını tüm yıldızlardan gelen toplam akı olarak ele alır (ÖNERİ).

### 2.8 F2.0 paketi gereksinimleri

Kaynak: [F2.0](prompts/F2.0.md). Paket görevleri `F2.0-00..08` kimlikleriyle ROADMAP'te izlenir; F2 faz backlog kimliklerinden (`F2-xx`) ayrıdır (DEC-0018). Uygulama ayrıntısı ve varsayımlar §9.5 ve DEC-0018..'dedir.

| ID | Gereksinim (özet) |
|---|---|
| F2.0-00 | Kapsam, ek entegrasyonu ve F1.0 doğrulaması: Çalışma ağacı ve dal denetlendi; main'deki DESIGN_ADDENDUM_07..14, DESIGN_DISCIPLINARY_RESEARCH, DESIGN_NONLINEAR_PROGRESSION ve ROADMAP_PRIORITY_V2 merge olmadan dosya olarak alındı; 23 yeni GEN kimliği üç belgede (otomatik testle denetlenir); paket talimatı docs/prompts/F2.0.md; F1.0 raporlarının kodla uyuşması (kayıt sürümü 2, KI-0020) doğrulandı; varsayımlar DEC-0018'de. |
| F2.0-01 | Dönüş yönü (saat yönü / tersi): Gezegen eksen dönüşü tohumdan deterministik olarak saat yönünde veya tersinde; uydu yörünge yönü ayrı kavram; gece/gündüz, sektörler, binalar ve yüzey birimleri dönüşe uyar; aynı tohum + komut günlüğü + kaydet/yükle aynı sonucu verir (iki yön için testli); eski kayıtlar açık migrasyonla mevcut yönü korur; büyük fizik yeniden yazımı yok. |
| F2.0-02 | KI-0020 mobil performans regresyonu: Aynı iş yüküyle ölçüm ve darboğaz tespiti; en küçük güvenli çözüm (çarpma çevresinde yerel doku güncellemesi, karelere dağıtma veya önbellek); F0 ve aday aynı yapılandırma, süre ve iş yüküyle karşılaştırılır; yük farklıysa doğrudan FPS kıyaslanmaz; otomatik/yüksek/düşük kalite ve görsel doğruluk korunur; emülasyon sonucu emülasyon olarak yazılır; düzelmezse KI açık kalır. |
| F2.0-03 | Tür modeli ve oyun etkileri: Modüler anatomi yuvaları/komponentleri; tasarım belgelerindeki dört biyokimya (karbon; silisyum, karbon-silisyum melez ve bor SPEKÜLATİF etiketli), çözücüler (su/amonyak/metan/formamid) ve habitatlar (kara/su/amfibi/yeraltı); yeni kimyasal sınıf yok; kanat bir hareket yeteneğidir; sentetik tür yok; az sayıda okunabilir oyun etkisi (çevre/besin toleransı, hareket, dayanıklılık, üretim); isteğe bağlı puan bütçesi (F2-04) ve olumlu/olumsuz özellikler (GEN-BIO-05); fantezi seçenekleri kapalı; doğrulama ve testler. |
| F2.0-04 | Uyumlu ana gezegen ve biyosfer: Ana gezegen sıcaklığı, sıvısı, atmosferi ve biyomları türün biyokimyası/çözücüsü/metabolizması/habitatına göre üretilir; yıldız uzaklığı, atmosfer ve gezegen özellikleri modelde kullanılır; herkese Dünya benzeri gezegen verilmez; bitki/hayvan benzeri yaşam ve denizler biyokimyaya uygun renk ve sınıfta; organik görünüm bilinen simülasyon verisinden türer, gizli bilgi sızmaz; arayüzde yaşanabilirlik, besin, ciddi riskler ve başlangıç zorluğu özeti; kusurlu uyumda başlatma engellenmez, risk gösterilir; mevcut kaynak seti ve basit besin kategorileri. |
| F2.0-05 | YZ türleri ve başlangıçları: YZ türleri aynı uyum kurallarıyla tohumdan deterministik üretilir (GEN-WORLD-08); kendi biyolojilerine uygun gövdede başlar; uygun gövde yoksa sınırlı yeniden üretim/yedek, sonra açık oluşturma hatası; geçersiz başlangıç yok; YZ ekonomi/askerî davranışı yok. |
| F2.0-06 | Tür şablonları ve kayıt migrasyonu: Tür şablonları yerel olarak kaydedilir/yüklenir; sürümlüdür; eksik/geçersiz veri reddedilir; dünya kaydına eklenen alanlar için açık ve testli migrasyon (eski F0 v1 ve F1.0 v2 kayıtları yüklenir); paylaşım/dışa aktarma yok. |
| F2.0-07 | Pregame arayüzü: Küçük ekranda ve Android yatay görünümde çakışmasız tür oluşturma adımı; tür özellikleri ve dönüş yönü açıklamalı; editör değişince uyum özeti ve gezegen önizlemesi güncellenir; şablon kaydet/yükle; başlatma; katmanlar, kayıt/yükleme, tohum, meteorlar ve F1.0 organik görünüm bozulmaz; e2e (yatay görünüm, etkileşim). |
| F2.0-08 | Regresyon ve teslim: Paket sonunda bir kez: npm ci, npm run verify, ilgili UI e2e, npm run bench ve anlamlı performans senaryoları; gerekli yeni regresyonlar (iki dönüş yönü save/load/replay, uyum doğrulaması, aynı tohum aynı tür/gezegen/YZ, şablon kaydet/yükle ve bozuk şablon reddi, eski kayıt migrasyonu, pregame yatay e2e); gerçek cihaz/emülasyon/Node ayrımı; belgeler güncel; merge ve dağıtım yok; F2.0'da durulur. |

### 2.9 F2.1 paketi gereksinimleri

Kaynak: [F2.1](prompts/F2.1.md). Uygulama ayrıntısı §9.6 ve DEC-0023..'dedir.

| ID | Gereksinim (özet) |
|---|---|
| F2.1-00 | Çalışma alanı, belge entegrasyonu ve kimlik eşlemesi: Dal/HEAD/rapor doğrulaması; main'deki F2.1 talimatı, ROADMAP_PRIORITY_V2, reviews/F2.0, DESIGN_BIOSPHERE_VISUALS, DESIGN_UI_VISUAL_DIRECTION, DESIGN_MENU_REFERENCE, references/*.png ve DEVELOPMENT_REPORTING merge olmadan dosya olarak alınır; F2.1 görevleri mevcut F/GEN/KI kimlikleriyle eşlenir; dağıtım durumu düzeltilir. |
| F2.1-01 | Tür veri modeli, anatomik esneklik ve biyoloji: Baz ve çözücü için ölçülebilir avantaj/bedel; heterotrof beslenme alt seçimi; gövde planına göre sınırlı organ sayısı/boyutu/biçimi; habitat ile hareket ayrımı (sucul tür karaya çıkamaz, amfibik yalnızca uygun hareketle); oyuncu ve YZ ile yetkili komutta aynı kural; şablon v2 ve v1 dönüşümü; kayıt migrasyonu. |
| F2.1-02 | Özgün prosedürel canlı görseli ve animasyon temeli: Kodla üretilen 2.5D katmanlı canlı (hacim, ışık, gölge, desen); baza göre materyal/geometri ailesi; organ sayısı/biçimi anında önizlemede; döndürülebilir açı; veri temelli idle/yürüme/yüzme/uçma fazları; oyun içi birimlerde aynı profilden hafif silüet ve önbellek. |
| F2.1-03 | Fiziksel engebeli gezegen ve deniz tabanı: Açıya göre katı zemin yarıçapı profili (dağ, vadi, kıyı, hendek, deniz tabanı) ve ayrı sıvı yüzeyi; tek arazi sorgusu (çizim, seçim, ankraj, meteor); bilinen deniz tabanı katmanı, bilinmeyen gizli; uzak LOD. |
| F2.1-04 | Gezegen kamerası: çift dokunma takibi ve iki sürükleme bölgesi: Çift tık/dokunma gövdeye göre takip (merkez + görünen yüzey açısı); yakın bölgede sürükleme açısal ofset, uzak bölgede kilit bırakıp serbest kaydırma (zoom değişmez); pinch/tekerlek ayrı; uzun basma ayrıntı; kamera simülasyon hash'ini değiştirmez. |
| F2.1-05 | Uyumlu ana gezegen, yerli biyosfer ve YZ başlangıçları: Yerli biyokimya ve besin uyumu oyuncu ve YZ için aynı; yerli yaşam sahip değişince değişmez; prosedürel flora aileleri; az sayıda bölgesel fauna profili; bilinmeyen biyosfer sızmaz. |
| F2.1-06 | Tarımsal başlangıç, besin/çözücü döngüsü ve yerel keşif: Normal yeni oyunda demo araç/uydu yok; türe uygun başlangıç stokları; nüfusa bağlı besin ve yaşam sıvısı üretim/tüketimi, kıtlık ve toparlanma; bölgesel flora örtüsü ve yenilenme; habitatına uygun keşif birimi ve devlet başına sektör bilgisi; projeksiyon sızıntısız. |
| F2.1-07 | Ana menü ve üç sütunlu pregame: Antrasit/kehribar görsel dil; Yeni Oyun, Devam Et, Çok Oyunculu (henüz yok), Ayarlar, tam ekran; pregame sol sekmeli kartlar, ortada canlı, sağda dünya ve kısa özet; mevcut tüm seçenekler korunur; seed bağlantısı geriye uyumlu. |
| F2.1-08 | Performans ve teknik bütünleştirme: Yeni görsellerin maliyeti ölçülür; önbellek anahtarı/LRU; F2.0 ile aynı iş yükünde 1× ve 10× karşılaştırma; kayıt/protokol sürümü ve migrasyon, eski hash amaçları korunur. |
| F2.1-09 | Verimli doğrulama ve gerçek kabul: Hedefli testler; paket sonunda bir kez npm run verify, UI e2e + yeni senaryolar, bench ve karşılaştırmalı performans; emülasyon/gerçek cihaz ayrımı; manuel kabul listesi. |
| F2.1-10 | Ayrıntılı rapor, commit, push ve dur: docs/reports/F2.1.md (DEVELOPMENT_REPORTING) ve tutarlı izleme belgeleri; push; merge/deploy yok. |

### 2.10 F3.0 paketi gereksinimleri

Kaynak: [F3.0](prompts/F3.0.md). Uygulama ayrıntısı §9.7 ve DEC-0027..0028'dedir. Görev durumları ROADMAP/STATUS'tadır.

| ID | Gereksinim (özet) |
|---|---|
| F3.0-00 | Başlangıç, kapsam ve izlenebilirlik: belgeler main'den dosya olarak alınır; görevler F/GEN/KI ile eşlenir; HUD yenilemesi, 3D, mimari, araştırma, din, savaş/uzay ve göç kapsam dışıdır. |
| F3.0-01 | Nüfus defteri: sektör nüfusu tek kaynak; seçilen başlangıç nüfusu sessizce değişmez (devlet veya gezegen kapsamı); devlet+gövde başına yerel stok; stoklar ışınlanmaz ve negatif olmaz. |
| F3.0-02 | İş gücü: binaların çalışan ihtiyacı; az sayıda kategori; otomatik/öncelikli/elle mod yetkili komutla; saatlik ve salınımsız; eksiklik nedenleri ayrı. |
| F3.0-03 | Sağlık, refah, üreme ve krizler: neden listeleri; refahın verim ve büyümeye gerçek etkisi; yaşam döngüsü profilleri; seyrek, engellenebilir kıtlık krizi; otçul aşırı hasat uyarısı. |
| F3.0-04 | Ekoloji: bölgesel biyomlar; flora/fauna/toprak stokları; hasat modları; çölleşme ve yavaş iyileşme; metabolizma ve habitata göre besin yolları; çift sayım yok. |
| F3.0-05 | Stratejik kimlik: baz/çözücü/metabolizma/habitat bağımsız katmanlar; merkezi tablo; pregame'de en çok 3 güçlü/3 zayıf yön gerçek veriden. |
| F3.0-06 | Yerel hava ve görsel geri bildirim: seyrek, deterministik bölgesel hava; atmosfersizde yok; yağış gezegenin sıvısı; hafif gerçek etkiler; yakın zoom görseli, LOD, bilgi sızıntısı yok. |
| F3.0-07 | YZ ve isimlendirme: YZ aynı komutlarla seyrek ve bütçeli karar verir; klavye açmayan ad zarı; ad sicili, normalizasyon, deterministik çakışma çözümü; eski kayıtta uyarı. |
| F3.0-08 | Arayüz, kayıt ve bilgi güvenliği: kompakt Nüfus/Yaşam paneli ve sektör ekoloji ayrıntısı; kayıt v6/şema 6/protokol 6; toplamı koruyan stok dönüşümü; projeksiyon gizliliği; yetkisiz komut testleri. |
| F3.0-09 | Performans ve kabul: F2.1↔F3.0 aynı iş yükünde 1×, 10× meteor, 500k yakın görünüm; son kodda bir kez verify + UI e2e; senaryo sayıları; ekran görüntüleri. |
| F3.0-10 | Teslimat: docs/reports/F3.0.md, izleme belgeleri, push; merge/deploy yok; F3.0 sonunda dur. |

### 2.11 F4.0 paketi gereksinimleri

Kaynak: [F4.0](prompts/F4.0.md). Uygulama ayrıntısı §9.8 ve DEC-0029..0030'dadır. Görev durumları ROADMAP/STATUS'tadır.

| ID | Gereksinim (özet) |
|---|---|
| F4.0-00 | Başlangıç: belgeler main'den dosya olarak; görevler F/GEN/KI ile eşlenir; gerçek v6 fixture'ları; tam HUD, 3D, araştırma, araç/uzay, ticaret, siyaset, savaş, terraform, göç kapsam dışı. |
| F4.0-01 | F3.0 regresyonları: gerçek saat/gün sınırında yaşam saati; host yetkili devlet denetçisi (KI-0026); uyumlu rastgele ana gezegen, uyumsuz yalnız açık seçimle (KI-0030); 3k bor-amonyak 100+ gün (KI-0029). |
| F4.0-02 | Yerel kaynak defteri: devlet+gövde stoku, atomik rezerv, depo kapasitesi ve görünür taşma, ışınlanma yok, toplamı koruyan v6 geçişi. |
| F4.0-03 | Sınırlı katalog, tohumlu yataklar, asgari başlangıç kaynağı, keşif aşamaları, zamana/işçiye/güce/depoya bağlı madencilik, tükenme ayarı. |
| F4.0-04 | Merkezi tarifler: cevher → rafine → bileşen, ikame, gerçek girdi/işçi/enerji/zaman, serbest döngü yok, hedef stok ve durma nedenleri. |
| F4.0-05 | Fiziksel şebeke: üretici, dağıtıcı, batarya, tüketici; 0/360; öncelikli adil kısıntı; temel yaşam enerjisiz çalışır. |
| F4.0-06 | İş emri inşası (önizleme, rezerv, süre, ekip, kuyruk, hasar); gövde boyutu/eğim kapasitesi; klasik kip ayrı. |
| F4.0-07 | Bölgeler (sarma, katman, tür, elle/öneri/otomatik, bütçe), toplu yıkım önizlemesi ve kritik onayı; YZ ile ortak otomasyon. |
| F4.0-08 | Mimari diller (3–4), oyun öncesi seçim, YZ farklı dil; işleve göre prosedürel biçim; inşaat/hasar görseli; LOD. |
| F4.0-09 | YZ ekonomisi (aynı komutlar, bütçe, strateji) ve kompakt ekonomi arayüzü (stok/rezerv/±sa/kalan/neden, katalog, kuyruk, şebeke, bölge), 640×360 ve 863×360. |
| F4.0-10 | Kayıt v7, v1..v6 gerçek fixture, projeksiyon gizliliği, komut doğrulama; F3.0'a karşı A/B (1×, 10× meteor, 500k yakın) ve 10.000 bina yük testi. |
| F4.0-11 | Kabul senaryoları, ekran görüntüleri, rapor ve izleme belgeleri; merge/deploy yok; F4.0 sonunda dur. |

## 3. Mimari

```
src/
  sim/      Deterministik çekirdek: durum, komutlar, tick, RNG, ID, yörünge, sektör, meteor, hash.
            DOM/ağ/zaman/Math.random erişimi yok (ESLint kuralıyla zorlanır).
  persist/  Sürümlü kayıt biçimi, migrasyonlar, depolama bağdaştırıcıları (localStorage).
  net/      Komut/snapshot sınırı: yetkili host, istemci aynası, bellek içi taşıma, iki istemcili test düzeneği.
  app/      Sunum: oyun döngüsü (sabit tick biriktirici, duraklatma/hız), Canvas 2D renderer,
            kamera, dokunmatik/fare girdisi, HUD, performans ölçümü, PWA kaydı.
```

Bağımlılık yönü: `app → net → sim`, `app → persist → sim`. `sim` hiçbir katmana bağımlı değildir. Renderer, simülasyon durumunu **salt okunur** okur ve durumu değiştiremez; kamera durumu simülasyonun dışında tutulur.

Tek oyunculu tarayıcı modu, `LocalSession` (aynı süreçte host) üzerinden çalışır. Çok oyunculu uyumluluk, aynı komut doğrulama ve snapshot sınırının Node içindeki iki istemcili düzenekte test edilmesiyle sağlanır. Gerçek ağ taşıması F8 kapsamındadır.

## 4. Simülasyon çekirdeği

### 4.1 Zaman
- Sabit tick: `TICK_SECONDS = 60` oyun saniyesi/tick (prototip değeri, oyun testleriyle ayarlanacak).
- Normal hız (1×): saniyede 10 tick, yani gerçek saniye başına 600 oyun saniyesi. Hız kademeleri {0 (duraklatılmış), 1, 2, 5, 10}.
- Hız ve duraklatma **duvar saati temposunu** belirler; simülasyon sonucunu etkilemez. Bu nedenle deterministik durumun ve hash'in dışındadır (oturum durumunda tutulur).
- Kare başına en fazla tick sayısı sınırlıdır (ölüm sarmalını önlemek için). Bu sınır aşıldığında tick'ler kaybolmaz, birikir ve geciken durum ölçülür.

### 4.2 Determinizm ve sayısal hassasiyet
- Tamsayı değerler: miktarlar (ton), nüfus, bina sayıları, ID'ler, tick. Hepsi güvenli tamsayı aralığında (< 2^53) tutulur.
- Kayan nokta: IEEE-754 binary64. Simülasyonda yalnızca doğru yuvarlanan işlemler kullanılır: `+ − × ÷`, `Math.sqrt`, `Math.floor`, `Math.abs`, `Math.min/max`.
- `Math.sin/cos/tan/atan2/pow/exp/log/cbrt/hypot` motorlar arasında aynı sonucu vermeyebileceğinden simülasyonda **yasaktır**. Yerlerine, yalnızca temel işlemlerle yazılmış deterministik fonksiyonlar (`dsin`, `dcos`, `datan2`, `dcbrt`) kullanılır (`src/sim/dmath.ts`). Bu kural ESLint ile zorlanır.
- Açılar "tur" (turn, 0–1) biriminde tutulur; sarma işlemi `x − floor(x)` ile yapılır.
- RNG: tohumlu sfc32 (32 bit tamsayı durumlu). Durumu oyun durumunun parçasıdır ve kaydedilir.
- Kanonik serileştirme: anahtarlar sıralanır, diziler sırayla yazılır (varlık dizileri ID'ye göre sıralıdır), `-0` değeri `0` olur, NaN/Infinity reddedilir. Hash: saf TypeScript ile yazılmış SHA-256 (Node `crypto` ile çapraz test edilir).

### 4.3 Kimlikler
`state.nextId`, tek bir monoton sayaçtır. ID'ler asla yeniden kullanılmaz. Tüm varlık dizileri ID'ye göre artan sıradadır.

### 4.4 Komutlar
Komut = `{ issuer: StateId | 'host', type, ...payload }`. Komutlar uygulanmadan önce doğrulanır (şema, yetki, varlık, kaynak). Reddedilen komut durumu değiştirmez ve gerekçe döndürür. Komut günlüğü `{tick, seq, command}` kayıtlarından oluşur. Aynı tohum, yapılandırma ve günlük her zaman aynı hash'i verir.
F0 komutları: `moveUnit`, `build`, `extract`, `spawnMeteor` (yalnızca host/senaryo). `setSpeed` bir oturum komutudur; host izin politikasına tabidir.

### 4.5 Fiziksel birimler ve görsel ölçek
- Fiziksel: km, s, ton, kg·m/s; meteor hızları km/s.
- Görsel: renderer ayrı bir ölçek eşlemesi kullanır (yörünge mesafesine sıkıştırma, gövde yarıçapına abartma). Fiziksel değerler görsel ölçeğe göre **asla** değiştirilmez.

## 5. Yıldız sistemi ve koordinat modeli (F0-05)

- Gövdeler: yıldız(lar), gezegenler, uydular, asteroitler. Kuyruklu yıldızlar (eksantrik yörünge) F1'de.
- **Yaklaşım:** Yörüngeler analitik **dairesel** yörüngelerdir: `θ(t) = θ0 + t/P`. Çoklu yıldızlar ortak kütle merkezi etrafında döner. Kütleçekim entegrasyonu, eksantriklik ve n-cisim etkileri **yoktur**. Bu, gerçekçi fizik değildir; açıkça yaklaşıktır.
- Gövde dönüşü: `rot(t) = rot0 + t/P_rot` (tur). Yüzey açısı ile dünya (inersiyal) açısı arasındaki ilişki: `world = surface + rot(t)` (mod 1).
- Katmanlar: `ocean`, `surface`, `underground`, `upper` (yapay üst katman), `atmosphere`, `orbit`. İlk beş katman gövdeyle birlikte döner (atmosfer bu prototipte eş-dönen kabul edilir: yaklaşım). `orbit` katmanı inersiyaldir; kendi açısal hızıyla döner.
- Sektörler: her gövde `sectorCount` eşit açısal dilime bölünür. Sektör i, yüzey çerçevesinde `[i/N, (i+1)/N)` aralığını kapsar. Her sektörde yükselti, arazi türü (yükselti deniz seviyesinin altındaysa okyanus), sahip, nüfus, gruplanmış binalar, hasar, yüzey/yeraltı kaynak yatakları ve yeraltı yatak derinliği bulunur.

## 6. Meteor çarpma modeli (F0-07)

- Meteorlar inersiyal düzlemde **doğrusal** hareket eder (kütleçekim yok: yaklaşım).
- Süpürülmüş çarpışma: her tick'te, her gövde için gövdenin çerçevesindeki göreli doğru parçası (tick başı → tick sonu) ile gövde dairesi kesiştirilir. Gövde hareketi tick içinde doğrusal kabul edilir (yaklaşım; 60 sn içindeki eğrilik ihmal edilir). En erken çarpma zamanı (TOI) seçilir. Bu sayede çok yüksek hızlarda bile "tunneling" (cismin içinden geçip gitme) olmaz.
- Çarpma noktası dünya açısından yüzey açısına, çarpma anındaki dönüş kullanılarak çevrilir.
- Atmosferi olan gövdede, yarıçapı eşiğin (25 m) altında **ve** enerjisi 4·10¹⁶ J'ün (Tunguska sınıfı) altında olan meteor havada patlar (airburst). Bu durumda krater ve birikinti oluşmaz; yalnızca o sektöre küçük hasar verir. Gaz devine düşen meteor emilir (`absorbed`); yıldıza düşen buharlaşır. Bu iki durumda da yüzey etkisi yoktur.
- Çarpmayan meteorlar 2 oyun günü sonra kaldırılır (prototip sadeleştirmesi; güneş merkezli yörüngede izlenmezler).
- TOI, kararlı kök formülü ve iki Newton adımıyla hesaplanır (çok uzun doğru parçalarında iptal hatasını azaltmak için).
- Enerji `E = ½ m v²` (göreli hız). Krater yarıçapı `r = k·∛E`, k = 2,8·10⁻⁶ (1·10¹⁶ J → ~0,6 km; oyun ölçeği, yaklaşık). Derinlik `min(0,4 r; 0,5 km + 0,05 r)` (karmaşık kraterler için sınırlanmış). Etki yarıçapı = 3r. Şiddet çadır fonksiyonuyla (mesafeyle doğrusal düşüş) sektör yayı üzerinde ortalanır; krater örtüsü kutu fonksiyonudur. Sarma (0/1 dikişi) hesaba katılır. Etki yarıçapı dışındaki sektörler **değişmez**.
- Etkiler (tamsayı): nüfus kaybı, gruplanmış bina kaybı, sektör hasarı, yükselti düşüşü, kalıcı krater kaydı (gövdede).
- Malzeme: meteor bileşimi ppm cinsinden tamsayılarla verilir. Hazır türler: taşlı (nadir element yok), karbonlu (su ve karbon), demir (iridyum 3000 ppm, platin 2000 ppm; oyun ölçeğinde abartılı zenginleştirme). Korunan kütle oranı (ör. %30) bileşime göre çarpma sektörünün **yüzey** yatağına eklenir; kalan kütle `vaporized` olarak deftere yazılır. `girdi = birikinti toplamı + buharlaşan`, tam tamsayı eşitliğidir. Nadir element ancak meteorun bileşiminde varsa ortaya çıkar (otomatik ganimet yok).
- Açığa çıkarma: krater derinliği, sektörün yeraltı yatak derinliğini aşarsa yeraltı yatağının bir kısmı yüzeye taşınır. Bu bir taşımadır; yeni malzeme yaratılmaz.
- Tek seferlik uygulama: çarpma kimliği = meteor kimliği. `state.impacts` defterinde kaydı olan bir meteor yeniden uygulanamaz; meteor aynı tick içinde kaldırılır.
- Çıkarım (`extract`): yüzey yatağından devlet stokuna taşır. Toplam (yataklar + stoklar) korunur.

## 7. Kalıcılık (F0-04)

Kayıt biçimi: `{ format: "genesis-save", version, state, log }`. Kayıtlar migrasyon zinciriyle sürümden sürüme taşınır. Gelecek sürüm, bilinmeyen biçim ve bozuk veri açık bir hatayla reddedilir. Kayıt anı, tick sınırıdır. Tarayıcıda depolama için localStorage kullanılır; IndexedDB F8/F10 kapsamındadır.

## 8. Çok oyunculu sınır (F0-08)

- Host yetkilidir: komutları doğrular, yetkiyi denetler (istemci yalnızca kendi devletine komut verebilir; `setSpeed` için izin politikası vardır), kabul edilen komutları tick'e göre sıralar ve uygular.
- İstemcilere, **izleyiciye göre filtrelenmiş** snapshot gönderilir: diğer devletlerin stokları gizlenir. Snapshot'larda tam durum hash'i yerine izleyici projeksiyonunun hash'i bulunur.
- Yeniden bağlanma: tam snapshot ile yeniden senkronizasyon.
- Bellek içi taşıma; gecikme ve mesaj sırası ayarlanabilir. Gerçek ağ, güvenlik, lobi ve sürüm uyumluluğu F8 kapsamındadır.

## 9. Sunum (F0-06, F1.0)

- **Canvas 2D renderer.** Yıldızlar, yörünge çizgileri, dönen gövdeler, sahiplik halkası, kara birlikleri, atmosferdeki uçaklar, yörüngedeki uydular, iz bırakan meteorlar ve çarpma parlamaları çizilir.
- **Organik gövdeler (F1.0-02, DEC-0014).**
  - Gövde, dönme kutbunun üstünden bakılan bir disktir. Kenar, simüle edilen yüzey halkasıdır.
  - Yüzey deterministik ve önbellekli prosedürel dokudur: kıtalar, sıvı, adalar, dağlar, çöller, kutup buzu, bulutlar, havasız uydularda regolit ve maria, gaz devlerinde bantlar ve fırtına.
  - Kenar bandında her sektör çekirdeği simülasyonun kara/sıvı sınıfını gösterir (sektör otoritesi).
  - Gizli veri (yeraltı, sahiplik, stok) dokuya girmez. Bitki örtüsü yalnızca uygarlığı olan dünyada çizilir.
  - Kraterler ve hasar dokunun kalıcı geometrisidir.
  - Dokular kare başına bütçeyle dilimli üretilir; LOD ve kalite (otomatik/yüksek/düşük) ile sınırlanır. Aydınlatma gövde başına bir sprite'tır (DEC-0017).
- **Gece/gündüz.** Terminatör, en yakın yıldızın yönüne diktir. Gövdeler sim zamanında döner; bulutlar yüzeye göre yavaş kayar.
- **Dönüş yönü (F2.0-01, DEC-0020).**
  - Her gövdenin `spin` alanı +1 veya −1'dir. +1 ekranda saat yönündedir (ekranın y ekseni aşağı bakar), −1 saat yönünün tersidir.
  - Gezegenler ve asteroitler için yön tohumdan ayrı bir rastgele akışla (`spin`) seçilir. Bu yüzden diğer üretim değerleri F1.0 ile aynı kaldı (testli).
  - Yıldızlar +1'dir. Uydular gelgit kilitlidir ve dönüşleri, gezegenin dönüş yönünden bağımsız olarak, kendi yörünge yönlerini (+1) izler.
  - Yörüngeler F0'dan beri tümüyle ilerleyendir (prograde, DEC-0007). Ters yörüngeli uydular kapsam dışıdır.
  - `rotationAt` tek dönüş kaynağıdır. Yüzey↔dünya dönüşümü, çarpmalar, binalar, yüzey birimleri, gece/gündüz ve bulut kayması bu yönü izler.
  - Ayrıntı panelinde yön "saat yönünde / saat yönünün tersine" diye yazılır.
- **Seçim.** Seçili sektör, kenarın dışında kısa bir yayla gösterilir; merkezden kenara dilim çizilmez. İsteğe bağlı sektör ızgarası bir hata ayıklama katmanıdır.
- **Binalar.** Sektörle birlikte döner ve zoom'a göre gösterilir:
  - r ≤ 25 px: gizli;
  - orta zoom: sektör başına tek toplu işaret (baskın türün rengi);
  - yakın: türe göre şekilli glif ve ×N.
- **Katmanlar (F1.0-03, DEC-0015).** Sağ altta Yüzey / Yeraltı / Yörünge seçimi ve ✂ Kesit düğmesi var.
  - **Yeraltı:** Yuva hücreleri (dolu, kazılmış boş, kazılabilir) ve gömülü katman çizgisi yalnızca oyuncunun kendi sektörlerinde görünür; diğer sektörler "bilinmiyor" olarak taranır.
  - **Yörünge:** Yüzey karartılır, binalar ve yüzey birimleri gizlenir, yörünge halkası vurgulanır.
  - **Kesit:** Yalnızca istenince seçili sektörün kesitini çizer. Kabukta yuvalar gösterilir; manto ve çekirdek şematiktir.
- **Kamera (F1.0-04, DEC-0016).**
  - Kaydırma, çapalı yakınlaştırma, takip.
  - ⌂, ☉ ve çift dokunuş yumuşak uçuşla hedefe gider; uçuş hareketli hedefte biter. Kullanıcı girdisi uçuşu keser. Azaltılmış hareket tercihinde geçiş anlıktır.
  - Kamera simülasyonun parçası değildir.
- **Görsel ölçek** (`src/app/scale.ts`). Fiziksel ölçekten ayrıdır:
  - barycentric yörünge mesafesi `160·√(r/AU)` görünüm birimi;
  - uydu yörüngeleri ebeveynin görsel yarıçapına göre sıralı;
  - gövde yarıçapları abartılı (kayalık 5–14, gaz 12–20, uydu 2,5–4,5);
  - meteorlar en yakın gövdeye göre `(d/R)^0,35` ile sıkıştırılır;
  - krater görsel yarıçapı okunabilirlik için abartılıdır.
- **Görüntü (F1.0-01, DEC-0013).**
  - Tuvalin arka belleği ve kamera, ölçülen CSS kutusundan eksen başına ölçekle boyutlanır, böylece daireler daire kalır. CSS `100dvh` kullanır.
  - DPR sınırı ⚙'dan seçilir.
  - ⛶ tam ekran düğmesi: başarı yalnızca gözlenen durum değişince bildirilir. Ret veya destek yoksa PWA kurulum rehberi gösterilir.
- **Girdi.** Pointer Events kullanılır:
  - tek parmakla kaydırma, iki parmakla yakınlaştırma;
  - uzun basma (≥ 500 ms, ≤ 10 px hareket) ile ayrıntı/bağlam paneli;
  - fare tekerleği ve sağ tık aynı işlevleri görür.
- **Arayüz.** Kompakt tek satırlık HUD. Dikey konumda "cihazı döndürün" katmanı gösterilir. ⚙ görünüm ayarları: kalite, DPR, ızgara, performans paneli.
- **PWA.** Manifest (`display: fullscreen`, `orientation: landscape`) ve app-shell önbelleği yapan service worker.

### 9.5 Tür, iklim ve oyun öncesi (F2.0-03..07, DEC-0021, DEC-0022)
- **Tür modeli (`src/sim/species.ts`).** Eksenler ayrıdır: biyokimya, çözücü, metabolizma, yaşam alanı, modüler anatomi ve pasif özellikler.
  - Biyokimya: karbon; silisyum, karbon-silisyum melez ve bor SPEKÜLATİF etiketlidir (GEN-BIO-01..04). Çözücü: su, amonyak, metan, formamid. Yeni kimyasal sınıf ve sentetik başlangıç türü yoktur.
  - Biyokimya × çözücü tablosu ve metabolizma listesi (ışık / kimyasal / başka canlılar) tasarım belgelerinde yoktur; **oyun varsayımıdır** (DEC-0021) ve arayüzde öyle etiketlenir.
  - Yaşam alanı: karasal, sucul, amfibik, yer altı. Kanat bir hareket parçasıdır; yaşam alanını değiştirmez.
  - Anatomi yuvaları: gövde planı, hareket, tutucu uzuv, örtü, duyular. Her parçanın puanı ve sınırlı etkisi vardır.
  - Pasif özellikler (GEN-BIO-05): 9 özellik, en fazla 4, uyumsuz çiftler, olumsuz özellik puan kazandırır. Puan bütçesi 6'dır ve isteğe bağlı kapatılabilir (F2-04). Fantastik seçenek yoktur; `fantasy` her zaman `false`.
- **Oyun etkileri (sınırlı, `speciesRules.ts`).** Kara birimi hızı (hareketlilik), çarpmada nüfus kaybı (dayanıklılık), inşa ve kazı maliyeti, sıcaklık toleransı (rahat aralık) ve besin ihtiyacı (yalnızca özet ve risk; besin ekonomisi F3-07).
  - Hareket kuralı: sucul tür denize girer, karaya giremez; kanatlı tür atmosferli dünyada denizi aşar; amfibik ikisine de girer.
  - Sucul tür denizde, diğerleri karada inşa eder. Yer altı türü yarı maliyetle kazar. Yeraltı katmanı hâlâ yalnızca karada kazılır.
  - Nötr varsayılan tür (`DEFAULT_SPECIES`) tüm kuralları F0/F1.0 ile birebir aynı bırakır (hash testli).
- **İklim (`environment.ts`, GEN-WORLD-04 basit model).** Yıldız ışıklılığı L = (R/R☉)⁴ (merkez yıldızların toplamı), denge sıcaklığı 278,6 K · L^¼ · (1−A)^¼ / √d, yüzey sıcaklığı = denge + sera etkisi.
  - Bir deniz, sıcaklık bir çözücünün sıvı aralığındaysa ve atmosfer varsa sıvıdır. Basınç ≈ atmosfer kalınlığı × 10 mbar. Mevsim, jeotermal ve gelgit ısınması yoktur.
  - Hesap yalnızca karekök ve dört işlem kullanır; tüm motorlarda aynı sonucu verir.
- **Uyumlu ana gezegen (GEN-WORLD-01).** "Türüme uygun" seçilirse ana gezegenin yörüngesi ve sera etkisi türün rahat aralığına göre seçilir; denizler türün çözücüsüdür, yerli yaşam türün biyokimyasındadır. Deniz oranı yaşam alanına göredir.
  - Herkese Dünya verilmez: metan türü ~100 K, formamid türü ~330 K dünyada başlar.
  - "Rastgele" ana gezegen uymayabilir. Başlangıç sessizce engellenmez: özet nedeni yazar, oyuncu ikinci kez onaylar, nüfus en düşük düzeyde başlar.
- **Uyum değerlendirmesi (`assess`).** Yaşanabilirlik 0–100, besin düzeyi ve kaynakları, riskler, engelleyici nedenler ve zorluk (kolay / orta / zor / çok zor). Oyuncu ve YZ için aynı fonksiyon kullanılır. Yaşanabilirlik başlangıç nüfusunu ölçekler.
- **YZ türleri (GEN-WORLD-08, `startgen.ts`).** Önce bir gövde, sonra o gövdede yaşayabilen tür seçilir. En çok 20 deneme yapılır; olmazsa ana gezegene uyumlu yedek tür üretilir; o da olmazsa açık `StartGenerationError` verilir. Geçersiz başlangıç üretilmez. YZ ekonomisi ve ordusu yoktur.
- **Klasik ve tür kipi.** URL'de `seed` varsa (testler, ölçümler, paylaşılan bağlantılar) ve eski kayıtlarda tüm devletler nötr varsayılan türdedir; dünya F1.0 ile aynıdır, yalnızca yeni alanlar eklenir. Oyun öncesi editör yalnızca `seed` yokken açılır.
- **Bilgi sınırı (GEN-EXP, KI-0016).** Projeksiyon diğer devletlerin türünü (`species[i] = null`) ve izleyicinin bulunmadığı gövdelerdeki yerli yaşamı (`climate.life = null`) gizler. Arayüz başka türün dünyasında yaşamı çizmez; deniz sıvısı yörüngeden görünür kabul edilir.
- **Görünüm.** Deniz rengi sıvıya göredir (su mavi, amonyak soluk gri-mavi, metan kahverengi-turuncu, formamid kehribar, donmuş deniz buz). Bitki örtüsü biyokimyaya göredir (karbon yeşil tonları, silisyum lavanta, melez camgöbeği, bor koyu sarı). Klasik ana gezegen F1.0 ile aynı paleti kullanır (testli).
- **Şablonlar (F2.0-06).** `genesis-species` biçimi, sürüm 1, yalnızca bu cihazda (`localStorage`). Bilinmeyen alan, geçersiz tasarım, daha yeni sürüm ve bozuk JSON gerekçeyle reddedilir. Paylaşım ve dışa aktarma yoktur.
- **Kayıt ve protokol.** Şema 4 / kayıt v4: `species`, `PoliticalState.speciesIndex`, `Body.climate`. v3→v4 migrasyonu klasik iklimleri hesaplar ve nötr türü atar; F0 (v1) ve F1.0 (v2) kayıtları zincirden geçip eski kodun hash'iyle devam eder. Protokol 4 (KI-0019).

### 9.6 Yaşayan tür, arazi, kamera ve başlangıç (F2.1, DEC-0023..0026)
- **Tür modeli v2 (`species.ts`, DEC-0023).**
  - Sekiz tamsayı etki: hareketlilik, dayanıklılık, inşa maliyeti, sıcaklık toleransı, besin ihtiyacı, yaşam sıvısı ihtiyacı, algı, kazı maliyeti.
  - Baz ve çözücü hem avantaj hem bedel taşır; karbon ve su referanstır. Heterotroflar otçul, etçil veya hepçildir.
  - Anatomi gövde planı (iki yanlı yatay/dik, ışınsal, halkalı) ile sınırlı sayılardır. Eşikten sonra fazlası yalnızca görünüştür.
  - Habitat yaşanacak yeri, organlar hareketi belirler (`moves`, `blockedReason`). Aynı kural editörde, YZ'de ve yetkili komutta kullanılır.
- **Tarımsal başlangıç ve yaşam döngüsü (`life.ts`, `startgen.ts`, DEC-0024).** Tür kipinde başlangıçta şunlar var:
  - binalar: konut, çiftlik (tüketimin %115'i), pompa (sıvı tüketiminin %120'si), depo, yönetim, maden, atölye;
  - birimler: iki kara birimi ve bir keşif birimi;
  - 3 günlük stok.

  Saatlik üretim/tüketim ve kapasite (2 + 2 × depo gün) vardır. Kıtlık sağlığı ve nüfusu düşürür, arz dönünce toparlanır. Heterotrof hasadı florayı azaltır, flora yenilenir. Klasik kip ve eski kayıtlarda döngü kapalıdır.
- **Keşif ve bilgi (`explore.ts`).** Devlet başına bilinen sektör listesi tutulur. Yüzey birimleri hareketle ±1 (algı ≥ 1150 ise ±2) sektör açar. "Keşfet" en yakın erişilebilir bilinmeyen sektöre gider, gidemiyorsa gerekçeyle durur. Projeksiyon keşfedilmemiş sektör ayrıntısını gizler. Çizim ve seçim aynı bilgiyi kullanır.
- **Arazi sorgusu (`terrainQuery.ts`, `relief.ts`, DEC-0025).**
  - `terrainAt(gövde, açı)` sektör yüksekliklerini yumuşak birleştirir; mikro rölyef ve kalıcı kraterler ekler, kıyı kuralını korur.
  - Çizim, seçim ve ankraj aynı profili kullanır. Yakın zoomda görsel abartı ×1–×4,5 olur.
  - Bilinen denizde deniz tabanı kesiti çizilir.
- **Kamera kilidi (`camera.ts`, `game.ts`, DEC-0025).** Kilit gövde merkezi ve görünen yüzey açısıdır.
  - Yakın bölgede (≤ 1,15·r + 24 px) sürükleme döndürür; uzak bölgede kilidi bırakıp kaydırır.
  - Pinch ve tekerlek açıyı korur.
  - Kilit düğmesi, sistem görünümü ve boşluğa çift dokunma kilidi bırakır. Kamera hash'e girmez.
- **Canlı ve biyota çizimi (`creature.ts`, `biota.ts`, DEC-0026).**
  - Tasarımdan iskelet ve hacimlerle 2.5D canlı çizilir. Malzeme baza, pigment çözücü/habitat/sıcaklığa göredir.
  - Hareket döngüleri tasarımdan gelir. Sprite önbelleği sınırlı LRU'dur.
  - Yakın zoomda (r ≥ 520 px) yalnızca bilinen sektörlerde flora, fauna ve nüfus siluetleri çizilir.
- **Ana menü ve oyun öncesi (`menu.ts`, `pregame.ts`, DEC-0026).** `seed` yoksa giriş menüdür.
  - Oyun öncesi üç sütundur: sekmeli kartlar, canlı sahnesi, dünya + kısa özet + eylemler.
  - Yalnızca editör sütunu kayar.
- **Sürümler.** Şema 5, kayıt v5 (migrasyon 4: tasarım v2, flora türetilir, `life`/`known` kapalı), protokol 5, şablon v2.

### 9.7 Yaşayan nüfus, iş gücü ve yerli ekoloji (F3.0, DEC-0027..0028)
- **Nüfus defteri ve koloniler (`life.ts`, `startgen.ts`, DEC-0027).**
  - Nüfus yalnızca `Sector.population`'dadır. `LifeState.colonies` devlet+gövde başına bir koloni tutar: besin ve sıvı stoku, sağlık, refah, iş dağılımı.
  - Başlangıç nüfusu tam seçilen sayıdır (3.000–500.000). Kapsam "devlet" veya "gezegen"dir; gezegen toplamı yalnız o gezegendeki devletlere bölünür. Alt sınırın altı açık hatadır.
  - Stoklar koloniler arasında akmaz (ikmal F4/F7). Aynı gövde içi lojistik tek koloni deposu olarak soyuttur.
- **İş gücü.** Çalışan oranı yaşam döngüsünden gelir (yavaş 650‰, dengeli 600‰, hızlı 520‰).
  - Kategoriler: besin/yaşam sıvısı, çıkarım/üretim, inşa/bakım, hizmet/keşif; kalan serbesttir.
  - Bina çalışan ihtiyacı `BUILDING_JOBS`'tadır; dolmayan bina oranında üretir.
  - Mod otomatik, öncelikli veya elledir (`setLabor` komutu). Saatlik hedefe %20 adımla yaklaşılır.
  - **F6.1-02 (DEC-0047):** kategoriler altıya ayrıldı: besin ve yaşam sıvısı, enerji ve hizmet, maden, sanayi ve üretim, inşa ve bakım, bilim. Otomatik modda kategori başına yüksek/normal/düşük öncelik (`laborLevel`). Güvenlik tabanı (besin + enerji üreticisi işçileri + hizmetin yarısı) önce gelir; talep düşünce fazla işçi aynı saatte serbest kalır. Kayıt v11 / şema 11 / protokol 11.
  - **F6.2-01 (DEC-0050):** santral üretimi hizmet işçisi kadrosuyla ölçeklenir (önce santraller, bir kez sayılır); araç şarjı saatlik enerji defterinden ve bileşenin kendi bataryalarından. Yumuşatma saatte %5. **F6.2-02 (DEC-0051):** kompleks şablonu bitişik yuvalarda tek emir grubu; bina sayıları otorite kalır.
- **Sağlık, refah, büyüme ve kriz.** Refah 600 tabanı ve etkenlerdir; verim = 800 + refah/5.
  - Büyüme besin ve konutla sınırlıdır; günlük oran yaşam döngüsünden gelir (15/30/60 ‱).
  - Etçil/hepçil kıtlık krizi: 48 saat açlık ve yabani besin ihtiyacın yarısından az olduğunda tetiklenir; 5 gün bekleme süresi vardır. Politika "engelle" (varsayılan) veya "izin ver"dir (`setCrisisPolicy`).
- **Ekoloji (`ecology.ts`, DEC-0028).**
  - 8 biyom yerli iklim, zemin ve sıvı derinliğinden gelir.
  - Sektör stokları: flora ‰, fauna ‰ ve toprak ‰.
  - Hasat modu sektör başınadır: sürdürülebilir, agresif, koruma, restorasyon (`setHarvest`). Restorasyon iş gücü ister.
  - Agresif hasat toprağı bozar (çölleşme). İyileşme yavaştır.
- **Kimlik (`identity.ts`).** Baz, çözücü, metabolizma ve habitat ayrı satırlardır; etkiler toplanmaz, katlanmaz. Pregame en çok 3 güçlü ve 3 zayıf yön gösterir (ağırlık ≥ 50).
- **Hava.** Bölge ve dönem başına tohumlu türler: açık, bulut, yağmur, fırtına, sis, toz.
  - Gündüz/gece sıcaklık salınımı vardır. Atmosfersiz gövdede hava yoktur.
  - Etkiler ışık, yenilenme ve iş üzerindedir. Yağış etiketi gezegenin sıvısıdır.
  - Render yakın zoomda yalnız bilinen sektörlere bant ve yağış çizer; düşük kalitede yağış yoktur.
- **YZ ve adlar (`ai.ts`, `names.ts`).** YZ 6 oyun saatinde bir, oyuncuyla aynı doğrulanmış komutları bütçeli verir. `NameRegistry` adları normalleştirir ve çakışmayı II/III ile çözer. Eski kayıttaki çakışma yalnız uyarıdır.
- **Sürümler.** Şema 6, kayıt v6 (migrasyon 5: koloni defteri toplamı koruyarak, fauna/toprak türetilir, yaşam döngüsü "dengeli"), protokol 6, şablon v3.

### 9.8 Fiziksel yerel ekonomi, şebeke, inşa ve mimari (F4.0, DEC-0029..0030)
- **Saat ve denetçi.** `GameState.lifeNext` bir sonraki işlenecek saat sınırıdır; saat tamamen geçince işlenir. `PoliticalState.controller` (`human`/`ai`) YZ'nin kimin için oynadığını belirler; yalnız host değiştirir.
- **Defter (`economy.ts`).** `Colony.stock` malzeme ve ürünler; `WorkOrder.held` rezerv. Kuru katı kapasite 4.000 + 6.000/depo t. Taşma saatte fazlanın %2'si. Klasik kip F0 global stoku ve anında inşayı korur.
- **Katalog ve yataklar.** 14 kaynak (eski 7 + 7 metal), 4 ürün. Nadirler ve çözücüler kilitli/kazılmaz. Tohumlu jeoloji, garanti başlangıç yatağı, analiz (`assayed`, kâşif 360 tick), projeksiyonda 10'un kuvveti tahmini, tükenme ayarı.
- **Üretim.** `planHour` saatlik saf plan (madenler, tesisler, şebeke, rezerv, delta, taşma); `applyPlan` uygular. Tarif seçimi hedefe göre göreli açık; girdi tabanı 150 t.
- **Şebeke.** Düğüm bağı 2, hizmet 1 sektör; birleşim-bul topolojisi türetilmiş ve önbellekli; öncelik grupları maden/rafineri/atölye/rampa; batarya şarjı kayıtlı.
- **İnşa.** İş emirleri (`build`/`excavate`/`demolish`, `order` komutu), en çok 3 aktif, 200 kişi/emir; sektör kapasitesi yay/5 ve eğim; meteor hasarı ilerlemeyi siler.
- **Bölgeler ve YZ.** `zone` komutu; otomatik bölge 6 saatte bir, bütçeli. YZ `suggestBuild` ile aynı öneri işlevini kullanır; aç kolonide yalnız besin/sıvı, sanayi boşta işçi varken.
- **Sunum.** Ekonomi paneli (`economyPanel.ts`), mimari biçimler (`architectureArt.ts`) ve üç düzeyli bina LOD'u (`render.ts`). Üst satır ana koloninin yerel stoku; tüm koloni toplamı ipucunda.
  - **F6.3-06/ART (DEC-0053):** salon tipi binalar (konut, yönetim, laboratuvarlar, gözlemevi, maden, rafineri, atölye, depo, çiftlik) tek parametrik tariften çizilir. Aile A/B/C (`style`) gövde planını, baz element (`base`) çatı/taşıyıcı/panel dilini belirler: karbon akıcı çatı + kaburga, silisyum fasetli çatı + açılı dikme + cam panel, bor kubbe + ince kafes, C-Si kavisli çekirdek + mineral plaka. Deniz tabanında basınç kabuğu, yuvarlak kapak ve yaka. Profil `BuildingSite.art` olarak inşa anında kaydedilir; yalnız sunumdur.
  - **F6.3 (CONTINUE):** başlangıç şebekesi tüm yaşanabilir başlangıç sektörlerini kapsar, 20k+ başlangıçta %20 yedek; şebeke erişimi kapasiteden ayrı 5 durum; otomatik şebeke uzatma (DEC-0054). Keşif hedefi rezervasyonu, ileri depo, stoktan kurtarma; karodan "Keşfe gönder/Analiz et" en erken güvenli bitişle (DEC-0055). Keşif ekipleri nüfusta kalır, atanabilir iş gücünden düşer (`reservedCrew`). Kompleks hayaleti ve toplu yıkım; "Faaliyet" karo etiketleri (saatlik plan). Sağ "Üniteler" çekmecesi ve haritadan hedefleme. Araçlar türün baz malzemesini paylaşır; eski binaların sanatı yüklemede sabitlenir (DEC-0056). Yakın zeminde yumuşatılmış siluet ve genel katmanlar; isteğe bağlı renk derecelendirme. Kayıt v11/şema 11/protokol 11 korunur (yeni alanlar isteğe bağlı).
  - **KOMPLEKS-1 (DEC-0060):** tür dünyalarında yüzey yapısı 3 makro yuvadaki komplekslerin modülleridir; bina sayıları bunun izdüşümü. Kanonik tasarım: [COMPLEX_ECONOMY_V1](design/COMPLEX_ECONOMY_V1.md).
  - **TERRAIN-1 (DEC-0061):** yeni tür dünyalarında karoların yer şekli vardır (ova, kanyon, tepe, dağ); yapı yeri, bütün ayak izinin metre cinsinden yükseklik farkıyla belirlenir. Yüzen türler su sütununda çizilir.
  - **KOMPLEKS-2 (DEC-0062 – 0066):** hareket km/oyun saati. Yüzey ve yeraltı ayrı bilgidir; element keşfi devlet başına bir kez kaydedilir. Komşu boş karo karakol iş emriyle alınır. Maden kompleksinin tek hedefi vardır; kendi karosu ve iki yanı erişilir, damar kotası bütün devletlerce paylaşılır.
- **Sürümler.** Şema 7, kayıt v7 (migrasyon 6: saat, denetçi, jeoloji, analiz, stok dağıtımı, uyumluluk bağışı), protokol 7.
- **Önbellek ve ölçüm.** Yakın mimari biten biçimleri sınırlı sprite önbelleğinden çizer (160 giriş); şebekesiz sektör kümesi oyun saatinde bir. A/B (TR-030) ve senaryolar (TR-028, `bench/scenarios.bench.ts`) raporda. Açık denge bulgusu: büyük karasal etçil başlangıcında mera tükeniyor (KI-0036).

## 10. Performans ölçümü (F0-09)

Kare süresi (rAF deltası), render süresi ve tick süresi için kayan ortalama, p95 ve maksimum tutulur. F1.0-05'ten beri senaryolar duraklatma, 1×, 2× ve 10× hızı, meteor yükünü, yüksek ve düşük kaliteyi, JS heap'i ve doku belleğini kapsar (TR-015). Değerler `window.__genesis.perf` üzerinden açılır. Playwright betiği; ortamı (CPU, tarayıcı sürümü, headless), iş yükünü (gövde/birim/meteor sayısı, hız) ve ölçümleri TEST_REPORT'a yazar. Masaüstü emülasyonu gerçek Android ölçümü **değildir**.

## 11. Sonraki fazlar (özet; ayrıntı ROADMAP'te)

F1 yaşayan sistem · F2 biyoloji · F3 ekonomi · F4 uygarlık · F5 araçlar · F6 YZ/diplomasi · F7 askeri · F8 çok oyunculu · F9 mühendislik · F10 denge/erişilebilirlik/optimizasyon/içerik/gerçek cihaz kabulü. Kaynak belgedeki tüm maddeler ROADMAP'te kararlı kimliklerle listelenmiştir.

## 12. Onay bekleyen / açık konular

- Diplomasi ayrıntılı önerileri (F6-05..F6-08) ve ekoloji önerileri (F4-08..F4-11): ayrıntılı onay bekliyor.
- YZ mimarisi, çok oyunculu protokol, performans hedefleri ve oyun öncesi yapılandırmanın son hali bekliyor.
- Ay'a iniş süresi (60–90 dk) oyun testiyle doğrulanacak.
- Tick süresi ve hız kademeleri prototip değerleridir.
