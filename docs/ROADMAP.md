# GENESIS — Yol Haritası ve Görev Listesi (ROADMAP)

Tarih: 2026-12-20 · Kaynak: [FOUNDATION.0](prompts/FOUNDATION.0.md) · Tasarım: [MASTER_DESIGN](MASTER_DESIGN.md)

Durum kodları: **BEKLİYOR** · **DEVAM EDİYOR** · **KISMEN** · **TAMAMLANDI** · **BLOKE**
Kural: Bir görev, kabul kriterlerinin tamamı test kanıtıyla karşılanmadan TAMAMLANDI olarak işaretlenemez. Kısmen karşılanan görev KISMEN olarak işaretlenir ve kalan iş yazılır. Commit referansları, görevin kanıtını içeren commit'tir.

Aktif paket: **FOUNDATION.0 (F0)**. F1–F10 yeni talimat olmadan uygulanmaz (REQ-F13).

---

## F0 — Teknik temel

### F0-01 — Başlangıç durumunu incele ve belgele
- Bağımlılık: —
- Durum: TAMAMLANDI
- Kabul: Depo ve dal incelendi; mevcut çalışma korundu; yedi takip belgesi (MASTER_DESIGN, ROADMAP, STATUS, CHANGELOG, KNOWN_ISSUES, TEST_REPORT, DECISIONS) oluşturuldu; FOUNDATION.0'daki her madde bir kimliğe eşlendi.
- Kanıt: İnceleme: `main` ve geliştirme dalı aynı commit'teydi (1904965); depoda yalnızca FOUNDATION.0.md ve STATUS.md vardı; ikisi de korundu. Gereksinim kataloğu: MASTER_DESIGN §2 (REQ-P01..16, REQ-F01..13, REQ-A01..10, REQ-W01..08). Belge senkronizasyonu için otomatik test F0-02'de eklenecek.
- Kalan: —
- Commit: ea5a594

