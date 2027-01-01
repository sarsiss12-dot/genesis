# GENESIS — Yol Haritası ve Görev Listesi (ROADMAP)

Tarih: 2026-12-21 · Kaynaklar: [FOUNDATION.0](prompts/FOUNDATION.0.md) · [F1.0](prompts/F1.0.md) · [DESIGN_ADDENDUM_01..14](DESIGN_ADDENDUM_01.md) · [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) · Tasarım: [MASTER_DESIGN](MASTER_DESIGN.md)

Durum kodları: **BEKLİYOR** · **DEVAM EDİYOR** · **KISMEN** · **TAMAMLANDI** · **BLOKE**
Kural: Bir görev, kabul kriterlerinin tamamı test kanıtıyla karşılanmadan TAMAMLANDI olarak işaretlenemez. Kısmen karşılanan görev KISMEN olarak işaretlenir ve kalan iş yazılır. Commit referansları, görevin kanıtını içeren commit'tir.

Tarihsel paket **UZAY-ARAÇ-1** ([kanıt ve durum](reports/UZAY-ARAC-1.md)). Önceki paket YÖRÜNGE-1 ([rapor](reports/YORUNGE-1.md)). Eski paketlerin ayrıntıları kendi bölümlerinde korunur. Önceki: F4.0 KISMEN (3/12 TAMAMLANDI, 9/12 KISMEN; [reports/F4.0](reports/F4.0.md)). Önceki paketler: F3.0 KISMEN, F2.1 KISMEN, F2.0 KISMEN, F1.0 KISMEN (FOUNDATION.0 tamamlandı; F0-06/F0-09 gerçek cihaz kanıtı nedeniyle KISMEN). Paket kimlikleri (`F1.0-xx` … `F4.0-xx`) faz backlog kimliklerinden (`F1-xx` …) ayrıdır (DEC-0012). Paket dışındaki görevler yeni talimat olmadan uygulanmaz.

---

**Güncel durum (2027-01-01):** [QUALITY-1 bağımsız kabulü](reviews/GENESIS-QUALITY-1-KABUL.md) · [rapor](reports/GENESIS-QUALITY-1.md) · [V3 güncel öncelik](ROADMAP_PRIORITY_V3.md) · [kalite yol planı](design/GENESIS-QUALITY-ROADMAP.md). Dal `codex/genesis-quality-1@96bbb0f81ee2353a1acbfde0cd207581b108f3e8`. Q1-01/02/03 TAMAMLANDI (teknik/Chromium), Q1-04 KISMEN (1512/1512 verify; 716 son + 928 önceki = 1644 UI kapsamı, saha/yoğun performans açık). Save32/protokol29. Öncelik: Q1-04 tam final-build kontrolü, QUALITY-2, AG-03 ilk dilim, QUALITY-3, UZAY-LOJİSTİK-1 yeniden onay. Q1 alt kimlikleri ek takiptir; 175 ana görev kimliği ve eski durumları korunur. Main/merge/deploy veya yeni prompt yok.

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
- Commit: c587175

---

## F1.0 — Organik dünyalar, mobil görünüm ve katman temeli

Kaynak: [F1.0](prompts/F1.0.md) · Dal: `claude/inspiring-archimedes-ote1wf` (F0 uygulaması üzerine). Kapsam dışı: tür editörü/ekoloji, kaynaklar, astronomi/sis, navigasyon göstergeleri, hızlı seçim, fırlatıcılar, delta-v planlayıcı, filo lojistiği, hedefe özgü koloniler, diplomasi/savaş.

### F1.0-00 — Kapsam, ek entegrasyonu ve F0 saha kanıtı
- Bağımlılık: F0
- Durum: TAMAMLANDI
- Kabul: DESIGN_ADDENDUM_01..06 ve F1.0 talimatı main'den merge olmadan alındı; her GEN-* kimliği bağımlılık ve BEKLİYOR durumuyla MASTER_DESIGN, ROADMAP ve STATUS'ta yer alır (otomatik testle denetlenir); tekrar ve çakışmalar açıkça çözüldü; kullanıcının Render ekran görüntüsü kanıtı TEST_REPORT ve STATUS'ta sınırlı kanıt olarak kayıtlı; F0-06/F0-09 KISMEN kalır.
- Kanıt: MASTER_DESIGN §2.5–2.7, aşağıdaki GEN tablosu, STATUS, DEC-0012, TR-010. `tests/docs.test.ts`, eklerdeki 41 GEN kimliğinin (aralıklar açılarak) üç belgede durum ve bağımlılıkla yer aldığını ve F1.0 görev durumlarının ROADMAP ile STATUS arasında eşleştiğini denetler.
- Kalan: —
- Commit: 8711466

### F1.0-01 — Tam ekran ve mobil görünüm
- Bağımlılık: F0-06, F1.0-00
- Durum: KISMEN
- Kabul: Her zaman erişilebilir kompakt tam ekran düğmesi (giriş/çıkış durumu); `requestFullscreen` yalnızca kullanıcı jestiyle; `fullscreenchange`/`fullscreenerror` işlenir; özellik tespiti; desteklenmiyorsa veya reddedilirse PWA kurulum rehberi gösterilir ve başarı iddia edilmez; dinamik viewport ve güvenli alanlar; yeniden boyutlandırma ve yön değişiminde kamera ve dokunma koordinatları korunur; tuval gerilmez; daireler her en-boy oranında ve DPR'de daire kalır; HUD kompakt, kontroller kesilmez ve çakışmaz. Masaüstü ve Android emülasyonunda test edilir (reddedilen tam ekran, yeniden boyutlandırma, çıkış, DPR).
- Kanıt: TR-011. Yeniden üretim: F0 build'inde, URL çubuğu simüle edilen Pixel 7 yatay emülasyonunda (`innerHeight` = 100vh kutusu − 56 px) 120 px'lik kalibrasyon dairesi 120×141 px (oran 0,846) çizildi; normal emülasyonda 120×120. Mekanizma: arka bellek ve kamera `innerWidth/innerHeight`'tan, CSS kutusu `100vw/100vh`'tan boyutlanıyordu. Düzeltme: `src/app/viewport.ts` (ölçülen kutudan eksen başına tam ölçek), `game.ts` (getBoundingClientRect, ResizeObserver, visualViewport, orientationchange, fullscreenchange, kare başına güvenlik denetimi; işaretçi koordinatları kutuya göre), CSS `100dvh`. `src/app/fullscreen.ts` (özellik tespiti, webkit yedeği, yalnızca gözlenen sonuç), HUD'da ⛶ (aria-pressed), reddedilen/desteklenmeyen durumda PWA kurulum rehberi ve varsa `beforeinstallprompt` ile 'Uygulamayı yükle'. Testler: `tests/viewport.test.ts` (10), `e2e/viewport.e2e.mjs` (20 kontrol: 6 viewport/DPR'de daire oranı 0,997–1,003, HUD çakışmasız ve ≤56 px, URL çubuğu simülasyonunda uzun basma doğru sektörü buluyor, yeniden boyutlandırma ve dikey/yatay geçişte daire ve kamera merkezi korunuyor, tam ekrana giriş/çıkış, reddedilen ve desteklenmeyen tam ekranda rehber ve sahte başarı yok, oyun çalışmaya devam ediyor).
- Kalan: Gerçek Android cihazda elips düzeltmesinin ve tam ekranın doğrulanması (KI-0014, KI-0001). Kök neden gerçek cihazda doğrulanmadı; düzeltme yeniden üretilen mekanizmayı giderir. Güvenli alan (çentik) davranışı yalnızca CSS ile; cihazda görülmedi.
- Commit: df20539