### F0-02 — TypeScript projesi, tekrarlanabilir build, lint/typecheck/test, PWA kabuğu
- Bağımlılık: F0-01
- Durum: TAMAMLANDI
- Kabul: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` ve `npm run build` temiz geçer; bağımlılıklar kilitli (package-lock); manifest ve service worker build çıktısında yer alır; README'de çalıştırma komutları bulunur.
- Kanıt: TEST_REPORT TR-001: `rm -rf node_modules dist && npm ci && npm run verify` temiz geçti (3 test dosyası, 15 test). `dist/` içinde manifest.webmanifest, sw.js (önbellek adı build başına damgalanır), icon-192/512.png ve icon.svg var. Sürümler package.json'da tam olarak sabitlendi; package-lock.json commit'lendi. Belge senkronizasyon testi (`tests/docs.test.ts`) eklendi.
- Kalan: Service worker'ın tarayıcıda kaydolması ve çevrimdışı çalışması F0-09 e2e'sinde doğrulanacak. PWA kurulabilirliği gerçek Android'de doğrulanmadı (KI-0001).
- Commit: af31876

### F0-03 — Renderer'dan bağımsız, tohumlu simülasyon
- Bağımlılık: F0-02
- Durum: TAMAMLANDI
- Kabul: Kararlı ID'ler; sabit tick; komut doğrulaması (geçersiz komut durumu değiştirmez); deterministik RNG; kanonik serileştirme ve hash; simülasyonda yasaklı API'ler lint ile engellenir; nüfus yapılandırması 3.000–500.000 aralığında doğrulanır; aynı tohum ve günlük aynı hash'i verir; duraklatma/hız sonucu değiştirmez.
- Kanıt: TR-002. `tests/worldgen.test.ts` (aynı tohumda aynı hash; 2999/3000/500000/500001 sınırları; iki kapsamda (devlet/gezegen) nüfusun tam dağılımı; 1/2/3 yıldız; benzersiz ve sıralı ID'ler; tarımsal başlangıç), `tests/commands.test.ts` (17 geçersiz veya yetkisiz komut gerekçeyle reddedildi, durum değişmedi; inşa ve çıkarım; okyanusta takılan birim için açık gerekçe; ESLint API'siyle `Math.sin`, `Math.random` ve `Date.now` yasağı doğrulandı), `tests/replay.test.ts` (1500 tick, rastgele komutlarla replay hash eşitliği; JSON gidiş-dönüşü), `tests/clock.test.ts` (farklı kare hızı/duraklatma/hız planlarında aynı tick'te aynı hash).
- Kalan: Motorlar arası (JSC/SpiderMonkey) hash eşitliği doğrulanmadı (KI-0004). Bulunan ve düzeltilen hata: `null` zarf tick'i çökertiyordu.
- Commit: 6ea43ef

### F0-04 — Sürümlü kayıtlar ve migrasyonlar
- Bağımlılık: F0-03
- Durum: TAMAMLANDI
- Kabul: Kayıt → yükleme gidiş-dönüşü hash'i korur; kaydet/yükle ile devam etmek kesintisiz çalıştırmaya eşittir; replay hash testi geçer; migrasyon zinciri test edilir; gelecek sürüm, bilinmeyen biçim ve bozuk veri reddedilir.
- Kanıt: TR-003, `tests/save.test.ts`. Kayıt kanonik JSON olarak yazılıyor ve SHA-256 bütünlük hash'i taşıyor; `src/persist/validate.ts` yapısal doğrulama yapıyor.
- Kalan: Gerçek eski sürüm kaydı yok; migrasyon zinciri sentetik test migrasyonlarıyla doğrulandı (DEC-0009). Krater ve birikinti kalıcılığı F0-07 testlerinde doğrulanacak. Tarayıcı localStorage yuvaları F0-06'da UI'a bağlanacak.
- Commit: 8e3f4ac

### F0-05 — 2B yörünge/sektör koordinat modeli
- Bağımlılık: F0-03
- Durum: TAMAMLANDI
- Kabul: Açısal sarma; dönen yüzey ↔ dünya açısı dönüşümü; atmosfer ile yörünge ayrımı (eş-dönen ve inersiyal); analitik dairesel yörüngeler YAKLAŞIK olarak etiketlenir; tekli/ikili/çoklu yıldız yapılandırması; sektörlerde sahiplik/arazi/kaynak/hasar.
- Kanıt: TR-004, `tests/coords.test.ts`. Kod: `src/sim/coords.ts`, `src/sim/orbit.ts` (YAKLAŞIK etiketi kodda ve DEC-0007'de), `src/sim/units.ts`. Sektör alanları: `types.ts` içindeki `Sector` (sahip, yükselti→arazi, nüfus, binalar, hasar, yüzey ve yeraltı yatakları).
- Kalan: Kuyruklu yıldızlar (eksantrik yörünge) F1-01'de. Atmosferin gövdeyle katı dönmesi bir yaklaşımdır. Görsel ölçek ayrımı F0-06'da test edilecek. Sektör hasarının güncellenmesi F0-07'de.
- Commit: 20eac3e

### F0-06 — Renderer prototipi, kamera ve dokunmatik
- Bağımlılık: F0-03, F0-05
- Durum: KISMEN
- Kabul: Canvas 2D; küresel görünümlü dönen gezegenler; sembolik gruplanmış binalar; hareket eden birimler; kaydırma, iki parmakla yakınlaştırma, uzun basma ile ayrıntı; yatay arayüz; duraklatma/hız denetimleri; kameranın simülasyonu etkilemediği test edilir; dokunmatik ve yatay arayüz emülasyonla test edilir.
- Kanıt: TR-007. Kod: `src/app/{render,scale,camera,gestures,pick,game,clock,perf}.ts`. Birim testleri: `tests/camera.test.ts`. E2E: `e2e/ui.e2e.mjs` (21/21 PASS, masaüstü ve Pixel 7 emülasyonu). Ekran görüntüleri `e2e/results/*.png` altında üretiliyor (depoya eklenmiyor).
- Kalan (bu yüzden KISMEN): (1) Dokunmatik ve yatay arayüz yalnızca masaüstü Chromium emülasyonunda doğrulandı; gerçek Android cihazda doğrulanmadı (KI-0001, F10-04). (2) Tarayıcı UI'ı yerel `Session` kullanıyor; `Host`/`Client` sınırına bağlı değil (KI-0008). (3) Gezegen "küresel görünümü" gradyan ve terminatör gölgesiyle yapılan bir kutupsal disk çizimidir; görsel kalite oyun testinde değerlendirilmedi.
- Commit: e6e47d0

### F0-07 — Meteor çarpışma prototipi
- Bağımlılık: F0-05
- Durum: TAMAMLANDI
- Kabul: Süpürülmüş çarpışma (yüksek hızda tunneling yok); isabet ve ıskalama; yerel hasar (etki alanı dışındaki sektörler değişmez); kalıcı krater ve arazi değişikliği kaydet/yükle sonrasında korunur; kaynak defteri kütle korunumu; çarpma tek kez uygulanır; tekrarlı birikinti oluşmaz; bileşime bağlı birikinti (otomatik nadir ganimet yok); çıkarımda korunum.
- Kanıt: TR-005, `tests/meteor.test.ts` (14 test): 100.000 km/s hızda gezegene ve 1 km'lik asteroide isabet; ıskalamada hiçbir şey değişmiyor; dönen yüzeyde hedeflenen sektöre isabet; etki alanı dışındaki sektörler ve diğer gövdeler bit düzeyinde aynı kalıyor; 0/1 dikişinde ayak izi; 4 çarpmada `birikinti + buharlaşan = kütle` tam eşitliği ve dünya toplamında yalnızca birikinti kadar artış (açığa çıkarma yaratmıyor); taşlı meteor nadir element bırakmıyor, demir meteor oranında bırakıyor; airburst ve atmosfersiz uyduda krater; `applyImpact` ikinci uygulamayı reddediyor ve durumu değiştirmiyor; çarpmadan hemen önce kaydet/yükle → tek çarpma ve kesintisiz çalıştırmayla aynı hash; krater ve yükselti 5000 tick ve ikinci kaydet/yükle sonrasında korunuyor; rastgele meteor üreticisiyle 6000 tick'te benzersiz ve kütle dengeli defter, replay ile aynı hash; çıkarımda toplamlar korunuyor ve fazla çekim reddediliyor. Ayrıca F0-04 kayıt testleri artık meteor çarpmalı dünyada geçiyor (3000 tick'te 15 çarpma ve 2 airburst).
- Kalan: Fizik yaklaşıktır (KI-0003). Meteor tespiti, saptırma ve madenciliği F1-10, F5-08 ve F3-15'te. Çarpma defteri sınırsız büyüyor (KI-0005). Okyanusa düşen meteorun birikintisi deniz tabanına (sektör yüzey yatağına) yazılıyor; tsunami yok.
- Commit: 841131e

### F0-08 — Çok oyunculu uyumlu komut/snapshot sınırı
- Bağımlılık: F0-03, F0-04
- Durum: TAMAMLANDI
- Kabul: Yetkili host; iki simüle istemci tutarlı ve yetkili (filtrelenmiş) durum alır; geçersiz veya yetkisiz komutlar gerekçeyle reddedilir; duraklatma/hız izinleri uygulanır; yeniden bağlanma tam snapshot ile çalışır; gecikme ve sıra karışıklığı altında tutarlılık korunur.
- Kanıt: TR-006, `tests/net.test.ts` (8 test): 250 ms gecikme ve 1,5 sn jitter altında 800 tick; iki istemcinin ortak durumu birbirine ve host'un projeksiyonuna eşit; her istemci yalnızca kendi stokunu görüyor; RNG durumu sızmıyor; sırası bozuk snapshot'lar atılıyor; host günlüğünün replay'i host hash'ine eşit. Başka devletin birimine veya toprağına komut, `issuer` sahteciliği (host bağlantıdaki devleti zorluyor), host'a özel komut, bilinmeyen kaynak/tip, JSON olmayan mesaj, `clientSeq` eksikliği ve katılmamış istemci reddediliyor; red yalnızca gönderene gidiyor. Gönderimde geçerli olup uygulama anında geçersizleşen komut o anda reddediliyor. Hızı yalnızca admin değiştirebiliyor; duraklatılmış host tick üretmiyor. Yeniden bağlanan istemci tam snapshot alıyor; aynı devlete ikinci bağlantı reddediliyor. Protokol sürümü uyuşmazlığı reddediliyor. Transit sırasında değiştirilmiş snapshot hash ile tespit edilip atılıyor.
- Kalan: Gerçek ağ taşıması (WebSocket/WebRTC), kimlik doğrulama, lobi ve sürüm uyumluluğu F8'de (KI-0002). Snapshot maliyeti yüksek: ~91 KB/snapshot, ~6,7 ms gidiş-dönüş (KI-0007); delta sıkıştırma F8'de. Tarayıcı UI'ı yerel `Session` kullanıyor; host/istemci sınırı yalnızca Node düzeneğinde koşuyor.
- Commit: fd3253b

### F0-09 — Performans ölçümü ve masaüstü/mobil emülasyon testleri
- Bağımlılık: F0-06
- Durum: KISMEN
- Kabul: Kare süresi, FPS ve tick süresi ölçülür; ortam ve iş yüküyle birlikte TEST_REPORT'a yazılır; masaüstü ve mobil emülasyon koşulur; gerçek Android ölçümü yapılmadıysa BEKLİYOR olarak kaydedilir.
- Kanıt: TR-008. Ölçüm kodu: `src/app/perf.ts` (kayan istatistikler; uygulamada ⏱ paneli), `e2e/perf.e2e.mjs` (5 senaryo), `bench/sim.bench.ts` (Node). Ham sonuçlar: `e2e/results/perf-results.json`, `bench/results.json`.
- Kalan (bu yüzden KISMEN): Gerçek Android cihaz ölçümü yapılmadı ve **BEKLİYOR** (KI-0001, F10-04). Emülasyonda DPR 2'de düşük FPS ölçüldü (KI-0012). Geniş faz eksikliği büyük sistemlerde tick maliyetini artırıyor (KI-0010).
- Commit: F0-09 commit'i (SHA, STATUS'ta)

---

## F1–F10 — Backlog (tamamı BEKLİYOR; uygulama yok, kanıt yok, commit yok)

Her satırın kabul kriterleri, faz başladığında ayrıntılandırılacaktır. Şimdilik kaynak belgedeki tanım geçerlidir. "Onay bekliyor" ifadesi, ayrıntılı kararın kullanıcı onayı beklediğini belirtir.

### F1 — Yaşayan sistem (bağımlılık: F0)
| ID | Görev | Durum |
|---|---|---|
| F1-01 | Prosedürel, tohumlu sistem üretimi: gezegenler; tekli/ikili/çoklu yıldız; asteroit ve kuyruklu yıldızlar | BEKLİYOR |
| F1-02 | Fiziksel özellikler (kütle, yarıçap, yoğunluk, yerçekimi, atmosfer) | BEKLİYOR |
| F1-03 | Jeoloji | BEKLİYOR |
| F1-04 | Gece/gündüz, mevsimler, gelgit kilidi | BEKLİYOR |
| F1-05 | Uydular, halkalar | BEKLİYOR |
| F1-06 | Keşif ve eskimiş istihbarat | BEKLİYOR |
| F1-07 | Afetler | BEKLİYOR |
| F1-08 | Fiziksel/bilimsel/kurgusal profiller | BEKLİYOR |
| F1-09 | Tohum ve şablon paylaşımı | BEKLİYOR |
| F1-10 | Meteor tespiti ve saptırma önkoşulları (REQ-P15) | BEKLİYOR |
| F1-11 | Tarihçe | BEKLİYOR |
| F1-12 | Yakınlaştırma/sis (zoom/fog) | BEKLİYOR |

### F2 — Biyoloji (bağımlılık: F1)
| ID | Görev | Durum |
|---|---|---|
| F2-01 | Modüler tür anatomisi ve animasyonları | BEKLİYOR |
| F2-02 | Biyokimya, çözücü, metabolizma, yaşam alanı | BEKLİYOR |
| F2-03 | Duyular, üreme, yaşam süresi, iletişim, sosyal özellikler | BEKLİYOR |
| F2-04 | İsteğe bağlı dengeli puan sistemi, fantezi anahtarı | BEKLİYOR |
| F2-05 | Alt tür oluşturmadan otomatik adaptasyon; ayarlanabilir alt tür sınırı | BEKLİYOR |
| F2-06 | Kontrollü genetik, siborg, sentetik, kovan, melez, yeni tür | BEKLİYOR |
| F2-07 | Çok türlü devletler ve aynı türden rakip devletler | BEKLİYOR |
| F2-08 | Kohort demografisi ve fiziksel göç (REQ-P04 nüfus modeli) | BEKLİYOR |
| F2-09 | Yolcu rotaları | BEKLİYOR |
| F2-10 | Vatandaşlık | BEKLİYOR |

### F3 — Ekonomi (bağımlılık: F1, F2-08)
| ID | Görev | Durum |
|---|---|---|
| F3-01 | Fiziksel yerel stoklar | BEKLİYOR |
| F3-02 | Rezerve ve yolda olan miktarlar için defter | BEKLİYOR |
| F3-03 | Kaynak keşfi, numune, analiz | BEKLİYOR |
| F3-04 | Araştırmayla açılan nadir elementler ve kurgusal malzemeler | BEKLİYOR |
| F3-05 | Sonlu, ayarlanabilir rezervler | BEKLİYOR |
| F3-06 | Tarifler, ikame, kalite, malzeme özellikleri | BEKLİYOR |
| F3-07 | Türe özgü yiyecek | BEKLİYOR |
| F3-08 | Enerji şebekeleri ve depolama | BEKLİYOR |
| F3-09 | Depolar; taşıma otomasyonu (min/hedef stok, eskort) | BEKLİYOR |
| F3-10 | Dinamik piyasalar, sözleşmeler, lisanslar | BEKLİYOR |
| F3-11 | Ekonomi politikasına bağlı para, bankalar, şirketler | BEKLİYOR |
| F3-12 | İnşa: manuel/yarı/tam; şablonlar; modüler binalar; işçi, malzeme, süre | BEKLİYOR |
| F3-13 | Atık ve geri dönüşüm | BEKLİYOR |
| F3-14 | Yaşanamaz gövdelerden çıkarım | BEKLİYOR |
| F3-15 | Meteor ve asteroit madenciliği (REQ-P15) | BEKLİYOR |

### F4 — Uygarlık (bağımlılık: F2, F3)
| ID | Görev | Durum |
|---|---|---|
| F4-01 | Beş paralel gelişim ağacı (bilim, sosyal, siyasi, kültürel, dini) | BEKLİYOR |
| F4-02 | Bilim dalları ve gizli keşifler | BEKLİYOR |
| F4-03 | Kültür dinamikleri | BEKLİYOR |
| F4-04 | Oyun öncesi/içi ayarlanabilir din; mezhepler, inanmayanlar, bağımsız dini kurumlar | BEKLİYOR |
| F4-05 | Siyasi eksenler | BEKLİYOR |
| F4-06 | Altyapı veya uzman kaybından doğan geçici teknoloji yeteneği kaybı | BEKLİYOR |
| F4-07 | Tür/kohort/bölgeye göre mutluluk (istikrardan ayrı); sosyal binalar ve otomasyon | BEKLİYOR |
| F4-08 | Ekoloji A (onay bekliyor): prosedürel yaban hayatı, besin ağları, evcilleştirme, simbiyoz | BEKLİYOR |
| F4-09 | Ekoloji B (onay bekliyor): biyoloji/kültür/hukuka bağlı kıtlık kaynaklı yamyamlık; otçul aşırı tüketimi, ormansızlaşma, çölleşme | BEKLİYOR |
| F4-10 | Ekoloji C (onay bekliyor): hastalık, istilacı türler, kirlilik | BEKLİYOR |
| F4-11 | Ekoloji D (onay bekliyor): yok oluş, gen bankaları, restorasyon, afet müdahalesi | BEKLİYOR |
| F4-12 | Kısıt: milyonlarca bireyin tek tek simülasyonu yok (kohort/toplam model) | BEKLİYOR |

### F5 — Araçlar (bağımlılık: F3)
| ID | Görev | Durum |
|---|---|---|
| F5-01 | Modüler şablonlar, sürümleme, dışa aktarma | BEKLİYOR |
| F5-02 | Fiziksel güçlendirme (retrofit) | BEKLİYOR |
| F5-03 | Mürettebat, yaşam desteği, deneyim | BEKLİYOR |
| F5-04 | Aşınma, onarım, hurda kurtarma | BEKLİYOR |
| F5-05 | Organik araçlar | BEKLİYOR |
| F5-06 | Yakıt ve otomatik ikmal | BEKLİYOR |
| F5-07 | Sıkıştırılmış gerçekçi yörünge hesapları; otomatik/manuel rotalar; Ay'a iniş zamanlaması (REQ-P05) | BEKLİYOR |
| F5-08 | Çevresel hasar ve kaçınma; meteor saptırma araçları (REQ-P15) | BEKLİYOR |
| F5-09 | Aşamalı fiziksel keşif | BEKLİYOR |
| F5-10 | Yerel taşıma ve uzay lojistiği | BEKLİYOR |

### F6 — YZ ve diplomasi (bağımlılık: F4, F5)
| ID | Görev | Durum |
|---|---|---|
| F6-01 | Bağımsız devlet hedefleri; oyuncuyla aynı yasal komutlar ve kaynak kısıtları | BEKLİYOR |
| F6-02 | Yerel valiler ve koşullu otomasyon | BEKLİYOR |
| F6-03 | Koloni özerkliği, bağımsızlık, yeniden birleşme; göç | BEKLİYOR |
| F6-04 | Ticaret; bağımsız korsanlar, kaçakçılar, şirketler | BEKLİYOR |
| F6-05 | (Onay bekliyor) Dil ve ilk temas; çok boyutlu ilişkiler ve hafıza; özelleştirilebilir antlaşmalar | BEKLİYOR |
| F6-06 | (Onay bekliyor) Sistem konseyi anayasası ve oylar; federasyon, konfederasyon, hegemonya | BEKLİYOR |
| F6-07 | (Onay bekliyor) Fiziksel elçilikler; ayarlanabilir gecikmeli iletişim; gizli diplomasi | BEKLİYOR |
| F6-08 | (Onay bekliyor) Ajanlar, ağlar, istihbarat belirsizliği, sabotaj, karşı istihbarat, karaborsa; ortak mülkiyet ve tarihçe | BEKLİYOR |

### F7 — Askeri (bağımlılık: F5, F6)
| ID | Görev | Durum |
|---|---|---|
| F7-01 | Modüler birimler; dinamik ölçek | BEKLİYOR |
| F7-02 | Bölgesel ve çok katmanlı fetih | BEKLİYOR |
| F7-03 | Fiziksel ikmal | BEKLİYOR |
| F7-04 | Koşullu operasyon şablonları; doktrinler | BEKLİYOR |
| F7-05 | Modül hasarı; katmanlı savunma; kalıcı yıkım; mobil kaleler | BEKLİYOR |
| F7-06 | İsteğe bağlı gezegen yok ediciler | BEKLİYOR |
| F7-07 | Yerel ve devlet düzeyinde savaş yorgunluğu (otomatik barış değil); çok maddeli barış; esir değişimi | BEKLİYOR |
| F7-08 | Direniş, özerklik, entegrasyon; nüfustan asker toplama; komutanlar | BEKLİYOR |
| F7-09 | Takılan birimler için açık gerekçeler; görünür savaş durumu | BEKLİYOR |

### F8 — Çok oyunculu (bağımlılık: F0-08)
| ID | Görev | Durum |
|---|---|---|
| F8-01 | Özel lobiler | BEKLİYOR |
| F8-02 | Yetkili host/sunucu; sürüm uyumluluğu | BEKLİYOR |
| F8-03 | Duraklatma ve hız izinleri (ağ üzerinden) | BEKLİYOR |
| F8-04 | Yeniden bağlanma ve resenkronizasyon; kayıtlar | BEKLİYOR |
| F8-05 | Sis ve güvenlik | BEKLİYOR |
| F8-06 | Deterministik regresyon ve iki istemcili testler (gerçek ağ) | BEKLİYOR |

### F9 — Mühendislik (bağımlılık: F3, F5)
| ID | Görev | Durum |
|---|---|---|
| F9-01 | Genişletilebilir yapay üst yüzeyler ve derin yeraltı; okyanus, atmosfer ve yörünge katmanları; katman görünürlüğü | BEKLİYOR |
| F9-02 | Kendiliğinden oluşan gezegen uzmanlaşmaları (ekümenopolis vb.) | BEKLİYOR |
| F9-03 | Modüler, aşamalı, işlevsel megayapılar; ortak yatırım; inşa animasyonu | BEKLİYOR |
| F9-04 | Fiziksel terraforming | BEKLİYOR |
| F9-05 | Gezegen/uydu yörünge mühendisliği; yapay ve hareketli dünyalar; göçebeler | BEKLİYOR |
| F9-06 | Yıldız mühendisliği (bilimsel/fantastik anahtarı) | BEKLİYOR |
| F9-07 | Fiziksel ağlar, zincirleme arızalar, otomatik acil müdahale | BEKLİYOR |
| F9-08 | Organik binalar | BEKLİYOR |
| F9-09 | Gaz devi habitatları ve madenciliği | BEKLİYOR |
| F9-10 | Söküm ve geri dönüşüm | BEKLİYOR |

### F10 — Denge, erişilebilirlik, optimizasyon, içerik, gerçek cihaz (bağımlılık: tüm fazlar)
| ID | Görev | Durum |
|---|---|---|
| F10-01 | Denge (Ay'a iniş 60–90 dk oyun testi dahil) | BEKLİYOR |
| F10-02 | Erişilebilirlik | BEKLİYOR |
| F10-03 | Optimizasyon | BEKLİYOR |
| F10-04 | Gerçek cihaz (Android) kabulü ve ölçümleri | BEKLİYOR |
| F10-05 | İçerik | BEKLİYOR |