### F1.0-02 — Organik gezegen görselleri
- Bağımlılık: F1.0-01
- Durum: TAMAMLANDI
- Kabul: Dilim görünümü yerine sektör verisinden deterministik türetilen düzensiz kıtalar, okyanuslar, adalar, dağlar, çöller, buz ve uygun yerde bulut/atmosfer; önbelleğe alınmış prosedürel dokular (kare başına üretim yok); simülasyon sektörleri yetkili kalır (deniz/kara gösterimi inşa kurallarıyla tutarlı); yıldıza göre aydınlatma; tür paletleri (havasız uydu, gaz devi bantları, katı arazi yok); Dünya'ya özgü biyosfer varsayımı yok; gizli veri gösterilmez; LOD ve kalite/DPR denetimi; sistem, gezegen ve yakın zoom ekran görüntüleri.
- Kanıt: TR-012. Kod: `src/app/terrain.ts` (saf TS deterministik arazi alanı: sektör verisinden kıta/sıvı/ada/dağ/çöl/buz, havasız uydu regoliti ve maria, gaz devi bantları ve fırtına, bulut alfa; kenar bandında sektör çekirdeği sınıfı kesin, sınırlar en fazla ±%25 düzensiz), `src/app/planetArt.ts` (LOD 32–1024 px önbellek, ilk görüşte 32 px eşzamanlı, büyük boyutlar kare başına 4 ms bütçeyle dilimli, imza değişmedikçe yeniden üretim yok, yeni doku hazır olana dek eskisi gösterilir, 6 Mpx sınırlı LRU), `render.ts` (dilimler kaldırıldı; dönen doku + bulut katmanı + yıldıza göre gün/gece), ⚙ ayarlar paneli (kalite Yüksek/Düşük, DPR sınırı 1/1,5/2/3, sektör ızgarası, performans paneli; `genesis.view`'da kalıcı). Testler: `tests/terrain.test.ts` (8: determinizm ve dilimli=tek geçiş, 6 tohumda 1000+ noktada kenar↔sektör sınıf eşleşmesi, gaz/havasız/çorak paletleri, gizli veri bağımsızlığı, krater yerelliği ve kaydet/yükle kalıcılığı, LOD, önbellek ve kalite). E2E `e2e/art.e2e.mjs` (10 kontrol; masaüstü ve Pixel 7 emülasyonu): doku önbelleği ve kuyruğun boşalması, değişiklik yokken kare başına üretim yok, diskte 178–179 farklı renk (dilim görünümü ~24), kalite ayarı ve kalıcılığı, sayfa hatası yok; sistem/gezegen/yakın zoom ekran görüntüleri.
- Kalan: Görsel kalite gerçek cihazda ve kullanıcı tarafından değerlendirilmedi. Doku üretim süresi gerçek Android'de ölçülmedi (emülasyon: F1.0-05). Yaşayan dünyanın bitki rengi tohumdan seçilir; biyosfer tasarımı GEN-WORLD-02'de. Krater görsel yarıçapı fiziksel değil, abartılı (görsel ölçek, DEC-0014).
- Commit: b0d9c27

### F1.0-03 — Yüzey ve yeraltı sunumu
- Bağımlılık: F1.0-02
- Durum: TAMAMLANDI
- Kabul: Merkezden kenara seçim dilimi yok; seçili sektör kısa kenar yayıyla vurgulanır; isteğe bağlı hata ayıklama sektör katmanı; binalar sektörle döner, gruplanır, zoom'a göre simge; yüzey/yeraltı/yörünge katman denetimleri; kesit görünümü yalnızca istenince. Minimal kazılmış yeraltı yuvası prototipi yalnızca mevcut modelle uyumluysa yapılır: doğrulanmış kazı maliyeti, derinlik/arazi kısıtları, kalıcı durum, bedava bina yok, yüzey ve yeraltı doluluğu ayrımı, sürümlü migrasyon. Uyumlu değilse yalnızca sunum yapılır ve kazı BEKLİYOR işaretlenir.
- Kanıt: TR-013: 119 birim testi, 65/65 UI e2e (masaüstü + Pixel 7 emülasyonu); gerçek v1 kayıt fikstürü migrasyonu; MP bilgi sınırı testi; ekran görüntüleri layers-*.png. DEC-0015.
- Kalan: Gerçek cihaz doğrulaması; yeraltı binalarının ekonomik etkisi (F3, KI-0018); yeraltı birimleri/tüneller (GEN-LAYER-02).
- Commit: 19fcd01

### F1.0-04 — Kalıcı çarpmalar ve yaşayan sistem
- Bağımlılık: F1.0-02, F0-07
- Durum: TAMAMLANDI
- Kabul: Mevcut kraterler organik arazide yerel ve kalıcı geometri olarak çizilir; tekrarlı birikinti veya hasar oluşmaz; çarpışma mantığı korunur; yıldıza göre gece/gündüz, dönüş ve yörünge hareketi; yumuşak kamera geçişleri; görsel ve fiziksel ölçek ayrımı korunur; yeni manevra planlayıcı yok.
- Kanıt: TR-014: 125 birim testi, 68/68 UI e2e; krater 1:1 çizimi (kopya/kayıp yok), yıldıza göre gece/gündüz, kamera uçuşu ve iptal, azaltılmış hareket. DEC-0016.
- Kalan: Gerçek cihazda akıcılık ölçümü; manevra planlayıcı kapsam dışı (F5).
- Commit: e17b4ce

### F1.0-05 — Regresyon ve performans
- Bağımlılık: F1.0-01..04
- Durum: KISMEN
- Kabul: `npm ci`, `verify`, `e2e`, `bench` koşulur; 86 birim ve 21 UI temel kontrolü korunur veya kasıtlı değişiklik belgelenir; yeni testler: doku↔sektör determinizmi, en-boy oranı (yatay/dikey/DPR), tam ekran yedeği, kamera/dokunma eşlemesi, katman seçimi, krater kalıcılığı, kaydet/yükle replay hash'i, MP sahiplik/bilgi sınırı; duraklatma/1×/2×/10×, meteor yükü, yüksek/düşük grafik, bellek ve kare süreleri ölçülür; gerçek ve emüle kanıt ayrı raporlanır; eski kayıtlar yüklenir.
- Kanıt: TR-015: npm ci; verify 126/126; UI e2e 72/72; perf 12 senaryo (duraklatma/1×/2×/10×, meteor yükü, yüksek/düşük, bellek, kare süreleri); bench + doku süreleri; F0'ın 86 birim ve 21 UI kontrolü aynen geçiyor; v1 kaydı yükleniyor; F0↔F1.0 build A/B karşılaştırması. DEC-0017.
- Kalan: Regresyon: CPU 4× telefon emülasyonunda yüksek kalite F0'dan ~%30 yavaş, 10× yoğun meteor altında p95 183 ms (KI-0020); otomatik kalite ile azaltıldı ama giderilmedi. Gerçek Android ve gerçek ağ ölçümü yok (KI-0001).
- Commit: 7b0042f

### F1.0-06 — Teslimat
- Bağımlılık: F1.0-05
- Durum: TAMAMLANDI
- Kabul: `npm ci && npm run build` ile dağıtılabilir statik `dist` (Node ≥ 22.12); Render canlı dalı değiştirilmez; aday dal, commit, build ayarları, ekran görüntüleri ve kısa Android kabul listesi; yedi takip belgesi gerçek kanıtla güncel; merge yok; F1.0'da durulur.
- Kanıt: TR-016: npm ci && npm run build temiz (Node v22.23.5); UI e2e 72/72, verify 126/126; 11 ekran görüntüsü docs/screenshots/F1.0/; STATUS'ta aday dal, build ayarları, Android kabul listesi; 7 belge güncel; merge ve Render dağıtımı yok.
- Kalan: Render dağıtımı kullanıcı onayı bekliyor; gerçek Android kabulü (STATUS listesi) yapılmadı.
- Commit: e8c9b3c

---

## F2.0 — Teknik temel kapanışı + tür ve ana gezegen dikey dilimi

Kaynak: [F2.0](prompts/F2.0.md) · Öncelik: [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) paket 0 (teknik temel kapanışı) ve paket 2'nin ilk dilimi (pregame/tür/dünya üretimi) · Dal: `claude/inspiring-archimedes-ote1wf` (F1.0 üzerine). `F2.0-xx` paket kimlikleri F2 faz backlog kimliklerinden (`F2-xx`) ayrıdır (DEC-0018). Eşleşme: F2-01 (anatomi, kısmen), F2-02 (biyokimya/çözücü/metabolizma/habitat), F2-04 (puan sistemi, fantezi kapalı), F1-01/F1-02 (ana gezegen fiziği, kısmen), GEN-BIO-01..05, GEN-WORLD-01/02/04/08, GEN-START-01 (kısmen). Kapsam dışı: serbest göç, çok türlü nüfus, araştırma ağaçları, şirketler, din, savaş, araç tasarımı, şablon paylaşımı.

### F2.0-00 — Kapsam, ek entegrasyonu ve F1.0 doğrulaması
- Bağımlılık: F1.0
- Durum: TAMAMLANDI
- Kabul: Çalışma ağacı ve dal denetlendi; main'deki DESIGN_ADDENDUM_07..14, DESIGN_DISCIPLINARY_RESEARCH, DESIGN_NONLINEAR_PROGRESSION ve ROADMAP_PRIORITY_V2 merge olmadan dosya olarak alındı; 23 yeni GEN kimliği üç belgede (otomatik testle denetlenir); paket talimatı docs/prompts/F2.0.md; F1.0 raporlarının kodla uyuşması (kayıt sürümü 2, KI-0020) doğrulandı; varsayımlar DEC-0018'de.
- Kanıt: Ekler ve ROADMAP_PRIORITY_V2 dosya olarak alındı (main STATUS alınmadı); 64 GEN kimliği MASTER_DESIGN §2.5, ROADMAP ve STATUS'ta; F2.0 görev blokları; docs/prompts/F2.0.md; DEC-0018; ROADMAP_PRIORITY_V2 dal uzlaştırması. `tests/docs.test.ts` 64 kimliği ve F2.0 durum eşleşmesini denetler. F1.0 doğrulaması: kayıt v2/şema 2/protokol 2 kodda, KI-0020 kodda doğrulandı.
- Kalan: —
- Commit: 56bdc71

### F2.0-01 — Dönüş yönü (saat yönü / tersi)
- Bağımlılık: F2.0-00, F0-03
- Durum: TAMAMLANDI
- Kabul: Gezegen eksen dönüşü tohumdan deterministik olarak saat yönünde veya tersinde; uydu yörünge yönü ayrı kavram; gece/gündüz, sektörler, binalar ve yüzey birimleri dönüşe uyar; aynı tohum + komut günlüğü + kaydet/yükle aynı sonucu verir (iki yön için testli); eski kayıtlar açık migrasyonla mevcut yönü korur; büyük fizik yeniden yazımı yok.
- Kanıt: TR-018, DEC-0020: `Body.spin` ±1 ayrı tohum akışından (diğer değerler F1.0 ile aynı, hash testli); uydular yörüngeye kilitli +1, yörüngeler ilerleyen (ayrı kavram); `rotationAt` tek kaynak (koordinat, çarpma, bina, birim, gece/gündüz, bulut); iki yön için determinizm, replay ve kaydet/yükle testleri; kayıt v3 migrasyonu gerçek F1.0 (v2) ve F0 (v1) kayıtlarıyla testli; protokol 3; ayrıntı panelinde yön.
- Kalan: Ters yörüngeli uydular kapsam dışı (DEC-0020).
- Commit: d52abc6

### F2.0-02 — KI-0020 mobil performans regresyonu
- Bağımlılık: F1.0-05
- Durum: KISMEN
- Kabul: Aynı iş yüküyle ölçüm ve darboğaz tespiti; en küçük güvenli çözüm (çarpma çevresinde yerel doku güncellemesi, karelere dağıtma veya önbellek); F0 ve aday aynı yapılandırma, süre ve iş yüküyle karşılaştırılır; yük farklıysa doğrudan FPS kıyaslanmaz; otomatik/yüksek/düşük kalite ve görsel doğruluk korunur; emülasyon sonucu emülasyon olarak yazılır; düzelmezse KI açık kalır.
- Kanıt: TR-017 (aynı iş yükü A/B, emülasyon CPU 4×): darboğaz ölçüldü (çarpma başına tam doku+bulut üretimi, 16k piksellik adımlar); DEC-0019 yerel yama + bulut imzası + ~1k piksellik dilimler. 10× yoğun meteorda (aynı 60 çarpma) F1.0 10,4 → aday 18,6 FPS, p95 150 → 83 ms; F0 23,6. Çarpmasız 1×: F0 27,5, F1.0 20,7, aday 20,5 (değişmedi). Yamanın tam üretimle piksel eşitliği gerçek çarpmalarla test edildi (`tests/terrain.test.ts`). Otomatik/yüksek/düşük kalite değişmedi.
- Kalan: Çarpmasız çizimde yazılım rasterı maliyeti (F0'dan ~%25 yavaş) ve yoğun çarpmada F0 ile kalan fark; gerçek Android ölçümü yok. KI-0020 açık.
- Commit: e5c9d4e

### F2.0-03 — Tür modeli ve oyun etkileri
- Bağımlılık: F2.0-00
- Durum: KISMEN
- Kabul: Modüler anatomi yuvaları/komponentleri; tasarım belgelerindeki dört biyokimya (karbon; silisyum, karbon-silisyum melez ve bor SPEKÜLATİF etiketli), çözücüler (su/amonyak/metan/formamid) ve habitatlar (kara/su/amfibi/yeraltı); yeni kimyasal sınıf yok; kanat bir hareket yeteneğidir; sentetik tür yok; az sayıda okunabilir oyun etkisi (çevre/besin toleransı, hareket, dayanıklılık, üretim); isteğe bağlı puan bütçesi (F2-04) ve olumlu/olumsuz özellikler (GEN-BIO-05); fantezi seçenekleri kapalı; doğrulama ve testler.
- Kanıt: TR-019, DEC-0021: `species.ts` (4 biyokimya, 4 çözücü, 3 metabolizma [varsayım], 4 yaşam alanı, 5 anatomi yuvası, 9 pasif özellik, puan bütçesi 6, fantastik kapalı); `speciesRules.ts` etkileri: hareket (sucul/kanatlı/amfibik), inşa yeri, inşa/kazı maliyeti, çarpma kaybı, birim hızı; nötr tür F1.0 ile birebir (hash testli). `tests/species.test.ts`.
- Kalan: Besin ihtiyacının simülasyon etkisi yok (F3-07, KI-0022); sıcaklık toleransı yalnızca rahat aralık/özet; tür görünümü (beden çizimi) yok, yalnızca renk; bilinç ekseni yok.
- Commit: 4040c62

### F2.0-04 — Uyumlu ana gezegen ve biyosfer
- Bağımlılık: F2.0-03, F1-01, F1-02
- Durum: KISMEN
- Kabul: Ana gezegen sıcaklığı, sıvısı, atmosferi ve biyomları türün biyokimyası/çözücüsü/metabolizması/habitatına göre üretilir; yıldız uzaklığı, atmosfer ve gezegen özellikleri modelde kullanılır; herkese Dünya benzeri gezegen verilmez; bitki/hayvan benzeri yaşam ve denizler biyokimyaya uygun renk ve sınıfta; organik görünüm bilinen simülasyon verisinden türer, gizli bilgi sızmaz; arayüzde yaşanabilirlik, besin, ciddi riskler ve başlangıç zorluğu özeti; kusurlu uyumda başlatma engellenmez, risk gösterilir; mevcut kaynak seti ve basit besin kategorileri.
- Kanıt: TR-019, DEC-0021: `environment.ts` basit iklim (ışıklılık, uzaklık, albedo, sera, basınç, sıvı); uygun ana gezegen yörünge yuvası + sera etkisi türe göre (her çözücü için rahat aralıkta, testli); yerli yaşam biyokimyası; `assess` yaşanabilirlik/besin/risk/engel/zorluk; deniz ve bitki örtüsü rengi sıvı/biyokimyaya göre, gizli yaşam çizilmez (terrain testleri).
- Kalan: Biyom haritası, flora/fauna ve besin ağı yok (GEN-WORLD-02); mevsim, jeotermal ve gelgit ısınması yok; ana gezegen dışındaki gövdelerin sera etkisi atmosfer kalınlığından kaba tahmin (KI-0023).
- Commit: 4040c62, b95b12b

### F2.0-05 — YZ türleri ve başlangıçları
- Bağımlılık: F2.0-04
- Durum: KISMEN
- Kabul: YZ türleri aynı uyum kurallarıyla tohumdan deterministik üretilir (GEN-WORLD-08); kendi biyolojilerine uygun gövdede başlar; uygun gövde yoksa sınırlı yeniden üretim/yedek, sonra açık oluşturma hatası; geçersiz başlangıç yok; YZ ekonomi/askerî davranışı yok.
- Kanıt: TR-019, DEC-0021: `startgen.ts` ayrı `ai-species` akışı; önce gövde sonra uyumlu tür; 20 deneme, ana gezegen yedeği, açık `StartGenerationError`; 40 tohum × 3 YZ: hiçbiri yaşayamayacağı gövdede başlamıyor; aynı tohum aynı tür/gezegen/YZ; projeksiyon diğer türleri gizliyor.
- Kalan: YZ davranışı (ekonomi, ordu, genişleme) yok (F6, KI-0024); temel kaynak ve yerçekimi uygunluğu yalnızca risk olarak.
- Commit: 4040c62

### F2.0-06 — Tür şablonları ve kayıt migrasyonu
- Bağımlılık: F2.0-03
- Durum: TAMAMLANDI
- Kabul: Tür şablonları yerel olarak kaydedilir/yüklenir; sürümlüdür; eksik/geçersiz veri reddedilir; dünya kaydına eklenen alanlar için açık ve testli migrasyon (eski F0 v1 ve F1.0 v2 kayıtları yüklenir); paylaşım/dışa aktarma yok.
- Kanıt: TR-019, TR-020, DEC-0021/0022: `speciesTemplate.ts` (genesis-species v1, kanonik, localStorage) kaydet/listele/yükle/sil; bozuk JSON, yabancı biçim, yeni sürüm, bilinmeyen alan, geçersiz tasarım reddediliyor; kayıt v4 migrasyonu: F0 v1 ve F1.0 v2 gerçek kayıtları yükleniyor ve eski kodun hash'iyle devam ediyor; tür dünyaları replay ve kaydet/yükle ile aynı hash.
- Kalan: Paylaşım/dışa aktarma kapsam dışı.
- Commit: ef46b6a, 4040c62

### F2.0-07 — Pregame arayüzü
- Bağımlılık: F2.0-03, F2.0-04, F2.0-06
- Durum: KISMEN
- Kabul: Küçük ekranda ve Android yatay görünümde çakışmasız tür oluşturma adımı; tür özellikleri ve dönüş yönü açıklamalı; editör değişince uyum özeti ve gezegen önizlemesi güncellenir; şablon kaydet/yükle; başlatma; katmanlar, kayıt/yükleme, tohum, meteorlar ve F1.0 organik görünüm bozulmaz; e2e (yatay görünüm, etkileşim).
- Kanıt: TR-020, DEC-0022: `pregame.ts` (Biyoloji/Anatomi/Özellikler/Dünya), önizleme = başlayacak dünya, dönüş oku ve açıklaması, uyum özeti, şablonlar, ikinci onaylı yaşanamaz dünya; e2e (Pixel 7 yatay ve 640×360 emülasyon + masaüstü): 21/21; tam UI e2e 94/94.
- Kalan: Gerçek Android cihazda denenmedi (KI-0001); tür bedeni görsel önizlemesi yok (yalnızca renk); sistem/gezegen editörü yok.
- Commit: e0d0b3c

### F2.0-08 — Regresyon ve teslim
- Bağımlılık: F2.0-01..07
- Durum: KISMEN
- Kabul: Paket sonunda bir kez: npm ci, npm run verify, ilgili UI e2e, npm run bench ve anlamlı performans senaryoları; gerekli yeni regresyonlar (iki dönüş yönü save/load/replay, uyum doğrulaması, aynı tohum aynı tür/gezegen/YZ, şablon kaydet/yükle ve bozuk şablon reddi, eski kayıt migrasyonu, pregame yatay e2e); gerçek cihaz/emülasyon/Node ayrımı; belgeler güncel; merge ve dağıtım yok; F2.0'da durulur.
- Kanıt: TR-021: npm ci; npm run verify GEÇTİ (166 test); UI e2e 94/94 (emülasyon); bench + d52abc6 ile sıralı A/B (fark gürültüde); performans A/B F0/F1.0/F2.0 (emülasyon CPU 4×): 10× meteor 23,1/11,5/18,9 FPS, 1× 20,7/13,8/16,4. Gerekli regresyonların hepsi otomatik testte (TR-018..020).
- Kalan: Gerçek Android ölçümü ve etkileşim denemesi yok (KI-0001); KI-0020 açık; perf.e2e tam matrisi yeniden koşulmadı.
- Commit: 1e85946

---

## F2.1 — Yaşayan tür, organik arazi, kamera ve oynanabilir başlangıç

Kaynak: [F2.1](prompts/F2.1.md) · İnceleme: [reviews/F2.0](reviews/F2.0.md) · Rapor: [reports/F2.1](reports/F2.1.md). `F2.1-xx` paket kimlikleridir; faz ve GEN kimliklerinin yerine geçmez (DEC-0018).

### F2.1-00 — Çalışma alanı, belge entegrasyonu ve kimlik eşlemesi
- Bağımlılık: F2.0
- Eşleme: F2.0-*, DEC-0018
- Durum: TAMAMLANDI
- Kabul: Dal/HEAD/rapor doğrulaması; main'deki F2.1 talimatı, ROADMAP_PRIORITY_V2, reviews/F2.0, DESIGN_BIOSPHERE_VISUALS, DESIGN_UI_VISUAL_DIRECTION, DESIGN_MENU_REFERENCE, references/*.png ve DEVELOPMENT_REPORTING merge olmadan dosya olarak alınır; F2.1 görevleri mevcut F/GEN/KI kimlikleriyle eşlenir; dağıtım durumu düzeltilir.
- Kanıt: main'den dosya olarak alınan F2.1 belgeleri; görev planı; docs.test GEN kapsaması
- Kalan: —
- Commit: 3fa5fee

### F2.1-01 — Tür veri modeli, anatomik esneklik ve biyoloji
- Bağımlılık: F2.1-00, F2.0-03
- Eşleme: GEN-BIO-01..05, GEN-WORLD-01, KI-0021, KI-0022
- Durum: TAMAMLANDI
- Kabul: Baz ve çözücü için ölçülebilir avantaj/bedel; heterotrof beslenme alt seçimi; gövde planına göre sınırlı organ sayısı/boyutu/biçimi; habitat ile hareket ayrımı (sucul tür karaya çıkamaz, amfibik yalnızca uygun hareketle); oyuncu ve YZ ile yetkili komutta aynı kural; şablon v2 ve v1 dönüşümü; kayıt migrasyonu.
- Kanıt: f21sim.test (9 model testi), species.test, pregame e2e; DEC-0023; şablon v2
- Kalan: Denge oyun testi; bilinç ekseni (KI-0021)
- Commit: 30921c7

### F2.1-02 — Özgün prosedürel canlı görseli ve animasyon temeli
- Bağımlılık: F2.1-01
- Eşleme: GEN-ART-01..03, GEN-BIO-01..04, KI-0021
- Durum: KISMEN
- Kabul: Kodla üretilen 2.5D katmanlı canlı (hacim, ışık, gölge, desen); baza göre materyal/geometri ailesi; organ sayısı/biçimi anında önizlemede; döndürülebilir açı; veri temelli idle/yürüme/yüzme/uçma fazları; oyun içi birimlerde aynı profilden hafif silüet ve önbellek.
- Kanıt: creature.test (6), galeri görüntüsü 02, pregame e2e canlı yeniden çizim; DEC-0026
- Kalan: Stilize; kullanıcı ve gerçek cihaz değerlendirmesi yok (KI-0025)
- Commit: 830d9b3

### F2.1-03 — Fiziksel engebeli gezegen ve deniz tabanı
- Bağımlılık: F2.1-00, F1.0-02
- Eşleme: GEN-WORLD-07, GEN-ECO-05, GEN-EXP-01
- Durum: TAMAMLANDI
- Kabul: Açıya göre katı zemin yarıçapı profili (dağ, vadi, kıyı, hendek, deniz tabanı) ve ayrı sıvı yüzeyi; tek arazi sorgusu (çizim, seçim, ankraj, meteor); bilinen deniz tabanı katmanı, bilinmeyen gizli; uzak LOD.
- Kanıt: terrainQuery.test (7), ui e2e katman/kazı, görüntü 03; DEC-0025
- Kalan: Gerçek cihazda görülmedi (KI-0001)
- Commit: 210b334, a3f6eb0

### F2.1-04 — Gezegen kamerası: çift dokunma takibi ve iki sürükleme bölgesi
- Bağımlılık: F1.0-04
- Eşleme: F1.0-04, ROADMAP_PRIORITY_V2 paket 1
- Durum: TAMAMLANDI
- Kabul: Çift tık/dokunma gövdeye göre takip (merkez + görünen yüzey açısı); yakın bölgede sürükleme açısal ofset, uzak bölgede kilit bırakıp serbest kaydırma (zoom değişmez); pinch/tekerlek ayrı; uzun basma ayrıntı; kamera simülasyon hash'ini değiştirmez.
- Kanıt: camera.test kilit (1/5/10×, gezegen+uydu, iki dönüş yönü), ui e2e yakın/uzak sürükleme; DEC-0025
- Kalan: Gerçek dokunmatik doğrulama yok (KI-0001)
- Commit: 210b334

### F2.1-05 — Uyumlu ana gezegen, yerli biyosfer ve YZ başlangıçları
- Bağımlılık: F2.1-01
- Eşleme: GEN-WORLD-01..05/08, GEN-BIO, KI-0023, KI-0024
- Durum: TAMAMLANDI
- Kabul: Yerli biyokimya ve besin uyumu oyuncu ve YZ için aynı; yerli yaşam sahip değişince değişmez; prosedürel flora aileleri; az sayıda bölgesel fauna profili; bilinmeyen biyosfer sızmaz.
- Kanıt: f21sim (YZ uyumu, yedek, flora), creature.test biyota bilgi sınırı
- Kalan: Biyom haritası yok; fauna yalnızca görsel rol (KI-0023)
- Commit: 30921c7, 830d9b3

### F2.1-06 — Tarımsal başlangıç, besin/çözücü döngüsü ve yerel keşif
- Bağımlılık: F2.1-01, F2.1-05
- Eşleme: GEN-START-01, GEN-ECO-01/05, GEN-WORLD-02, GEN-EXP-01, KI-0016, KI-0022
- Durum: KISMEN
- Kabul: Normal yeni oyunda demo araç/uydu yok; türe uygun başlangıç stokları; nüfusa bağlı besin ve yaşam sıvısı üretim/tüketimi, kıtlık ve toparlanma; bölgesel flora örtüsü ve yenilenme; habitatına uygun keşif birimi ve devlet başına sektör bilgisi; projeksiyon sızıntısız.
- Kanıt: f21sim: başlangıç, 4 tür × 3 gün, kıtlık/toparlanma, pompa, hasat, keşif, sis, v3/v4 kayıt; DEC-0024
- Kalan: İş atamalı işçi simülasyonu yok; YZ keşif yapmıyor; av/hayvancılık soyut (F3/F4)
- Commit: 30921c7, c08090c

### F2.1-07 — Ana menü ve üç sütunlu pregame
- Bağımlılık: F2.1-02, F2.1-05
- Eşleme: GEN-ART-01, DESIGN_MENU_REFERENCE, DESIGN_UI_VISUAL_DIRECTION
- Durum: KISMEN
- Kabul: Antrasit/kehribar görsel dil; Yeni Oyun, Devam Et, Çok Oyunculu (henüz yok), Ayarlar, tam ekran; pregame sol sekmeli kartlar, ortada canlı, sağda dünya ve kısa özet; mevcut tüm seçenekler korunur; seed bağlantısı geriye uyumlu.
- Kanıt: pregame e2e 28/28 (menü 3 boyut, üç sütun, canlı yeniden çizim, geri al, menüye dön); görüntüler 01/04/05
- Kalan: Gerçek Android ve kullanıcı beğenisi yok (KI-0001, KI-0025)
- Commit: 7ca658c, be887f3

### F2.1-08 — Performans ve teknik bütünleştirme
- Bağımlılık: F2.1-02..07
- Eşleme: KI-0020, KI-0001, F2.0-02
- Durum: KISMEN
- Kabul: Yeni görsellerin maliyeti ölçülür; önbellek anahtarı/LRU; F2.0 ile aynı iş yükünde 1× ve 10× karşılaştırma; kayıt/protokol sürümü ve migrasyon, eski hash amaçları korunur.
- Kanıt: A/B 4 yapı × 3 koşu × 2 senaryo; aydınlatma gerilemesi bulundu ve düzeltildi (TR-023)
- Kalan: KI-0020 ve KI-0001 açık
- Commit: a3f6eb0, 6bd69b8

### F2.1-09 — Verimli doğrulama ve gerçek kabul
- Bağımlılık: F2.1-01..08
- Eşleme: REQ-W
- Durum: KISMEN
- Kabul: Hedefli testler; paket sonunda bir kez npm run verify, UI e2e + yeni senaryolar, bench ve karşılaştırmalı performans; emülasyon/gerçek cihaz ayrımı; manuel kabul listesi.
- Kanıt: npm run verify + UI e2e (TR-024)
- Kalan: Gerçek cihaz/ağ yok
- Commit: 6bd69b8 (test edilen kod)

### F2.1-10 — Ayrıntılı rapor, commit, push ve dur
- Bağımlılık: F2.1-09
- Eşleme: DEVELOPMENT_REPORTING
- Durum: TAMAMLANDI
- Kabul: docs/reports/F2.1.md (DEVELOPMENT_REPORTING) ve tutarlı izleme belgeleri; push; merge/deploy yok.
- Kanıt: docs/reports/F2.1.md ve izleme belgeleri
- Kalan: —
- Commit: rapor commit'i

## F3.0 — Yaşayan nüfus, iş gücü, yerli ekoloji ve sürdürülebilir başlangıç

Kaynak: [F3.0](prompts/F3.0.md) · Öncelik: [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) paket 3 · Rapor: [reports/F3.0](reports/F3.0.md). `F3.0-xx` paket kimlikleridir; F3-xx ekonomi backlog kimliklerinin yerine geçmez (DEC-0018). Kapsam dışı (backlog'da kalır): tam HUD yenilemesi ve 3D/Babylon denemesi (kullanıcı HUD seçimi bekleniyor), sürükle-bırak omurga editörü, mimari şablonlar, araç tasarımı, araştırma, din, şirketler, savaş/uzay, türlerarası göç.

### F3.0-00 — Başlangıç, kapsam ve izlenebilirlik
- Bağımlılık: F2.1
- Eşleme: DEC-0018, DEVELOPMENT_REPORTING
- Durum: TAMAMLANDI
- Kabul: Dal/HEAD/rapor doğrulaması; main'deki F3.0 talimatı ve güncellenen tasarım belgeleri merge olmadan dosya olarak alınır; görevler F/GEN/KI kimlikleriyle eşlenir; kapsam dışı işler (HUD yenilemesi, 3D, mimari, araştırma, din, savaş/uzay, göç) backlog'da kalır.
- Kanıt: main'den dosya olarak alınan prompts/F3.0, DESIGN_BIOSPHERE_VISUALS ve DESIGN_MENU_REFERENCE güncellemeleri, ROADMAP_PRIORITY_V2 yeni bölümleri (dal uzlaştırması korundu), main'deki farklı F2.0 talimatı prompts/F2.0-main.md olarak; görev planı; docs.test
- Kalan: —
- Commit: 01a7577

### F3.0-01 — Nüfus defteri, gerçek başlangıç sayısı ve yerel yaşam stokları
- Bağımlılık: F3.0-00, F2.1-06
- Eşleme: F2-08, F3-01, GEN-ECO-01, GEN-START-01, KI-0022
- Durum: TAMAMLANDI
- Kabul: Sektör nüfusu tek doğruluk kaynağı; devlet+gövde başına yerel stok (koloni); seçilen başlangıç nüfusu sessizce azaltılmaz, gezegen kapsamı o gezegenin devletleri arasında bölünür, geçersiz kombinasyon açık uyarı; çalışabilir/bağımlı oran; deterministik kalan dağıtımı; stoklar ışınlanmaz, negatif olmaz.
- Kanıt: TR-025 (S1, S5, S6); `startPopulations` (devlet/gezegen kapsamı, alt sınırda açık hata); devlet+gövde başına `colonies` defteri; pregame kapsam çipleri ve kırpma uyarısı; DEC-0027
- Kalan: Aynı gövde içi lojistik soyut (tek koloni deposu); gerçek nakliye F4
- Commit: bece4c3, ae32e46, 269e98b

### F3.0-02 — İş gücü, iş kategorileri ve otomasyon
- Bağımlılık: F3.0-01
- Eşleme: F3-12 (işçi kısmı), F6-02 (otomasyon kancası), GEN-START-01, KI-0022
- Durum: TAMAMLANDI
- Kabul: Bina başına çalışan ihtiyacı ve üretime gerçek etkisi; az sayıda iş kategorisi; otomatik / öncelikli / elle hedef modu yetkili komutla; saatlik, salınımsız, deterministik dağılım; eksik işçi, çözücü yok, habitat uygunsuz, depo dolu nedenleri ayrı.
- Kanıt: TR-025 (S4, S6); `BUILDING_JOBS`, 4 iş kategorisi + serbest; otomatik/öncelikli/elle komutu; saatlik %20 adım; nedenler (işçi eksik, çözücü yok, habitat uygunsuz, depo dolu)
- Kalan: Dağılım koloni düzeyinde, bölge seçimi yok; F4 rezervasyon API'si yalnız temel (KI-0027)
- Commit: bece4c3, ae32e46

### F3.0-03 — Sağlık, refah, üreme ve krizler
- Bağımlılık: F3.0-01, F3.0-02
- Eşleme: F2-03 (üreme), F2-08, F4-07 (refah), F4-09 (kıtlık krizi), KI-0022
- Durum: TAMAMLANDI
- Kabul: Sağlık ve refah ayrı neden listesiyle; refahın iş verimi ve nüfus eğilimine gerçek etkisi; yaşam döngüsü profilleri gerçek büyümeye bağlı; besin/konut sınırlı büyüme; etçil/hepçil için seyrek, histerezisli, engellenebilir kıtlık krizi; otçul aşırı hasat uyarısı.
- Kanıt: TR-025 (S2, S3); sağlık ve refah neden listesi, verim = 800 + refah/5; yaşam döngüsü (yavaş/dengeli/hızlı) gerçek büyüme ve çalışan oranı; histerezisli, engellenebilir kıtlık krizi; otçul aşırı hasat uyarısı
- Kalan: Hive/sentetik refah yok; denge oynanarak doğrulanmadı (KI-0029)
- Commit: bece4c3, ae32e46

### F3.0-04 — Ekoloji: biyom, flora, fauna ve besin yolları
- Bağımlılık: F3.0-01
- Eşleme: F3-07, F4-08, F4-09 (çölleşme), GEN-ECO-05, KI-0023
- Durum: TAMAMLANDI
- Kabul: Bölgesel biyomlar yerli iklim/zemin/sıvıdan; flora biyokütlesi, kalıcı bozulma ve yavaş iyileşme; bölgesel fauna stoku ve av/balıkçılığın gerçek etkisi; sürdürülebilir/agresif/koruma/restorasyon; besin yolu metabolizma, habitat ve çözücüye göre farklı; çift sayım yok.
- Kanıt: TR-025 (S7, S11); 8 biyom; sektör flora/fauna/toprak stokları; sürdürülebilir/agresif/koruma/restorasyon (iş gücüyle); metabolizma ve habitata göre besin yolları; DEC-0028
- Kalan: Hayvancılık/akuakültür ayrı bina değil (çiftlik yolu); tam tarifler F4
- Commit: bece4c3, ae32e46

### F3.0-05 — Baz/çözücü/habitat: stratejik kimlik
- Bağımlılık: F3.0-04
- Eşleme: GEN-BIO-01..04, GEN-WORLD-01, KI-0021
- Durum: TAMAMLANDI
- Kabul: Merkezi veri tablosu; baz, çözücü, metabolizma ve habitat bağımsız katman; katlanan bonus yok; pregame'de en çok 3 güçlü/3 zayıf etki gerçek veriden; temsili eşlenik başlangıç karşılaştırması.
- Kanıt: TR-025 (S2, kimlik tablosu); `identity.ts` merkezi tablo, katlanmayan katmanlar; pregame en çok 3 güçlü/3 zayıf; 7 temsili tür 30 gün
- Kalan: Nihai denge ilan edilmedi (KI-0029); fırlatma erişimi dezavantajı F4/F7
- Commit: a527796, 269e98b

### F3.0-06 — Yerel hava, çevre ve görsel geri bildirim
- Bağımlılık: F3.0-04
- Eşleme: F1-04 (gece/gündüz kısmı), KI-0023, KI-0025
- Durum: KISMEN
- Kabul: Seyrek, deterministik bölgesel hava; atmosfersiz dünyada bulut/yağış yok; flora yenilenmesi, iş verimi ve tür toleransına hafif gerçek etki; yağış türün değil gezegenin sıvısı; yakın zoom hava ve flora durumu görseli, LOD; bilgi sızıntısı yok.
- Kanıt: TR-025 (S8), TR-026; bölgesel deterministik hava (gündüz/gece sıcaklığı, fırtına/yağış/sis/toz), atmosfersizde yok, yağış gezegenin sıvısı; ışık/yenilenme/iş etkisi; yakın zoom hava bantları ve yağış çizgileri, bozulmuş toprak tonu, düşük faunada gizleme; kalite LOD, hash değişmez
- Kalan: Baz/çözücüye göre flora şekil/doku farkı yok; rüzgâr hareketi yok; kullanıcı görsel değerlendirmesi yok (KI-0025); uydu güneş yönü yaklaşık (KI-0028)
- Commit: e869df9

### F3.0-07 — YZ'nin ortak araçları ve mobil isimlendirme
- Bağımlılık: F3.0-02, F3.0-04
- Eşleme: GEN-AI-01, GEN-WORLD-08, F6-01 (kısmi), KI-0024
- Durum: TAMAMLANDI
- Kabul: YZ aynı komutlarla iş/hasat/keşif ve sınırlı inşa kararları; seyrek, bütçeli, deterministik; bilinmeyen bilgi ve bedava kaynak yok. Ad alanları yanında klavye açmayan zar; ad sicili, normalizasyon, deterministik çakışma çözümü; eski kayıtta açık uyarı.
- Kanıt: TR-025 (S9); YZ aynı komutlarla iş/hasat/kriz/keşif/sınırlı inşa (6 saatte bir, bütçeli, kişilik kancası); klavye açmayan zar; `NameRegistry`, normalizasyon, II/III çözümü; eski kayıtta uyarı
- Kalan: Çok oyunculuda insana devredilen devlette YZ sürüyor (KI-0026)
- Commit: bece4c3, e869df9

### F3.0-08 — Oynanabilir arayüz, kayıt ve bilgi güvenliği
- Bağımlılık: F3.0-01..07
- Eşleme: F0-04, F0-08, KI-0016, KI-0019
- Durum: KISMEN
- Kabul: Kompakt Nüfus/Yaşam paneli ve sektör ekoloji ayrıntısı; kayıt v6/şema 6/protokol 6, v1–v5 fixture'ları ve toplamı koruyan stok dönüşümü; projeksiyonda yabancı ekoloji/stok gizli; yetkisiz ve bozuk komut testleri.
- Kanıt: TR-025 (S10, S11), TR-026; Nüfus/Yaşam paneli + sektör ekoloji ayrıntısı; kayıt v6/şema 6/protokol 6; gerçek F2.1 v5 fixture'ları (toplam korunur); projeksiyon gizliliği; yetkisiz/bozuk komut testleri
- Kalan: Gerçek ağ ve gerçek Android yok; uzun basma ayrıntısı yok; tam HUD kullanıcı seçimini bekliyor
- Commit: bece4c3, ae32e46, d243af6, 30d758d

### F3.0-09 — Performans, test ve kabul
- Bağımlılık: F3.0-08
- Eşleme: KI-0020, KI-0001
- Durum: KISMEN
- Kabul: F2.1 ve F3.0 aynı iş yükünde 1×, 10× meteor ve 500k/çok bölgeli yakın görünüm; hedefli testler, son kodda bir kez verify + UI e2e; senaryo sayıları; birkaç ekran görüntüsü (640×360 dahil).
- Kanıt: TR-025, TR-026, TR-027; F2.1↔F3.0 A/B (1×, 10× meteor, 500k yakın) 3 tekrar, gerileme yok; verify + UI e2e son kodda; 12 senaryo grubu; ekran görüntüleri (640×360 dahil)
- Kalan: Yalnız emülasyon, gerçek cihaz yok (KI-0001); KI-0020 açık; A/B d243af6'da ölçüldü
- Commit: d243af6, 269e98b, 30d758d

### F3.0-10 — Teslimat ve takip
- Bağımlılık: F3.0-09
- Eşleme: DEVELOPMENT_REPORTING
- Durum: TAMAMLANDI
- Kabul: docs/reports/F3.0.md; izleme belgeleri; push; merge/deploy yok; F3.0 sonunda dur, HUD seçimini bekle.
- Kanıt: reports/F3.0; izleme belgeleri güncellendi; push; merge/deploy yok
- Kalan: HUD seçimi ve F4 bekleniyor
- Commit: rapor commit'i

---

## GEN — Tasarım ekleri (DESIGN_ADDENDUM_01..14)

Durumlar uygulama kanıtına göredir; bir paket kısmen karşıladığında KISMEN olur. Ayrıntılı tanım MASTER_DESIGN §2.5'te, çakışma çözümleri §2.7 ve DEC-0012'de. Kabul kriterleri, eşlenen faz başladığında ayrıntılandırılır (her ekin "Acceptance" paragrafı esas alınır).

| ID | Ek | Görev (kısa) | Bağımlılık | Eşlenen faz görevi | Durum |
|---|---|---|---|---|---|
| GEN-DESIGN-01 | 07 | Oyun öncelikli, bilimden esinlenen strateji | — | Tümü (kesişen ilke) | BEKLİYOR |
| GEN-START-01 | 12 | Örgütlü erken tarım uygarlığı başlangıcı (mağara/tarih öncesi veya sanayi/uzay çağı değil): küçük yaşayabilir yerleşim, temel konut, türe uygun besin üretimi, çıkarım, depo, yönetim, işçiler, temel askeri güç | GEN-WORLD-01, GEN-BIO-01 | F2-08, F3-12, F2.0-04 | KISMEN |
| GEN-BIO-01 | 01 | Karbon tabanlı biyokimya | F1-02, GEN-WORLD-04 | F2-01, F2-02, F2-03 | KISMEN |
| GEN-BIO-02 | 01 | Silisyum tabanlı biyokimya (SPEKÜLATİF etiketli) | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-03 | 01 | Karbon-silisyum melez biyokimya (SPEKÜLATİF etiketli) | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-04 | 01 | Bor tabanlı biyokimya (SPEKÜLATİF) | GEN-BIO-01 | F2-02 | KISMEN |
| GEN-BIO-05 | 07 | Oyun öncesi editörde isteğe bağlı basit olumlu/olumsuz pasif tür özellikleri | GEN-BIO-01, F2-04 | F2-04, F2.0-03 | KISMEN |
| GEN-WORLD-01 | 01 | Tür ↔ anagezegen iki yönlü uyumluluk | GEN-BIO-01..04, GEN-WORLD-04 | F1-01, F1-02, F2-02 | KISMEN |
| GEN-WORLD-02 | 01 | Tohumlu yerli flora/fauna/mikroplar ve besin ağları | GEN-WORLD-01 | F4-08, F1-03 | KISMEN |
| GEN-WORLD-03 | 01 | Deterministik üretim ve kayıt kalıcılığı | GEN-WORLD-01, GEN-WORLD-02, F0-04 | F1-01, F1-09 | KISMEN |
| GEN-WORLD-04 | 02 | Yıldız parlaklığı, yörünge mesafesi, atmosfer, basınç, sıcaklık ve çözücü uyumu birlikte üretilir | F1-01 | F1-01, F1-02 | KISMEN |
| GEN-WORLD-05 | 06 | Her gövde yaşanabilir veya zengin değil: çorak aylar, kayalık dünyalar, katı yüzeysiz gaz devleri, buz dünyaları, isteğe bağlı dağınık gaz/toz bölgeleri (gezegen değil) | GEN-WORLD-04 | F1-01, F1-02, F1-08 | BEKLİYOR |
| GEN-WORLD-06 | 09 | Fiziksel yarıçap, kullanılabilir arazi, katman ve altyapıyla ölçeklenen büyük gezegen inşa kapasitesi | F1-02, GEN-BLD-04 | F3-12, F9-01 | KISMEN |
| GEN-WORLD-07 | 10 | Çevre boyunca tohumlu fiziksel arazi profili: dağ, tepe, vadi, ova, kumsal, sığ deniz, derin okyanus, hendek ve uygun yerde mağara | F1-03, F1.0-02 | F1-03, F9-01 | KISMEN |
| GEN-WORLD-08 | 12 | YZ türü/anagezegeni oyuncuyla aynı uyumluluk kurallarıyla tohumlu birlikte üretilir (atmosfer, basınç, sıcaklık, çözücü, habitat, besin, enerji, yerçekimi, temel kaynaklar) | GEN-WORLD-01, GEN-BIO-01 | F2-02, F6-01, F2.0-05 | KISMEN |
| GEN-ECO-01 | 01 | Su ve diğer çözücüler, gazlar ve besinler fiziksel yerel kaynaklardır: taşıma, depolama, geri dönüşüm ve kıtlık var | F3-01, GEN-ECO-03 | F3-01, F3-07, F3-09, F3-13 | KISMEN |
| GEN-ECO-02 | 01 | Bağımsız şirketler yalnızca geç oyunda (erişilebilir gezegenler arası iletişim, lojistik ve ticaretten sonra), isteğe bağlı politika ve uyumlu bilinçle | GEN-ECO-01, F5-10, GEN-HIVE-01 | F3-11, F6-04 | BEKLİYOR |
| GEN-ECO-03 | 02 | Sınırlı gerçek kaynak kataloğu (önerilen 10 metal: demir, bakır, alüminyum, titanyum, nikel, tungsten, altın, lityum, uranyum, platin | F3-01 | F3-03, F3-04, F3-05, F3-09 | KISMEN |
| GEN-ECO-04 | 06 | Kolonisiz çıkarım: fiziksel atmosfer toplayıcılı yörünge istasyonları, robotik yüzey madenciliği, sonra yüzen tesisler | GEN-ECO-03, F5-10 | F3-14, F9-09 | BEKLİYOR |
| GEN-ECO-05 | 10 | Su ekolojisi, yenilenebilir balıkçılık, türe uygun besin, sürdürülebilir hasat ve tükenme, deniz tabanı yatakları, açık deniz platformları, hidrotermal enerji | GEN-ECO-01, GEN-WORLD-07 | F3-07, F3-14, F4-08 | KISMEN |
| GEN-ECO-06 | 11 | Jeneratör, dağıtıcı, sınırlı kapsama ve kapasite, iletim hatları, depolama, acil yedekli yerel fiziksel enerji ağları | GEN-BLD-04 | F3-08, F9-07 | KISMEN |
| GEN-ECO-07 | 11 | Önerilen basitleştirilmiş zincir: ham cevher → rafine malzeme → ileri bileşen | GEN-ECO-03 | F3-06 | KISMEN |
| GEN-TECH-01 | 02 | Geniş modüler araştırma grafiği: dallar arası önkoşullar, biyolojiye özgü alternatif yollar, paralel araştırma, pratik açılımlar (araştırma → altyapı → faaliyet → sonuç) | F2-02, F3-06 | F4-01, F4-02 | BEKLİYOR |
| GEN-TECH-02 | 05 | Biyolojik ve elektromanyetik fırlatıcılar için ayrı yükseltme yolları (yay, hız, yük, isabet, bekleme, verim) | GEN-BLD-03, GEN-TECH-01 | F4-02 | KISMEN |
| GEN-RES-01 | 01 | Alternatif araştırma yolları | GEN-TECH-01 | F4-01, F4-02 | BEKLİYOR |
| GEN-HIVE-01 | 01 | Kolektif araştırma | GEN-RES-01 | F4-01, F2-06 | BEKLİYOR |
| GEN-HIVE-02 | 01 | Uygun olduğunda organik kapsül fırlatma | GEN-SPACE-01, GEN-BLD-03 | F5-05 | BEKLİYOR |
| GEN-EXP-01 | 01 | Katmana özgü sis | F1-12 | F1-06, F1-12, F8-05 | KISMEN |
| GEN-EXP-02 | 02 | Gözlemevi araştırması (inşa ve işletme kaynak ve gözlem süresi ister) | GEN-EXP-01, GEN-TECH-01 | F1-06, F4-02 | KISMEN |
| GEN-EXP-03 | 02 | Gözlemci geometrisi, görüş hattı, dönüş, aydınlanma ve sensöre göre kısmi yüzey keşfi | GEN-EXP-02, F0-08 | F1-06, F1-12, F8-05 | KISMEN |
| GEN-UI-01 | 02 | Yakın gezegen görünümünde kenar yön göstergeleri (ana gezegen, yıldız, bilinen gövdeler, izlenen kendi araçları) | GEN-EXP-03 | F1-12, F10-02 | BEKLİYOR |
| GEN-UI-02 | 02 | Filolar ve araç türleri için kompakt hızlı seçim | F5-01, F0-06 | F5-01, F10-02 | BEKLİYOR |
| GEN-ART-01 | 01 | Oyun öncesi mimari şablonlar | F2-01 | F3-12 | KISMEN |
| GEN-ART-02 | 01 | Deterministik, prosedürel, devlete özgü bina varyasyonu | GEN-ART-01 | F3-12, F10-05 | KISMEN |
| GEN-ART-03 | 01 | YZ devletlerinin ayırt edilebilir görünümü | GEN-ART-02 | F6-01 | KISMEN |
| GEN-BLD-01 | 01 | Habitata ve topluma özgü işlevsel binalar (yalnızca görünüm değişikliği değil) | GEN-BIO-01, GEN-ART-01 | F3-12, F9-08 | KISMEN |
| GEN-BLD-02 | 04 | Coğrafi konumlu fırlatma altyapısı | GEN-SPACE-02, GEN-SPACE-06, F3-12 | F3-12, F5-07, F9-03 | KISMEN |
| GEN-BLD-03 | 05 | Elektromanyetik fırlatıcı: geniş ayarlanabilir yay, yüksek malzeme maliyeti | GEN-BLD-02 | F3-12, F9-08 | KISMEN |
| GEN-BLD-04 | 07 | Modüler gezegen bina kataloğu: sanayi, nüfus/yaşam desteği, bilim, taşıma/lojistik, kültür/mutluluk, enerji, yönetim, yeraltı altyapısı | GEN-BLD-01, F3-12 | F3-12, F9-08 | KISMEN |
| GEN-BLD-05 | 09 | Manuel, yarı otomatik ve tam otomatik gezegen inşası | GEN-BLD-04, GEN-WORLD-06 | F3-12 | KISMEN |
| GEN-BLD-06 | 10 | Araziye duyarlı yerleşim alanları, erişilebilir kıyıda liman, su altı/deniz tabanı binaları, tüneller, maliyetli kazı ve tesviye, basınç/derinlik kısıtları | GEN-WORLD-07, GEN-BLD-05 | F3-12, F9-01 | KISMEN |
| GEN-BLD-07 | 11 | Bölge, katman, bina türü ve filtreyle toplu seçim/yıkım | GEN-BLD-05 | F3-12, F9-10 | KISMEN |
| GEN-DEF-01 | 07 | Bölgesel yüzey duvarları, kapılar, kaleler, sığınaklar, garnizonlar, hava ve yörünge savunması, kalkanlar, biyolojik kuleler, yörünge savunma platformları | GEN-BLD-04, F7-01 | F7-05 | BEKLİYOR |
| GEN-SPACE-01 | 01 | Habitata özgü erken uzay erişimi | GEN-SPACE-02, GEN-BLD-02 | F5-07 (REQ-P05) | KISMEN |
| GEN-SPACE-02 | 03 | KSP esinli basitleştirilmiş yörünge mekaniği: yakıtsız süzülme, fırlatma/transfer/düzeltme/yakalama/iniş için sonlu yanmalar | F1-01, F5-01 | F5-06, F5-07 | KISMEN |
| GEN-SPACE-03 | 03 | Araç ve filo için çok düğümlü manevra planlayıcı (2B bileşenler, sonlu yanma, tahmini yörünge, uyarılar, belirsizlik ayrımı, güvenli/hızlı/ekonomik alternatifler, ışınlanma yok, yalnızca bilinen gözlemler) | GEN-SPACE-02, GEN-EXP-03 | F5-07 | KISMEN |
| GEN-SPACE-04 | 03 | Yakıtı biten araç fiziksel yörüngesinde devam eder | GEN-SPACE-02 | F5-03, F5-07 | KISMEN |
| GEN-SPACE-05 | 03 | Deterministik ve yetkili manevra yürütme | GEN-SPACE-03, GEN-SPACE-04, GEN-FLEET-02, F0-08 | F5-07, F8-06 | KISMEN |
| GEN-SPACE-06 | 04 | Canlı saatten bağımsız gelecek zaman planlama kaydırıcısı: gövde konumu, dönüş, sektör yönü, aydınlanma ve araç yörüngeleri tahmini | GEN-SPACE-03 | F5-07 | KISMEN |
| GEN-SPACE-07 | 04 | Güçlü ve güçsüz kapsüller için kütleçekim yardımı planlama | GEN-SPACE-06 | F5-07 | BEKLİYOR |
| GEN-SPACE-08 | 04 | Kaçan araç yaşam döngüsü: bağlı mahsur, kurtarılabilir kaçış, kurtarılamaz kayıp | GEN-SPACE-04 | F5-07, F1-11 | BEKLİYOR |
| GEN-SPACE-09 | 05 | Fırlatma yükleri: işçi, grup nüfus, askeri birim, kargo, gemi, koloni kapsülü, sonda | GEN-BLD-03, F2-08 | F5-10, F2-09 | KISMEN |
| GEN-SPACE-10 | 06 | Hedefe özgü koloni gemisi/kapsülü tasarımı (taranmış hedef koşulları ve tahmini varış) | GEN-EXP-03, GEN-SPACE-06, GEN-BLD-02, GEN-WORLD-01 | F5-01, F6-03 | KISMEN |
| GEN-FLEET-01 | 03 | Heterojen filo uygunluğu (araç ve manevra başına) | GEN-SPACE-03 | F5-06, F5-10 | KISMEN |
| GEN-FLEET-02 | 03 | Uyumlu yakın araçlar arasında fiziksel yakıt transferi | GEN-FLEET-01, F5-06 | F5-06 | BEKLİYOR |
| GEN-UNIT-01 | 10 | Yüzey gemileri, denizaltılar ve amfibi araçlar derinlik, kaldırma, basınç, arazi ve rota kısıtlarına uyar (basitleştirilmiş) | GEN-WORLD-07, GEN-ECO-05 | F5-04, F7-01 | BEKLİYOR |
| GEN-AI-01 | 12 | YZ her yeni oyun sistemini tanıtıldığı anda etkin kullanır | F6-01 | F6-01, F6-02 (kesişen) | BEKLİYOR |
| GEN-REL-01 | 08 | İsteğe bağlı ayrıntılı oyun öncesi din editörü (tür/devletten bağımsız): ad, simge, inanç temeli (dinsiz dahil), doktrinler, tapınak mimarisi, ritüeller, yasalar, hoşgörü, din değiştirme politikası | F2-01 | F4-04 | BEKLİYOR |
| GEN-REL-02 | 08 | Ayrı dini ilerleme ağacı | GEN-REL-01, GEN-TECH-01 | F4-01, F4-04 | BEKLİYOR |
| GEN-REL-03 | 08 | İşlevsel türbe, tapınak, akademi, manastır, hac merkezi, yörünge sığınağı ve kutsal megayapılar | GEN-REL-01, GEN-BLD-04 | F4-04, F9-03 | BEKLİYOR |
| GEN-REL-04 | 08 | Fiziksel temas, göç, ticaret, misyoner, iletişim, hac ve diplomasiyle türler/devletler arası dini yayılma | GEN-REL-02, F2-08 | F4-03, F4-04 | BEKLİYOR |
| GEN-REL-05 | 08 | Din isteğe bağlı stratejik araç: ittifak, meşruiyet, yumuşak güç, yaptırım, propaganda, moral, kutsal savaş gerekçesi, iç hizipler | GEN-REL-04, F6-05 | F4-04, F6-05, F7-02 | BEKLİYOR |
| GEN-DIP-01 | 13 | Aşamalı ilk temas: gözlenen yapay sinyal/yapı/araçtan gözleme, sinyal alışverişi, dil/kimlik ve diplomasiye | GEN-EXP-03, F6-05 | F6-05, F8-05 | BEKLİYOR |
| GEN-DIP-02 | 13 | Önerilen bölgesel egemenlik (tüm gezegenin otomatik sahipliği yok) | GEN-DIP-01, GEN-WORLD-01 | F6-03, F7-02 | BEKLİYOR |

### Önerilen sonraki paketler (onay bekliyor; sıra öneridir)
| Paket (öneri) | İçerik | GEN / faz kimlikleri |
|---|---|---|
| Tür editörü ve ekoloji | Biyokimya, habitat, uyumluluk, yerli biyosfer | GEN-BIO-01..04, GEN-WORLD-01..05, F2-01..03, F4-08 |
| Kaynaklar | Gerçek katalog, cevher görselleri, lojistik, kolonisiz çıkarım | GEN-ECO-01..04, F3-01..09, F3-14 |
| Astronomi ve sis | Gözlemevi, kısmi yüzey keşfi, oyuncu başı bilgi | GEN-EXP-01..03, F1-06, F1-12, F8-05 |
| Navigasyon göstergeleri ve hızlı seçim | Kenar göstergeleri, hızlı seçim çubuğu | GEN-UI-01, GEN-UI-02 |
| Fırlatıcılar | Coğrafi fırlatma altyapısı, EM/biyolojik fırlatıcılar, yükler | GEN-BLD-02, GEN-BLD-03, GEN-SPACE-01, GEN-SPACE-09, GEN-TECH-02, GEN-HIVE-02 |
| Delta-v ve çok düğümlü planlayıcı | Basit yörünge mekaniği, planlayıcı, kaydırıcı, kütleçekim yardımı | GEN-SPACE-02..07 |
| Filo lojistiği | Heterojen filo, yakıt transferi, kaçan araçlar | GEN-FLEET-01..02, GEN-SPACE-04, GEN-SPACE-08 |
| Hedefe özgü koloniler | Koloni gemisi/kapsülü tasarımı | GEN-SPACE-10 |
| Araştırma | Modüler araştırma grafiği, alternatif yollar | GEN-TECH-01, GEN-RES-01, GEN-HIVE-01 |
| Mimari ve binalar | Şablonlar, prosedürel varyasyon, işlevsel binalar | GEN-ART-01..03, GEN-BLD-01 |
| Diplomasi ve savaş | F6/F7 (onay bekleyen maddelerle) | GEN-ECO-02, F6, F7 |

---

## F1–F10 — Backlog (tamamı BEKLİYOR; uygulama yok, kanıt yok, commit yok)

Her satırın kabul kriterleri, faz başladığında ayrıntılandırılacaktır. Şimdilik kaynak belgedeki tanım geçerlidir. "Onay bekliyor" ifadesi, ayrıntılı kararın kullanıcı onayı beklediğini belirtir.

### F1 — Yaşayan sistem (bağımlılık: F0)
| ID | Görev | Durum |
|---|---|---|
| F1-01 | Prosedürel, tohumlu sistem üretimi: gezegenler; tekli/ikili/çoklu yıldız; asteroit ve kuyruklu yıldızlar | BEKLİYOR |
| F1-02 | Fiziksel özellikler (kütle, yarıçap, yoğunluk, yerçekimi, atmosfer) | BEKLİYOR |
| F1-03 | Jeoloji | BEKLİYOR |
| F1-04 | Gece/gündüz (görsel kısmı F1.0-04), mevsimler, gelgit kilidi | BEKLİYOR |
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
| F3-04 | Araştırmayla açılan nadir elementler (kurgusal malzemeler başlangıç kapsamı dışında: GEN-ECO-03, DEC-0012) | BEKLİYOR |
| F3-05 | Sonlu, ayarlanabilir rezervler | BEKLİYOR |
| F3-06 | Tarifler, ikame, kalite, malzeme özellikleri | BEKLİYOR |
| F3-07 | Türe özgü yiyecek | BEKLİYOR |
| F3-08 | Enerji şebekeleri ve depolama | BEKLİYOR |
| F3-09 | Depolar; taşıma otomasyonu (min/hedef stok, eskort) | BEKLİYOR |
| F3-10 | Dinamik piyasalar, sözleşmeler, lisanslar | BEKLİYOR |
| F3-11 | Ekonomi politikasına bağlı para, bankalar; şirketler yalnızca geç oyunda (GEN-ECO-02) | BEKLİYOR |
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
| F5-07 | KSP esinli basitleştirilmiş yörünge mekaniği (GEN-SPACE-02..08; eski "sıkıştırılmış gerçekçi" ifadesinin yerine, DEC-0012); otomatik/manuel rotalar; Ay'a iniş zamanlaması (REQ-P05) | KISMEN |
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
| F9-09 | Gaz devi yüzen/yörünge habitatları ve madenciliği; yüzey kolonisi yok (GEN-WORLD-05, GEN-ECO-04) | BEKLİYOR |
| F9-10 | Söküm ve geri dönüşüm | BEKLİYOR |

### F10 — Denge, erişilebilirlik, optimizasyon, içerik, gerçek cihaz (bağımlılık: tüm fazlar)
| ID | Görev | Durum |
|---|---|---|
| F10-01 | Denge (Ay'a iniş 60–90 dk oyun testi dahil) | BEKLİYOR |
| F10-02 | Erişilebilirlik | BEKLİYOR |
| F10-03 | Optimizasyon | BEKLİYOR |
| F10-04 | Gerçek cihaz (Android) kabulü ve ölçümleri | BEKLİYOR |
| F10-05 | İçerik | BEKLİYOR |

## F4.0 — Fiziksel ekonomi, enerji şebekesi ve yaşayan yerleşim inşası

Kaynak: [F4.0](prompts/F4.0.md) · İnceleme: [reviews/F3.0](reviews/F3.0.md) · Öncelik: [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) paket 4 · Rapor: [reports/F4.0](reports/F4.0.md). `F4.0-xx` paket kimlikleridir; eski F3-xx ekonomi ve F4-xx uygarlık backlog kimliklerinin yerine geçmez. Kapsam dışı (backlog'da kalır): tam HUD yenilemesi (kullanıcı seçimi bekleniyor), 3D/Babylon ve omurga editörü, tam araştırma (F5), araç ve fırlatma (F6/F7), gezegenler arası kargo (F8), siyasi/dini/şirket finansı, savaş, terraform, megayapı, türlerarası göç.

### F4.0-00 — Başlangıç ve değişmezler
- Bağımlılık: F3.0
- Eşleme: DEC-0018, DEVELOPMENT_REPORTING
- Durum: TAMAMLANDI
- Kabul: Dal/HEAD doğrulaması; main'deki F4.0 talimatı, reviews/F3.0 ve ROADMAP_PRIORITY_V2 eki merge olmadan dosya olarak alınır; görevler F/GEN/KI ile eşlenir; v6 gerçek kayıt fixture'ları ve F3.0 performans tabanı hazırlanır; kapsam dışı işler (tam HUD, 3D, araştırma, araç/uzay, ticaret, siyaset, savaş, terraform, göç) backlog'da kalır.
- Kanıt: main'den dosya olarak alınan prompts/F4.0, reviews/F3.0, ROADMAP_PRIORITY_V2 F4.0 bölümü; ead458e ile üretilen gerçek v6 kayıt fixture'ları (tür + klasik); F3.0 performans tabanı yapısı; docs.test
- Kalan: —
- Commit: 2c1f4f0

### F4.0-01 — F3.0 kritik regresyonları
- Bağımlılık: F4.0-00
- Eşleme: KI-0026, KI-0029, KI-0030, reviews/F3.0
- Durum: TAMAMLANDI
- Kabul: Yaşam saati gerçek geçen saat/gün sınırında bir kez; 0/1, 59/60, 1439/1440 ve yarıda kayıt testleri; devlet denetçisi (insan/YZ) host yetkisiyle, devir/geri devir, insan komutunu YZ ezmez; rastgele ana gezegen uyumlu profilden, uyumsuz başlangıç yalnız açık 'zorlu' seçimiyle; 3k bor-amonyak sucul 100+ gün otomatik yönetimde.
- Kanıt: f40sim 14 test (saat 0/1, 59/60, 1439/1440, yarıda kayıt, gerçek v6 fixture; denetçi devri; rastgele/zorlu; 3k bor 100 gün); senaryo S2 (120 gün); TR-028
- Kalan: Genel denge oyun testi (KI-0029, KI-0031)
- Commit: 6ac2bb2

### F4.0-02 — Fiziksel yerel kaynak defteri ve depolar
- Bağımlılık: F4.0-01
- Eşleme: F3-01, F3-02, F3-09, GEN-ECO-01
- Durum: KISMEN
- Kabul: Tür kipinde mineral/ara ürün stoku devlet+gövde kolonisinde; rezervasyon ayrı ve atomik, iptalde kullanılmayan iade; depo kapasitesi ve görünür taşma; gövdeler arası anlık aktarım yok; v6 global stoklarının toplamı koruyarak kolonilere dağıtımı.
- Kanıt: f40sim (yerel stok, v6→v7 toplam korunur, ışınlanma yok, atomik rezerv, malzeme muhasebesi); S3; TR-028
- Kalan: Sıvı/gaz tankı (KI-0034); koloni içi mesafe/erişim ağı; küresel toplam yalnız HUD ipucunda; ele geçirme
- Commit: 4183a5b, 97d3624

### F4.0-03 — Kaynak kataloğu, damarlar, keşif ve madencilik
- Bağımlılık: F4.0-02
- Eşleme: GEN-ECO-03, F3-03, F3-04, F3-05, F3-15
- Durum: KISMEN
- Kabul: Eski kaynak kimlikleri korunur; sınırlı gerçek metal kataloğu (nadirler kilitli); tohumlu yüzey/yeraltı rezervi; başlangıçta asgari erişilebilir kaynak; keşif aşamaları (bilinmiyor → saha tespiti → analiz); maden binası zamana, işçiye, enerjiye ve depoya bağlı; tükenme ayarı.
- Kanıt: f40sim (katalog, analizli/analizsiz sektör, maden zaman/işçi/güç, tükenme ayarı, kâşif analizi); TR-028
- Kalan: Damar simgesi/renk körlüğü düzeni; deniz tabanı uygunluğu basit; ayrı sondaj
- Commit: 4183a5b, b1b10aa

### F4.0-04 — Basit gerçek üretim zincirleri
- Bağımlılık: F4.0-03
- Eşleme: GEN-ECO-07, F3-06, F3-07, F3-13
- Durum: KISMEN
- Kabul: Merkezi tarif tablosu: cevher → rafine → bileşen; ikame girdi; işçi, enerji, zaman ve kapasite gerçek; serbest döngü yok; hedef stok otomasyonu ve durma nedenleri; geri dönüşüm net kayıplı.
- Kanıt: f40sim (çelik/tel gerçek girdiyle, girdi tabanı, ikame, durma nedeni); S3; TR-028
- Kalan: Besin tesisi ayrımı, yakıt/kimyasal hammadde ayrımı, elle tarif seçimi (KI-0034)
- Commit: 4183a5b

### F4.0-05 — Enerji üretimi ve fiziksel şebeke
- Bağımlılık: F4.0-02
- Eşleme: GEN-ECO-06, F3-08
- Durum: KISMEN
- Kabul: Üretici, dağıtıcı/hat, batarya, tüketici; aynı gövde ve sahiplikte bitişiklik grafı, 0/360 sarma, yeraltı bağlantısı; güneş/jeotermal (her habitat için erken yol), yakıtlı üretim kilitli; öncelikli adil bölüşüm, batarya, kesinti, birleşme/ayrılma; temel yaşam tesisleri enerjisiz çalışmayı sürdürür.
- Kanıt: f40sim (0/360 bağlantı, ayrı şebekeler, öncelik ve adil kısıntı, batarya, enerjisiz yaşam); S3 kesinti ve yeniden bağlanma; TR-028
- Kalan: Yeraltı/deniz tabanı ayrı şebeke katmanı; harita katmanı; yakıtlı üretim kilitli
- Commit: 4183a5b

### F4.0-06 — İnşa kuyruğu, arazi kapasitesi ve iş gücü
- Bağımlılık: F4.0-02, F4.0-05
- Eşleme: GEN-BLD-01, GEN-BLD-04, GEN-BLD-06, GEN-WORLD-06, KI-0027, KI-0018
- Durum: KISMEN
- Kabul: Tür kipinde inşa: önizleme, malzeme rezervasyonu, iş gücü ve zamanla ilerleyen iş emri; kuyruk/öncelik/duraklat/iptal/hasar; sektör kapasitesi gövde boyutu ve eğimle; habitat ve katman kuralları; kazı ve yıkım da iş emri; klasik kip eski semantik.
- Kanıt: f40sim (iş emri, önizleme, rezerv, ekip, kapasite, meteor hasarı); economy e2e; TR-028, TR-029
- Kalan: Yüzen platform, tesviye; iş gücü koloni düzeyinde (KI-0027)
- Commit: 4183a5b, b1b10aa

### F4.0-07 — Bölgeler, inşa otomasyonu, toplu yönetim
- Bağımlılık: F4.0-06
- Eşleme: GEN-BLD-05, GEN-BLD-07
- Durum: KISMEN
- Kabul: Açı aralığı/katman bölgeleri (konut, tarım, maden, sanayi, enerji, koruma, karma) ve benzersiz adlar; manuel/yarı/tam otomatik inşa aynı komutlarla, bütçe ve iş üst sınırıyla; toplu yıkım önizleme ve kritik onay; bölge planı şablon olarak.
- Kanıt: f40sim (benzersiz ad, çakışma, 0/360, bütçeli tam otomatik, toplu yıkım onayı); S3; economy e2e; TR-028, TR-029
- Kalan: Bölge şablonu kaydet/uygula; bölge renk katmanı
- Commit: 4183a5b, b1b10aa

### F4.0-08 — Özgün habitat mimarisi ve yakın yüzey
- Bağımlılık: F4.0-06
- Eşleme: GEN-ART-01, GEN-ART-02, GEN-BLD-01, KI-0025
- Durum: KISMEN
- Kabul: Pregame mimari dil seçimi (3–4 stil), YZ'ye deterministik farklı stil; bina işlevine ve habitata göre prosedürel biçim; inşaat/kesinti/hasar görseli; uzakta gruplu sayı; yakın kamera çerçevesi; kalite LOD.
- Kanıt: pregame e2e (stil seçimi, YZ farklı stil); stil sayfası ve oyun içi görüntü; A/B archForms; TR-029, TR-030
- Kalan: Ortama özel biçim, kamera/doku/flora iyileştirmesi, görsel değerlendirme (KI-0032)
- Commit: b1b10aa, 97d3624

### F4.0-09 — YZ ekonomisi ve kompakt yönetim arayüzü
- Bağımlılık: F4.0-07
- Eşleme: GEN-AI-01, KI-0024, KI-0026
- Durum: KISMEN
- Kabul: YZ aynı planlayıcı ve komutlarla, bütçeli; ekonomi paneli (stok, rezerve, ±/sa, kalan süre, neden), inşa kataloğu ve önizleme, iş kuyruğu, şebeke özeti, bölge yönetimi; 640×360 ve 863×360; küçük başlangıç yönlendirmesi.
- Kanıt: f40sim (YZ iş emirleri); economy e2e 640×360 ve 863×360; S1; TR-028, TR-029
- Kalan: Harita katmanı, uyarı histerezisi, 640×360 kaydırma (KI-0033)
- Commit: 4183a5b, b1b10aa

### F4.0-10 — Kayıt, yetki, güvenlik, optimizasyon
- Bağımlılık: F4.0-09
- Eşleme: F0-04, F0-08, KI-0020, KI-0001
- Durum: TAMAMLANDI
- Kabul: Kayıt v7/şema 7/protokol 7; v1–v6 gerçek fixture; toplam koruyan geçiş; projeksiyon gizliliği; komut doğrulaması; saatlik güncelleme, topoloji önbelleği; F3.0 ile aynı iş yükünde A/B ve yoğun yapı stresi.
- Kanıt: v1–v6 fixture testleri, v7 roundtrip, projeksiyon gizliliği, komut doğrulama testi, replay; A/B 4 senaryo ve 10k bina stresi; ekonomi bench; TR-028, TR-030
- Kalan: Gerçek ağ ve gerçek cihaz (KI-0001); KI-0020 açık
- Commit: 6ac2bb2, 4183a5b, 97d3624

### F4.0-11 — Kabul senaryoları ve teslim
- Bağımlılık: F4.0-10
- Eşleme: DEVELOPMENT_REPORTING
- Durum: KISMEN
- Kabul: Gerçek senaryo sayıları; temel oynanabilir akış; ekran görüntüleri; docs/reports/F4.0.md; izleme belgeleri; push; merge/deploy yok; F4.0 sonunda dur.
- Kanıt: bench/scenarios (S1–S4); verify + UI e2e; ekran görüntüleri; reports/F4.0
- Kalan: Gerçek Android ve oyuncu denemesi yok
- Commit: 97d3624, rapor commit'i

## F4.1 + HUD.1 — Besin dengesi, küçük koloni, sıvı/gaz depoları ve kalıcı HUD temeli

Kaynak: [F4.1-HUD.1](prompts/F4.1-HUD.1.md) · İnceleme: [reviews/F4.0](reviews/F4.0.md) · Tasarım: [DESIGN_HUD_DIRECTION](DESIGN_HUD_DIRECTION.md), [DESIGN_HUD_FUNCTIONS](DESIGN_HUD_FUNCTIONS.md), [DESIGN_BUILDING_TEMPLATES](DESIGN_BUILDING_TEMPLATES.md) · Öncelik: [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) paket 4 + HUD · Rapor: [reports/F4.1-HUD.1](reports/F4.1-HUD.1.md). `F4.1-xx` ve `HUD.1-xx` paket kimlikleridir; F4.0-xx kimliklerinin yerine geçmez, onların kalanlarını sürdürür. Kapsam dışı: araştırma ağacı (F5), araç/uzay (F6/F7), gezegenler arası lojistik (F8), yüzen platform, tesviye, bölgesel işgücü, ayrıntılı ART yeniden çizimi, 3D.

### F4.1-00 — Başlangıç ve eşleme
- Bağımlılık: F4.0
- Eşleme: DEVELOPMENT_REPORTING, reviews/F4.0
- Durum: TAMAMLANDI
- Kabul: Main'deki talimat, reviews/F4.0, üç tasarım belgesi ve dört referans görsel merge olmadan dosya olarak alınır; ROADMAP_PRIORITY_V2 F4.1 bölümü dal uzlaştırma tablosu korunarak eklenir; görevler F4.0/KI kimlikleriyle eşlenir.
- Kanıt: prompts/F4.1-HUD.1, reviews/F4.0, DESIGN_HUD_*, DESIGN_BUILDING_TEMPLATES, references/hud ve references/buildings dosyaları; docs.test
- Kalan: —
- Commit: 8ab4a11

### F4.1-01 — Besin ekonomisi ve habitat
- Bağımlılık: F4.1-00
- Eşleme: KI-0036, F4.0-04, GEN-ECO-01, GEN-BIO
- Durum: TAMAMLANDI
- Kabul: KI-0036 kök nedeni; yabani avcılık/otlatma, sürdürülebilir hayvancılık/su ürünleri ve tarım ayrı işlevler; hayvancılık girdili (alan, işgücü, çözücü, işletme); azalan marjinal verim ve taşıma kapasitesi; türe uygun tesis adları; 3k/50k/500k ölçekli başlangıç; f40-s 500k bor-amonyak amfibik etçil 30/120 gün başlangıç kaynaklı kitlesel ölüm yok, başka tohumlar.
- Kanıt: tests/f41sim.test.ts (besin işlevleri, mera kapasitesi, başlangıç); bench/f41-scenarios-M1/M2/M3 (f40-s 500k etçil 30 g +%8,1; 120 g 3 tohum YZ +%19–23, yönetimsiz +%11,6; kıtlık/kriz 0); KI-0036 KAPALI
- Kalan: Yamyamlık/ileri ekoloji sonraya; denge oyuncu testi (KI-0031)
- Commit: 24afc06

### F4.1-02 — Küçük nüfus, işgücü ve YZ ilerlemesi
- Bağımlılık: F4.1-01
- Eşleme: F4.0-06, F4.0-09, KI-0029
- Durum: KISMEN
- Kabul: 3k'da yaşam + ilk maden/rafineri/enerji/inşa rotası; sıfır sanayi çıktısının nedeni; aynı kurallar, bedava/çift sayılan işçi yok; işgücü öncelikleri, yaşam güvenliği tabanı, otomatik dağıtım ve geçici oyuncu önceliği; YZ aynı komutlarla darboğaz çözer; yapay bonus yok.
- Kanıt: f41sim (3k sanayi kadrosu, 60 gün rafineri çelik+tel, iş gücü toplamları, boostLabor); M1/M3/M4
- Kalan: 500k YZ 30 günde ilk ürün yok, büyük boşta iş gücü (KI-0039); 3k YZ yönetimsizden biraz yavaş
- Commit: 24afc06, fd930dc

### F4.1-03 — Sıvı/gaz stokları ve enerji altyapısı
- Bağımlılık: F4.1-02
- Eşleme: KI-0034, F4.0-02, F4.0-05
- Durum: TAMAMLANDI
- Kabul: Çözücü ve gelecekteki yakıtlar ayrı kimlik/akış/depo sınıfı; ortak fiziksel stok bir kez sayılır, yaşam + yakıt rezervi gerçek stoğu aşamaz; katı depo ile sıvı/gaz tankı ayrı kapasite ve basit basınç/ısı uyumu; üretim, rezerv, durma nedeni, taşma, tank hasarı, otomatik hedef; kW/kWh/t; F5 yakıt tarifleri için kayıt/kilit, sahte yakıt yok; gerekirse sürümlü kayıt migrasyonu, klasik mod korunur.
- Kanıt: f41sim (tek sayılan defter, tank profili/hasar/taşma, setFuelReserve, v7 → v8 gerçek fikstür); M4 tank
- Kalan: Gerçek yakıt üretimi F5'e kilitli (bilerek)
- Commit: 8e85c66, a91166c

### F4.1-04 — İnşa ve şebeke kullanımını bitirme (sınırlı)
- Bağımlılık: F4.1-03
- Eşleme: F4.0-05, F4.0-07, F4.0-09, KI-0033
- Durum: KISMEN
- Kabul: Bölge plan şablonları (kaydet/uygula; stok, yetki, alan kontrolü, önizleme); bölge tarama katmanı (aralık, katman, 0/360, renk + çizgi/simge, aç/kapa); şebeke bağlantı/eksiklik ve kaynak araştırma katmanları (yalnız bilinen sektörler, cevher türü renk + şekil); inşa seçeneklerinde habitat/alan/enerji durumu ve kilit nedeni; enerji uyarısı eşik/histerezis ve gruplama; mümkünse yeraltı/deniz tabanı katman bağlantı noktası.
- Kanıt: f41sim (şablon, histerezis + sessiz dönem); hud1data (katman: yalnız bilinen sektör); hudui e2e (katmanlar, inşa durumu); M4 (uyarı 17 günde 1 açılış)
- Kalan: Yeraltı/deniz tabanı katman portu yok (KI-0040); yüzen platform, tesviye, bölgesel iş gücü açık
- Commit: 8e85c66, a91166c, 76be3a8

### F4.1-05 — Testler, optimizasyon ve teslim
- Bağımlılık: F4.1-01..04, HUD.1-01..04
- Eşleme: DEVELOPMENT_REPORTING, KI-0001, KI-0020
- Durum: KISMEN
- Kabul: Odaklı testler; senaryo matrisi (4 biyokimya × 3k/50k/500k 30 gün; 500k etçil ve 3k 120 gün; çoklu tohum; YZ/yönetimsiz; ilk üretim süresi); oynanış akışı; 640×360, 863×360, PC UI e2e; 3–5 ekran görüntüsü; F4.0'a karşı aynı emülasyonda 3 tekrar A/B; son verify ve UI e2e; rapor ve belgeler.
- Kanıt: TR-031 (birim + senaryo matrisi), TR-032 (UI e2e 640×360/863×360/PC, 5 ekran görüntüsü), TR-033 (A/B 97d3624, 3 tekrar); son verify + UI e2e
- Kalan: Gerçek Android ve ağ yok (KI-0001, KI-0002)
- Commit: 2863301, 76be3a8, rapor commit'i

### HUD.1-01 — Seçilen tasarımın temeli
- Bağımlılık: F4.1-00
- Eşleme: DESIGN_HUD_DIRECTION, reviews/F4.0, KI-0025
- Durum: KISMEN
- Kabul: Koyu antrasit, ince bronz, fildişi yazı, amber etkin durum; tek satır duyarlı üst çubuk, dar sol modül şeridi, alt katman/odak denetimleri, sağ alt bağlamsal panel; CSS tasarım belirteçleri, küçük ortak bileşenler, yerel simgeler; 640×360, 863×360, PC; 40–44 px dokunma; küçük ekranda hız açılır menüsü; FPS/tick ve meteor demosu geliştirici katmanında; kayıt/yükleme/ayarlar/geri/ana gezegen/kamera ikincil menüde; hız duraklat/1/2/5/10; UI girdi yalıtımı; opaklık/ölçek ayarı kayıtlı; dikey uyarısı.
- Kanıt: hudui e2e (tek satır, 48 px, dropdown yalıtımı, hız, menü, geliştirici katmanı, ölçek) 3 boyutta; docs/screenshots/F4.1-HUD.1
- Kalan: İnce vinyet ve uzun basma yok; gerçek cihaz yok
- Commit: a91166c, 2863301

### HUD.1-02 — Kaynaklar, yerel/toplam ve canlı açılır menüler
- Bağımlılık: HUD.1-01
- Eşleme: DESIGN_HUD_FUNCTIONS
- Durum: TAMAMLANDI
- Kabul: Enerji/Maden/Besin/Nüfus üst çubuk düğmeleri, hemen altında açılır menü; aynı düğme, dışarı dokunma veya ESC kapatır; tek açık; ekran sınırına kenetleme; canlı veri; kapsam anahtarı; yerel = bakılan gövdenin kendi kolonisi (dürüst boş durum), toplam = kendi kolonilerinin toplamı; enerji üretim/talep/net kW, batarya kWh/kapasite, yakıtlar ayrı; madde ham/rafine/bileşen, stok + rezerv + net; besin yalnız gerçek kategoriler; nüfus sağlık/refah/işgücü; bilim yuvası araştırma gelene kadar gizli; yabancı/bilinmeyen bilgi yok.
- Kanıt: hud1data (özetler, kapsam, boş durum, kategoriler, gece güneşi); hudui e2e (dört menü, canlı değer, kapama yolları, kapsam)
- Kalan: Ekonomi paneline kısa bağlantı yok (isteğe bağlı)
- Commit: c8bc00d, a91166c

### HUD.1-03 — Modüller, bağlam panelleri ve hızlı seçim
- Bağımlılık: HUD.1-02
- Eşleme: DESIGN_HUD_DIRECTION, F4.0-09
- Durum: KISMEN
- Kabul: Sol menü İnşa, Ekonomi, Medeniyet/Tür, Araştırma, Birlikler, Diplomasi, Otomasyon, Harita; var olan işlevler gerçek panel, gelecektekiler dürüstçe kilitli; tek etkin panel kaydı; sağ alt seçim kartı; ekonomi sekmeleri yeniden kullanılır, 640×360'ta iç kaydırma ve sabit başlık; bölge fırçası, katman ve toplu yıkım denetimi; keşif birimleri için kararlı kimlikli hızlı seçim sabitle/kaldır, gerçek vurgulama ve ayrı odak düğmesi; favoriler yerelde, geçersiz kimlikler temizlenir.
- Kanıt: hudui e2e (tek etkin modül, iç kaydırma, kilitli araştırma, sabitle/temizle/odak, kart)
- Kalan: Sorun listesi filtresi yok; birim komutları mevcut seçimle sınırlı
- Commit: a91166c

### HUD.1-04 — Yakın kamera ve okunur dünya
- Bağımlılık: HUD.1-01
- Eşleme: reviews/F4.0, KI-0032, DESIGN_BUILDING_TEMPLATES
- Durum: TAMAMLANDI
- Kabul: Yakın yakınlaştırmada yüzeyin ekran kenarına kayması ve etiketlerin HUD ile çakışması düzeltilir; kamera ofset/odak seçeneği; etiket LOD ve küçük ×sayı etiketleri; A/B/C kabul edilen üç aileye eşlenen stil kaydı, dördüncü stil uyumlu migrasyonla eski olarak korunur; YZ habitat uyumlu stil seçer; büyük yeniden çizim yok.
- Kanıt: hud1data (stil aileleri, eski fiber, underHud); hudui e2e (yakın odak serbest alanda, yukarı bakar, kayma 0)
- Kalan: Yeniden çizim ayrı ART paketi (bilerek)
- Commit: c8bc00d, a91166c

## F5.0 — Araştırma çekirdeği, bilgi sözleşmesi, keşif ve göksel gözlem
Kaynak: [prompts/F5.0](prompts/F5.0.md). Rapor: [reports/F5.0](reports/F5.0.md). Taban `914a3a6`.

### F5.0-00 — Başlangıç ve belge alımı
- Durum: TAMAMLANDI · Kanıt: belgeler dalda · Commit: 943ab74

### F5.0-01 — P0 ekonomi kapanışı (KI-0038/0039/0040)
- Durum: TAMAMLANDI · Kanıt: f50sim F5.0-01 (3 test), M1 (500k ilk rafine 1. sa) · Kalan: oyuncu dengesi (KI-0031) · Commit: 444b1ae

### F5.0-02 — Tek bilgi sözleşmesi, bina seçimi, harita profilleri
- Durum: KISMEN (bağımsız inceleme [reviews/F5.0](reviews/F5.0.md) ile yeniden açıldı: projeksiyon gizli gövde alanlarını ve kalıcı keşfi canlı görüş gibi kullanıyordu; açık F5.1-01'de kapatıldı) · Eşleme: GEN-EXP-01, GEN-KNOW · Kanıt: f50sim (profiller, seçim), f40sim, hud1data, hudui e2e · Commit: 567831a, f3e9d71

### F5.0-03 — Araziye oturma ve HUD saha kusurları
- Durum: KISMEN · Kanıt: seçim testi (0/360, ters dönüş), hudui e2e, ekran görüntüleri · Kalan: bina başına footprint/normal, mülkiyet çizgisi, hava çizgisi, bulut/flora zoom (KI-0045) · Commit: 567831a, 7dcb82a

### F5.0-04 — Araştırma çekirdeği
- Durum: TAMAMLANDI · Eşleme: GEN-TECH-01 · Kanıt: f50sim F5.0-04 (6 test), M1 · Kalan: denge (KI-0044) · Commit: 567831a, 8344f94

### F5.0-05 — Araştırma arayüzü
- Durum: TAMAMLANDI (emülasyon) · Kanıt: hudui e2e 640×360/863×360/PC · Kalan: gerçek cihaz (KI-0001) · Commit: f3e9d71

### F5.0-06 — Otomatik keşif, numune ve jeoloji bilgisi
- Durum: KISMEN · Kanıt: f50sim F5.0-06 · Kalan: bağlı damar modeli (KI-0041) · Commit: 8344f94

### F5.0-07 — İlk göksel keşif ve gözlemevi
- Durum: KISMEN · Eşleme: GEN-EXP-03 (kısmi) · Kanıt: f50sim F5.0-07 (3 test), ekran görüntüleri 06/07 · Kalan: kenar işareti, uydu başlangıcı, engelleme modeli, YZ kullanımı (KI-0042) · Commit: 9adb050

### F5.0-08 — Yerel inşaat ve depo hizmeti (ilk dilim)
- Durum: KISMEN · Kanıt: f50sim F5.0-08 · Kalan: kompleks/footprint, işçi yolu, menzil katmanı (KI-0043) · Commit: 7dcb82a

### F5.0-09 — YZ araştırması ve uyumluluk
- Durum: KISMEN · Kanıt: M1 (3 profil), v8 fikstür geçişi · Kalan: araç üretim tarzı veri sözleşmesi (F6) · Commit: f3e9d71, 7dcb82a

### F5.0-10 — Test, rapor ve teslim
- Durum: KISMEN · Kanıt: TR-034..036 · Kalan: gerçek cihaz/ağ (KI-0001, KI-0002); damar senaryosu (KI-0041) · Commit: rapor commit'i

## F5.1 + F6.0 — Gezegen altyapısı kapanışı ve modüler yerel araçlar
Kaynak: [prompts/F5.1-F6.0](prompts/F5.1-F6.0.md), bağımsız inceleme [reviews/F5.0](reviews/F5.0.md). Rapor: [reports/F5.1-F6.0](reports/F5.1-F6.0.md). Taban `58f1b86`.

### F5.1-00 — Bağlam, bağımlılıklar, bütçe
- Durum: TAMAMLANDI · Kanıt: istem ve inceleme dosya olarak dalda; F5.0-02 yeniden açıldı · Commit: 853968d

### F5.1-01 — P0 kesin bilgi sınırı, harita ve canlı görüş (F5.0-02/07, KI-0042)
- Durum: TAMAMLANDI (sim + emülasyon; gerçek ağ yok) · Eşleme: GEN-EXP-01, GEN-EXP-03, KI-0042 · Kanıt: f51sim F5.1-01 (7 test: JSON'da gizli gövde yok, düzey 2'de kesin yörünge yok, engel, 3 profil, iki izleyici + yeniden bağlanma, YZ, kenar oku) · Kalan: yabancı tesis için son görülen hafızası, ağ istemcisinin DTO'dan çizmesi (KI-0047) · Commit: f989336

### F5.1-02 — Gerçek arazi, bina yerleşimi, kompleks (KI-0043, KI-0045)
- Durum: KISMEN · Kanıt: f51sim F5.1-02 (4 test), hudui e2e, ekran görüntüsü 04 · Kalan: çok yuvalı footprint, yeraltı site'leri, temel adaptasyonu, A/B/C kompleks görsel ailesi sınırlı (KI-0048) · Commit: a6bcccb, rapor commit'i (seçim vurgusu)

### F5.1-03 — Depo hizmeti, iş gücü, otomasyon (KI-0043, KI-0040)
- Durum: KISMEN · Kanıt: f51sim F5.1-03 (4 test; KI-0040 deniz tabanı portu dahil) · Kalan: depo stok kapasitesi, ekip hızı sabit, bölge otomasyonu açıklaması (KI-0048) · Commit: dd49925, 2ac12a2

### F5.1-04 — Jeoloji, damarlar ve keşif (KI-0041)
- Durum: KISMEN · Kanıt: f51sim F5.1-04 (3 test; gerçek v9 fikstürü) · Kalan: hedef stoklu maden otomasyonu; meteor tortusu ve YZ damar hedefi ayrıca testsiz (KI-0049) · Commit: 34336aa

### F5.1-05 — Araştırma hızı ve araştırma arayüzü (KI-0044)
- Durum: KISMEN · Kanıt: f51sim F5.1-05 (3 test), M1/M6 (`bench/f60-scenarios-M1.json`, `-M6.json`), hudui e2e · Kalan: hibrit 3k 30 günde rafine üretim gerilemesi (KI-0046), oyuncu dengesi (KI-0031) · Commit: 2ac12a2

### F6.0-01 — Üretim tarzı ve araç kayıt modeli
- Durum: KISMEN · Eşleme: GEN-SPACE (sözleşme), GEN-AI-01 (kısmi) · Kanıt: f60vehicles (katalog, biyolojik üretim), pregame e2e · Kalan: kâşif birimleri araç sözleşmesine taşınmadı; organik bakım tek rezerv (KI-0051, KI-0052) · Commit: aaee5bf, f25c732

### F6.0-02 — Modüler tasarımcı ve prosedürel görseller
- Durum: KISMEN · Kanıt: f60vehicles (kilitler, revizyon, tohum), vehicles e2e (19), görüntüler 07/09 · Kalan: tek araç teknoloji düğümü, karşılaştırma görünümü (KI-0053) · Commit: aaee5bf, f25c732

### F6.0-03 — Fiziksel üretim, güncelleme, bakım
- Durum: KISMEN · Kanıt: f60vehicles (stok, iptal iadesi, doğum yeri, retrofit) · Kalan: liman/hava tesisi ayrı değil (atölye/biyolaboratuvar), otomatik bütçeli retrofit politikası yok · Commit: aaee5bf

### F6.0-04 — Yerel navigasyon ve keşif görevleri
- Durum: KISMEN · Kanıt: f60vehicles (0/360, sınıf geçişi, keşif), M1/M7 km · Kalan: taşıma emri (KI-0050), düşük yerçekimi (KI-0051) · Commit: aaee5bf

### F6.0-05 — Yakıt, elektrik, yaşam desteği ve ikmal
- Durum: KISMEN · Kanıt: f60vehicles (park 100+ tick sabit, ikmal ve göreve dönüş, stoksuz uyarı) · Kalan: filo içi yakıt aktarımı, uçak acil inişi (KI-0050, KI-0051) · Commit: aaee5bf

### F6.0-06 — Görev grupları, HUD, YZ
- Durum: KISMEN · Kanıt: f60vehicles (tek sınıflı grup, YZ), vehicles e2e, M1/M7 · Kalan: grup böl/birleştir ayrı komut değil (ekle/çıkar), karma operasyon grubu yok; YZ organik üretim 3k'da 30 günde araç çıkarmıyor · Commit: aaee5bf, f25c732

### F6.0-07 — Doğrulama ve teslim
- Durum: KISMEN · Kanıt: TR-037..040 · Kalan: gerçek cihaz/ağ (KI-0001, KI-0002) · Commit: rapor commit'i


## F6.1 — Gezegen oynanabilirlik kapısı: Android, iş gücü, ekonomi ve yerel operasyonlar
Prompt: [prompts/F6.1.md](prompts/F6.1.md) (main `88833b3`'ten dosya olarak alındı). Taban `b1b2ba2`. Öncelik [ROADMAP_PRIORITY_V3](ROADMAP_PRIORITY_V3.md) ve [inceleme](reviews/F5.1-F6.0.md). Main merge/deploy yok; F6.2/F7 başlatılmaz.

### F6.1-00 — Başlangıç, kabul tabanı (P0)
- Durum: TAMAMLANDI
- Kanıt: istem/V3/inceleme dosya olarak alındı, görev blokları · Commit: 74b35a0
### F6.1-01 — Android: HUD ölçeği %70–120, canlı listelerde konum, kilitte pinch+pan (P0; KI-0014/0015)
- Durum: KISMEN
- Kanıt: android e2e 42/42 (640×360, 863×360, PC), f61android (3), hud e2e %120 · Kalan: gerçek cihaz (KI-0001/0014/0015); %70'te 28 px dokunma hedefi (KI-0056) · Commit: 87128e5, fa4b9b5
### F6.1-02 — İstihdam slotları ve öncelik (P0; KI-0027)
- Durum: TAMAMLANDI
- Kanıt: f61labor (8), life e2e F6.1-02, v10 fikstür göçü, 50k/500k tabloları · Kalan: sektör düzeyi iş gücü (KI-0027 azaltıldı) · Commit: 706d622
### F6.1-03 — Sanayi, bilim ve YZ darboğazları (P0; KI-0046, KI-0031, KI-0024, KI-0052)
- Durum: KISMEN
- Kanıt: f61industry (5), bench/f61-scenarios-M1|M6|M7.json; KI-0046 kapandı · Kalan: menzil dışı keşif/ileri depo (KI-0055), 3k Si/B geç araç (KI-0057) · Commit: bdc3fa2
### F6.1-04 — Fiziksel yerleşim, depo hizmeti, damar (P1; KI-0048, KI-0049)
- Durum: BEKLİYOR
- Bu pakette yeni kod yok (bütçe P0'a); mevcut F5.1 site/ekip ETA/damar davranışı f51sim ile geçiyor · Kalan: KI-0048, KI-0049 → F6.2
### F6.1-05 — Yerel araç görev ve ikmal kabulü (P1; KI-0050..0053)
- Durum: KISMEN
- Kanıt: airsub e2e 5/5, vehicles e2e, f61vehicles (5) · Kalan: grup özeti ve kargo (KI-0050 → F8), denizaltı ikmal önceliği (KI-0058) · Commit: bdc3fa2, fa4b9b5
### F6.1-06 — Bilgi yetkisi, kayıt, determinizm (P0 çapraz)
- Durum: TAMAMLANDI
- Kanıt: laborLevel yetki testleri, v10→v11 fikstürü, v9 fikstürleri, determinizm/replay ve nüfus korunumu (f61labor), tam Vitest · Commit: 706d622
### F6.1-07 — Performans (P1; KI-0054, KI-0020, KI-0012)
- Durum: KISMEN
- Kanıt: TR-042 (A/B 5 senaryo × 3; 10k bina çizimi 13,21 → 11,85 ms, 14,11 hedefinin altında; Node 30 gün süreleri) · Kalan: profil/hotspot analizi ve ayrı optimizasyon yok, ideal 10,78 ms'ye ulaşılmadı (KI-0054); gerçek cihaz FPS yok · Commit: rapor commit'i
### F6.1-08 — Kabul, test, rapor (P0)
- Durum: TAMAMLANDI
- Kanıt: verify, ui e2e, bench M1/M6/M7, görüntüler, rapor, belgeler · Commit: rapor commit'i

## F6.2 — Gezegen döngüsünün kapanışı, görsel araştırma ağacı ve karakteristik varlıklar
Prompt: [prompts/F6.2.md](prompts/F6.2.md) (main `61a5f28`'ten dosya olarak alındı). Taban `ecdf641`. Öncelik [ROADMAP_PRIORITY_V3](ROADMAP_PRIORITY_V3.md), [F6.1 incelemesi](reviews/F6.1.md), [görsel yön](design/F6.2_VISUAL_DIRECTION.md), [araştırma ağacı](design/RESEARCH_TREE_UI.md). Main merge/deploy yok; F7 başlatılmaz.

### F6.2-00 — Bağlam ve çalışma bütçesi (P0)
- Durum: TAMAMLANDI
- istem, F6.1 incelemesi, görsel yön ve V3 main `61a5f28`'ten dosya olarak alındı (348e9d8).
### F6.2-01 — Enerji ve istihdam muhasebesi (P0; F6.1-02/06 yeniden açıldı, KI-0027/0058)
- Durum: TAMAMLANDI
- santral kadrosu, saatlik enerji defteri, `laborOrder`; f62energy (10); bench değişmedi; yumuşatma %5 (F6.1 raporu düzeltildi). DEC-0050.
### F6.2-02 — Geniş kompleksler, yerleşim, depo ve maden otomasyonu (P1; F6.1-04, KI-0048/0049)
- Durum: KISMEN
- üç kompleks şablonu, bitişik ayak izi, grup iptali/iade, yedek depo ekibi, element simgeleri; f62complex (5). Kalan: toplu yıkım, gezegende şablon hayaleti, deniz tabanı şablon testi (KI-0048). DEC-0051.
### F6.2-03 — Keşif/ikmal yaşam döngüsü ve araç erişimi (P1; KI-0055/0057/0058/0050)
- Durum: KISMEN
- bench keşif ölçümleri, limanda mahsur kurtarma, airsub e2e 9/9. Kalan: ileri depo (KI-0055), filo grup kartı; YZ araçları çoğu kolonide 0 km (KI-0060).
### F6.2-04 — Görsel teknoloji ağacı ve bağımsız habitat yolları (P1)
- Durum: KISMEN
- TECHS grafiği: şeritler, VE/VEYA, durumlar, ayrıntı + komutlar, yakınlaştırma; hud e2e 3/3. Kalan: iki parmak yakınlaştırma, veri düzeyinde bağımsız habitat yolları.
### F6.2-05 — Görsel inşa kartları, iş gücü bölümü, araç/filo okunabilirliği (P1)
- Durum: KISMEN
- görsel inşa kartları, kompleks kartları, İşgücü sekmesi (life e2e 2/2). Kalan: araç tasarım/filo okunabilirliği.
### F6.2-06 — Ortak prosedürel varlık ve materyal (P1 temel, P2 genişleme)
- Durum: BEKLİYOR
- yapılmadı (bütçe P0/P1); kartlar mevcut mimari çizim kaydını kullanıyor.
### F6.2-07 — Gezegen, flora, derinlik/filtre, görünürlük (P2)
- Durum: BEKLİYOR
- yapılmadı.
### F6.2-08 — Test, performans, kayıt ve rapor (P0)
- Durum: TAMAMLANDI
- verify 387/387; UI e2e 245/0; M1/M6/M7; A/B; görüntüler; rapor [reports/F6.2](reports/F6.2.md).

## F6.3 — Gezegen oynanışının kapanışı ve görsel kimlik
Prompt: [prompts/F6.3-CONTINUE.md](prompts/F6.3-CONTINUE.md) (bağlayıcı; önceki [F6.3](prompts/F6.3.md) ve [F6.3-ART](prompts/F6.3-ART.md) eki tarihçe). Taban `2474398` (ART raporu). Rapor [reports/F6.3](reports/F6.3.md); ART dilimi [reports/F6.3-ART](reports/F6.3-ART.md). Test edilen kod `3cd959d`. Main merge/deploy yok; F7 başlatılmadı.

### F6.3-00 — Başlangıç, bağımlılık, bütçe
- Durum: TAMAMLANDI
- CONTINUE istemi, ART incelemesi, komut UI referansı ve V3 main'den dosya olarak alındı; sıra 00→08 ve bütçe (≈%40 mekanik, %20 UI/teknik, %20–25 görsel, %15–20 test/rapor) uygulandı.
### F6.3-01 — P0 başlangıç şebekesi: gerçek kapsama, maliyet, üretim
- Durum: TAMAMLANDI
- t=0'da bütün yaşanabilir başlangıç sektörleri kendi sektörleri üzerinden direk zinciriyle (kıyıda deniz tabanı kablo düğümü, adacıkta yerel düğüm) şebekede; 20k+ başlangıçta %20 yedek; `gridAccess` 5 durum; otomatik şebeke uzatma (gerçek maliyet, iade). M1 12 dünyada 10/10 bağlı. DEC-0054; f63grid (10). `f8ade93`.
### F6.3-02 — P1 keşif, ileri ikmal ve AI ilerleme (KI-0055, KI-0060)
- Durum: KISMEN
- hedef rezervasyonu, ileri depo önerisi/YZ ileri depo + uzun menzil revizyonu, stoktan gerçek yakıtla kurtarma, araç telemetrisi. M1: araçlı 0 km 7/12 → 0/12, mahsur saat 839 → 2, ölçülen sektör 16 → 67. Kalan: bazı araçlar "daha büyük depo / ileri depo" nedeniyle boşta; M7 bor biyo 50k deniz araçları 0 km. KI-0060 kapandı, KI-0055 açık. `654b096`.
### F6.3-03 — P1 normal kâşif ekipleri, otomatik işçiler, haritada görev durumu
- Durum: TAMAMLANDI
- "Keşif ekibi hazırla" (20–50 kişi, 8 sa, gerçek besin/sıvı, iptal iadesi, evde dağıtma), ekip kişileri nüfusta kalıp atanabilir iş gücünden düşer (tek sayım), başlangıç gözcüsü defterde; ekip hedef rezervasyonu; yakın zoomda iş emri/ünite ilerleme çubukları ve işçi figürü. f63teams (7). `029bb5b`.
### F6.3-04 — P1 kompleks/deniz tabanı ve canlı inşa listesi
- Durum: KISMEN
- kompleks yerleştirme hayaleti (aynı önizleme, yeşil/kırmızı + neden), bütün kompleksi yıkma (`demolishComplex`), "Faaliyet" karo etiketleri, eğimde kaide/sıvı tabanda kazık, büyük önizleme, kararlı inşa listesi. Kalan: maden/rafineri otomasyon sınırları ve sualtı şablon kuralı ayrıca ele alınmadı; 863×360'ta hayalet küçük. f63complex (4). `2acd470`.
### F6.3-05 — P1 araştırma bağımlılığı, dokunma, araç/filo tasarım kartı
- Durum: KISMEN
- habitat araştırma yolları DAG testiyle doğrulandı (katalog değişmedi), graf iki parmak/ctrl+tekerlek, sağ "Üniteler" çekmecesi, haritadan hedefleme, karodan en erken güvenli bitişle atama (DEC-0055), arka plandan dönüş yerleşim eşitlemesi (KI-0063, yalnız emülasyon). Kalan: araç tasarım şablon kartları mevcut şablon düğmesiyle sınırlı. f63tech (3), f63assign (2). `1826cad`, `6c1826b`, `a58195f`.
### F6.3-06 — P2 ZORUNLU küçük görsel dikey dilim (F6.2-06)
- Durum: KISMEN
- araçlar türün baz malzemesini paylaşıyor (4 malzeme ailesi × mekanik/biyo), eklemli bacak, zar kanat, kanat/nacelle, omurga/dalış dümeni; KI-0062 yüklemede sabitleme (DEC-0056). Binalar ART dilimiyle (`75a0501`) aynı. Kalan: tür derisi için ayrı renk/materyal seçimi yok. f63visual (4). `28cd957`.
### F6.3-07 — P2 dünyanın okunabilirliği ve ekoloji/grafik (F6.2-07)
- Durum: KISMEN
- yakın zoomda yumuşatılmış siluet ve deniz tabanı (sapma ≤ ikinci farkın 1/8'i), genel toprak/kaya katmanları (kaynak bilgisi yok, 0 dikişi düzeltildi), isteğe bağlı renk derecelendirme (yalnız dünya kanvası, cihaz ayarı, varsayılan kapalı). Kalan: flora/fauna siluetleri F6.2'deki gibi (yeni çeşit yok); kıyıda katman bandı dik kesiliyor. `28cd957`, `8ec14bb`.
### F6.3-08 — Kabul, performans, kayıt, rapor ve teslim
- Durum: KISMEN
- verify 430/430, UI e2e (bkz. rapor), M1/M6/M7, gerçek v11 kayıt fikstürü (F6.2 kodundan), A/B 6 senaryo × 3, 12 oyun görüntüsü, rapor. Gerçek Android cihaz KOŞULMADI (K1 kapısı kullanıcıda).

## GENESIS QUALITY AUDIT — bağımsız planlama kabulü (P0/P1)
- Denetim teslim HEAD `f739b14fe5243b7b2ce005e778d209df4dc0196c`, [kabul incelemesi](reviews/GENESIS-QUALITY-AUDIT-KABUL.md), [kalite planı](design/GENESIS-QUALITY-ROADMAP.md). Kod uygulaması değil; 93 hedef Vitest ve 477 Chromium doğrulandı. 175 ana kimlik ve Save32/protokol29 korunur.
- **QUALITY-1 uygulama adayı teslim edildi.** P0.1 mobil panel hit testi, geri ve kaydırma. P0.2 pregame ve ilk inşa/üretim, doğal 3k/50k/500k başlangıç. Chromium kontrolleri geçti. Saha kabulü açık. [QUALITY-1 raporu](reports/GENESIS-QUALITY-1.md)
- **QUALITY-2 BEKLİYOR:** P0.3/P0.4 yetkili envanter, Faaliyet'te her bilinen yapının sayılabilir temsili, seçili öncelik, F6.3-CLOSE simgeler, yakın/orta/uzak ve grup sayımı, maden/optik/fog ve ayrı render/tick ölçüsü. Q1 katman sözleşmesi.
- **AG-03 BEKLİYOR:** önce gerçek oyunda orijinal AG-01'e yaklaşan maden/gözlemevi × mekanik/biyoorganik dilimi; şematik audit mockup'ı sanat onayı değil. Sonra dünya/ekoloji/strata/ışık/modül/inşa/donanım; Q2 render koordine.
- **QUALITY-3 BEKLİYOR:** ekonomi-bilim-ilk keşif-uzay karar döngüsü, hafif alaşım, yerel stok, rota ve koloni yaşam riski, yıllık pencere profili; Q1/2. UZAY-LOJİSTİK-1 bu kapılara bağlı ertelenmiş aday, kapsamı ve sonraki istasyon/koloni işleri korunur. AG-03 tam katalogdan bağımsız yeniden onay. Saha gerçek Android, MP/PWA, yeni oyuncu ve diğer tarayıcılar açık. Yeni prompt/uygulama yok.

## KOLONİ-1.1 — Fiziksel muhasebe, hedef odaklı sefer, koloni kabulü (P0)
Prompt: [prompts/KOLONI-1-1.md](prompts/KOLONI-1-1.md). Taban `5047a61`; test edilen oyun kodu `e797ee7`; rapor [reports/KOLONI-1-1](reports/KOLONI-1-1.md). Dal `claude/koloni-1-1`. Main merge/deploy yok. K11-01..04 plan takibi içindir, eski kimliklerin yerine geçmez; 175 başlık ve tablo durumları korunur.

- **K11-01 fiziksel muhasebe — TAMAMLANDI, emülasyon** (`b96e222`, `70ce942`, `3eecc59`, DEC-0153, DEC-0158, DEC-0159). Dayanağı: KOL-02, F2-08, UZA1-02. Kanıt: `tests/koloni11a.test.ts`, `tests/koloni11m.test.ts`, `tests/koloni11k.test.ts`, `bench/koloni1-1/regression/`.
- **K11-02 hedefe dokun, işi seç — TAMAMLANDI, emülasyon** (`4800893`, DEC-0154). Dayanağı: KOL-05, UZA1-01, YERSEC-04. Gerçek yeni oyuncu KOŞULMADI. Kanıt: `tests/koloni11b.test.ts`, `gor` ve `gornat` arayüz bölümleri.
- **K11-03 yaşam, pencere, genişleme — TAMAMLANDI, emülasyon** (`446ff27` – `942b8b5`, DEC-0155 – DEC-0157). Dayanağı: KOL-03, K11-01. Kanıt: `tests/koloni11c.test.ts`, `yas` arayüz bölümü, `bench/koloni1-1/natural/`. **KOL-03 KISMEN kalır:** kendi kendine yeten koloni kanıtlanmadı.
- **K11-04 regresyon ve kabul — TAMAMLANDI, emülasyon**. Dayanağı: K11-01..03. Kanıt: TR-070, `bench/koloni1-1/`.
- **Planlama kabulü:** [KOLONİ-1.1 bağımsız inceleme](reviews/KOLONI-1-1.md); K11-01..04 emülasyon kabulü, gerçek saha bekler, KOL-03 KISMEN. **Önceki sıradaki aday: UZAY-LOJİSTİK-1** (kalite denetimi sonrası Q1–3 bağımlılıklarıyla ertelendi), yalnız kullanıcı onayıyla. Bağımlılığı: K11-01 kilogram defteri, K11-03 pencere hesabı. İlk dilim kontrollü tekrarlı koloni ikmali ve karakol cevher taşıma; sonra tekrar kullanılabilir kargo, tanker/çekici/tahliye ve kurtarma. Biyoorganik erişim/denge (KI-0088), pencere takılması ve saha kabulü izlenir; yerel bağımsız koloni gelişimi, sonra YÖRÜNGE-ALTYAPI-1. Terk kuralı kullanıcı kararı bekler, yeni prompt yok.

## KOLONİ-1 — Fiziksel kolonizasyon, ilk yerleşim, kalıcı maden karakolu (P0)
Prompt: [prompts/KOLONI-1.md](prompts/KOLONI-1.md). Taban `1740488`; test edilen oyun kodu `74980d5`; rapor [reports/KOLONI-1](reports/KOLONI-1.md). Dal `claude/koloni-1`. Main merge/deploy yok. KOL-01..05 plan takibi içindir, eski kimliklerin yerine geçmez; 175 başlık ve tablo durumları korunur.

- **KOL-01 hedef ve yaşanabilirlik — TAMAMLANDI, emülasyon** (`fc622d6`, `466ca97`, DEC-0150). Dayanağı: GEN-EXP-02/03, GEN-WORLD-01, YERSEC-01..04, BIL2-01. Kanıt: `tests/koloni1f.test.ts`, `tests/koloni1g.test.ts`, `bench/koloni1/worlds.tsv`.
- **KOL-02 gemi, nüfus, yük — TAMAMLANDI, emülasyon** (`40b06aa`, `3127b7d`, DEC-0151). Dayanağı: GEN-SPACE-09, GEN-SPACE-10, GEN-BLD-02/03, UZA1-02..04. Kanıt: `tests/koloni1c.test.ts`, `bench/koloni1/cost.json`.
- **KOL-03 yerleşim, yaşam, ikmal — KISMEN** (`4506bb6`, `473557f`, `74980d5`, DEC-0151, DEC-0152). Dayanağı: KOL-01, KOL-02, F2-08. Kendi kendine yeten koloni bekler; KOLONİ-1.1'de iki biyoorganik gezegen dörder ek yıllık ikmal penceresini kayıpsız geçti, otomatik ikmal yok. Kanıt: `bench/koloni1/natural/`.
- **KOL-04 kalıcı maden karakolu — TAMAMLANDI, emülasyon** (`40b06aa`, `3127b7d`, DEC-0151). Dayanağı: KOL-02, AST-02, AST-03. Kanıt: `tests/koloni1d.test.ts`, `nat-s11-mek`, `nat-k7-biyo-sucul`.
- **KOL-05 YZ ve arayüz — TAMAMLANDI, emülasyon** (`b4d4b97`, `1697436`, DEC-0152). Dayanağı: KOL-01..04. Kanıt: `ai-*.jsonl`, `kolnat` ve `kol` arayüz bölümleri.
- **AST-04 — KISMEN:** kalıcı üs parçası kanıtlandı. Tanker, tersane, yörünge değiştirme ve karakoldan kendiliğinden taşıma açık.
- Eşleme: GEN-SPACE-09 KISMEN. GEN-SPACE-10 KISMEN (2026-12-30 planlama incelemesi); KOL-01..03/K11-02 ilk parçasını (hedefe göre gemi, ölçülmüş koşul ve tahmini varış, varışta otomatik koloni yok) uyguladı; kapsamlı tasarım ve saha kabulü açık. GEN-SPACE-07/08 ve GEN-FLEET-02 BEKLİYOR.
- **Sonraki geliştirme paketi: UZAY-LOJİSTİK-1**, yalnız kullanıcı onayıyla. AG-03 ayrı onay ve dosya koordinasyonu ister.

## ASTEROİT-1 — Gerçek küçük gövdeler, yerinde çıkarım, dönüşlü maden seferi (P0)
Prompt: [prompts/ASTEROIT-1.md](prompts/ASTEROIT-1.md). Taban `87fb50f`; test edilen oyun kodu `a939aba`; rapor [reports/ASTEROIT-1](reports/ASTEROIT-1.md). Dal `claude/asteroit-1`. Main merge/deploy yok; koloni ve görsel paket başlatılmadı.

- **AST-01 gerçek asteroitler ve bilgi — TAMAMLANDI, emülasyon** (`da14ea2`, `4743f4b`, DEC-0140). Kanıt: `tests/asteroit1a.test.ts`, `bench/ast1/worlds.json`.
- **AST-02 tarama, yaklaşma, tutunma, eve iniş — TAMAMLANDI, emülasyon** (`2f6d95b`, `4a39bbc`, DEC-0141). Kanıt: `tests/asteroit1b.test.ts`, `bench/ast1/natural-sp_home.jsonl`.
- **AST-03 / IND2-12 yerinde çıkarım ve gerçek teslim — TAMAMLANDI, emülasyon** (`2f6d95b`, `0c612ed`, `25bff0a`, DEC-0142, DEC-0144, DEC-0145). Buz ve yörüngede yakıt bekler. Kanıt: `tests/asteroit1c.test.ts`, `bench/ast1/natural-mining.jsonl`.
- **AST-04 otomatik görev — KISMEN** (`4743f4b`, `4a39bbc`, DEC-0143): tekrarlı görev ve YZ çalışır. Kalıcı üs, tanker, tersane, yörünge değiştirme yalnız sözleşme. Kanıt: `tests/asteroit1d.test.ts`, `ast` ve `astnat` arayüz bölümleri, `bench/ast1/ai-mining.jsonl`.
- **UZA1-08 ileri alaşım — KISMEN**: `k6` dünyasında asteroit titanyumuyla elektromanyetik fırlatıcı doğal olarak kuruldu. Çoğu dünyada alaşım hâlâ nadir (KI-0083). Kanıt: `bench/ast1/natural-driver.jsonl`.
- **BIL2-03 kuyruklu yıldız — KISMEN**: gerçek gövde ve eksantrik yörünge var; kuyruklu yıldıza doğal uçuş yapılmadı.
- **UZA1-05 kabul — KISMEN**: gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI (KI-0001, KI-0002).
- Eşleme: GEN-EXP-02/03, GEN-SPACE-02/03/05/09, VDES-05 KISMEN; GEN-SPACE-07/08/10 ve GEN-FLEET-02 BEKLİYOR.
- **Sonraki geliştirme paketi: KOLONİ-1**, yalnız kullanıcı onayıyla. Görsel iş Codex dalında (`codex/ag-02-visual`) ayrı yürür.

## UZAY-ARAÇ-1.1 + YER-SEÇİM-1 — Erken uzay dengesi, inşa önizlemesi, yönlü gözlem (P0)
Prompt: [prompts/UZAY-ARAC-1-1.md](prompts/UZAY-ARAC-1-1.md). Taban `87fb7cd`; test edilen oyun kodu `d2b2ab3`; rapor [reports/UZAY-ARAC-1-1](reports/UZAY-ARAC-1-1.md). Main merge/deploy yok; asteroit ve koloni başlatılmadı.

- **UZA1-08 erken biyoorganik denge — KISMEN** (`d6d94cc`, DEC-0137): yörünge ve iniş sondası ayrı; ilk yörünge 18/18, biyoorganik iniş 9/9. Kalan: ileri alaşım nadir, elektromanyetik fırlatıcı açık (KI-0083). Kanıt: `tests/uzay11a.test.ts`, `bench/uzay11/natural-*.jsonl`.
- **YERSEC-01 maden yeri — TAMAMLANDI, emülasyon** (`fae0d8b`). Kanıt: `tests/uzay11b.test.ts`, `yersecb` arayüz bölümü.
- **YERSEC-02 gözlemevi yeri ve görüş alanı — TAMAMLANDI, emülasyon** (`b4e4cab`, `d2b2ab3`, DEC-0138). Kanıt: `tests/uzay11c.test.ts`, `yersecc`.
- **YERSEC-03 yönlü yüzey keşfi — TAMAMLANDI, emülasyon** (`b4e4cab`, DEC-0138). Kanıt: `tests/uzay11c.test.ts`, `yersecc`, gerçek v28 kaydı.
- **YERSEC-04 son bilinen yapı — KISMEN** (`b1ac359`, DEC-0139): uzak gövdedeki yabancı yapı yalnız hazır sahneyle, ağ yalnız süreç içinde sınandı. Kanıt: `tests/uzay11d.test.ts`, `yersecd`.
- **UZA1-05 kabul — KISMEN**: gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI (KI-0001, KI-0002).
- Eşleme: GEN-EXP-02/03, GEN-SPACE-01..06/09, GEN-FLEET-01 KISMEN; GEN-SPACE-07/08/10 ve GEN-FLEET-02 BEKLİYOR.
- **Sonraki paket: ASTEROİT**, yalnız kullanıcı onayıyla. Ardından KOLONİ.

## UZAY-ARAÇ-1 — Modüler gemiler, dört fırlatma yolu, transfer ve iniş (P0)
Prompt: [main üzerindeki belge](https://github.com/sarsiss12-dot/genesis/blob/85a559c/docs/prompts/UZAY-ARAC-1.md). Taban `3dbe530`; rapor [reports/UZAY-ARAC-1](reports/UZAY-ARAC-1.md). Main merge/deploy yok; asteroit, koloni ve filo ikmali başlatılmadı.

- **UZA1-01 sonda akışı, elektrik, performans — TAMAMLANDI, emülasyon** (`853c483`, DEC-0128, DEC-0129). Kanıt: `tests/uzay1a.test.ts`, `e2e/uza1.e2e.mjs`, `bench/uzay1/tick-*.json`.
- **UZA1-02 modüler araçlar, enerji, yaşam — TAMAMLANDI, emülasyon** (`bc64be4`, `032bf95`, DEC-0130, DEC-0131, DEC-0136). Kanıt: `tests/uzay1b.test.ts`, `tests/uzay1e.test.ts`, `bench/uzay1/ai-*.json`.
- **UZA1-03 dört fırlatma yolu — KISMEN** (`b945494`, `032bf95`, DEC-0132): elektromanyetik fırlatıcı ileri alaşım ister, çoğu dünyada geç bulunur ya da hiç bulunmaz (KI-0083). Kanıt: `tests/uzay1c.test.ts`, `bench/uzay1/natural.jsonl`.
- **UZA1-04 transfer ve kontrollü iniş — TAMAMLANDI, emülasyon** (`fc352e7`, DEC-0133 – DEC-0135). Kanıt: `tests/uzay1d.test.ts`, `bench/uzay1/physics.json`, görüntüler.
- **UZA1-05 kabul ve teslim — KISMEN**: gerçek Android, gerçek ağ ve yeni oyuncu KOŞULMADI (KI-0001, KI-0002).
- Eşleme: GEN-SPACE-01..06, GEN-SPACE-09, GEN-BLD-02/03, GEN-TECH-02, GEN-FLEET-01, VDES-05, F5-07 (hepsi KISMEN); GEN-SPACE-07/08/10, GEN-FLEET-02 ve GEN-HIVE-02 BEKLİYOR.
- **Sonraki paket: ASTEROİT**, ardından KOLONİ. İkisi de başlatılmadı.

## BİLİM-2 — Gözlemle öğrenilen gökyüzü, YZ başlangıcı (P0)
Prompt: [prompts/BILIM-2.md](prompts/BILIM-2.md). Taban `a71ea68`; test edilen oyun kodu `1b86f2c`; rapor [reports/BILIM-2](reports/BILIM-2.md). Main merge/deploy yok; fırlatma, uzay aracı, asteroit işletme ve koloni başlatılmadı.

- **BIL1-08 YZ'nin beslenemediği dünya — TAMAMLANDI** (`078a18f`, DEC-0120). Kanıt: `tests/bilim2a.test.ts`, `bench/bilim2/ai/`.
- **BIL2-01 uzak keşif ve teleskoplar — TAMAMLANDI, emülasyon** (`c6dc441`, `d4bc0c9`, `1b86f2c`, DEC-0121, DEC-0123, DEC-0124). Kanıt: `tests/bilim2b.test.ts`, `tests/bilim2c.test.ts`, `e2e/b2.e2e.mjs`, görüntüler.
- **BIL2-02 biriken puan ve bilim dengesi — KISMEN** (`c6dc441`, `b80979a`, DEC-0122): puan birikmiyor; ağaç 50.000 kişide yine 3 – 4 haftada bitiyor (KI-0081). Kanıt: `bench/bilim2/strategy/`.
- **BIL2-03 kuyruklu yıldız ve çoklu yıldız — PLAN**: kuyruklu yıldız dünya üreticisinde yok.
- **BIL2-04 keşif sırasına göre adlar — PLAN** (karar kullanıcıda, KI-0081).
- **BIL2-05 saha kabulü — KOŞULMADI**: gerçek Android, gerçek ağ, yeni oyuncu (liste raporun §13'ünde).
- **BIL2-06 ikinci gözlemevini öneren veya kuran otomasyon — PLAN** (KI-0081).
- **Çizim gerilemesi (KI-0080) — TAMAMLANDI, emülasyon** (`d4bc0c9`): aynı karelerde gerileme yok. Kanıt: `bench/bilim2/draw/`.
- **Sonraki paket: YÖRÜNGE-1**, ardından UZAY-ARAÇ-1 → ASTEROİT → KOLONİ. Hiçbiri başlatılmadı.
- **Açık bağımlılıklar:** IND21-06, IND21-09 kalanı, IND21-10, IND2-08, IND2-10, IND2-12, VDES-05, VDES-07, AST-01 – AST-04.

## BİLİM-1 — Üç araştırma ağacı, gerçek açılımlar, paralel araştırma (P0)
Prompt: [prompts/BILIM-1.md](prompts/BILIM-1.md). Taban `8eaf7ff`; test edilen oyun kodu `a71ea68`; rapor [reports/BILIM-1](reports/BILIM-1.md). Main merge/deploy yok; fırlatma, yörünge, teleskop paketi ve asteroit başlatılmadı.

- **BIL1-01 üç ağaç, üç havuz, baskın maliyet — TAMAMLANDI** (`fd78f06`, `3182220`, DEC-0116). Kanıt: `tests/bilim1.test.ts`.
- **BIL1-02 yüzdelik teknolojilerin denetimi — TAMAMLANDI** (`fd78f06`, DEC-0117). Kanıt: `tests/bilim1.test.ts`, rapor §4.
- **BIL1-03 paralel araştırma ve fiziksel kapasite — TAMAMLANDI** (`fd78f06`, DEC-0118). Kanıt: `tests/bilim1.test.ts`, `tests/bilim1c.test.ts`.
- **BIL1-04 eski kayıtlar ve protokol — TAMAMLANDI** (`fd78f06`, `ec86f08`, DEC-0119). Kanıt: `tests/bilim1c.test.ts`.
- **BIL1-05 araştırma ekranı — TAMAMLANDI, emülasyon** (`3182220`). Kanıt: `tests/bilim1b.test.ts`, `e2e/b1.e2e.mjs`, görüntüler.
- **BIL1-06 denge ve YZ — KISMEN** (`3182220`, `ec86f08`, `a71ea68`): baskın strateji yok; ağaç 50.000 kişide 3 – 4 haftada bitiyor ve puanlar birikiyor (KI-0080). Kanıt: `bench/bilim1/`.
- **BIL1-07 saha kabulü — KOŞULMADI**: gerçek Android, gerçek ağ, yeni oyuncu (KI-0001, KI-0002).
- **BIL1-08 YZ'nin beslenemediği dünya — PLAN** (KI-0080).
- **Sonraki paket: BİLİM-2** (BIL2-01, BIL2-02), ardından YÖRÜNGE-1 → UZAY-ARAÇ-1 → ASTEROİT → KOLONİ. Hiçbiri başlatılmadı.
- **Açık bağımlılıklar:** IND21-06, IND21-09 kalanı, IND21-10, IND2-08, IND2-10, IND2-12, VDES-05, VDES-07, AST-01 – AST-04.

## LOJİSTİK-1.1 — Kaynak ayrıntısı, işgücü ve taşıyıcı dengesi, çok duraklı ikmal (P0)
Prompt: [prompts/LOJISTIK-1.1.md](prompts/LOJISTIK-1.1.md). Taban `07711c9`; test edilen oyun kodu `8eaf7ff`; rapor [reports/LOJISTIK-1.1](reports/LOJISTIK-1.1.md). Main merge/deploy yok; bilim, yörünge ve asteroit başlatılmadı.

- **IND21-08 kaynak ayrıntısı, canlı nedenler, malzeme emri — TAMAMLANDI, emülasyon** (`dfa6fd5`, DEC-0111). Kanıt: `tests/l11make.test.ts`, `e2e/l11.e2e.mjs`, `bench/loj11/a/`.
- **IND21-05 az işçinin paylaşımı — TAMAMLANDI** (`dfa6fd5`, `56047ab`, DEC-0112). Kanıt: `tests/l11rest.test.ts`, `bench/loj11/c/wait/`.
- **IND21-07 çok duraklı ikmal — TAMAMLANDI, emülasyon** (`56047ab`, DEC-0114). Kanıt: `tests/l11legs.test.ts`.
- **IND21-09 taşıyıcı yatırımı — KISMEN** (`56047ab`, `613b68d`, DEC-0113): doğal akışta araç kullanılıyor; geri ödeme tahmini iyimser (KI-0079). Kanıt: `bench/loj11/c/pay/`.
- **IND21-10 biyoorganik taşıyıcı dengesi — PLAN**: hiçbir doğal biyoorganik koşuda taşıyıcı yapılmadı; denge kararı kullanıcıda.
- **VDES-04 çizim, kırpılmış resim önbelleği — ilerledi** (`1701038`, DEC-0115).
- **Kabul — KISMEN**: gerçek Android, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002); kalan bulgular KI-0079.
- **Sonraki paket: BİLİM-1**, ardından BİLİM-2 → YÖRÜNGE-1 → UZAY-ARAÇ-1 → ASTEROİT → KOLONİ.
- **Açık bağımlılıklar:** IND21-06, IND21-09 kalanı, IND21-10, IND2-08, IND2-10, IND2-12, VDES-05, VDES-07, AST-01 – AST-04.

## LOJİSTİK-1 — Kompleks bazlı stok, otomatik taşıma, lojistik paneli (P0)
Prompt: [prompts/LOJISTIK-1.md](prompts/LOJISTIK-1.md). Taban `a4fa8be`; test edilen oyun kodu `07711c9`; rapor [reports/LOJISTIK-1](reports/LOJISTIK-1.md). Main merge/deploy yok; gezegenler arası taşıma, metan, fosfat, cüruf, bilim, yörünge ve asteroit başlatılmadı.

- **IND21-04 A fiziksel stok ve göç — TAMAMLANDI** (`a52f9e3`, DEC-0109). Kanıt: `tests/l1stores.test.ts`, `bench/loj1/c/books/`.
- **IND21-04 B taşıma ve otomasyon — TAMAMLANDI** (`ba213cf`, `07711c9`, DEC-0110). Kanıt: `tests/l1haul.test.ts`, `bench/loj1/`.
- **IND21-04 C panel, harita, gizlilik — TAMAMLANDI, emülasyon** (`42cb9d7`, `07711c9`). Kanıt: `tests/l1view.test.ts`, `e2e/l1.e2e.mjs`, görüntüler.
- **VDES-09 genel malzeme taşıma — TAMAMLANDI** (`ba213cf`).
- **Kabul — KISMEN**: gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002); kalan bulgular KI-0078.
- **IND21-07 yol üstünde yakıt alan uzun taşıma** — LOJİSTİK-1.1'de yapıldı.
- **Açık bağımlılıklar:** IND21-05, IND21-06, IND21-07, IND2-08, IND2-10, IND2-12, VDES-05, VDES-07, AST-01 – AST-04. Bilim → yörünge → uzay araçları → asteroit → koloni sırası değişmedi.

## ARAÇ-TASARIM-3 — Araç dengesi, gezegen fiziği, atmosferik uçuş, YZ tasarımı (P0)
Prompt: [prompts/ARAC-TASARIM-3.md](prompts/ARAC-TASARIM-3.md). Taban `34e4113`; test edilen oyun kodu `a4fa8be`; rapor [reports/ARAC-TASARIM-3](reports/ARAC-TASARIM-3.md). Main merge/deploy yok; yörünge, asteroit, bilim ve kompleks bazlı stok başlatılmadı.

- **VDES-03 A denge ve dokunma düzeltmeleri — TAMAMLANDI, emülasyon** (`5096e59`, DEC-0103). Kanıt: `tests/v3balance.test.ts`, `bench/at3/pieces.md`, `e2e/v3.e2e.mjs`.
- **VDES-06 gövdeye özgü yerçekimi ve hava — TAMAMLANDI** (`f371976`, DEC-0104). Kanıt: `tests/v3physics.test.ts`, `bench/at3/worlds.md`.
- **VDES-08 atmosferik uçuş — TAMAMLANDI, emülasyon** (`f371976`, DEC-0105). Kanıt: `tests/v3flight.test.ts`, `tests/v3suit.test.ts`, görüntüler.
- **VDES-09 ikmal seferi — KISMEN** (`f371976`): yalnız kendi aracına ikmal; genel taşıma IND21-04'ü bekler.
- **VDES-10 YZ'nin özel tasarımı — TAMAMLANDI** (`520e003`, DEC-0106). Kanıt: `tests/v3ai.test.ts`, `bench/at3/ai/`.
- **VDES-04 hafif animasyon ve uzak çizim — TAMAMLANDI, emülasyon** (`520e003`, DEC-0107). Kanıt: `tests/v2art.test.ts`, `bench/at3/ab/`.
- **Kabul — KISMEN**: gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002); kalan bulgular KI-0076.
- **Kabulde bulunan eski hata — KAPALI** (`a4fa8be`, DEC-0108, KI-0077): keşif aracı aynı karoya gidip gelmiyor. Kanıt: `tests/v3ai.test.ts`, `bench/at3/final-scenarios-M7.json`.
- **Açık bağımlılıklar:** IND21-04, IND21-05, IND21-06, IND2-08, IND2-10, IND2-12, VDES-05, VDES-07, AST-01 – AST-04.

## ARAÇ-TASARIM-2 — Dokunmatik 2.5D araç editörü (P0)
Prompt: [prompts/ARAC-TASARIM-2.md](prompts/ARAC-TASARIM-2.md). Taban `0e71b3e` (oyun kodu `8e238fb`); test edilen oyun kodu `34e4113`; rapor [reports/ARAC-TASARIM-2](reports/ARAC-TASARIM-2.md). Main merge/deploy yok; hava araçları, kapsamlı animasyon, bilim, yörünge ve asteroit başlatılmadı.

- **VDES-03 A ortak veri, göç, taslak, geri al — TAMAMLANDI** (`513d7a7`, DEC-0099). Kanıt: `tests/v2design.test.ts`.
- **VDES-03 B dokunmatik editör — TAMAMLANDI, emülasyon** (`513d7a7`, DEC-0100). Kanıt: `e2e/v2.e2e.mjs`.
- **VDES-03 C biçimler, süsler, ırk görünüşü — TAMAMLANDI** (`513d7a7`, `cf47e63`, DEC-0101). Kanıt: `tests/v2art.test.ts`, görüntüler.
- **VDES-03 D ham madde eşdeğeri, sunucu denetimi, gizlilik — TAMAMLANDI** (`7f6ebbf`). Kanıt: `bench/at2/pieces.md`.
- **VDES-03 E önbellek, bütçe, A/B — TAMAMLANDI, emülasyon** (`3484ee8`, DEC-0102). Kanıt: `bench/at2/`.
- **VDES-04 — KISMEN**: hareket ve iş animasyonu, uzak çizim; kapsamlısı ARAÇ-TASARIM-3'te.
- **Kabul — KISMEN**: gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002); kalan bulgular KI-0075.
- **Sonraki: ARAÇ-TASARIM-3** — teslim edildi (yukarıda).

## ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 — Üretim otomasyonu ve ortak araç tasarımı (P0)
Prompt: [prompts/ENDUSTRI-2.1-ARAC-TASARIM-1.md](prompts/ENDUSTRI-2.1-ARAC-TASARIM-1.md). Taban `8898957`; test edilen oyun kodu `8e238fb`; rapor [reports/ENDUSTRI-2.1-ARAC-TASARIM-1](reports/ENDUSTRI-2.1-ARAC-TASARIM-1.md). Main merge/deploy yok; elle yerleşim editörü, bilim ağacı, hava/uzay ve asteroit başlatılmadı.

- **IND21-01 nihai emir, talep grafiği, kipler — TAMAMLANDI** (`0c39e39`). Kanıt: `tests/e21finals.test.ts`.
- **IND21-02 üretim özeti ve katalog — TAMAMLANDI** (`33fec55`). Kanıt: `e2e/v1.e2e.mjs`, `bench/e21/taps.json`.
- **IND21-03 çevresel karbon/bor kararı — TAMAMLANDI** (`93ed56b`, DEC-0094).
- **VDES-01 — TAMAMLANDI** (`a90a583`): ortak veri, göç, malzeme ve kalite. Kanıt: `tests/v1design.test.ts`.
- **VDES-02 — KISMEN** (`a90a583`): şablonlar, basit ekran, otomatik yerleşim, YZ. Kalan: yerçekimi uyumu (simülasyonda değer yok).
- **IND2-08 — KISMEN**: parça adları ve biçimleri ayrı; stok sınıfı adları ortak.
- **Kabul — KISMEN**: gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002); kalan bulgular KI-0073, KI-0074.
- **Sonraki: ARAÇ-TASARIM-2 (VDES-03)** elle yerleşim editörü — teslim edildi (yukarıda).

## ENDÜSTRİ-2 — Çevresel kaynaklar ve işlenmiş malzemeler (P0)
Prompt: [prompts/ENDUSTRI-2.md](prompts/ENDUSTRI-2.md). Taban `7b2b00a`; test edilen oyun kodu `c2571c2`; rapor [reports/ENDUSTRI-2](reports/ENDUSTRI-2.md). Main merge/deploy yok; F7, araç editörü, kapsamlı bilim ağacı ve asteroit uçuşu başlatılmadı.

- **IND2-01, IND2-02 — TAMAMLANDI** (`7a782f6`): tarifler `Process` verisinde; aynı tohum aynı özet. Kanıt: `bench/e2/golden-*.json`.
- **IND2-11, IND2-03, IND2-04, IND2-07, IND2-09 — TAMAMLANDI** (`2508d74`, `d95534d`): üç kaynak rejimi, 12 sınıf, 40 tarif, kalite, reaktör, kayıt 18. Kanıt: `tests/e2env.test.ts`.
- **IND2-05, IND2-06 — TAMAMLANDI** (`b195a19`): artık yığını, geri kazanım, sıvıdan mineral, biyolojik toplama. Kanıt: `tests/e2heap.test.ts`.
- **IND2-08 — KISMEN**: yapı çizimleri mekanik ve biyoorganik; malzeme adları ortak.
- **Kabul — KISMEN** (`0c6e01d`, `c2571c2`): doğal, YZ, 365 gün, kıtlık, M1/M7, arayüz, A/B. Kalan: gerçek Android ve gerçek ağ (KI-0001, KI-0002); kalan bulgular KI-0072.
- **IND2-10, IND2-12, VDES, AST — PLAN / ÖNERİ**: kodlanmadı.

## KOMPLEKS-3.1 + ENDÜSTRİ-1 — Stabilizasyon, kaynak kataloğu ve jeoloji (P0)
Prompt: [prompts/KOMPLEKS-3.1-ENDUSTRI-1.md](prompts/KOMPLEKS-3.1-ENDUSTRI-1.md). Taban `e1b147a`; test edilen oyun kodu `eedd20d`; rapor [reports/KOMPLEKS-3.1-ENDUSTRI-1](reports/KOMPLEKS-3.1-ENDUSTRI-1.md). Main merge/deploy yok; F7, ENDÜSTRİ-2, araç editörü ve asteroitler başlatılmadı.

- **K31-A — KISMEN** (`52f16d8`, `052182f`, `b298534`, `956169f`): araç beklemesi, sucul derin maden, keşif önerileri ve simülasyon adımı tamam. Kalan: gerçek Android ve gerçek ağ (KI-0001, KI-0002). Kanıt: `tests/k31dock.test.ts`, `k31seabed`, `k31advice`, `k31perf`, `bench/k31/`.
- **IND1-01, IND1-02, IND1-03 — TAMAMLANDI** (`9caa229`, `eedd20d`): 15 aile, kayıt 17, tenör, çok bileşenli yatak, yan ürün, kıtlıkta kilitlenme düzeltmesi. Kanıt: `tests/e1ore.test.ts`, `bench/e1/`.
- **IND1-04 — KISMEN** (`4e08f25`, `688e949`): maden kartı, filtre, bilgi sınırı. Kanıt: `e2e/e1.e2e.mjs`. Kalan: gerçek Android ve ağ.
- **IND2, VDES, AST — PLAN / ÖNERİ:** yalnız belge ([ENDUSTRI-2_CONTRACT](design/ENDUSTRI-2_CONTRACT.md), DEC-0085 – DEC-0087); kimlikler [ROADMAP_PRIORITY_V2](ROADMAP_PRIORITY_V2.md) sonunda.

## KOMPLEKS-3 — Görsel kimlik, modüler mimari ve otomasyon (P0)
Prompt: [prompts/KOMPLEKS-3.md](prompts/KOMPLEKS-3.md). Taban `2ff1549`; test edilen oyun kodu `dbb81c4`; rapor [reports/KOMPLEKS-3](reports/KOMPLEKS-3.md). Main merge/deploy yok; F7 ve kapsamlı bilim ağacı başlatılmadı.

- **K3-0 — TAMAMLANDI** (`3d79cae`): denetim ve K2.1 tabanı.
- **K3-1 — KISMEN** (`07fbd3f`, `8ba80af`): ünite yönü ve keşif dengesi tamam. YZ derin maden zinciri yalıtım testinde çalışıyor, doğal koşuda gerekmedi; derin belirti gerçek ağda denenmedi.
- **K3-2 — TAMAMLANDI** (`92f3a09`): bağımsız görsel katmanlar, kalıcı ırk imzası, kayıt 16. Kanıt: `tests/k3mark.test.ts`.
- **K3-3 — TAMAMLANDI** (`ed1e6a1`): 28 büyüme biçimi. Kanıt: `tests/k3flora.test.ts`.
- **K3-4, K3-5 — TAMAMLANDI** (`f9f50cd`): iki geometri ailesi, ırk silüeti, yabancı koloni, büyüyen modüller. Kanıt: `tests/k3arch.test.ts`, `e2e/k3.e2e.mjs`.
- **K3-6 — TAMAMLANDI** (`264786c`, `0672d7d`): 2–3 yuvaya büyüme, 3k biyoorganik araçlar. Kanıt: `tests/k3auto.test.ts`, `bench/k3/auto-*.json`.
- **K3-7 — KISMEN** (`5a2e859`): emülasyonda ölçüldü. Kalan: gerçek Android, YZ simülasyon adımı.
- **K3-8 — KISMEN** (`5a2e859`, `216740d`, `0096b5e`, `0672d7d`, `dbb81c4`): otomatik kabul geçti. Kalan: gerçek Android ve gerçek ağ (KI-0001, KI-0002, KI-0063).
- **K3-9 — TAMAMLANDI**: rapor, görüntüler, belgeler.

## KOMPLEKS-2.1 — Doğal jeoloji, görsel maden katmanı ve maden bolluğu (P0)
Prompt: [prompts/KOMPLEKS-2.1.md](prompts/KOMPLEKS-2.1.md). Taban `4dffe84`; test edilen kod `d5c7959`; rapor [reports/KOMPLEKS-2.1](reports/KOMPLEKS-2.1.md). Main merge/deploy yok; KOMPLEKS-3 ve F7 başlatılmadı.

- **K21-0 — TAMAMLANDI** (`37141bb`): eski üretimde boş karo 0, karo başına ~10 kaynak; taban testleri ve ölçümleri kayıtlı.
- **K21-1 — TAMAMLANDI** (`37141bb`, `b14d17e`): jeoloji sürüm 2, damar biçimi ve derinliği, bolluk %50–200, başlangıç rezervi tabanı, kayıt v15. Kanıt: `tests/k21geo.test.ts`, `bench/k21-geology.json`.
- **K21-2 — TAMAMLANDI** (`0f643ec`): 1.200 m ve 3.000 m tarama erişimi, etiketsiz normal görünüm, maden katmanı, küçük semboller. Kanıt: `tests/k21view.test.ts`, `e2e/k21.e2e.mjs`.
- **K21-3 — KISMEN** (`633282a`, `b14d17e`, `263a468`, `f842b74`, `081cae8`, `d5c7959`): 24 doğal akış, M1/M7, YZ, eski kayıtlar, A/B, görüntüler. Kalan: gerçek Android (KI-0001, KI-0063); kalan bulgular KI-0069.

## KOMPLEKS-2 — Keşif, genişleme ve gerçek madencilik (P0)
Prompt: [prompts/KOMPLEKS-2.md](prompts/KOMPLEKS-2.md). Taban `e99b912`; test edilen kod `3de3410`; rapor [reports/KOMPLEKS-2](reports/KOMPLEKS-2.md). Main merge/deploy yok; KOMPLEKS-3 ve F7 başlatılmadı.
- **K2-0 denetim ve tempo:** TAMAMLANDI · `e342c0e`. DEC-0062, kayıt v14.
- **K2-1 bilgi, keşif, ilk element:** TAMAMLANDI · `6c4cf4d`, `b075f3c`, `266f85b`, `f4fc480`. DEC-0063.
- **K2-2 karakolla genişleme:** TAMAMLANDI · `f8d88c7`. DEC-0064.
- **K2-3 maden hedefi ve ortak kota:** TAMAMLANDI · `fc15a1c`. DEC-0065.
- **K2-4 sade sağ panel:** TAMAMLANDI · `a18570d`, `61980e4`. DEC-0066.
- **K2-5 kabul:** KISMEN · `61980e4`, `3de3410`. verify 600/600, UI e2e 500/0, 6 doğal akış, M1/M7, 120 başlangıç, A/B, kareler. Gerçek Android KOŞULMADI. Kalanlar KI-0055, KI-0064, KI-0065, KI-0068.

## KOMPLEKS-1.1 / TERRAIN-1 — Yerleşilebilir doğal arazi (P0)
Prompt: [prompts/KOMPLEKS-1.1-TERRAIN-1.md](prompts/KOMPLEKS-1.1-TERRAIN-1.md). Taban `1c391c3`; test edilen kod `8cb8073`; rapor [reports/KOMPLEKS-1.1-TERRAIN-1](reports/KOMPLEKS-1.1-TERRAIN-1.md). Main merge/deploy yok; KOMPLEKS-2 başlatılmadı.
- **T0 taban ve kök neden:** TAMAMLANDI · `8962cc9`.
- **T1 doğal relief:** TAMAMLANDI · `8962cc9`, `72a6ce0`. DEC-0061.
- **T2 ayak izi ve temel:** TAMAMLANDI · `48f5f5e`, `72a6ce0`. Dolgu görseldir (KI-0067).
- **T3 sucul çapa:** TAMAMLANDI · `48f5f5e`.
- **T4 kabul:** KISMEN · `392f1b6`, `8cb8073`. verify 566/566, UI e2e 432/0, M1/M7, doğal akış, A/B, kareler. Gerçek Android KOŞULMADI.

## KOMPLEKS-1 — Kompleks çekirdeği (P0)
Prompt: [prompts/KOMPLEKS-1.md](prompts/KOMPLEKS-1.md); tasarım [design/COMPLEX_ECONOMY_V1.md](design/COMPLEX_ECONOMY_V1.md); inceleme [reviews/F6.3-CLOSE.md](reviews/F6.3-CLOSE.md). Taban `267b85e`; test edilen kod `41b494e`; rapor [reports/KOMPLEKS-1](reports/KOMPLEKS-1.md). Main merge/deploy yok; KOMPLEKS-2, BİLİM-1 ve F7 başlatılmadı. Eski kimlikler korunur.
### KOMPLEKS-1-B0 — Denetim, taban ölçümü, damar yetkisi P0
- Durum: TAMAMLANDI · `79ebc54`. Belgeler, başlangıç kiti tabanı, kayıp 344 UI ham çıktısı, yetkisiz damar üretiminin kapatılması.
### KOMPLEKS-1-B1 — Makro yuva, kompleks, modül, tek emir yolu
- Durum: TAMAMLANDI · `5d73057`. 3 yuva, 5/10/15 modül, kur/ekle/sök/büyüt/iptal/kapat; DEC-0060.
### KOMPLEKS-1-B2 — Kayıt göçü, başlangıç kiti, otomasyon
- Durum: TAMAMLANDI · `5d73057`, `bb5eaf6`. v11 → v12, 3k/50k/500k başlangıç, bölge ve YZ aynı yoldan. Doğal otomasyonda 2–3 yuvaya büyüme görülmedi (KI-0065).
### KOMPLEKS-1-B3 — Karo paneli ve geniş kompleks siluetleri
- Durum: TAMAMLANDI · `45ba0d2`, `bb5eaf6`. İleri görsel katalog KOMPLEKS-3'te.
### KOMPLEKS-1-B4 — Doğrulama, kabul, rapor
- Durum: KISMEN. verify 547/547, UI e2e 400/0, M1/M7, doğal akış, A/B, görüntüler, rapor. Gerçek Android KOŞULMADI.
### Sıradaki (başlatılmadı)
- KOMPLEKS-2 (karakol/komşu genişleme, gerçek maden sahası ve hedefi, global damar kotası) → KOMPLEKS-3 (ileri görsel, yönetim paneli) → BİLİM-1 → K1 kabul → F7. Her biri ayrı talimat bekler.

## F6.3-CLOSE — Gezegen oynanışının kapanışı (K1 öncesi dar kapanış)
Prompt: [prompts/F6.3-CLOSE.md](prompts/F6.3-CLOSE.md); inceleme [reviews/F6.3-CONTINUE.md](reviews/F6.3-CONTINUE.md). Taban `3c532ed`. Rapor [reports/F6.3-CLOSE](reports/F6.3-CLOSE.md). Test edilen kod `69c45ae`. Main merge/deploy yok; F7 başlatılmadı. Yukarıdaki F6.3-00..08 kimlikleri ve durumları korunur; aşağıdaki CLOSE kimlikleri onların kalanlarını işler.
### F6.3-CLOSE-00 — Bağlam, sınır ve bütçe (F6.3-00)
- Durum: TAMAMLANDI · `3c532ed`.
### F6.3-CLOSE-01 — Yakın kamera çizimi, zemin, mobil yerleşim (F6.3-07/08; KI-0054, KI-0061, KI-0063)
- Durum: KISMEN · `57f802e`. near2400 çizim 13,02 → 9,66 ms (−%26), stress10k −%21; flora/fauna `surfacePoint` ile eğri+normal; ince hava perdesi; güvenli alan `--hud-z`; KI-0063 emülasyon matrisi PASS. Kalan: araç gövde önbelleği (vehicles200 değişmedi, KI-0064), gerçek cihaz.
### F6.3-CLOSE-02 — Doğal keşif, biyo besleme ve ikmal (F6.3-02; KI-0055)
- Durum: KISMEN · `fb49678`, `69c45ae`. Mahsur başlangıç kurtarması, organik besleme, gevşek yakıt tamponu, YZ sınıf değişimi; M1 19/19 araç hareket, M7 bor 50k 0 → 13.758 km. Kalan: YZ büyük depolu tasarım önerisini uygulamıyor; Si 50k ikinci araç 0 km.
### F6.3-CLOSE-03 — Sualtı kompleks ve sınırlı endüstri otomasyonu (F6.3-04; KI-0048)
- Durum: KISMEN · `d238248`. Sualtı yaşam/araştırma şablonu, `industryLimit` nedenleri, en az rezerv (DEC-0057). Kalan: sualtı şablonu için gerçek dokunuşlu UI e2e.
### F6.3-CLOSE-04 — Komuta, arayüz, faaliyet doğruluğu (F6.3-05, F6.3-04 faaliyet)
- Durum: TAMAMLANDI · `1e80563`. Gerçek dokunuşla Analiz et → sürüş → analiz → İkmal; çekmece grup komutları ve scroll; graf iki parmak pan; faaliyet gerçekleşen/plan (DEC-0058).
### F6.3-CLOSE-05 — Harita rol piktogramları ve görsel LOD (F6.3-06)
- Durum: TAMAMLANDI · `e108dc9`. Dış radyal izdüşüm, gruplar, dokunma döngüsü, hedefleme önceliği, yakın modeller, aç/kapa (DEC-0059).
### F6.3-CLOSE-06 — Kapsam freni ve kayıt uyumu (F6.3-06/08)
- Durum: TAMAMLANDI · `9bac353`, `69c45ae`. v11 değişmedi; isteğe bağlı alanlar doğrulamada; v9/v10/v11 fikstürleri; görev ortası UI kayıt/yükleme ve duraklatma e2e; menzil gidip-gelme hatası düzeltildi. İsteğe bağlı tasarım kartları yapılmadı.
### F6.3-CLOSE-07 — Doğrulama, kabul, rapor (F6.3-08)
- Durum: KISMEN. verify 491/491, UI e2e 344/0, M1/M7 final ham JSON, A/B 4 senaryo × 3, görüntüler, rapor. Gerçek Android K1 KOŞULMADI.

