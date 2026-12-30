# GENESIS — Kararlar (DECISIONS)

Biçim: kimlik · tarih · durum (KABUL / ÖNERİ / ONAY BEKLİYOR / GEÇERSİZ) · karar · gerekçe · alternatifler.
Kural: Daha yeni karar eskisini geçersiz kılar; geçersiz kılınan karar silinmez, durumu GEÇERSİZ yapılır.

## DEC-0001 · 2026-12-20 · KABUL — Takip belgeleri dili
Takip belgeleri Türkçe yazılır, kod ve kod yorumları İngilizcedir. Durum kodları kaynaktaki gibi kalır (BEKLİYOR/DEVAM EDİYOR/KISMEN/TAMAMLANDI/BLOKE). Gerekçe: Kullanıcı Türkçe çalışıyor; kod tabanı uluslararası araçlarla uyumlu.

## DEC-0002 · 2026-12-20 · KABUL — Geliştirme dalı
Tüm F0 çalışması `claude/inspiring-archimedes-ote1wf` dalında yapılır ve oraya push edilir. `main` dalına push yapılmaz, merge edilmez, force push yapılmaz.

## DEC-0003 · 2026-12-20 · ÖNERİ (F0'da uygulanır) — Araç zinciri
TypeScript 6.0.x + Vite 8 + Vitest 5 + ESLint 10 (typescript-eslint 8) + Playwright 1.63 (yalnızca e2e/ölçüm betikleri).
- TypeScript 7.x (latest) yerine 6.0.x seçildi, çünkü typescript-eslint 8.76'nın peer aralığı `<6.1.0`.
- Alternatifler: esbuild/tsup (dev sunucusu ve PWA kabuğu için Vite daha pratik), Jest (ESM/TS için ek yapılandırma gerekir; Vitest Vite ile ortak yapılandırma kullanır), Biome (lint ve format tek araçta, ancak TS tip bilgili kurallar sınırlı), webpack (daha ağır).
- PWA eklentisi (vite-plugin-pwa/Workbox) yerine elle yazılmış küçük bir service worker kullanılır. Gerekçe: bağımlılık yüzeyini küçük tutmak. Alternatif: F10'da Workbox.

## DEC-0004 · 2026-12-20 · KABUL — Renderer
F0 için Canvas 2D. WebGL'e geçiş ancak F0-09 ölçümleri gerekçe sunarsa yapılır; tam 3B motor varsayılan değildir (REQ-F01). Alternatifler: WebGL2 ham, PixiJS (WebGL 2B), Three.js (3B, varsayılan olarak reddedildi).

## DEC-0005 · 2026-12-20 · KABUL — Sayısal determinizm
Simülasyon binary64 kullanır; ancak yalnızca doğru yuvarlanan işlemlere izin verilir (`+ − × ÷ sqrt floor abs min max`). Trigonometri, üs, log ve küp kök için kendi deterministik uygulamalarımız kullanılır (`src/sim/dmath.ts`). Miktarlar, nüfus ve sayaçlar güvenli tamsayıdır. Açılar tur (0–1) cinsindendir.
Gerekçe: ECMAScript, `Math.sin` vb. fonksiyonların sonuçlarını motorlar arasında garanti etmez; çok oyunculu ve replay hash eşitliği için gereklidir.
Risk: `Math.sqrt` için IEEE-754 doğru yuvarlama varsayılır (tüm büyük motorlar donanım komutunu kullanır). Çapraz motor testi F8-06'da yapılacak (KNOWN_ISSUES KI-0004).
Alternatifler: Tamamen sabit noktalı (fixed-point) tamsayı aritmetiği (daha güvenli ama daha yavaş ve karmaşık); WASM içinde deterministik matematik.

## DEC-0006 · 2026-12-20 · KABUL — Zaman ölçeği (prototip)
1 tick = 60 oyun saniyesi; 1× hızda saniyede 10 tick. Hız kademeleri 0/1/2/5/10. Duraklatma ve hız, deterministik durumun dışında, oturum düzeyindedir. Değerler oyun testiyle ayarlanacak (F10-01).

## DEC-0007 · 2026-12-20 · KABUL — Yörünge ve meteor yaklaşımları
Analitik dairesel yörüngeler; meteorlar kütleçekimsiz doğrusal hareket eder; tick içinde gövde hareketi doğrusal kabul edilir; atmosfer gövdeyle birlikte döner; krater yarıçapı enerjinin küp köküyle ölçeklenir (oyun ölçeği). Hepsi YAKLAŞIKTIR ve böyle etiketlenmiştir (REQ-F09). Gerçekçi yörünge hesapları F5-07'de.

## DEC-0008 · 2026-12-20 · KABUL — Çok oyunculu sınır
Yetkili host + izleyiciye göre filtrelenmiş snapshot. Lockstep (yalnızca komut yayını) F0'da seçilmedi, çünkü tam durum replikasyonu sis/gizlilik (F8-05) ile çelişir. Snapshot bant genişliği maliyeti bilinen bir sorundur (KI). Tarayıcıdaki tek oyunculu mod aynı süreçte `LocalSession` kullanır.

## DEC-0009 · 2026-12-20 · KABUL — Kayıt sürümü
Kayıt biçimi `genesis-save` v1 ile başlar. Üretimdeki migrasyon tablosu boştur. Migrasyon zinciri, testte enjekte edilen sentetik bir v1→v2 migrasyonuyla doğrulanır (gerçek eski kayıt yoktur).

## DEC-0010 · 2026-12-20 · KABUL — Renderer kararı ölçüme göre şimdilik Canvas 2D'de kalıyor
TR-008 ölçümleri: JS çizim süresi masaüstünde ~0,8 ms, 4× yavaşlatılmış emülasyonda ~3 ms. FPS kaybı, GPU'suz (SwiftShader) headless ortamdaki rasterleştirmeden kaynaklanıyor (DPR 1'de ~55–58 FPS). Bu veriler WebGL'e geçişi gerektirmiyor. Gerçek Android ölçümü (F10-04) düşük FPS gösterirse önce uyarlanabilir çözünürlük, sonra WebGL değerlendirilecek.

## DEC-0011 · 2026-12-20 · KABUL — DESIGN_ADDENDUM_01 bu pakette uygulanmadı
`main` dalına oturum sırasında eklenen `docs/DESIGN_ADDENDUM_01.md` (a7532b0), kendi metnine göre FOUNDATION.0 uygulama kapsamını genişletmiyor ve sonraki paketlerde entegre edilecek. Kullanıcı talimatı gereği (yalnızca FOUNDATION.0; merge yok) bu dala birleştirilmedi. Ekteki GEN-* gereksinimleri çakışan eski tasarımı geçersiz kılar; entegrasyonu bir sonraki pakette yapılacak. Hepsi BEKLİYOR.

## DEC-0012 · 2026-12-20 · KABUL — Tasarım eklerinin (01..06) ve F1.0 kimliklerinin entegrasyonu
- **Alma yöntemi:** `main` dalındaki `docs/DESIGN_ADDENDUM_01..06.md` ve `docs/prompts/F1.0.md`, `git checkout origin/main -- <dosyalar>` ile bu dala dosya olarak alındı. Merge yapılmadı; main'in eski STATUS.md'si alınmadı, çünkü bu dalın STATUS'u günceldir. DEC-0011'in "sonraki pakette entegre edilecek" maddesi bu kararla kapandı.
- **Durum:** 41 GEN kimliğinin tamamı BEKLİYOR. Eklerin metni, hepsinin tasarım olduğunu ve uygulamanın doğrulanmadığını söylüyor.
- **Aralıkların bölünmesi (yorum):**
  - GEN-BIO-01 karbon, -02 silisyum, -03 karbon-silisyum melez, -04 bor (dördüncü seçenek denge bekliyor). Ortak kurallar BIO-01'e bağlandı.
  - GEN-ART-01 mimari şablonlar, -02 prosedürel varyasyon ve kaliteli varlıklar, -03 YZ devletlerinin görünümü.
  - GEN-HIVE-01 kolektif araştırma motivasyonu, -02 organik kapsül fırlatma.
  - Kullanıcı farklı bir bölme isterse bu karar güncellenir.
- **Tekrar:** Aynı kimlik iki ekte farklı anlamla geçmiyor. Ek 04 ve 05 sırasıyla ek 03 ve ek 04'ü genişletiyor; kimlikler yeni.
- **Kimlik ad alanı:** F1.0 talimatındaki `F1.0-01..06` paket görevleri ile ROADMAP'teki F1 faz backlog'u `F1-01..12` ayrıdır. Kapsam/temel bölümüne `F1.0-00` kimliği verildi.
- **Eski tasarımı geçersiz kılanlar** (MASTER_DESIGN §2.7):
  - F3-04 kurgusal malzemeler → başlangıç kapsamı dışında (GEN-ECO-03).
  - F5-07 "sıkıştırılmış gerçekçi" → "KSP esinli basitleştirilmiş" (GEN-SPACE-02).
  - F3-11/F6-04 şirketler → yalnızca geç oyunda; kovan zihinleri kuramaz (GEN-ECO-02).
  - F4-08 yerli biyosfer üretimi → GEN-WORLD-02.
  - F9-09 gaz devi → yüzey kolonisi yok (GEN-WORLD-05, GEN-ECO-04).
  - F1-06/F1-12/F8-05 → ayrıntısı GEN-EXP-01..03.
- **Çoklu yıldız:** "Tek yıldız sistemi", REQ-P03 ile uyumlu olarak tek sistem demektir; sistemde birden çok yıldız olabilir. GEN-WORLD-04 için toplam akı kullanılır (ÖNERİ).
- **Alternatif:** main'i merge etmek. Reddedildi, çünkü kullanıcı talimatı merge'ü yasaklıyor ve main'in STATUS'u eski.

## DEC-0013 · 2026-12-20 · KABUL — Tuval boyutu ölçülen kutudan; tam ekranda yalnızca gözlenen sonuç
- Tuvalin arka belleği ve kamerası, `getBoundingClientRect()` ile ölçülen CSS kutusundan boyutlanır. `innerWidth`/`innerHeight` kullanılmaz.
- Ölçek eksen başına ayrıdır (`pxW/cssW`, `pxH/cssH`); bu sayede yuvarlama bile anizotropi yaratmaz.
- CSS'te `100dvh` kullanılır; desteklemeyen tarayıcılar `100vh`'a düşer.
- Yeniden boyutlandırma olayları dinlenir: resize, orientationchange, visualViewport, fullscreenchange, ResizeObserver. Ayrıca her karede `clientWidth`/`clientHeight` karşılaştırılır.
- DPR sınırı bir sunum ayarıdır (`genesis.view` localStorage anahtarı). Simülasyon ve kayıtla ilgisi yoktur.
- **Tam ekran:**
  - Yalnızca kullanıcı jestiyle istenir.
  - Standart API kullanılır, webkit öneki yedektir.
  - Başarı yalnızca `fullscreenElement` gerçekten değişirse bildirilir.
  - Ret veya destek yoksa PWA kurulum rehberi gösterilir; `beforeinstallprompt` olayı varsa "Uygulamayı yükle" düğmesi eklenir.
  - Yön kilidi (`screen.orientation.lock`) isteğe bağlı denenir; hatası yutulur ve başarı olarak bildirilmez.
- **Alternatifler:**
  - `visualViewport` boyutunu kullanmak: pinch-zoom'da yanlış sonuç verir.
  - Yalnızca `resize` olayına güvenmek: bazı mobil tarayıcılar URL çubuğu hareketinde olay göndermez.

## DEC-0014 · 2026-12-20 · KABUL — Organik gezegen görünümü: kutup görünümü, sektör otoritesi, önbellekli prosedürel doku
- **Görünüm:** Gövde, dönme kutbunun üstünden bakılan bir disk olarak çizilir. Kenar, simüle edilen yüzey halkasıdır (sektörler). İç kısım simüle edilmeyen yüksek enlemlerin görsel uzantısıdır. Bu nedenle kutup buzulu diskin merkezindedir ve gaz devi bantları halka biçimindedir. Gün/gece sınırı, yıldız yönüne dik çaptır.
- **Otorite:**
  - Kenar bandında (ρ ≥ 0,9) sektör çekirdeği her zaman simülasyonun kara/sıvı sınıfını gösterir. Yalnızca sektör sınırları ±%25 düzensizleştirilir.
  - İç kısım, sektörlerden türetilen kara oranı ile gürültünün karışımıdır.
  - Girdiler F0 arayüzünde zaten görünen verilerdir: yükselti, deniz seviyesi, kraterler, hasar, gövde türü, yörünge. Yeraltı yatakları okunmaz.
- **Yaşam varsayımı yok:** Bitki örtüsü yalnızca simülasyonda uygarlık olan dünyada çizilir; rengi tohumdan seçilir (yeşil, turkuaz, zeytin, pas, mor). Diğer atmosferli dünyalar "çorak" çizilir, çünkü biyosfer GEN-WORLD-02'de belirlenecek. Sıvı rengi yalnızca yıldız mesafesine bağlı görsel bir vekildir ve çözücü iddiası taşımaz.
- **Kraterler:** Simülasyon kraterleri dokuda kalıcı geometri olarak çizilir (koyu taban, açık kenar). Görsel yarıçap okunabilirlik için abartılıdır (0,03–0,13 r) ve fiziksel değildir. Havasız uydulardaki tohumlu "eski" kraterler dekoratiftir: daha soluk çizilir ve simülasyonda karşılığı yoktur.
- **Performans:**
  - Doku yalnızca imza değişince üretilir (krater, hasar, nüfus varlığı).
  - Üretim kareden sonra, kare başına bütçeyle yapılır (yüksek kalite 4 ms, düşük 2 ms).
  - İlk görüşte 32 px'lik doku eşzamanlı üretilir; büyük LOD'lar (yüksek kalitede ≤ 1024, düşükte ≤ 128) dilimli üretilir.
  - Bulutlar ayrı, ≤ 256 px'lik bir katmandır.
  - Önbellek 6 Mpx ile sınırlı ve LRU'dur.
- **Alternatifler:** WebGL shader (DEC-0010 gereği reddedildi: ölçüm gerektirmiyor); harici ücretli üretim veya lisanslı varlıklar (gerekmedi); her karede çizim (pahalı).

## DEC-0015 · 2026-12-20 · KABUL — Yeraltı yuvası prototipi: şema 2, kayıt v2, protokol v2, bilgi sınırı
- **Model uyumu:** F0 modelinde her sektörün gizli bir `undergroundDepthM` alanı (gömülü yatak derinliği) vardır. Prototip bunun üzerine kurulur: sektör başına `floor(undergroundDepthM / 250)` yuva, en fazla 4. Yuvalar gömülü katmanın üstüne kazılır, bu nedenle yatağı okumaz veya değiştirmez.
- **Kazı (`excavate`):**
  - Sahip devlet, sıvı olmayan kayalık sektör, hasar ≤ ‰500 olmalı; boş yuva kalmalı.
  - Maliyet: 30 t demir + 60 t silikat, stoktan düşülür.
  - Uygulama anında yeniden doğrulanır.
- **Yeraltı binası:**
  - `build` komutunun isteğe bağlı `layer: 'underground'` alanı.
  - İzinli türler: konut, atölye, maden. Maliyet yüzeydekiyle aynıdır, yani bedava bina yoktur.
  - Boş kazılmış yuva gerekir. Yüzey (`buildings`) ve yeraltı (`undergroundBuildings`) doluluğu ayrı tutulur.
- **Çarpma:** Örtü (cover) içeren çarpmalarda etkin derinliği kaybedilen yuvalar çöker. `collapseSlots`, önce boş yuvaları, sonra binaları siler. Deterministiktir ve tekrar oynatmayla aynı sonucu verir.
- **Sürümler:**
  - `GameState.schema` 2'ye çıktı. `SAVE_VERSION` 2'ye çıktı; gerçek v1→v2 migrasyonu her sektöre `excavatedSlots: 0` ve `undergroundBuildings: {}` ekler.
  - F0 koduyla üretilmiş gerçek bir v1 kaydı (`tests/fixtures/save-v1-f0.json`) test fikstürü olarak tutuluyor.
  - `PROTOCOL_VERSION` 2'ye çıktı. v1 istemciler sürüm denetiminde reddedilir; sessizce yanlış veri almazlar.
- **Bilgi sınırı:** `underground`, `undergroundDepthM`, `excavatedSlots` ve `undergroundBuildings` alanları başka devletlerin sektörlerinde snapshot'ta `null` olarak gelir; seyirci görünümünde ise hiçbir sektör için gönderilmez. Yerel arayüz de yeraltı hücrelerini yalnızca oyuncunun kendi sektörlerinde çizer; diğerleri "bilinmiyor" taramasıyla gösterilir.
- **Kesit:** Yalnızca istenince çizilir. Manto ve çekirdek şematiktir (simüle edilmez) ve etiketlerde "şematik" yazar.
- **Kapsam dışı (BEKLİYOR):**
  - Yeraltı binalarının ekonomik etkisi: F0'da yüzey binalarının da etkisi yok.
  - Yeraltı ulaşımı ve tüneller: GEN-LAYER-02.
  - Yatak keşfi: F3-03.
- **Alternatif:** Sunum-yalnız katman (kazısız). Reddedildi, çünkü mevcut model temiz bir genişlemeye izin veriyordu ve F1.0 talimatı bu durumda prototipi istiyor.

## DEC-0016 · 2026-12-20 · KABUL — Kamera geçişleri: sunum katmanında, kullanıcı girdisi önceliklidir
- ⌂, ☉ ve çift dokunuş, kamerayı 650 ms'lik yumuşak bir uçuşla hedefe götürür.
  - Konum, hedefin o anki (hareket eden) konumuna doğru karıştırılır; bu yüzden yörüngedeki gezegende tam olarak biter. Ardından takip başlar.
  - Zoom geometrik olarak karıştırılır; büyüklük mertebeleri arasında hız eşit hissedilir.
  - Yumuşatma kübik ease-in-out'tur.
- Kaydırma, kıstırma veya tekerlek bir uçuşu anında keser. Kamera olduğu yerde kalır ve hedefi o andaki ofsetle takip eder; geri sıçrama olmaz.
- `prefers-reduced-motion: reduce` ayarı varsa geçiş anlık kesmedir.
- Kamera simülasyona dokunmaz (REQ-A06). Görsel ölçek (`scale.ts`) ile fiziksel ölçek (km, AU) ayrı kalır.
- Manevra planlayıcı eklenmedi (F1.0 kapsamı dışında).

## DEC-0017 · 2026-12-20 · KABUL — Otomatik grafik kalitesi ve önbellekli aydınlatma
- **Bağlam:** F1.0-05 ölçümünde, CPU'su 4× yavaşlatılmış telefon emülasyonunda (yazılım rasterı) yüksek kalite, F0'dan yaklaşık %30 daha az FPS verdi (TR-015). Döndürülmüş doku çizimi ve iki gradyan geçişi bunun ana maliyeti. Yavaşlatma olmadan fark yok (60 FPS).
- **Karar 1: Otomatik kalite (varsayılan).**
  - Oyun yüksek kaliteyle başlar.
  - İlk 60 kareden sonra 120 karelik ortalama 40 ms'yi aşarsa bir kez düşük kaliteye geçilir (128 px doku, bulut yok). Oyuncu bir bildirim görür.
  - Elle seçilen kalite asla geçersiz kılınmaz. ⚙ panelinde "Otomatik / Yüksek / Düşük" seçenekleri var.
  - F1.0-05'ten önce kaydedilmiş ve açık bir kalite içeren ayarlar elle seçilmiş sayılır.
- **Karar 2: Aydınlatma sprite'ı.**
  - Vurgu ve terminatör gradyanları, orta boy gövdelerde (cihaz yarıçapı 48–512 px) gövde başına tek bir sprite'a çizilir.
  - Sprite, ışık 1° döndüğünde veya boyut değiştiğinde yeniden çizilir. Her karede döndürülmemiş tek bir blit yapılır.
  - A/B ölçümünde (CPU 4×, 3 tekrar) FPS'yi %15–25 artırdı.
- **Reddedilen:** Bulutları yüzey dokusuna gömmek. 1×'te küçük kazanç sağladı, ama 10×'te her karede yeniden çizim gerektirdiği için JS çizim süresini 3 ms'den 10–16 ms'ye çıkardı.
- **Sınır:** Gerçek Android cihazlar tuvali çoğunlukla GPU ile çizer. Emülasyondaki maliyetin cihazda ne olduğu ölçülmedi (KI-0001, KI-0020).

## DEC-0018 · 2026-12-20 · KABUL — F2.0 kapsamı, ek 07–14 entegrasyonu ve kimlik ad alanı
- **Bağlam:** F2.0 talimatı ([prompts/F2.0.md](prompts/F2.0.md)) teknik temel kapanışını (dönüş yönü, KI-0020) ve tür/ana gezegen dikey dilimini istiyor. `main` dalında F1.0'dan sonra DESIGN_ADDENDUM_07..14, DESIGN_DISCIPLINARY_RESEARCH, DESIGN_NONLINEAR_PROGRESSION ve ROADMAP_PRIORITY_V2 eklendi.
- **Karar 1: Belgeler merge olmadan alındı.** Bu belgeler `main`'den dosya olarak kopyalandı (DEC-0012'deki gibi). `main`'deki `STATUS.md` F0 öncesi eski sürümdür ve **alınmadı**. 01..06 ekleri dalda zaten aynıydı.
- **Karar 2: 23 yeni GEN kimliği.** GEN-DESIGN-01, GEN-START-01, GEN-BIO-05, GEN-WORLD-06..08, GEN-ECO-05..07, GEN-BLD-04..07, GEN-DEF-01, GEN-UNIT-01, GEN-AI-01, GEN-REL-01..05, GEN-DIP-01..02. Toplam 64 kimlik; MASTER_DESIGN §2.5, ROADMAP ve STATUS'ta yer alır, `tests/docs.test.ts` denetler.
- **Karar 3: İyileştirmeler yeni kimlik açmaz.** Ek 13 ve 14'teki GEN-START-01, GEN-SPACE-01/09/10 ve GEN-TECH-01 iyileştirmeleri mevcut kimliklerin kabulüne eklenir.
- **Karar 4: Kimlik ad alanı.** `F2.0-00..08` paket görevleridir; F2 faz backlog kimliklerinden (`F2-xx`) ayrıdır. ROADMAP_PRIORITY_V2'deki paket numaraları (0–13) görev kimliği değildir, planlama etiketidir.
- **Karar 5: F1.0 doğrulaması.** Koddaki kayıt sürümü 2, durum şeması 2 ve protokol 2, DEC-0015 ile uyuşuyor. KI-0020 kodda doğrulandı: `terrain.ts` modeli çarpma başına tümüyle yeniden üretiliyor.

## DEC-0019 · 2026-12-20 · KABUL — Çarpma sonrası yerel doku yaması ve ince dilimleme (KI-0020)
- **Bağlam:** TR-017 ölçümü, F1.0'da yoğun çarpma altındaki yavaşlamanın nedenini gösterdi. Her çarpma tüm dokuları ve bulutları baştan üretiyordu; üretim adımları da kare bütçesini aşıyordu.
- **Karar 1: Kirli bölge.** `dirtyRegions(eski, yeni)` iki terrain modeli arasında farklı olabilecek pikselleri kapsayan dikdörtgenleri verir:
  - krater: 1,35 r çevresi;
  - sektör hasarı: sektör dilimi, yarıçap ≥ 0,79;
  - sektör yüksekliği: kıyı pertürbasyonu payıyla genişletilmiş dilim, yarıçap ≥ 0,49 (iç kısımda yükseklik etkisizdir).

  Tür, palet, kıyı (kara/deniz), buz veya gaz/yıldız değişirse sonuç `null` olur ve doku tam üretilir. Alan dokunun %50'sini aşarsa da tam üretilir.
- **Karar 2: Yama.** Dokunun pikselleri ve modeli önbellekte tutulur. Yama, eski piksellerin kopyası üzerinde yalnızca dikdörtgenleri yeniden rasterleştirir ve tuvale `putImageData` kirli dikdörtgeniyle yüklenir. Yeni bir çarpma yama bitmeden gelirse, fark son tamamlanmış modele göre yeniden hesaplanır.
- **Karar 3: Bulutlar** ayrı imzaya (`cloudSignature`) sahiptir ve çarpmayla yenilenmez.
- **Karar 4: Dilimleme.** Üretim ~1024 piksellik adımlarla yapılır (önceden 16k). Böylece kare bütçesi (yüksek kalitede 4 ms) yavaş CPU'da da en fazla bir küçük adım aşılır.
- **Doğruluk:** Yamanın tam üretimle piksel piksel aynı olduğu gerçek çarpmalarla test edildi (TR-017).
- **Bedel:**
  - Dokular için piksel kopyası tutulur: bellek yaklaşık iki katına çıkar (1024 px doku başına 4 MB). `MAX_PIXELS` sınırı tuvaller için geçerli kalır.
  - İlk büyük doku yavaş CPU'da daha geç tamamlanır; bu sürede küçük LOD gösterilir.
- **Reddedilen:**
  - Çarpmada yalnızca küçük LOD'u yenilemek: büyük doku bayat kalırdı.
  - Çarpmaları biriktirip toplu üretmek: kraterler gecikmeli görünürdü.

## DEC-0020 · 2026-12-20 · KABUL — Dönüş yönü: `Body.spin`, şema 3, kayıt v3, protokol 3
- **Bağlam:** F2.0 talimatı §1.1 gezegenlerin farklı yönlerde dönebilmesini istiyor. Yön tohumdan deterministik seçilmeli. Uydunun yörünge yönü ayrı bir kavram olarak kalmalı. Büyük bir fizik yeniden yazımı yapılmamalı.
- **Karar 1: En küçük uyumlu değişiklik.** `Body.spin ∈ {+1, −1}` ve `rotationAt = rotation0 + spin·t/period`. Tüm dönüş tüketicileri zaten bu tek fonksiyonu kullanıyordu: koordinat dönüşümü, çarpmalar, ölçek ve render. Yalnızca bulut kayması ayrıca `spin` ile çarpıldı.
- **Karar 2: Ekran anlamı.** Ekranın y ekseni aşağı baktığı için artan açı ekranda saat yönündedir. F0 ve F1.0'daki tüm gövdeler bu yönde (+1) dönüyordu.
- **Karar 3: Ayrı rastgele akış.** Yön `seedRng(seed, 'spin')` akışından seçilir. Gezegen ve asteroitler için olasılık %50'dir. Yıldızlar +1'dir. Uydular gelgit kilitli oldukları ve yörüngeleri ilerleyen olduğu için +1'dir; doğrulayıcı tersini reddeder.
  - Böylece aynı tohumun diğer tüm değerleri F1.0 ile aynı kaldı. Bu, F1.0 kodunun hash'leriyle test edildi.
- **Karar 4: Uydu yörünge yönü.** Ayrı bir alan eklenmedi; tüm yörüngeler ilerleyendir (DEC-0007). Ters yörünge, gerekirse ileride `orbit` üzerinde ayrı bir alan olarak gelir. `spin` ile karıştırılmaz.
- **Karar 5: Kayıt v3.** Şema 3 ve v2→v3 migrasyonu eski dünyalara `spin = +1` verir. Bu, eski davranışın aynısıdır.
  - Gerçek bir F1.0 kaydı (`tests/fixtures/save-v2-f1.json`, F1.0 koduyla üretildi) ve FOUNDATION.0 kaydı yüklenip 300 tick ilerletildiğinde, eski kodun ürettiği hash'lerle aynı sonucu verir.
- **Karar 6: Protokol 3.** Anlık görüntüler `spin` taşır. v2 istemcileri sürüm denetiminde reddedilir (KI-0019).

## DEC-0021 · 2026-12-20 · KABUL — Tür modeli, basit iklim, YZ başlangıçları; şema 4, kayıt v4, protokol 4
- **Bağlam:** F2.0 §2.1–2.3 oyun öncesi tür, türe uyumlu ana gezegen ve YZ başlangıçları istiyor. Tasarım belgeleri biyokimya, çözücü ve yaşam alanı listelerini veriyor; metabolizma listesi, biyokimya × çözücü uyumu ve iklim sayıları vermiyor.
- **Karar 1: Belgedeki listeler aynen.** Dört biyokimya, dört çözücü, dört yaşam alanı; spekülatif olanlar etiketli; sentetik tür yok; kanat hareket parçası.
- **Karar 2: Varsayımlar açıkça işaretli.** Aşağıdakiler oyun kuralıdır, bilimsel iddia değildir (GEN-DESIGN-01) ve arayüzde "oyun varsayımı" diye yazılır:
  - metabolizma: ışıkla, kimyasal enerjiyle veya başka canlılarla beslenen;
  - biyokimya × çözücü: karbon dördüyle; silisyum metan/amonyak; melez su/amonyak/formamid; bor amonyak/metan (silisyum ve bor bileşikleri suyla tepkimeye girer);
  - çözücü başına sıvı aralığı (fiziksel veri, ~1 bar) ve rahat yaşam aralığı (oyun varsayımı);
  - yer altında fotosentez yok; karasal ve yer altı türü karada yürüyebilmeli.
- **Karar 3: Az ve okunabilir etki.** Beş değer (‰ veya K, tamsayı): hareketlilik, dayanıklılık, inşa maliyeti, sıcaklık toleransı, besin ihtiyacı. Sınırlar kenetlenir. Besin ihtiyacının simülasyon etkisi yoktur (F3-07), yalnızca özet ve riskte kullanılır.
- **Karar 4: Basit iklim.** L = (R/R☉)⁴, denge sıcaklığı ve sera katkısı; sıvı, sıcaklık bir çözücünün aralığındaysa ve atmosfer varsa. Ana gezegende sera etkisi [−40, +150] K aralığında türün hedefine ayarlanır; gerekirse yörünge yuvası değiştirilir, hiçbiri uymazsa yuvanın uzaklığı düzeltilir (koşullar düzeltilir, oyuncu seçimi değiştirilmez). Ayrı `climate` rastgele akışı (yalnızca rastgele ana gezegende).
- **Karar 5: Klasik kip.** `config.species` yoksa (URL `seed`, testler, eski kayıtlar) her devlet nötr türdedir; dünya F1.0 ile aynıdır, yalnızca yeni alanlar eklenir (F1.0 hash'leriyle testli). Ana gezegen iklimi su/karbon olarak ayarlanır.
- **Karar 6: YZ ortak üretimi.** Ayrı `ai-species` akışı; önce gövde, sonra uyumlu tür; 20 deneme, ana gezegene uyumlu yedek, sonra açık hata. YZ türü gövdesinin yerli yaşamını belirler. Oyuncuyla aynı doğrulama ve `assess` kullanılır.
- **Karar 7: Nüfus ve zorluk.** Tür kipinde başlangıç nüfusu `nüfus × (50 + yaşanabilirlik/2) / 100` (en az POPULATION_MIN). Zorluk böylece gerçek bir etkiye sahiptir.
- **Karar 8: Kayıt ve protokol.** Şema 4, kayıt v4 (migrasyon 3: klasik iklim + nötr tür), protokol 4. Projeksiyon diğer türleri ve bulunulmayan gövdelerin yaşamını gizler; `publicPart` bunları tüm izleyiciler için aynı biçimde siler. Migrasyon hataları `SaveError('invalid-state')` olarak sarılır.
- **Reddedilen:** Tam atmosfer kimyası, mevsimler, biyom haritası ve besin ağı (F4-08, GEN-WORLD-02); YZ davranışı (F6); tür bilgisinin keşifle açılması (GEN-EXP-03).

## DEC-0022 · 2026-12-20 · KABUL — Oyun öncesi akışı ve tür şablonu biçimi
- **Karar 1: Giriş.** Uygulama URL'de `seed` yoksa oyun öncesi editörü açar; `seed` varsa eskisi gibi doğrudan klasik başlar. Böylece e2e/ölçüm betikleri ve paylaşılan bağlantılar değişmeden çalışır. Hızlı kayıt varsa editörde "Kayıtlı oyun" düğmesi çıkar.
- **Karar 2: Önizleme = oyun.** Önizleme, oyunun başlayacağı yapılandırmayla aynı `createWorld` çağrısıdır (deterministik). Başlatılan oyunun tohumu, iklimi, dönüşü ve türleri önizlemeyle aynıdır (e2e testli).
- **Karar 3: Engelleme kuralları.** Geçersiz tasarım başlatılamaz ve nedeni yazılır. Başlangıç üretim hatası açıkça gösterilir. Yaşanamaz (rastgele) dünya ikinci onayla başlatılır. Uyumsuz seçim (ör. silisyum + su) otomatik düzeltilir ve bildirilir; seçenek devre dışı görünür.
- **Karar 4: Şablon biçimi.** `{"format":"genesis-species","version":1,"design":{…}}`, kanonik JSON, `localStorage` anahtarı `genesis.species.<ad>`. Yüklemede biçim, sürüm, bilinmeyen alan ve tam tür doğrulaması yapılır; bozuk şablon kullanılmaz, gerekçesi gösterilir. Dünya kayıtlarından ayrıdır.
- **Karar 5: Düzen.** Yatay ekranda iki sütun: düzenleyici (kendi içinde kayar) ve önizleme + özet + Başlat. 360 px yükseklikte çakışma ve yatay kaydırma yoktur (emülasyonda testli).


## DEC-0023 · 2026-12-20 · KABUL — Tür modeli v2: baz/çözücü bedelleri, beslenme, gövde planı, habitat ↔ hareket; şablon v2
- **Bağlam:** F2.1-01 baz ve çözücünün ölçülebilir avantaj **ve** bedel taşımasını, heterotrof beslenme alt seçimini, gövde planına göre sınırlı organ sayısını ve habitatla hareketin ayrılmasını istiyor. Belgeler sayısal değer vermiyor.
- **Karar 1: Sekiz tamsayı etki (‰ veya K), sınırları kenetli.** Hareketlilik, dayanıklılık, inşa maliyeti, sıcaklık toleransı, besin ihtiyacı, **yaşam sıvısı ihtiyacı**, **algı**, **kazı maliyeti**. Değerler `BIOCHEM_EFFECTS`, `SOLVENT_EFFECTS`, `METABOLISM_EFFECTS`, `DIET_EFFECTS` ve `countEffects` içinde; hepsi oyun varsayımıdır (GEN-DESIGN-01) ve arayüzde öyle yazılır. Baz, gövde kimyasıdır; kaynak olarak tüketilmez.
- **Karar 2: Bedelsiz seçenek yok.** Örnek: silisyum +150 dayanıklılık, +10 K tolerans, −%10 hız; metan −%20 besin, −%15 sıvı ama −%10 hız ve −50 dayanıklılık; amonyak +%20, formamid +%30 sıvı ihtiyacı. Karbon ve su referanstır (0).
- **Karar 3: Gövde planı.** Dört plan (iki yanlı yatay/dik, ışınsal, halkalı) organ sayılarını `PLAN_LIMITS` ile simetrik ve sınırlı tutar. Sayı eşiği aşıldıktan sonra fazlası **yalnızca görünüştür** (6+ bacak +%5 hız, 4+ göz +%5 algı, kanat +%10 hız ve uçuş); uzuv yığarak avantaj yok.
- **Karar 4: Habitat ≠ hareket.** Habitat nerede yaşanacağını, organlar nasıl hareket edileceğini belirler. Sucul tür bacak veya kanatla da karaya çıkamaz; yüzme için yüzgeç, dokunaç veya yüzgeçli kuyruk; karada yürüme için bacak veya dokunaç gerekir; kanat yalnızca atmosferde. Aynı `blockedReason` kuralı oyuncu, YZ ve yetkili komut doğrulamasında kullanılır; editör `repairAnatomy` ile tasarımı kurala getirir ve bildirir.
- **Karar 5: Şablon v2.** `version: 2`, v1 şablonları `upgradeDesign` ile her parçanın puan maliyeti korunarak dönüştürülür; bozuk şablon gerekçesiyle reddedilir.
- **Reddedilen:** Sürekli (kayan noktalı) organ boyutları ve serbest iskelet editörü: determinizm, denge ve mobil UI maliyeti yüksek; F3+ için kanca olarak `size`/`covering` alanları var.

## DEC-0024 · 2026-12-20 · KABUL — Tarımsal başlangıç ve sadeleştirilmiş besin / yaşam sıvısı döngüsü; şema 5, kayıt v5, protokol 5
- **Bağlam:** F2.0 incelemesi normal yeni oyunda demo araç/uydu verilmesini ve besinin yalnızca özet olmasını eleştirdi (KI-0022). F2.1-06 tam ekonomi istemeden çalışan küçük bir döngü istiyor.
- **Karar 1: İki kip.** Tür kipi (oyun öncesinden başlatılan oyun) `demoAssets: false` ile başlar: konut, çiftlik, pompa, depo, yönetim, maden, atölye; iki kara birimi ve bir keşif birimi. Klasik kip (URL `seed`, testler, eski kayıtlar) aynen kalır.
- **Karar 2: Birimler.** 1 besin = bir kişinin günlük payı; 1 sıvı = bir kişinin günlük yaşam sıvısı. Her saat (60 tik) çiftlik `70 × verim‰/1000`, pompa türün kendi çözücüsüne erişiyorsa 400 (iç kesimde 200; gövdede o sıvı yoksa 0 ve gerekçe), tüketim `nüfus × ihtiyaç‰ / 24 000`. Kapasite `(2 + 2 × depo) gün`. Başlangıç stoku 3 günlük (kapasiteyle sınırlı); çiftlik sayısı tüketimin %115'i, pompa %120'si.
- **Karar 3: Besin yolu türe göre.** Fotosentez: yıldız ışığı (akı ‰); kemosentez: mineral (bitki örtüsüne bağlı değil); otçul: flora ×1,5; etçil: flora ×1 (av bitki örtüsüne bağlı); hepçil ×1,25. Heterotrof çiftlikleri sektör florasını saatte azaltır, flora tavanına doğru %2/saat yenilenir.
- **Karar 4: Kıtlık ve toparlanma.** Eksik besin −8, eksik sıvı −12 sağlık/saat; yeterli arzla +5. Sağlık 700'ün altında günlük nüfus kaybı (en çok %5), sağlık ≥900 ve boş konutta günlük +%0,2. Stok asla negatif olmaz.
- **Karar 5: Keşif ve bilgi.** Tür kipinde her devletin sektör bilgisi (`known`) vardır; yüzey birimi fiziksel hareketle görüş menzilindeki sektörleri açar (algı ≥1150 ise ±2, değilse ±1). "Keşfet" emri en yakın erişilebilir bilinmeyen sektöre gider, erişilemiyorsa gerekçeyle durur. Projeksiyon keşfedilmemiş sektörün kaynak, flora, sahip, nüfus, bina, hasar ve deniz tabanı derinliğini `null` yapar.
- **Karar 6: Sürümler.** Şema 5, kayıt v5 (migrasyon 4: tasarım v2'ye, flora türetilir, `life`/`known` **kapalı**), protokol 5. Eski dünyalar bedava stok, açlık döngüsü veya sıfırlama almaz; gerçek F2.0 kayıtlarıyla testli.
- **Reddedilen:** Tarif zincirleri, ticaret ve geniş kaynak kataloğu (F4), ayrıntılı nüfus/üreme/mutluluk (F3), araçla keşif (F6), uzaktan gözlem (F5/F7).

## DEC-0025 · 2026-12-20 · KABUL — Tek arazi sorgusu, rölyef silüeti, deniz tabanı katmanı ve gövdeye göre kamera kilidi
- **Karar 1: `terrainAt(body, açı)`** (src/sim/terrainQuery.ts) sektörler arası yumuşak geçiş, iki oktav hash rölyefi ve krater çanakları; çizim, seçim ve birim/bina ankrajı aynı profili kullanır. Gaz devleri ve yıldızlarda katı zemin yoktur. Simülasyon hash'ine girmez.
- **Karar 2: Görsel abartı.** `RELIEF_EXAGGERATION = 0,035/8000`; yakın zoomda `reliefScale` 400 px'e kadar ×1, 1800 px'te ×4,5 (0,25 adımlı, önbellek dostu). Profil 70 px yarıçapın altında çizilmez. Profil önbelleği anahtarı `gövde:örnek:ölçek:kraterler:deniz seviyesi`, en çok 48 girdi.
- **Karar 3: Deniz tabanı yalnızca biliniyorsa** (r > 120 px): sıvı sütunu gradyanı, kaya bandı, taban ve yüzey çizgisi; bilinmeyen sektörde çizilmez.
- **Karar 4: Kamera kilidi** gövde merkezi + ekrandaki yüzey açısıdır (`FollowLock`), gövde dönerken ve yörüngede ilerlerken korunur. Yakın bölge (merkeze uzaklık ≤ 1,15·r + 24 px) sürükleme açıyı döndürür; uzak bölge kilidi bırakır ve serbest kaydırır. Pinch ve tekerlek zoom yapar, açıyı korur. Çift dokunma kilitler (gövde ekranda < 6 px ise önce uçar), boşluğa çift dokunma kilidi bırakır, sistem düğmesi kilidi bırakır. Kamera durumu hash'e girmez.
- **Karar 5: Aydınlatma sprite'ı 3° adımlı ve çeyrek çözünürlükte.** Kilit görünümü her karede döndürdüğü için ekran-uzayı ışık yönü sürekli değişir. Önceki 1° anahtar kilit altında sprite'ı saniyede birkaç kez tam çözünürlükte yeniden üretiyordu (10× meteorda çizim 3,6 → 17 ms). Sprite'ı bir kez üretip döndürerek çizmek (a3f6eb0) yeniden üretimi kaldırdı. Ancak döndürülmüş blit her karede yerel raster maliyeti getirdi (10× meteorda 20,8'e karşı F2.0 23,7 FPS). Son çözüm (6bd69b8): eksene hizalı çizim, 3° adımlı anahtar, çeyrek çözünürlükte üretim. Yumuşak gradyanlar çeyrek çözünürlükte görsel fark yaratmaz; yeniden üretim 16 kat ucuzdur. Ölçümler TR-023'te.
- **Karar 6: Görünmeyecek kadar ince rölyef çizilmez.** Rölyef aralığı ekranda 2 px'ten küçükse yol kırpması yapılmaz, düz disk çizilir. Deniz tabanı kesiti en az 3 px derinlik gerektirir.

## DEC-0026 · 2026-12-20 · KABUL — Prosedürel 2.5D canlı, biyota çizimi, ana menü ve üç sütunlu oyun öncesi
- **Karar 1: Kodla üretilen canlı** (src/app/creature.ts): tasarımdan iskelet (plan, IK'lı bacak, kol, yüzgeç, kanat, dokunaç, kuyruk, baş parçaları), disk birleşimi hacimler, desen, ışık ve gölge; serbest yaw, sabit eğim (0,3). Hareketler (dur/yürü/yüz/uç) `moves()` ile tasarımdan gelir. Materyal baza göre (silisyum plaka ve kristal diken, bor lif/halka, melez sırt plakası); pigment çözücü/habitat/sıcaklığa göre (spekülatif pigment kimyası, oyun varsayımı). Ad değişikliği görünümü değiştirmez. Harici varlık yok.
- **Karar 2: Önbellek.** Görünüş anahtarı tasarımın JSON'u (ad hariç); sprite önbelleği sınırlı LRU (canlı 128, flora 160), 8 hareket karesi; birim ölçeğinde basit LOD.
- **Karar 3: Biyota yalnızca yakın zoomda** (r ≥ 520 px) ve yalnızca bilinen yaşam/sektör için çizilir: flora aileleri (ağaç, çalı, örtü, su altı, mantar, mineral), bölgesel fauna rolleri ve r ≥ 728 px'te nüfus silüetleri. Bilinmeyen biyosfer sızmaz.
- **Karar 4: Ana menü.** URL'de `seed` yoksa ilk giriş menüdür; `seed` varsa oyun eskisi gibi doğrudan başlar (DEC-0022 Karar 1'in yerine). Devam Et yalnızca hızlı kayıt varsa etkin; Çok Oyunculu "henüz mevcut değil" olarak devre dışı (sahte ağ ekranı yok). Menü gezegeni oyunun kendi doku ve rölyef profilinden üretilir, fotoğraf kullanılmaz.
- **Karar 5: Üç sütun.** Sol sekmeli kartlar (yalnızca editör kayar), orta canlı sahnesi (en geniş sütun), sağ dünya önizlemesi + kısa özet + Kaydet/Yükle, Baştan/Önceki, Başlat. Ayrıntılı iklim/dönüş/risk metni katlanır "Ayrıntı" bölümünde; karar kodları normal görünümde yok. Metin alanları blur'da değişikliği kaydeder ama editörü yeniden kurmaz (bir sonraki tıklama kaybolmasın).

## DEC-0027 · 2026-12-21 · KABUL — Nüfus defteri: koloniler, iş gücü, refah, üreme ve kriz; şema 6, kayıt v6, protokol 6
- **Bağlam:** F3.0-01..03 (KI-0022, GEN-START-01, GEN-ECO-01). F2.1'in devlet başına tek besin/sıvı/sağlık özeti, çok gövdeli devlette stokları ışınlıyordu; iş gücü, refah ve üreme yoktu.
- **Karar 1: Tek doğruluk kaynağı.** Nüfus yalnızca `Sector.population`'da durur. Koloni = bir devletin bir gövdedeki topluluğu (`life.colonies[]`, gövde kimliğine göre sıralı): yerel besin ve yaşam sıvısı stoku, sağlık, refah, iş dağılımı, hasat modları, kriz sayaçları. Stoklar gövdeler arasında kendiliğinden taşınmaz (taşıma F4/F7). Toprak kaybedilen gövdenin kolonisi ve yerel stoğu `colonyLost` olayıyla raporlanarak düşer.
- **Karar 2: Başlangıç sayısı aynen.** Seçilen 3.000–500.000 sayısı sessizce değişmez. 'Devlet başına': her devlet bu sayıyla başlar. 'Gezegen toplamı': sayı aynı gövdede başlayan devletler arasında bölünür (kalan ilk devlete). Tür kipinde pay 3.000'in altına düşerse dünya başlatılmaz ve neden gösterilir. Oyun öncesi alanı aralık dışı girişi düzeltirse bunu açıkça yazar. Nüfus sektörlere en büyük kalan yöntemiyle (eşitlikte sektör sırası) dağılır.
- **Karar 3: İş gücü.** Çalışabilir pay yaşam döngüsünden gelir (yavaş 650‰, dengeli 600‰, hızlı 520‰); kalanı bağımlıdır. Dört iş: besin/sıvı, çıkarım/üretim, inşa/bakım, hizmet/keşif (araştırma F5'te eklenecek). Bina başına işçi (`BUILDING_JOBS`, F4 rezervasyon tablosu): çiftlik 300, pompa 100, maden/atölye/rampa 200, depo 50, yönetim 200, konut 25. Üretim doluluk oranıyla ölçeklenir; boş bina üretmez. Ek talepler: yabani hasat sektörü başına 100, bakım bina başına 15 × kimya bakım katsayısı × dünya zorluğu, hasarlı sektör 300, restorasyon 400. İnşa için inşa işçisi, çıkarım için üretim işçisi gerekir (`laborBlock`).
- **Karar 4: Dağıtım modları (`setLabor`).** Otomatik: çiftlik/pompa, hizmet, inşa, üretim, en son yabani hasat; besin veya sıvı kritikse yabani hasat çiftlikten hemen sonra. Öncelik: oyuncunun sırası; kritik durumda besin yine ilk. Elle: oyuncunun payları (toplam ≤ 1000‰), her işin ihtiyacıyla sınırlı; artan kısım boşta kalır. Saatlik hesap; işler saatte en çok max(100, işgücü/20) kadar kayar (salınım yok, testli).
- **Karar 5: Sağlık ve refah.** Sağlık: kıtlık açığıyla orantılı kayıp × (yaşam döngüsü stresi × kimya stresi), yeterli arzda +5/saat, barınaksız iklim zorlaması; tavan 800 + 2 × yaşanabilirlik. Refah (insan mutluluğu değil, işleyiş puanı) 600 tabanına neden listesiyle eklenir: stok güvencesi/kıtlığı, konut, hizmetler, aşırı iş yükü, boşta kalanlar, iklim baskısı, zor dünya; hedefe saatte ±10 yaklaşır. Etkisi: iş verimi 800 + refah/5 ‰; üreme için refah ≥ 300. `unrestRisk()` F4 siyaseti için 0–1000 risk verir (refah 450'nin altında).
- **Karar 6: Üreme.** Günlük oran = yaşam döngüsü (yavaş 15, dengeli 30, hızlı 60 / 10.000) × kimya büyüme katsayısı × sağlık ve refah çarpanları; yalnızca besli, refah ≥ 300 ve konut boşken. Kesirler koloni başına taşınır (küçük grup yuvarlamada kaybolmaz). Konut tavanı aşılmaz. Sağlık < 700 iken günlük kayıp (en çok %5).
- **Karar 7: Yırtıcı kıtlık krizi.** Etçil/hepçil koloni 48 saat aç kalır ve avlanma ihtiyacın yarısını bile karşılayamazsa gelir; koloni başına 5 günde en çok bir kez. Varsayılan politika 'önle': nüfus kaybı yok, refah −150. 'Doğal seyre bırak': nüfusun %2'si kaybedilir, refah −300, sağlık −30. Kriz besin kaynağı değildir. Sunum nötr metindir, görsel şiddet yoktur.
- **Karar 8: Sürümler.** Şema 6, kayıt v6, protokol 6. Migrasyon 5 → 6: tasarıma 'dengeli' yaşam döngüsü; toprak 1000; fauna yerli ekolojiden; devletin F2.1 besin/sıvı stoku kolonilerine nüfus oranında en büyük kalanla bölünür (toplam aynen korunur), sağlık kopyalanır, iş ve refah ilk hesaptan. `life: null` (klasik) kayıtlar dönüştürülmez ve F2.1 koduyla aynı hash'le devam eder (gerçek F2.1 fikstürleriyle testli). Tür şablonu v3.
- **Reddedilen:** Sektör başına ayrı iş gücü ve sektörler arası lojistik (F4), yaş piramidi/hane modeli, tür içi şiddetin görsel sunumu.

## DEC-0028 · 2026-12-21 · KABUL — Yerli ekoloji, hasat modları, hava, stratejik kimlik, YZ yaşam döngüsü ve ad sicili
- **Karar 1: Merkezi tablolar** (src/sim/ecology.ts):
  - `NATIVE_ECO` yerli yaşamın bazına göre yenilenme, besin değeri, kırılganlık, hava duyarlılığı ve fauna payını verir. Karbon hızlı yenilenir ama kolay çölleşir; silisyum yavaş yenilenir ama dayanıklıdır; melez havaya az duyarlıdır ama besin değeri düşüktür; bor besleyicidir ama kırılgandır.
  - `SPECIES_ECO` türün bazına göre büyüme, kıtlık stresi, bakım ve tarım verimini verir.
  - `HABITAT_ECO` sıvıda/karada hasat erişimini ve havaya maruziyeti verir.
  - Her değer bir kez uygulanır. Katlanan bonus yok.
- **Karar 2: Biyom, flora, fauna, toprak.** Biyom sektörün zemininden, yükseltisinden ve sıvısından türetilir; kayıt alanı değildir. Flora tavanı toprak verimiyle ölçeklenir; çiftlik alanları yabani tavanı en çok %60 düşürür. Fauna florayı izler. Soyulmuş zemin (flora < tavanın ¼'ü) kırılganlık oranında toprak kaybeder (çölleşme). Restorasyon inşa işçisiyle toprağı geri kazandırır. Sağlam örtü 6 saatte +1 ile yavaş iyileşir.
- **Karar 3: Hasat modları (`setHarvest`).**
  - Sürdürülebilir (varsayılan): stok tavanın %60'ının altına inmez; saatte tavanın %1'i alınır.
  - Agresif: %10'a kadar; saatte %3.
  - Koruma: hasat yok.
  - Restorasyon: hasat yok, iş gücü ister, yenilenmeyi ve toprak iyileşmesini artırır.
  - Besin yolu metabolizmaya, beslenmeye, habitata ve çözücüye göre değişir: fotosentez ışıkla, kemosentez mineralle, otçul ekinle, etçil sürü/akuakültürle, hepçil karmayla.
  - Çiftlik besini ve yabani besin ayrı sayılır (çift sayım yok). Otlatma, yabani tavanın %40'ının altına inmez (agresifte %10).
- **Karar 4: Hava.**
  - Deterministiktir: gövde, 4 sektörlük bölge ve 6 saatlik dönem hash'inden üretilir, RNG akışı tüketmez.
  - Atmosfersiz gövdede hava yoktur. Sıvılı dünyalarda fırtına/yağmur/sis/bulut/açık, kuru dünyalarda toz/bulut/açık olur.
  - Yağış gezegenin kendi sıvısıdır.
  - Hafif gerçek etkileri vardır: ışık (fotosentez), flora yenilenmesi (yerli duyarlılıkla), dış iş verimi (habitat maruziyetiyle). Gece/gündüz sıcaklık salınımı atmosfer basıncıyla azalır.
  - Uyduların güneş yönü yaklaşık hesaplanır (KI-0028).
  - Görseli yalnızca yakın zoomda ve bilinen sektörlerde çizilir. Düşük kalitede yalnızca bantlar çizilir. Simülasyonu değiştirmez (e2e).
- **Karar 5: Stratejik kimlik** (`strategicIdentity`). Oyun öncesi en çok 3 güçlü ve 3 zayıf yön gösterir. Bunlar simülasyonun kendi tablolarındaki referanstan sapmaların büyüklüğüne göre sıralanır ve kaynağı belirtilir. Kimlik hiçbir değeri değiştirmez.
- **Karar 6: YZ.**
  - YZ türünün devleti 6 saatte bir (ofset 30 tik) karar verir; devlet başına en çok 4 komut.
  - Oyuncuyla aynı doğrulanmış komutları kullanır: iş modunu otomatiğe alma, hasat modu, gerektiğinde pompa/çiftlik/konut inşası, izinli keşif.
  - Kişilik (hash ile 'cesur'/'temkinli') yalnızca kıtlıkta agresif hasada geçmeyi etkiler.
  - Bilinmeyen bilgi, bedava kaynak ya da imkânsız habitat hareketi kullanmaz. Tam stratejik YZ F6/F9'dadır.
- **Karar 7: Ad sicili** (src/sim/names.ts).
  - Normalizasyon büyük/küçük harfi, Türkçe I/ı/İ'yi, aksanları ve noktalamayı yok sayar.
  - Çakışmada ad deterministik olarak " II", " III"… ekiyle çözülür.
  - YZ tür adları birbirini ve oyuncunun adını tekrar etmez.
  - Şablonlar ayrı ad alanıdır. Benzer adlı şablon varsa uyarılır.
  - Eski kayıtta çakışma varsa ad değiştirilmez; yüklemede uyumluluk uyarısı gösterilir.
  - Oyun öncesi zarı arayüzün kendi rastgeleliğini kullanır, dünya tohumunu kullanmaz. Odak almaz, klavye açılmaz.
  - Gelecekteki ad alanları (gezegen, koloni, araç) aynı kurala uyacak.
- **Reddedilen:**
  - Mevsim ve enlem iklimi.
  - Hava cephesi simülasyonu.
  - Tam 3D hava efektleri.
  - YZ'nin politika/askeri kararları.
  - Ad için çevrimiçi sözlük veya küfür filtresi.

## DEC-0029 · 2026-12-21 · KABUL — Fiziksel yerel ekonomi: koloni stokları, katalog, yataklar ve keşif, tarifler, enerji şebekesi, iş emirleri, bölgeler; şema 7, kayıt v7, protokol 7
- **Karar 1: Yaşam saati ve denetçi (F4.0-01).**
  - Yaşam/ekonomi saati `lifeNext` alanıyla işler: bir saat ancak tamamen geçtikten sonra bir kez işlenir (tick 0'da işlem yok; ilk saat tick 60, ilk gün tick 1440). Kayıtta saklanır; v6 → v7'de `ceil(tick/60)*60` (tick 0 ise 60).
  - Her devletin `controller` alanı (`human`/`ai`) vardır; YZ yalnızca `ai` devletler için komut üretir. Değişiklik yalnız host komutuyla (`setController`). Aynı tick'te gönderilen komutlar YZ turundan önce işlenir.
  - "Rastgele uyumlu" ana gezegen en çok 8 tohumlu deneme yapar (yaşanabilirlik ≥ %50), bulamazsa "türüme uygun" kurala döner. Uyumsuz dünya yalnız "Zorlu" seçimiyle.
- **Karar 2: Yerel defter (F4.0-02).** Tür kipinde bütün yapı malzemeleri ve ara ürünler devlet + gövde kolonisinin `stock` alanındadır; `PoliticalState.stock` tür kipinde boştur. Klasik kip (`life: null`) F0 global stokunu ve anında inşayı uyumluluk kipi olarak korur. Rezerv iş emrinin `held` alanıdır (atomik ayırma, iptalde kullanılmayan iade). Kuru katı depo kapasitesi 4.000 t + depo başına 6.000 t; aşan stok saatte fazlanın %2'si kadar görünür biçimde kaybolur. Koloni kaybında malzeme stoku olayda kayıtlı kayıptır (ele geçirme sonraya). Gövdeler arası aktarım yoktur ("nakliye henüz yok", F8).
- **Karar 3: Katalog ve yataklar (F4.0-03).**
  - Eski kimlikler korunur; bakır, alüminyum, titanyum, tungsten, altın, lityum, uranyum eklenir. Nadir/stratejik (iridyum, platin, tungsten, altın, lityum, uranyum) F5'e kadar kilitli. Su ve oyun çözücüleri kazılmaz, pompayla alınır.
  - Yataklar tohumlu hash ile sektöre ve katmana dağılır (`applyGeology`); ana sektöre asgari başlangıç yatağı garanti edilir (silikat 3.000, demir 2.500, karbon 800, bakır 1.200).
  - Keşif: bilinmiyor (sis) → saha tahmini (10'un kuvveti, projeksiyonda) → analiz (kâşifle 360 tick). Başlangıçta sahip olunan sektörler analizlidir. Analizsiz sektörde maden çalışmaz.
  - Tükenme ayarı oyun öncesinde: sonlu (varsayılan), uzun ömürlü (¼ hız), sonsuz.
- **Karar 4: Tarifler (F4.0-04).** Merkezi tablo: çelik (2 demir + 1 karbon | nikel), tel (3 bakır | 4 alüminyum), hafif alaşım (3 alüminyum | 2 titanyum), bileşen (atölye: 2 çelik + 1 tel | alaşım + tel). Rafineri 4, atölye 2 parti/sa, işçi ve güç oranıyla. Çıktı kütlesi girdiden azdır. Tesis hedef stoka göre en geride kalan ürünü seçer; girdi tabanı 150 t (kritik stok sıfırlanmaz); ikame otomatik. Durma nedeni metinle verilir. Geri kazanım yalnız yıkımla: maliyetin %50'si, işin %25'i.
- **Karar 5: Şebeke (F4.0-05).** Düğümler güneş, jeotermal, batarya ve direk; en çok 2 sektör arayla bağlanır (0/360 sarma). Tüketici (maden, rafineri, atölye, rampa) 1 sektör içindeki düğüme bağlanır. Topoloji kayıtta değil, yapılardan türetilir ve önbelleğe alınır; batarya şarjı kayıtlıdır. Güç kW, enerji kWh, tamsayı. Güneş 150 kW × ışık × gün ışığı, jeotermal 180 kW, batarya 1.000 kWh / 200 kW. Kısıntı tüketici grubu önceliğine göre (oyuncu değiştirebilir), grup içinde adil. Çiftlik, pompa, konut ve depo güç istemez (eski koloniler kapanmaz). Hasar üretimi düşürür.
- **Karar 6: İş emirleri (F4.0-06).** Tür kipinde inşa, kazı ve yıkım iş emridir: önizleme, atomik rezerv, işçi-saat, en çok 3 aktif emir (emir başına 200 kişi), malzeme ilerlemeyle tüketilir, meteor hasarı ilerlemeyi siler. Sektör kapasitesi yay uzunluğu/5 (6–300), eğim > 2.500 m yarıya, > 5.000 m çeyreğe iner; direk yer kaplamaz. Rampa tür kipinde kurulamaz (gerçek altyapı değil).
- **Karar 7: Bölgeler (F4.0-07).** Açı aralığı (0/360 sarma) + katman + tür; çakışma yok, benzersiz zar adı, en çok 32. Elle / öneri / otomatik; otomatik 6 saatte bir günlük bütçe içinde en çok 2 açık emir verir. Toplu yıkım önizlemeli; kritik yapı (çiftlik, pompa, konut, depo, yönetim, jeneratör) onay ister. YZ aynı komutları kullanır; kuyrukta 2'den fazla bekleyen emir vermez; strateji (büyüme / koruma / teknik üretim) devlet kimliğinden.
- **Karar 8: v6 → v7 geçişi.** Global mineral stoku nüfusa göre en büyük kalan yöntemiyle kolonilere dağıtılır (toplam aynı); koloni yoksa karantinada kalır. Her koloniye yeni oyundaki başlangıç şebekesi ve ana sektöre başlangıç yatağı verilir (uyumluluk bağışı, KI-0035). Klasik v6 kayıtları F3.0 koduyla aynı hash'e devam eder (fixture testi).
- **Reddedilen:** gövdeler arası anlık transfer; her bina için ayrı nesne/DOM; her tick tüm düğüm çiftlerini taramak; yakıtlı jeneratörü sınırsız çözücüyle açmak; nadir metalleri ileri tariflere bugün bağlamak.

## DEC-0030 · 2026-12-21 · KABUL — Mimari diller ve kompakt ekonomi paneli (F4.0-08/09)
- **Karar 1: Mimari dil türün kayıtlı alanıdır** (`SpeciesRecord.style`): eklemli kabuk, kıvrımlı kafes, katmanlı mineral, organik lif. Önerilen dil kimya ve yaşam alanından gelir (sucul → kabuk, silisyum/bor → mineral, hibrit → kafes, diğer → lif); oyuncu oyun öncesinde değiştirebilir; YZ devletleri deterministik olarak farklı dil alır. Görünüm mekanik avantaj vermez.
- **Karar 2: Çizim.** Kütle dili stilden, silüet ve süs işlevden gelir (2D prosedürel, yan yüz gölgesi, tohumlu oran farkı). Üç LOD: uzak = sektör başına tek işaret, orta = işlev simgesi + adet, yakın (sektör yayı ≥ 36 px) = mimari biçimler, iskele, yıkım, hasar ve şebekesiz uyarısı. Yalnızca oyuncunun kendi iş emirleri çizilir. 3D/Babylon yok.
- **Karar 2b: Önbellek (F4.0-10).** Biten biçimler sınırlı bir sprite önbelleğinden çizilir (en çok 160 giriş; anahtar stil/işlev/cihaz pikseli/renk/250‰ hasar adımı/3 yükseklik varyantı), şebekesiz sektör kümesi oyun saatinde bir hesaplanır. Gerekçe: 10.000 binalı stres A/B'sinde yol çizimi F3.0'a göre FPS'i %10 düşürüyordu; önbellekle fark gürültü aralığında. Görünüm sim hash'ine girmez.
- **Karar 2c: YZ çiftlik yeri (F4.0-11).** YZ ve inşa önizlemesi çiftliği marjinal verime göre puanlar (`farmGain`): doymuş merada bir çiftlik daha 0 kazanç. 500k etçil başlangıcının boyutlaması denenip geri alındı (KI-0036).
- **Karar 3: Ekonomi paneli** beş sekme (Kaynak, İnşa, Kuyruk, Enerji, Bölge), sol sütunda Nüfus/Yaşam paneliyle dönüşümlü. Sayılar simülasyonun kendi planlama işlevlerinden gelir (`planHour`, `buildPreview`, `demolishPreview`, `suggestBuild`). Katalog varsayılan olarak yalnız yapılabilenleri gösterir; diğerleri nedenleriyle istenince. Kalıcı HUD tasarımı değildir.

## DEC-0031 · 2026-12-21 · KABUL — Sürdürülebilir besin, iş gücü sırası, sıvı tankları, stil aileleri ve kalıcı HUD; şema 8, kayıt v8, protokol 8 (F4.1 + HUD.1)
- **Karar 1: Besin işlevleri (F4.1-01).** Mevcut çiftlik modeli genişletildi; yeni besin stok türü açılmadı. İşlev türün diyet/metabolizması ve sektörden gelir: yabani, mera (kara etçil), açık su kafesi (sıvıda etçil), tarım (otçul/hepçil, kemotrof), kapalı yetiştirme (`ranch`). Mera sürdürülebilir taşıma kapasitesinde durur; kapalı yetiştirme besin işçisi, saatte yaşam sıvısı, 3× bakım ve kendi taşıma kapasitesiyle (azalan marjinal verim) çalışır. Başlangıç boyutlaması verim, hava ve konfor bandını hesaba katar (`START_FOOD_MARGIN` 1150, `START_EFFICIENCY` 920). Tesis adı türün bağlamından gelir.
- **Karar 2: İş gücü sırası (F4.1-02).** Otomatik dağıtım: yaşam güvenliği tabanı (ihtiyacın gerektirdiği besin/pompa işçisi, bakım, hizmetlerin yarısı) → geçici öncelik (`boostLabor`, iş başına en çok 168 sa) → bir inşaat ekibi → sanayi. YZ ve oyuncu aynı komutu kullanır; sabit el payı yok, bedava işçi yok. Bir tesis ekibin %40'ıyla başlar.
- **Karar 3: Akışkanlar (F4.1-03).** Çözücü ve yakıtlar `fluids.ts` kaydında (faz, erime/kaynama). Yaşam sıvısı katı depoda değil tanktadır; tank profili gövde sıcaklığından (ortam/ısıtmalı/basınçlı/kriyojenik, kapasite ‰1000/850/600/500), hasarla düşer, dolunca taşma görünür. Aynı fiziksel stok bir kez sayılır: önce yaşam rezervi, yakıt payı yalnız kalandan. Yakıt tarifleri kayıtta ama F5 araştırmasına kilitli; sahte yakıt kaynağı yok.
- **Karar 4: Kayıt v8.** v7'nin depo sıvı günleri aynı kapasitede tanka dönüşür (gerçek F4.0 v7 fikstürüyle testli); yeni alanlar (`boost`, `fuelReserve`, `templates`, `powerAlert`, `powerAlertOff`) isteğe bağlı ve doğrulanır. Şema 8, protokol 8; eski istemci eşleşmez.
- **Karar 5: Bölge şablonları ve uyarılar (F4.1-04).** Şablon tür kaydında saklanır; uygulama alan, yetki ve stok önizlemesiyle iş emri sırası üretir, yıkım ve anlık transfer yapmaz. Enerji uyarısı %90'da açılır, %98'de kapanır, tek gruplu olaydır; kapanıştan sonraki bir gün içinde dönen eksiklik uyarıyı sessizce yeniden kurar. Gece güneşi 0'ın altına inmez (KI-0037).
- **Karar 6: Stil aileleri (HUD.1-04).** Kabul edilen üç aile: A kafes (`lattice`), B katman (`strata`), C kabuk (`shell`). Dördüncü stil `fiber` silinmez, A ailesine eşlenen eski stil olarak okunur. Yeni türlerde varsayılan `lattice`; YZ habitata uygun aile seçer.
- **Karar 7: HUD (HUD.1-01..03).** Kaynak verisi tek saf katmandan (`hudData.ts`), oyuncu görüşüyle sınırlı; DOM en çok 500 ms'de veya tick değişince güncellenir. Tek etkin panel kaydı (`openModule`). Görünüm tercihleri (geliştirici katmanı, saydamlık, ölçek, yakın odak konumu) görünüm ayarlarında; hızlı seçim sabitleri `localStorage`'ta (tohum + ana gövde anahtarı, en çok 8), sim ve MP yetkisinden ayrı. Yakın odak yalnız kamerayı değiştirir.
- **Reddedilen:** besin için alt tür stokları; sınırsız mera; yakıtı ayrı (çift) stokta tutmak; dördüncü stili silip kayıt bozmak; üst çubuğu iki satıra bölmek; kaynak menüsü için hover.

## DEC-0032 · 2026-12-21 · KABUL — Başlangıç bilgisi asimetrisi ve araştırma çekirdeği (F5.0-04)
- **Karar 1: Üç ağaç, üç ortak havuz.** A Yaşam ve Çevre, B Madde/Enerji/Mühendislik, C Uzay/Hareket/Algılama; puanlar Biyolojik/Teknik/Uzaysal havuzlarda ve ağaçlar arası harcanabilir. Çağ sistemi yok.
- **Karar 2: Katalog veri güdümlü** (33 düğüm, kararlı `techId`, AND `req` + OR `anyOf`, doğrulayıcı). F6/F7 bağımlılıkları "gelecek araç paketi" olarak araştırılamaz; işlevsiz ama tamamlanabilir teknoloji yok.
- **Karar 3: Proje modeli.** En çok 3 paralel proje, kuyruk 8; havuz ihtiyacı olan projeler arasında eşit bölünür (kalan önce ilkine); iptal tam iade (rezervasyon politikası) ve yetim kuyruk girdisi düşer; tamamlanma saatlik simülasyon adımında.
- **Karar 4: Puan kaynağı.** Gerçek laboratuvar/gözlemevi: 6/sa × personel × enerji × durum (binde birlik, tam sayı); açık araştırma koloni başına her havuza +1/sa (≥100 nüfus); numune 8, anomali 40, sektör başına devlet başına bir kez.
- **Karar 5: Başlangıç bilgisi** türün kimliğinden: kendi ortamında inşa ve yaşam desteği, başlangıç enerjisi, kemotrof → jeoloji, fototrof → güneş, su dışı çözücü → çözücü kimyası, yüksek algı → gözlem; eski yeraltı habitatı → jeoloji + yeraltı mühendisliği. Hiçbir temel türe evrensel yeraltı erişimi bedava verilmez.
- **Karar 6: Klasik dünyalar** (`research: null`) kilitsizdir; tür dünyalarında araştırma zorunlu alan.
- **Reddedilen:** çağlar; disiplin başına ayrı çok sayıda puan türü; YZ'ye bedava teknoloji; iptalde kısmi kayıp (oyuncuyu cezalandırıp mikro yönetim artırıyordu).

## DEC-0033 · 2026-12-21 · KABUL — Katman portu ve uyumluluk pilonu (F5.0-01, KI-0040)
- Yeraltı tüketicisi yüzey şebekesine yalnız kendi sektöründeki pilon (port) üzerinden bağlanır; aynı sektörde olmak tek başına yetmez. Kendi üreticisi olan yeraltı adası kendi içinde çalışır.
- v8 → v9 geçişinde portsuz, güç tüketen yeraltı yapısı olan sektöre bir yeraltı pilonu verilir (oyuncu mevcut üretimini kaybetmez). Eski jeotermal/kazı kullanımı `B_GEOTHERMAL`/`B_UNDERGROUND` iznine dönüşür.

## DEC-0034 · 2026-12-21 · KABUL — Tek bilgi sözleşmesi ve başlangıç harita profilleri (F5.0-02)
- Yatak bilgisi tek işlevden (`depositKnowledge`): bilinmiyor / tespit (sinyal 0–3) / analiz (2 anlamlı basamak tahmin) / ölçüm (`B_GEO_SURVEY`). UI, overlay, projeksiyon ve YZ aynı işlevi kullanır.
- Harita profilleri (bölge/kısmi/yüzey) yalnız coğrafya (`mapped`) verir; içerik keşif ister.
- Yeni oyunda yeraltı başlangıç habitatı yok; eski kayıt ve şablonlar okunur.

## DEC-0035 · 2026-12-21 · KABUL — Göksel keşif: analitik gözlem ve gökyüzü düzeyleri (F5.0-07)
- Devlet başına gövde düzeyi: gizli/silüet/tespit/yörünge ölçüldü/biliniyor. `sky` alanı yoksa (klasik, eski kayıt) her gövde bilinir.
- Gözlem: gözlemevi-saati; tek hedef/saat; maliyet 4 × bit uzunluğu(uzaklık/yarıçap); parlama konisi (cos > 0,985). Yalnız `sqrt` ve tam sayı: motor bağımsız determinizm. `C_CELESTIAL` ×2 hız ve yörünge ölçümü; ölçülen gövdede bakan yarımküre yalnız coğrafya olarak haritalanır.
- Projeksiyon düzey < 2 gövdeden ad, iklim, arazi ve sektör verisini siler; `publicPart` gövdeleri yalnız ortak taslakla karşılaştırır.
- **YAKLAŞIK:** gece/gündüz ve gövde engellemesi yok; yörünge ölçümü kesin yörüngenin kendisini gösterir (belirsizlik elipsi yok).
- **Reddedilen:** ışın izleme; gövdeleri projeksiyondan tamamen çıkarmak (meteor ve uydu başvuruları bozulurdu).

## DEC-0036 · 2026-12-21 · KABUL — Depo hizmeti ilk dilimi (F5.0-08)
- Depo = depo binası olan sektör veya koloni çekirdeği (en kalabalık sektör; her zaman hizmet verir, kilitlenme yok). Menzil max(3, ⌊n/16⌋) sektör; yeni depo 2× menzile kadar.
- İş emri rezervasyonu değişmedi; ekip en yakın depodan sektör başına 1 saat yürür (`WorkOrder.arrive`), yolda ekip payı almaz.
- Kompleks/footprint, bireysel işçi ve yük taşıma sonraki dilim (KI-0043).

## DEC-0037 · 2026-12-21 · KABUL — Açık izin listeli görünüm, canlı görüş ve son görülen (F5.1-01, KI-0042)
- **Karar 1: İzin listesi.** Host projeksiyonu yetkili gövdeyi kopyalayıp alan silmez; her alan ayrı ayrı seçilir (`src/net/view.ts`).
  - Bilinen gövdeler (yıldız, keşfedilen gövdeler, klasik dünyalar) `bodies` içinde, sektör sektör bilgi sözleşmesiyle gider.
  - Tespit edilmiş ama keşfedilmemiş gövdeler (gökyüzü düzeyi 1–3) ayrı `sky` listesinde, yalnız düzeyin izin verdiği alanlarla gider:
    - düzey 1: kaba konum ve boyut, nötr silüet;
    - düzey 2: kaba özellikler; kesin yörünge yok;
    - düzey 3: ölçülmüş yörünge.
  - Gizli gövde (düzey 0) hiç gönderilmez: kimlik, yuva ve sayı dahil.
- **Karar 2: Üç ayrı bilgi.**
  - Kalıcı harita (`known` / `mapped`): yalnız arazi ve yatak bilgisi.
  - Canlı görüş: kendi koloni sektörleri (yarıçap n/64), birimler (n/32) ve uydu izi (n/16) çevresi, bu saat için.
  - Son görülen (`PoliticalState.seen`, en çok 64 kayıt): yabancı birimin son görüldüğü yer ve tick; görüş dışında güncellenmez.
  - Görüş dışındaki keşfedilmiş sektörde başka devletin sahiplik, nüfus ve bina bilgisi gönderilmez.
- **Karar 3: Arazi gizliliği.** Haritalanmamış karanın yüksekliği gönderilmez. Deniz tabanı derinliği hiçbir harita profilinde gönderilmez.
- **Karar 4: Gözlem engeli.** Gözlem engeli analitiktir: bakış doğrusunu kesen gövde diski hedefi gizler. Yalnız `sqrt` ve tam sayı kullanılır, ışın izleme yok.
- **Karar 5: Tek kural.** Render, seçim, komut doğrulama, host ve YZ aynı görüş işlevini (`sightFn`) kullanır. Hata mesajları gizli gövde veya birim adını vermez.
- **Karar 6: Kenar işareti.** Ana gezegen ekran dışındaysa ekran kenarında yön oku gösterilir.
- **Protokol:** 10.
- **Reddedilen:**
  - sahte yer tutucu gövde göndermek;
  - son görülen koloni ve tesis hafızası (bu pakette yok; görüş dışı bilgi gösterilmez).

## DEC-0038 · 2026-12-21 · KABUL — Bina yerleşimi ("site") ve kompleksler (F5.1-02, KI-0043/0045)
- **Karar 1: Defter ve yerleşim.** Sektör başına bina sayıları (`Sector.buildings`) yetkili ekonomi defteri olarak kalır. `sites` bunun üstündeki yerleşim katmanıdır.
  - Pilon dışındaki her yüzey binasının tam bir site kaydı vardır: kimlik, yuva (sektör kapasitesinin bir dilimi), varyant tohumu, isteğe bağlı kompleks.
  - Değişmez: bir sektörde T tipi site sayısı = `buildings[T]`. `syncSites` bunu dünya üretimi, başlangıç kiti, meteor ve geçişten sonra yeniden kurar.
  - Site kapasite, üretim veya maliyet eklemez; çift sayım yoktur.
- **Karar 2: Yerleşim akışı.**
  - Oyuncu inşa seçer, hayalet önizleme görür, yuvaya dokunup onaylar. Emir seçilen yuvayı taşır.
  - YZ ve otomasyon aynı doğrulamayı kullanır; varsayılan, en yakın boş uygun yuvadır.
  - Eğim sınırı yaklaşık 2° (0,035). Tipik başlangıç dünyasında kara yuvalarının en dik %1–2'si reddedilir.
- **Karar 3: Zemin.** Sıvı sektörde site, deniz tabanındaki katı zemine oturur; su yüzeyi ayrıdır. Render ve seçim aynı yuvayı ve aynı zemini kullanır.
- **Karar 4: Kompleksler.** Beş tür var: tarım, sanayi, enerji, araştırma, kent merkezi.
  - Uyumlu komşu yuvalar kompleks oluşturur; en çok 8 üye.
  - Kompleksin yanına eklenen bina %15 daha az iş ister (ortak altyapı). Bu bedava kapasite çarpanı değildir.
- **Karar 5: Görsel.** Hava bandı yumuşak pus ve yağış çizgisi olarak, mülkiyet halkası ince çizgi olarak çizilir.
- **Geçiş:** v9 → v10. Site'ler sayıları birebir yansıtır (testli).
- **YAKLAŞIK:**
  - yalnız yüzey binalarının site'i var; yeraltı ayrı derinlik ve alan olarak site almadı;
  - her bina tek yuva kaplar (çok yuvalı geniş footprint yok).

## DEC-0039 · 2026-12-21 · KABUL — Depo ağı ve ekipler (F5.1-03, KI-0043, KI-0040)
- **Karar 1: Depo ekip kapasitesi.** Koloni çekirdeği 3 ekip, her depo binası +2 ekip; depo başına en çok 10.
  - Ekipler inşaat iş gücünden gelir. Aynı ekip iki işe birden atanmaz.
  - Fazla emir "ekip yok" nedeniyle bekler.
- **Karar 2: Yürüyüş mesafesi.** Ekip gerçek yüzey yayı boyunca yürür (km; gezegen boyutuna bağlı), hızı 600 km/oyun-saati. Depo sektörü dışındaki işe yolculuk en az 1 saattir.
- **Karar 3: Erişim.** Erişim türün habitatına göre denetlenir.
  - Kendi toprakları geçilebilir (feribot veya geçit).
  - Yabancı veya habitat dışı sektörde geçit araştırması yoksa hizmet verilmez.
  - YZ, toprakları habitat dışına taşarsa önce geçiş teknolojisini araştırır.
- **Karar 4: Depo uzatma.** Depo binası menzili uzatır. Ağı genişletmek için yeni depo 2× menzile kadar kurulabilir. `suggestBuild`, yer kalmayınca depo uzatmasını önerir.
- **Karar 5: Ortak stok.** Ortak koloni stoğu tek fiziksel muhasebe olarak kalır. Depo binasının sökümü veya meteorla yıkımı ekip kapasitesini düşürür.
- **KI-0040:** sucul türün deniz tabanı sektörü, gücü yalnız o sektörde port varken şaft üzerinden alır (testli).
- **YAKLAŞIK:**
  - ekip hızı sabit;
  - depo stok kapasitesi ayrı bir sınır değil;
  - bölge otomasyonu "neden kuramadı" açıklaması yalnız mevcut bekleme nedenleriyle sınırlı.

## DEC-0040 · 2026-12-21 · KABUL — Maden damarları (F5.1-04, KI-0041)
- **Karar 1: Damar yapısı.** Aynı kaynağın komşu sektörleri bir damar oluşturur (`veins`, kararlı `id`). Damar en çok 4 sektördür ve 0/360 sınırında bütündür.
  - Yataklar sektörlerde kalır; damar yalnız bağlantıdır. Kütle yapı gereği korunur.
- **Karar 2: Ortak rezerv ve çekim sınırı.** Damar başına saatlik debi = sektör sayısı × 40 t.
  - Maden önce kendi sektöründen, sonra en yakın damar üyesinden çeker.
  - Aynı damardaki iki maden aynı rezervi ve aynı debiyi paylaşır.
- **Karar 3: Meteor tortusu.** Meteor tortusu komşu damara katılır ya da yeni damar başlatır.
- **Karar 4: Derinlik bantları.** Yüzey, deniz tabanı ve yeraltı ayrı derinlik bantlarıdır.
- **Karar 5: Görünüm.** Projeksiyon yalnız analiz edilmiş damar üyelerini gönderir.
- **Geçiş:** v9 → v10, şema 10. Tek ton taşınmaz. 58f1b86'da üretilmiş gerçek bir v9 fikstürüyle testli.
- **YAKLAŞIK:**
  - malzeme hedef stoğuna göre otomatik maden yerleşimi yok;
  - YZ'nin damar hedefi seçmesi ayrıca test edilmedi.

## DEC-0041 · 2026-12-21 · KABUL — Araştırma hızı: açık araştırmada yumuşak kapasite (F5.1-05, KI-0044)
- **Karar 1: Açık araştırma.** Açık araştırma her havuza +1 puan verir: yalnız her `openPeriod`'uncu saatte.
  - `openPeriod = 1 + ⌊araştırılan / 3⌋`; başlangıç bağışları sayılmaz.
  - Hiç durmaz. Başlangıç yolu (laboratuvar, gözlem, gözlemevi) kilitlenmez.
- **Karar 2: Laboratuvar ve saha ödülü.**
  - Laboratuvar 6 → 8 puan/sa, personel, enerji ve hasar oranlı.
  - Numune ödülü 8 → 12, anomali 40 → 60.
- **Karar 3: Ayrı sayım.** `ResearchState.granted` başlangıç bağışlarını ayrı tutar. Rapor bağışlanan, araştırılan ve gelecek düğümleri ayrı sayar.
- **Karar 4: Gösterim.** Hız günlük olarak, ETA saat cinsinden gösterilir.
- **Ölçüm (M1/M6, 30 gün):**
  - laboratuvarsız 3k koloni 8–10 teknoloji araştırdı (F5.0: 15–16);
  - laboratuvarlı 50k/500k YZ 25–28 teknoloji araştırdı (araştırılabilir 29).
- **Reddedilen:** açık araştırmayı tamamen kaldırmak (normal habitatta kilitlenme riski).

## DEC-0042 · 2026-12-21 · KABUL — Araç parça kataloğu, tasarım ve revizyon sözleşmesi (F6.0-01/02)
- **Karar 1: Parça kataloğu v1.** Kararlı parça kimlikleri, mekanik (`m_*`) ve biyolojik (`b_*`).
  - Yuvalar: gövde, hareket, güç, depo/yakıt, sensör, koruma, yaşam desteği.
  - Her parça sınıf uyumu, teknoloji kilidi, maliyet, kütle, iş ve fiziksel etki taşır.
- **Karar 2: Tasarım (blueprint) alanları.** `id` + `rev`, ad, sınıf, rol (keşif/taşıma), üretim tarzı, parçalar, görsel tohum, katalog sürümü, tick.
  - Yeni revizyon eskisini silmez; mevcut araçlar kendi revizyonunda kalır.
  - Yeni araştırma canlı aracı değiştirmez; yükseltme retrofit emriyle olur.
- **Karar 3: Araç örneği.** `Unit.kind = 'vehicle'` ve `vehicle` verisi:
  - tasarım ve revizyon, görünüş (sınıf, tarz, parçalar, tohum);
  - yakıt, yardımcı güç, yaşam, durum, görev, km.
- **Karar 4: Sınıflar.** Kara, deniz yüzeyi, sualtı ve atmosferik uçak.
  - Uçak yörüngeye çıkmaz; uzay sınıfı üretilemez (F7).
  - Atmosfer 100 mbar altındaysa uçak üretimi, emri ve grubu reddedilir (`bodyBlock`); deniz ve sualtı için sıvı deniz gerekir.
- **Karar 5: Görsel.** Görünüş tasarımda kaydedilen parça kimlikleri ve tohumdan çizilir. Yeniden yüklemede aynı kalır.
- **Karar 6: Ön tanımlı birimler.** Mevcut kâşif (`scout`) birimleri ayrı tür olarak kalır; araç sözleşmesine taşınmadı.

## DEC-0043 · 2026-12-21 · KABUL — Araç zaman ölçeği ve LOD (F6.0-04/06)
- **Karar 1: Zaman ölçeği.** Araç hızları km/sa'dir ve `VEHICLE_TIME_SCALE = 20` ile oyun zamanına sıkıştırılır.
  - 1 tick = 60 s'de araç 20 dakikalık yol alır.
  - Gerekçe: gezegen ölçeğinde gerçek hızla bir sektör geçmek günler sürerdi. Ölçek UI'de belirtilir.
- **Karar 2: Görev adımı.** Görev mantığı saatliktir. Hareket tick başına ilerler ve yakıt yalnız alınan yola göre harcanır.
- **Karar 3: LOD.**
  - Model ancak ekran yarıçapı 360 px üstündeyken çizilir; boyu `clamp(r/60, 9, 32)`. Uzakta ikon çizilir.
  - Aynı yerdeki araçlar (1/64 tur) tek model ve "×N" olarak çizilir.
  - Kamera ve LOD durum değiştirmez.

## DEC-0044 · 2026-12-21 · KABUL — Araç üretim tarzı ve tarifleri (F6.0-01/03)
- **Karar 1: Pregame seçimi.** Oyuncu mekanik ya da biyo-organik üretim tarzını seçer; varsayılan ve eski kayıt mekaniktir.
  - YZ tarzı tohumdan değil tür kimliğinden gelir: sucul veya amfibik heterotrof biyo-organik, diğerleri mekanik.
  - Bu seçim Hive Mind ya da biyokimya seçimiyle aynı şey değildir.
- **Karar 2: Mekanik üretim.** Atölyede çelik, bileşen ve tel ile montaj; personel ve enerji gerekir.
- **Karar 3: Biyo-organik üretim.** Biyolaboratuvarda endüstriyel biyokütleden büyütme.
  - Tarif: 2 t besin + 1 t çözücü + 1 t karbon → 1 t biyokütle; biyolaboratuvar saati başına 2 parti.
  - Yalnız fazladan üretilir: iki günlük besin ve bir günlük çözücü korunur. Biyokütle nüfus besiniyle aynı stok değildir.
- **Karar 4: Emir akışı.**
  - Malzeme emirde bir kez alınır. İptalde bitmemiş pay oranında iade edilir.
  - Kuyruk koloni başına en çok 32 emir. İş hızı 60 iş/sa × personel × enerji.
  - Araç tesis sektöründe ya da komşu uygun sektörde (deniz/sualtı için su) boş depoyla doğar.
- **Karar 5: Retrofit.** Aracı tesiste yeni revizyona getirir; parça farkı kadar malzeme ve iş ister.
- **Karar 6: Bakım ve onarım.**
  - Yıpranma yol ve sert ortamla artar.
  - Mekanik araç limanda bileşenle onarılır. Biyo-organik araç limanda kendini yavaşça onarır.

## DEC-0045 · 2026-12-21 · KABUL — Yakıt, güç, yaşam desteği ve ikmal (F6.0-05)
- **Karar 1: İtki yakıtı.** Hareket ve aktif itki yakıt harcar. Park etmiş araç itki yakıtı harcamaz (testli: 100+ tick sabit).
  - Taşıyıcılar:
    - batarya (kWh);
    - çözücü (türün çözücüsü yanıyorsa);
    - sentetik yakıt (rafineri: 3 karbon → 1, `B_PROPELLANT`);
    - biyokütle (metabolik).
  - Çözücü ve itki yakıtı ayrı rezervlerdir; aynı madde iki kez sayılmaz.
- **Karar 2: Ayrı rezervler.** Yardımcı güç (20 kWh) ve organik yaşam desteği (t başına 100 saat) itki yakıtından ayrıdır. Mekanik araç mürettebatsızdır, besin ve çözücü istemez.
- **Karar 3: Liman (dock).** Kendi koloni ya da depo sektörü, sınıfa uygun konumda.
  - Dolum sırası: koloni stoğu, bataryalar, şebeke fazlası (`genKw − servedKw`, en çok 50 kW, karşılanan talebe yazılır).
  - Depo yalnız tam ton doldurulur; kütle yaratılmaz.
- **Karar 4: Menzil ve ikmal.**
  - Menzil denetimi güvenlik payıyla yapılır (×1,2).
  - Yetmezse en yakın ulaşılabilir, uyumlu ve stoklu limana gidilir; dolumdan sonra önceki göreve dönülür.
  - Stok yoksa uyarı verilir ve araç güvenli park eder; stok gelince kendiliğinden dolar.
  - Yakıt 0 iken araç hareket etmez (mahsur uyarısı).
- **YAKLAŞIK ve sonraki iş:**
  - filo içi yakıt aktarımı yok;
  - uçak için acil iniş ayrı modellenmedi (güvenli park);
  - düşük yerçekimi etkisi yok;
  - liman şarjı şebeke talebine eklenmez (yalnız fazla);
  - taşıma rolü kapasite verisi taşır ama yük taşıma emri yok.

## DEC-0046 · 2026-12-22 · KABUL — HUD ölçeği, yerinde DOM yamalama ve kilitli pinch+pan (F6.1-01)
- **Karar 1: HUD ölçeği.** Ayarlarda %70–120 (5'lik adım), tek CSS değişkeni `--hud-z` ile; kısa ekranlarda (`hud-short`, `hud-tiny`, `n900`, `n700`) katlanan modül şeridi. Ölçülen: %70'te üst çubuk 33,6 px, en küçük düğme 28×28 (KI-0056); %120'de 57,6 px ve 48×48.
- **Karar 2: Yerinde yamalama (`morph`).** Canlı paneller (ekonomi, yaşam, araştırma, araç) her yenilemede yeniden kurulmak yerine yeni ağaçla yerinde eşlenir; kaydırma ve odak korunur. `on*` işleyicileri kopyalanır; form denetimlerinde işleyici çalışmadan önce canlı değer, işleyicinin kapattığı yeni öğeye aktarılır (bu yapılmayınca araç tasarım adı kayboluyordu, F6.1-05'te bulundu ve düzeltildi).
- **Karar 3: Kilitli kamera.** Kilit açıkken de pinch hem yakınlaştırır hem kaydırır; kilit yeniden uygulanır, kaydırma ⌂ ile sıfırlanır.

## DEC-0047 · 2026-12-22 · KABUL — Altı iş kategorisi, öncelik düzeyleri ve kayıt v11 (F6.1-02)
- **Karar 1: Kategoriler.** `food`, `service`, `mining`, `industry`, `build`, `science`. Maden → maden; güneş/jeotermal → hizmet; biyolab/teknolab/gözlemevi → bilim. Atölye araç üretimi sanayi, biyolab araç büyütmesi bilim işçisiyle çalışır.
- **Karar 2: Öncelik.** Otomatik modda kategori başına yüksek/normal/düşük (`laborLevel`; normal anahtarı siler). Sıra: ekip ilk dilimi → düzeye göre (kararlı) → yaban; güvenlik tabanı (besin, enerji üreticisi işçileri + hizmetin yarısı) her zaman önce.
- **Karar 3: Anında üst sınır.** Bir kategorinin talebi düşünce fazla işçi aynı saatte serbest kalır; artış kademeli kalır.
- **Karar 4: Göç.** Kayıt v11, şema 11, protokol 11. v10'daki `industry` işi ve payı o anki bina ağırlıklarıyla maden/sanayi/hizmet/bilim'e en büyük kalanla bölünür; öncelik listesinde `industry` → `mining, industry, science`; kayıt günlüğündeki `setLabor` komutları da yeniden yazılır. Fikstür: `tests/fixtures/save-v10-f60-species.json`.

## DEC-0048 · 2026-12-22 · KABUL — İlk rafineri, atölye yedeği ve YZ bilim dengesi (F6.1-03)
- **Karar 1:** İlk rafineri kapısı `işgücü − çekirdek − bakım − ⌈hizmet/2⌉ ≥ iş emri ekibi`; boştaki atölyenin talebi sayılmaz.
- **Karar 2:** Gövdede rafineri yokken atölye çelik 60 t / tel 30 t yedek bırakır (pilon ve üretici için).
- **Karar 3:** YZ laboratuvar seçimi: henüz hiç kurulmamış açık havuz önce; odak havuzunda 150k nüfus başına ek laboratuvar. Boş alana şebeke ulaşmıyorsa yerel güneş/jeotermal önerilir.
- **Karar 4:** YZ araç tasarımı tesisi hazır olan sınıfı seçer; tesis yalnız o sınıfın doğabileceği sektöre kurulur; eski tasarımlı boştaki araç retrofit edilir.

## DEC-0049 · 2026-12-22 · KABUL — Hava aracı acil inişi ve sektör sınırında dönüş denetimi (F6.1-05)
- **Karar 1:** Uçarken yakıtı biten hava aracı kalan menzilde en yakın karaya iner; yoksa acil iniş: araç durur, kondisyon −250 (sıvıda −500), görev iptal. Yerde/limanda duran araç acil iniş yapmaz, ikmal bekler.
- **Karar 2:** Hareket eden araç her sektör sınırında en yakın limana güvenlik paylı (×1,2) yakıtı kontrol eder; yetmiyorsa hemen limana döner (saatlik denetim hızlı araç için kabaydı). Dönüş görevindeki hava aracı eve yetmiyorsa ulaşılabilir limana/karaya sapar.
- **Karar 3:** Keşif hedefi yalnız tam depo gidiş-dönüş menzilindeki sektörlerden seçilir; kalmamışsa açık neden gösterilir (KI-0055).
- **Karar 4:** Hedef sektörün içindeyken yön merkeze göre seçilir (uzak kenardan giren araç sınırda salınıyordu).

## DEC-0050 · 2026-12-22 · KABUL — Santral kadrosu ve enerji defteri (F6.2-01)
- **Karar 1:** Güneş ve jeotermal üretimi `powerStaff/1000` ile ölçeklenir. Hizmet işçileri önce santral pozisyonlarına gider ve bir kez sayılır; kalan hizmet işçileri diğer hizmet binalarını doldurur. Hasarlı sektör yalnız çalışan pozisyonlarını sunar.
- **Karar 2:** Otomatik dağılım `laborOrder` ile besin ve hizmeti (santraller dahil) önce tutar; elle dağılımda santral açığı uyarı olarak gösterilir.
- **Karar 3:** Saatlik enerji defteri: `stored = max(0, next − charge)`, `spare = max(0, üretim − hizmet − depolanan)`, `dischargeLeft` batarya deşarj sınırı. Araçlar yalnız aynı bileşenin fazlasından ve kendi bileşeninin bataryalarından (deşarj sınırı içinde) çeker; şebekesiz limana enerji yok. Aynı kWh iki kez harcanamaz.
- **Karar 4:** İş gücü yumuşatması saatte işgücünün %5'i (en az 100). F6.1 raporundaki "%20" yanlıştı.

## DEC-0051 · 2026-12-22 · KABUL — Kompleks şablonu tek emir grubu (F6.2-02)
- **Karar 1:** Üç şablon: yaşam (3 konut, sivil), bilim (biyolab + teknoloji lab + gözlemevi), maden/sanayi (maden + rafineri + depo). Bina sayıları ekonominin otoritesi kalır; şablon ek kapasite veya üretim vermez.
- **Karar 2:** Ayak izi tek sektörde bitişik yuvalar; sektör sınırını asla aşmaz (açık kural). Her yuva boş, bekleyen emirsiz ve eğim sınırının altında olmalı; her üye kendi `buildPreview` denetiminden geçer.
- **Karar 3:** İlk üye tam iş, diğerleri mevcut kompleks kuralıyla iş −%15. Üye emirleri `group` ve `foot` taşır (isteğe bağlı alanlar; kayıt v11 değişmedi). Bir üyenin iptali grubun tamamını iptal eder ve tutulan bütün malzemeyi iade eder. Tamamlanan üyeler ayak izinde tek kompleks olur.
- **Karar 4:** En yakın depo ekibi meşgulse menzildeki sıradaki ulaşılabilir deponun boş ekibi yürüyerek gelir (varış ETA'sı `arrive`).

## DEC-0052 · 2026-12-22 · KABUL — Araştırma grafiği ve iş gücü sekmesi (F6.2-04/05)
- **Karar 1:** Grafik `TECHS`'ten türetilir: sütun = ağaç içi en uzun önkoşul zinciri, şerit = Kara/Sucul/Yeraltı/Ortak (yalnız UI gruplaması; teknoloji verisinde şerit alanı yok). VE kenarı düz, VEYA kesikli; ağaçlar arası önkoşul düğümde etiket.
- **Karar 2:** Düğüm ayrıntısı mevcut `research` komutlarıyla (başlat/kuyruk/duraklat/iptal). Yakınlaştırma düğmelerle; gezinme grafiğin kendi kutusunda kaydırma/dokunma sürüklemesiyle. İki parmak yakınlaştırma yok.
- **Karar 3:** Nüfus panelinde Genel / İşgücü sekmeleri; İşgücü sekmesi 6 kategoriyi çubuk ve ▲●▼ ile ilk görünümde gösterir.
- **Karar 4:** Limanda yakıt bitip duran araç, sektöründe yarım depo ikmal alınca devam görevine döner.


## DEC-0053 · 2026-12-22 · KABUL — Baz element bina grameri ve kayıtlı yapı sanatı profili (F6.3-06/ART)
- **Bağlam:** Kullanıcı [dört araştırma kompleksi referansını](design/base-element-architecture.png) onayladı ([F6.3-ART](prompts/F6.3-ART.md)). Aynı işlev, aynı aile, aynı renk; baz element yapısal yorumu farklı olmalı. Element aileye kilitlenmemeli.
- **Karar 1:** `src/app/baseArt.ts` tek salon tarifidir: aile (A=lattice/fiber, B=strata, C=shell) gövde planını; baz (karbon, silisyum, bor, C-Si) çatı profili, taşıyıcı, yüzey ve ton farkını verir. Giriş, laboratuvar sensörü ve işlev parçaları sabit soketlerdir. 12 ayrı model yok.
- **Karar 2:** `BuildingSite.art = { style, base }` bina tamamlanınca sahibin türünden yazılır (`siteArt`). Sahip değişince korunur (yeniden inşa yok). İsteğe bağlı alan: kayıt v11/şema 11/protokol 11 değişmedi; doğrulayıcı geçersiz değeri reddeder. Alan yoksa sahibin güncel profili kullanılır.
- **Karar 3:** Sanat yalnız sunumdur: sim RNG'si kullanılmaz; çizim seed'i site kimliğinden gelir. `art` silinse de sim durumu aynıdır (f63art testi). Maliyet, slot, ayak izi, seçim ve doluluk değişmedi.
- **Karar 4:** Kart (ekonomi paneli), hayalet ve harita aynı `drawArchBuilding` yolunu kullanır. Önbellek anahtarı stil+tip+renk+hasar+seed+baz+mühür+`ART_VERSION`. Yakın ayrıntı slot ≥ 18 px; altında yalnız siluet. Önbellek 160 girdi ve 160 px ile sınırlı.
- **Karar 5:** Yakın yüzey görünümü için kamera üst sınırı 400 → 2400, site çizim üst sınırı 42 → 96 px. Bir kompleksin ardışık üyeleri düz zeminde alçak koridorla bağlanır; eğimde veya aralıkta koridor çizilmez.

## DEC-0054 · 2026-12-22 · KABUL — Başlangıç şebekesi kapsaması ve boyutu (F6.3-01)
- **Bağlam:** F6.2'de `grantStarterGrid` yalnız ilk kara sektörünü şebekeye bağlıyordu; başlangıç bölgesinin geri kalanında kurulan tüketici "şebekesiz" kalıyordu ([F6.3-CONTINUE](prompts/F6.3-CONTINUE.md) 01).
- **Karar 1:** t=0'da devletin kendi yaşanabilir başlangıç sektörlerinin hepsi şebekeye bağlanır: ana sektörden halka mesafesine göre, yalnız kendi sektörleri üzerinden (0/n sarması dahil) direk zinciri (`gridPath`); kıyı/sucul için deniz tabanı kablo düğümü. Yol yoksa (kendi adacığı) o sektöre küçük yerel jeotermal + direk. Yeraltı bağlantısı bedava değildir (port/teknoloji gerekir).
- **Karar 2:** Başlangıç santrali ilk planlı yükü karşılar; nüfus ≥ 20.000 (`STARTER_PLANT_MIN_POP`) ise %20 yedek (`STARTER_SPARE_PERMILLE` = 200) eklenir. 3k başlangıç ek santral almaz (iş gücü önce).
- **Karar 3:** Şebeke erişimi kapasiteden ayrı bir durum olarak gösterilir: bağlı / kısa / hasarlı / altyapı gerekli / uzak (`gridAccess`). Otomatik şebeke uzatma varsayılan açık, devlet başına kayıtlı tercih (`setAutoGrid`): şebeke dışındaki tüketici gerçek maliyetli direk siparişlerini sıraya koyar; tüketici iptal edilince başlamamış bağlantılar iade edilir.
- **Karar 4:** Grant yalnız yeni dünyada (worldgen) yapılır; mevcut kayıtlar yüklemede bedava yeniden grant almaz. Kayıt v11 değişmedi.

## DEC-0055 · 2026-12-22 · KABUL — Karodan görev atama: en erken güvenli bitiş ve hedef rezervasyonu (F6.3-02/05)
- **Karar 1:** Keşif hedefleri sahibin başka aracının yöneldiği veya numune aldığı sektörü atlar (rezervasyon; varışta/iptalde serbest). Menzil dışı hedefte ileri depo (kendi sektörü, depo hizmet menzili, şebeke bağı) veya gereken depo kapasitesi önerilir; bedava yakıt yoktur.
- **Karar 2:** "Keşfe gönder"/"Analiz et" (`assign`) yalnız bu işi gerçekten yapabilen boşta birimleri aday sayar: ortama uygun geçilebilir rota, gidiş + en yakın limana dönüş için güvenlik paylı yakıt, analiz için numune alıcı. Sıralama en erken güvenli bitiş (yol + iş), eşitlikte kimlik. Meşgul birim asla alınmaz; zaten hedeflenmiş karo reddedilir. Analiz varışta başlar (`Unit.surveyAt`, başka her emirle silinir, kayıtlı ve doğrulanır).
- **Karar 3:** Haritadan hedefleme her birim için ayrı, doğrulanmış komut gönderir (`validateCommand`); reddedilenler adıyla bildirilir. Seçim değişmez; Üniteler çekmecesi hedefleme sırasında kenara çekilir ve sonra geri gelir.

## DEC-0056 · 2026-12-22 · KABUL — Eski binaların sanat profili yüklemede sabitlenir (F6.3-06, KI-0062)
- **Bağlam:** DEC-0053'ten önceki kayıtlarda `BuildingSite.art` yok; sektör el değiştirirse eski bina yeni sahibin görünümünü alıyordu.
- **Karar:** `loadSave` göçlerden sonra, doğrulamadan önce `stampLegacyArt` çalıştırır: sahipli sektördeki art'sız siteye sahibin profili yazılır. Simülasyonda sektör sahipliğini yalnız worldgen belirler; bu yüzden yükleme anındaki sahip kurucudur. Sahipsiz art'sız site sabit nötr profille çizilir (sonraki sahibin değil). Yeni sürüm/şema yok; yeni dünyada yükleme hash'i değiştirmez (test).

## DEC-0057 · 2026-12-22 · KABUL — Sınırlı maden/rafineri otomasyonu ve kaynak başına en az rezerv (F6.3-CLOSE-03)
- **Bağlam:** bölge otomasyonu ve YZ, talep karşılanmış ya da beslenemiyor olsa bile maden/rafineri dikebiliyordu ([F6.3-CLOSE](prompts/F6.3-CLOSE.md) 03).
- **Karar 1:** Otomasyonun ve YZ'nin bir maden/rafineri daha kurması `industryLimit` ile sınırlıdır: bekleyen aynı tip sipariş, hedef stok ve en az rezerv, depo tamponu, boşta iş gücü, enerji, bilinen analizli rezerv, rafineri için bir günlük girdi ve 48 saatlik ufukta mevcut akışın hedefe yetip yetmediği. Her duruş bir neden metniyle gösterilir. YZ ek olarak 24 saat bekler (`Colony.industryAt`, isteğe bağlı).
- **Karar 2:** `setTarget` kaynak başına isteğe bağlı en az rezerv alır (`Colony.reserves`); rafine etme bu rezervin altına inmez, maden otomasyonu rezerv altındaki stoku açık sayar.
- **Karar 3:** Oyuncunun elle inşası bu sınırlardan muaftır (yer/teknoloji/maliyet kuralları geçerli). Kayıt v11 değişmedi; yeni alanlar isteğe bağlı ve doğrulanır.

## DEC-0058 · 2026-12-22 · KABUL — Faaliyet etiketi gerçekleşen son saati gösterir, kaydedilmez (F6.3-CLOSE-04)
- **Karar:** Karo faaliyeti, son tamamlanmış ekonomi saatinin gerçekleşen akışını (`lastStep`, koloni başına bellek içi WeakMap) "son saat, gerçekleşen" olarak gösterir. Bu değer kayda girmez; yüklemeden sonra ilk saat tamamlanana kadar plan "plan/tahmini" ve haritada "≈" önekiyle gösterilir. Enerji açığında laboratuvar "kısmi (%N enerji)" yazar; başka devletin sektörü gösterilmez.

## DEC-0059 · 2026-12-22 · KABUL — Harita rol piktogramları dış radyal izdüşümle (F6.3-CLOSE-05)
- **Karar 1:** Uzak/orta zoomda birim yerine siyah/altın disk içinde rol piktogramı çizilir (dürbün kâşif ekibi, paletli kara aracı, kanat, denizaltı, kazma işçi ekibi). Diskin merkezi birimin gerçek konumundan gezegenin dışına giden radyal doğru üzerindedir; kısa lider gerçek konumu gösterir. Sektöre yapıştırma yok, fizik değişmez.
- **Karar 2:** Aynı sahip ve aynı rol komşuları gerçek adetle tek disk olur; farklı rol ve sahip birleşmez. Yerleşim HUD dikdörtgenlerinden, faaliyet etiketlerinden ve diğer disklerden kaçar (seçili > kendi > büyük grup), sığmayan gizlenir; seçili disk etiketleri örtebilir, HUD'u asla.
- **Karar 3:** Yakın zoomda gerçek modeller/siluetler çizilir. "Simgeler" görünüm ayarıdır (varsayılan açık); sim durumuna girmez.

## DEC-0060 · 2026-12-22 · KABUL — Makro yuva, kompleks ve iç modül tek yapı defteridir (KOMPLEKS-1)
- **Karar 1 (otorite):** Tür dünyalarında yüzey yapısının tek gerçek kaydı `Sector.macro` (kompleks → modül → eşdeğer birim). `Sector.buildings` direkler dışında bunun izdüşümüdür; yaşam, şebeke, tarif, depo ve araç kuralları aynı sayıları okumayı sürdürür. Klasik dünyalar kompleks almaz. Yeraltı binaları kazılmış kendi yuvalarında kalır.
- **Karar 2 (alan):** Karoda 3 makro yuva; yay (≥30/20/5 km → 3/2/1), komşuya sarp yamaç (>2.500 m) ve eğim (örneklerin ≥%62,5'i `MAX_BUILD_SLOPE` altında) yuvayı nedeniyle kilitler. Kompleks 1/2/3 **bitişik** yuva, 5/10/15 modül. Karo sınırı aşılmaz.
- **Karar 3 (katalog):** Modülün maliyeti, işi, kadrosu, gücü ve çıktısı eşdeğer birimle doğru orantılıdır; büyüklük çarpanı yoktur. Standart/büyük: konut 3/15, tarla ve ahır 2/20, pompa 1/10, tank, güneş ve batarya 1/5; diğerleri 1. Konut 3 taslaktan alındı; tarla taslakta 4 iken 2 seçildi, çünkü 3k koloninin gerçek ihtiyacı 2 tarladır (`bench/k1b0-267b85e.json`). "Büyük" modül taslakta yoktu; 500k başlangıç yüzlerce konut ve tarlayı 15 modüllük sınıra sığdıramadığı için eklendi.
- **Karar 4 (gövde):** Yuva başına gövde bedeli 80 / 170 / 280 t ve 6.000 / 12.000 / 18.000 kişi-dk; gövde üretmez. 2 yuva B_LOGISTICS, 3 yuva B_MATERIALS ister (mevcut teknolojiler; yeni ağaç yok).
- **Karar 5 (tek yol):** Oyuncu paneli, eski `build`, hazır planlar, bölge ve YZ aynı `plan* → applyPlan` yolunu kullanır. Yer sırası: uygun kompleksteki boş modül → büyütme → yeni kompleks. Direk karo başına en çok 3.
- **Karar 6 (kayıt):** v12 / şema 12. 11 → 12 göçü sayıları, stokları, şarjı, kimliği, sanat profilini ve süren emirlerin iş ve malzemesini bire bir korur; sığmayan eski yapı görünür `legacy` kompleks olur ve sınıra inene dek yeni modül almaz.
- **Karar 7 (damar P0):** Ortak damarda yalnız sahip olunan **ve** analiz edilmiş üye sayılır ve tüketilir; kilitli kaynak çıkarılmaz. Global saatlik kota ve hedef seçimi KOMPLEKS-2'dedir.

## DEC-0061 · 2026-12-22 · KABUL — Yer şekilleri, metre cinsinden ayak izi ve su içi çapa (TERRAIN-1)
- **Bağlam:** her karodaki 380 m'lik küçük girinti, abartılı dikey ölçekte testere dişine, yatık binalara ve kama temellere yol açıyordu ([KOMPLEKS-1.1-TERRAIN-1](prompts/KOMPLEKS-1.1-TERRAIN-1.md)).
- **Karar 1 (arazi):** yeni tür dünyalarında karolar yer şekillerine ayrılır (`Sector.form`: ova, kanyon, tepe, dağ; `Body.relief = 2`). Ayrı RNG akışı; kara/deniz, deniz seviyesi ve diğer çekilişler değişmez. Karo içi zemin (`landHeight`) saf işlevdir, nokta saklanmaz. Klasik dünyalar ve eski kayıtlar eski profili korur.
- **Karar 2 (ayak izi):** 1/2/3 yuvanın tamamı birlikte ölçülür; yükseklik farkı en çok 160/220/280 m ve genişliğin %3,5'i. Tek denetim `footBlock`; oyuncu, plan, bölge ve YZ ortak. Ekran ölçeği karara girmez.
- **Karar 3 (temel):** bina yerel dikeye göre durur; altında arazi renginde sınırlı bir dolgu çizilir. Simülasyondaki arazi değişmez, ücret alınmaz. Gerçek kazı/tesviye ayrı bir karardır.
- **Karar 4 (çapa):** birimin çizim, dokunma ve simge noktası tek işlevdir (`unitAnchor`). Yüzen türler su sütununda; hareket ve habitat kuralları değişmez.
- **Karar 5 (başlangıç):** koloni en az 9 boş yuva kalana dek komşu karolara yayılır. YZ, tesis karolarında depo yeri kalmayınca deposu olan karoda ikinci tesisi açar.
- **Karar 6 (kayıt):** v13 / şema 13. 12 → 13 göçü araziye, yapılara ve emirlere dokunmaz; yer şekli olmayan `relief = 2` reddedilir.

## DEC-0062 · 2026-12-23 · KABUL — Hareket temposu km / oyun saati olarak tek yerde (KOMPLEKS-2, K2-0)
- **Bağlam:** gezegen turu fazla hızlıydı; birim hızı açısaldı, araçlarda ayrıca 20 kat zaman ölçeği vardı ([KOMPLEKS-2](prompts/KOMPLEKS-2.md)).
- **Karar 1:** hız `src/sim/pace.ts` içinde km/oyun saatidir ve gövdenin gerçek çevresine bölünür. Dünya ölçeğinde tam tur: yaya ekip 6–10 gün, kara/deniz aracı 3–6, uçak 1–2. 1×/10× yalnız saniyedeki tick sayısını değiştirir.
- **Karar 2:** depo ekipleri ayrı hizmet hızını (`CREW_KMH`) korur; inşaat yavaşlamaz. Klasik dünyalar eski açısal hızda kalır.
- **Karar 3:** yakıt, km ve aşınma kat edilen kesin mesafeden hesaplanır; duran araç yakmaz. Sensör bataryası azalan araç kör sürmek yerine limana döner.
- **Karar 4 (kayıt):** v14 / şema 14. 13 → 14 göçü konumu, hedefi, görevi, tasarımı ve yakıtı korur; yalnız hızı yeni tempoya çevirir.

## DEC-0063 · 2026-12-23 · KABUL — Yüzey ve yeraltı ayrı bilgidir; element keşfi bir kez kaydedilir (KOMPLEKS-2, K2-1)
- **Karar 1:** yüzey analizi yeraltı hakkında hiçbir şey söylemez. Yeraltı için `B_DEEP_SURVEY`, sondalı uygun birim ve ayrı bir "derin tarama" gerekir; çıkarım için ayrıca yeraltı madeni gerekir. Yüzey madeni yeraltına ulaşmaz.
- **Karar 2:** keşfedilmiş ama analizsiz yatak anonimdir: taralı alan ve "?". Analizden sonra element rengi ve kare sembolü (Fe, Cu, SiOₓ), yaklaşık rezerv; kesin ton yalnız ölçümle.
- **Karar 3:** devletin ilk kez tanımladığı element simülasyonda `found` kaydına bir kez yazılır. Bildirim ve günlük yalnız buradan beslenir; başlangıç bilgisi, tekrar analiz ve kayıt yükleme bildirim üretmez. Başka oyuncuya gönderilmez.
- **Karar 4:** otomatik keşif, hedefe en erken varan boştaki birimi seçer; hedef rezervedir, ikinci ekip gönderilmez.
- **Karar 5 (göç):** eski kayıtta sahibinin yeraltında haklı olarak görebildiği veya kazdığı karolar bilinir kalır; yeni gizli bilgi eklenmez.

## DEC-0064 · 2026-12-23 · KABUL — Karakol ile barışçıl genişleme (KOMPLEKS-2, K2-2)
- **Karar 1:** yalnız keşfedilmiş, sahipsiz, kendi toprağına komşu ve türün erişebildiği karo alınabilir. Karakol sıradan bir iş emridir: malzeme ayrılır, depodan ekip yürür, duraklatma/iptal/iade aynıdır.
- **Karar 2:** mülkiyet yalnız iş bitince ve karo hâlâ sahipsizse geçer. Aynı karoya iki talepte ilk bitiren alır; aynı saatte bitenlerde düşük devlet sırası öncelidir. Diğer emrin kullanılmamış malzemesi iade edilir.
- **Karar 3:** karakol depo, şebeke düğümü veya yapı yeri değildir. Dağ alınabilir, üstüne kompleks kurulmaz.
- **Karar 4:** YZ aynı komutu yalnız nedenle kullanır: yer azlığı, eksik maden veya yol. Aynı anda tek talep ve 3 gün ara.

## DEC-0065 · 2026-12-23 · KABUL — Maden hedefi, erişim ve ortak saatlik zemin defteri (KOMPLEKS-2, K2-3)
- **Karar 1:** bir maden kompleksinin tek hedefi vardır: Otomatik (varsayılan) veya seçilen kaynak. Seçilen hedef tükenir ya da stok üst sınırına varırsa maden durur; ancak oyuncu izin verdiyse otomatiğe geçer.
- **Karar 2 (erişim):** zemin modeli karo çözünürlüğündedir. Maden kendi karosuna tam verimle, iki yanındaki karoya %70 verimle ulaşır; hepsi kendi toprağı ve o katmanda analizli olmalı. Dağdaki damar yandaki düzlükten işlenir.
- **Karar 3 (defter):** bir damarın saatlik kotası yetkili üye karo başına 40 t'dur (toplam, en yakın karodan başlayarak düşülür); bütün devlet, koloni ve modüller aynı saat defterini kullanır. Zeminden eksilen, stoka giren tona eşittir. Önizleme kendi defterinde çalışır, durumu değiştirmez.

## DEC-0066 · 2026-12-23 · KABUL — Sağ panelde görsel ve kısa sayı, ayrıntı açılır bölümde (KOMPLEKS-2, K2-4)
- **Karar 1:** kart; kompleks görseli, 2–4 sayısal etki, kısa durum ve gerekli eylemlerle açılır. Modül, kompleks, plan ve karo ayrıntıları kapalı bölümlerdedir; durduran neden her zaman görünür.
- **Karar 2:** etkiler tek kaynaktan gelir (`effectFacts`): önizleme, kart ve katalog aynı sayıyı gösterir. Tesis kapasitesi "(tam kadro)" diye belirtilir; maden kartı son saatin gerçek tonunu ayrıca verir.
- **Karar 3:** bildirim ve keşif kartı açık karo kartının veya onay düğmesinin üstüne binmez.

## DEC-0067 · 2026-12-23 · KABUL — Jeoloji sürüm 2: seyrek, kümeli damarlar (KOMPLEKS-2.1, K21-1)
- **Karar 1:** yeni tür dünyalarında kabuk rezerv sayılmaz; karoda yalnız üstünden damar geçiyorsa çıkarılacak maden vardır. Damarlar cevher bölgeleri çevresinde, dünya tohumundan hash ile yerleşir; oyunun rastgele akışlarını kullanmaz.
- **Karar 2:** biçim ve derinlik damarda, ton karoda saklanır. Biçim görseldir; erişim ve verim karo çözünürlüğündedir.
- **Karar 3:** klasik dünyalar ve eski kayıtlar değişmez (`Body.geology` yoksa eski zemin). Kayıt ve şema 15.
- **Gerekçe:** eski üretimde boş karo yoktu; genişlemenin ve keşfin nedeni kalmıyordu.

## DEC-0068 · 2026-12-23 · KABUL — "Maden bolluğu" toplam rezervi ölçekler, tabanı düşürmez (KOMPLEKS-2.1, K21-1)
- **Karar 1:** %50–200, %25 adım, varsayılan %100; yalnız başlangıç gövdesi. Rezerv oranla, damar sayısı daha az artar; düşük ayarın damarları yüksek ayarda aynı yerdedir.
- **Karar 2:** ilk madenin eriştiği yatakların tabanı vardır (silikat 9.000, demir 4.000, karbon 2.200, bakır 2.600 t); normal ayarda 15.000 / 5.000 / 2.800 / 3.200 t.
- **Karar 3:** silikat 7.500'den 15.000 t'ye (taban 6.000'den 9.000'e) çıkarıldı: 50.000 nüfuslu koloni 60. günde silikatsız kalıyordu.

## DEC-0069 · 2026-12-23 · KABUL — Yeraltı bilgisi taranan karo ve derinlikle sınırlı (KOMPLEKS-2.1, K21-2)
- **Karar 1:** normal derin tarama 1.200 m'ye, "Bilimsel aletler" sonrası tarama 3.000 m'ye kadar okur. Erişimin altındaki damar adsız belirtidir ve kazılamaz.
- **Karar 2:** teknoloji tek başına hiçbir karoyu açmaz. Okunmamış karoya süren damar, orada biten damardan ayırt edilemez.
- **Karar 3:** ağ görünümü dünya tohumunu ve okunmamış damarları göndermez; tohumla jeoloji yeniden hesaplanabilirdi.

## DEC-0070 · 2026-12-23 · KABUL — Normal görünüm etiketsiz, maden bilgisi ayrı katmanda (KOMPLEKS-2.1, K21-2)
- **Karar 1:** maden katmanı varsayılan olarak kapalı. Açıkken damar başına bir sembol, 16–17 px, yakınlaştırmayla büyümez; uzakta element başına en çok bir sembol.
- **Karar 2:** ton ve derinlik haritada değil karo kartında. Dokunma hedefi 44 px.

## DEC-0071 · 2026-12-23 · KABUL — YZ bilinen madene karakolla ilerler (KOMPLEKS-2.1, K21-3)
- **Karar:** temel bir madenin bilinen kendi rezervi bir tam stok hedefinin altına inince YZ, en çok 10 karo ötedeki en yakın analizli ve sahipsiz damara doğru komşu karoları alır. Yol keşfedilmiş ve sahipsiz olmalı. YZ gizli bilgi kullanmaz.

## DEC-0072 · 2026-12-23 · KABUL — Yüklenen dünya kendi oyuncusunu getirir (KOMPLEKS-2.1)
- **Karar:** tek oyunculu kayıtta oyuncu, YZ'nin yönetmediği devlettir; kayıt bunu belirtmiyorsa ilk devlet. Başka bir dünya yüklenince seçim sıfırlanır, kamera ana gezegene gider.
- **Gerekçe:** kimlikler gövde sayısına bağlı; menünün varsayılan dünyasının oyuncu kimliği kullanılınca "Devam Et" çöküyor veya YZ devletini veriyordu.

## DEC-0073 · 2026-12-23 · KABUL — Boş olduğu bilinen yere maden kurulmaz (KOMPLEKS-2.1, K21-3)
- **Karar:** karo ve erişimdeki iki komşusu oyuncu tarafından analiz edilmiş ve boşsa maden modülü nedeniyle reddedilir. Biri bile analizsizse kurulabilir; kart yalnız "analizli maden yok" uyarısı verir, gizli yatak hakkında bilgi sızmaz.
- **Gerekçe:** seyrek jeolojide böyle bir tesis malzeme ve işçi harcayıp hiç çalışmaz.

## DEC-0074 · 2026-12-23 · KABUL — Görsel kimlik bağımsız katmanlardan oluşur ve yapıyla saklanır (KOMPLEKS-3, K3-2)
- **Karar 1:** işlev, mimari aile (mekanik/biyoorganik), baz element, çözücü ve ırk imzası ayrı eksenlerdir; biri diğerini belirlemez. İki bor ırkından biri mekanik, diğeri biyoorganik olabilir.
- **Karar 2:** ırk imzası beden planı, uzuv, simetri, örtü ve başlangıç gövdesinden türeyen tek tam sayıdır (kütle düzeni, yükseliş, destek, tekrar, çatı motifi, yüzey, çözücü, ırk tohumu). Yapı kurulurken `SiteArt` içine yazılır; sahip değişse de kurucusunun görünümü kalır.
- **Karar 3:** mimari aile oyuncunun üretim tarzı seçimidir (pregame "Üretim ve mimari"). Simülasyon, maliyet, kapasite, kadro ve kaynak bu seçimi mimari için okumaz.
- **Karar 4:** kayıt ve şema 16; eski kayıtlarda imza sahibinin türünden eklenir.

## DEC-0075 · 2026-12-23 · KABUL — Yerli doğa baz element ve çözücüye bağlı aileler (KOMPLEKS-3, K3-3)
- **Karar 1:** 28 büyüme biçimi; bir dünya kendi baz elementinin bildiği biçimlerden iklim ve dünya tohumuyla birkaçını kullanır. Deniz dibi biçimleri ayrıdır, karada görülmez.
- **Karar 2:** topluluklar ve boşluklar küre çevresindeki gürültüden gelir; kameraya, sahibe ve kareye bağlı değildir. Flora stoku, jeoloji ve inşaat kuralı değişmez.
- **Sınır:** uydurma yaşamdır, bilimsel biyoloji iddiası yoktur.

## DEC-0076 · 2026-12-23 · KABUL — Modül görünür hacimdir; iki ayrı geometri ailesi (KOMPLEKS-3, K3-4/K3-5)
- **Karar 1:** her modül kendi işlevini gösteren bir hacim ekler. Aynı türler tek banka hâlinde büyür; sıra katalogla sabittir. Aynı modül listesi her zaman aynı resmi verir.
- **Karar 2:** mekanik ve biyoorganik aile ayrı çizim yordamlarıdır; biri diğerinin yeniden boyanmışı değildir.
- **Karar 3:** yabancı koloni, yerli zeminin üstünde getirdiği soluk yatakta durur; yerel doğa değişmez.
- **Karar 4:** hacimler kompleksin ayak izi içinde kalır; ayak izi, yuva ve kapasite (5/10/15) aynıdır.

## DEC-0077 · 2026-12-23 · KABUL — Otomasyon koloni büyüklüğüne göre çalışır (KOMPLEKS-3, K3-6)
- **Karar 1:** varsayılan stok hedefleri nüfusun kareköküyle büyür (25.000'e kadar ×1; 50.000 ×1,41; 500.000 ×4,47). Elle girilen hedef hiç değişmez.
- **Karar 2:** aynı türdeki tam otomatik bölgeler zeminlerini birlikte planlar; yeni kompleksten önce var olan komplekste boş yer ve büyütme aranır. İşin durduğu bölgenin bütçesi öder, bölge başına en çok iki açık iş kalır. Tam otomatik bölge dışındaki karoya dokunulmaz.
- **Karar 3:** yeni kompleks, komşusunun tek büyüme yuvasını ancak başka yer yoksa alır.
- **Karar 4:** genişlik teknolojisi, dolu kompleksin yanında boş yer varsa önerilir. YZ aynı ihtiyacı ve aynı kuralları kullanır.
- **Karar 5:** otomasyon yıkım yapmaz, işçi yokken sanayi önermez.
- **Gerekçe:** 3.000 ve 500.000 kişilik koloninin hedefi aynıydı; büyük koloni 10–190 bin boş işçiyle "ihtiyaç yok" diyordu. Tek karoluk bölgeler birbirini görmeden 7–10 küçük kompleks kuruyordu.

## DEC-0078 · 2026-12-23 · KABUL — Küçük biyoorganik YZ kolonisinde laboratuvar öne alınır (KOMPLEKS-3, K3-6)
- **Karar:** çelik üretilince YZ biyolaboratuvarı kurar; besin ve sıvı yeterliyse iki araç büyüyene kadar geçici bilim önceliği verir. Oyuncunun iş gücü ayarlarına dokunmaz.
- **Gerekçe:** mekanik koloni atölyeyle başlar, biyoorganik koloni laboratuvarsız başlar. 3.000 nüfusta boşta duran sanayi son işçileri tuttuğu için kurulan laboratuvarın kadrosu 0 kalıyordu.

## DEC-0079 · 2026-12-23 · KABUL — Yarım kalan görev, limanda sınırlı enerji payı alır (KOMPLEKS-3.1, A3)
- **Karar 1:** görevi yarıda kesip şarja dönen araç, yetersiz şebekede sanayiden önce sınırlı bir pay alır. Enerji aynı şebekeden düşer; ücretsiz enerji, ışınlanma ve ek stok yok.
- **Karar 2:** menzil dışındaki hedef yakıt eksikliği sayılmaz; araç bekletilmez, başka görev alabilir.
- **Gerekçe:** M1'de 2.224 bekleme araç-saatinin çoğu limanda şarjdı; sanayi ağın tamamını kullanıyordu. Aynı üç tohumda bekleme 192 saate indi, çıkarılan maden azalmadı.

## DEC-0080 · 2026-12-23 · KABUL — Deniz tabanı kazılabilir zemindir (KOMPLEKS-3.1, A2)
- **Karar 1:** deniz tabanında inşa edebilen tür orada galeri de açabilir; maliyet ve işçilik karadakinin 1,5 katı. Oyuncu ve YZ aynı kuralı ve aynı komutları kullanır.
- **Karar 2:** karakollar bilinen bir yatağa giderken depo menzilini kaybederse önce ileri depo kurar. Süren derin tarama yeni emirle bölünmez.
- **Gerekçe:** sucul YZ yüzey madeni bitince ilerleyemiyordu.

## DEC-0081 · 2026-12-23 · KABUL — On beş cevher ailesi; aile element değildir (ENDÜSTRİ-1)
- **Karar 1:** yeni dünyaların zemini 15 aileden kurulur (`src/sim/ores.ts`). Ağırlıklar oyun dengesidir. Yapı taşı ile yüksek saflıkta silisyum ayrı yataktır.
- **Karar 2:** eski kimliklerin hepsi korunur. Altın, iridyum ve platin yeni zeminde yalnız başka cevherin bileşenidir. Su cevher değildir.
- **Karar 3:** hangi ailenin nerede çıktığı gövdenin beş sürekli özelliğinden (kayaç, metal, volkanik, okyanus, buz) ve tohumdan gelir. Nadir aileler bazı dünyalarda zenginleşir, çoğunda hiç bulunmaz.
- **Karar 4:** yalnız temel dört yatak (silikat, demir, karbon, bakır) güvence altındadır. Hiçbir bina veya temel ürün nadir ya da yeni bir aile istemez.
- **Karar 5:** kayıt ve şema 17, ağ protokolü 14. Eski dünyaların zemini değişmez.

## DEC-0082 · 2026-12-23 · KABUL — Cevherin tek defteri vardır (ENDÜSTRİ-1)
- **Karar 1:** karolar ana bileşenin tonunu tutar; cevher kütlesi, yan bileşenler ve gang tenörden hesaplanır. İkinci bir rezerv saklanmaz.
- **Karar 2:** damar verdiği toplam tonu hatırlar; yan ürün bu toplamın farkından gelir ve aynı ton iki kez sayılamaz.
- **Karar 3:** tenör saatlik verimi %70 – %130 değiştirir, rezervi değiştirmez. Olağan tenörde çarpan tam 1'dir; eski kayıtlar aynı çalışır.
- **Gerekçe:** ayrı bileşen rezervleri tüketim, birleştirme ve ağ görünümünde birbirinden kopabilirdi.

## DEC-0083 · 2026-12-23 · KABUL — Yan ürün mevcut rafineriyle ayrılır; bilgi ölçümle gelir (ENDÜSTRİ-1)
- **Karar 1:** yan ürün için "Yan ürün ayrıştırma" ve çalışan rafineri gerekir; rafineri saatinin en çok yarısını alır. Teknoloji yoksa bileşen artıkta kalır.
- **Karar 2:** analiz cevherin adını ve yaklaşık tenörünü verir. Yan bileşenler ancak "İleri jeoloji (ölçüm)" ile görünür. YZ ve ağ görünümü aynı sınıra uyar.

## DEC-0084 · 2026-12-23 · KABUL — Cevhersiz koloni bir sonraki madenin çeliğini harcamaz (ENDÜSTRİ-1)
- **Karar 1:** rafineri çelik veya tel üretemiyorsa atölye 60 t çelik ve 30 t teli inşaata bırakır. Önceden bu yalnız rafinerisi olmayan kolonide geçerliydi.
- **Karar 2:** stok bu payın altındaysa ve tabanın üstünde kalan başka tarif yoksa rafineri 150 tonluk ham madde tabanını da kullanır.
- **Gerekçe:** kontrollü kıtlıkta 500 binlik iki YZ kolonisi son çeliği bileşene çevirip yaklaşık 350 gün durdu. Doğal 24 akışın sonuçları neredeyse aynı kaldı.

## DEC-0085 · 2026-12-23 · PLAN — ENDÜSTRİ-2 işlenmiş sınıflarla kurulur (uygulanmadı)
- **Karar:** 12 işlenmiş sınıf, sınıf başına birden çok gerçek tarif, nadir girdiler az miktarda. Her saf metal için zorunlu stok ve vida/çivi stoku yok. Ayrıntı ve geçiş sırası: [ENDUSTRI-2_CONTRACT](design/ENDUSTRI-2_CONTRACT.md).

## DEC-0086 · 2026-12-23 · PLAN — Araç tasarımı: hazır şablon esas, 2.5D yerleşim isteğe bağlı (uygulanmadı)
- **Karar 1:** bugünkü basit ekran kalır. Baz element, çözücü, ırk imzası, üretim ailesi, ortam ve teknolojiye göre hazır şablon üretilir; araştırılan parça kendiliğinden yerleşir.
- **Karar 2:** isteğe bağlı merkezi 2.5D editörde parçalar elle yerleştirilir (ölçek, dönüş, simetri, anlık malzeme maliyeti). İki ekran aynı tasarım verisini kullanır; aralarında geçişte bilgi kaybolmaz.
- **Karar 3:** YZ aynı şablon üreticisini kullanır; ağda yalnız tasarım verisi gider. Sıra: kara ve hava, sonra deniz ve uzay.

## DEC-0087 · 2026-12-23 · ÖNERİ — Asteroitler (kesinleşmedi, uygulanmadı)
- Tek yıldız sisteminde prosedürel kuşak, bağımsız asteroit ve kuyruklu yıldız. Süs taşları ile seçilebilir gerçek cisimler ayrılır.
- Akış önerisi: tarama → yörünge ve delta-v → iniş/sabitlenme → sondaj → kargo veya gemide ayrıştırma → otomatik görev → kalıcı üs → ileride yörünge değiştirme.
- Kaynak kataloğu ve `METHODS` tablosu aynen kullanılır. Sayısal ayarlar kullanıcı onayı bekliyor.

## DEC-0088 · 2026-12-23 · KABUL — Üç kaynak rejimi: çevresel ∞, yenilenebilir ↻, sonlu yatak ◆ (ENDÜSTRİ-2A)
- **Karar 1:** çevresel kaynak damar değildir. Uygunluk ve verim yalnız gövdenin kendi verisinden (jeoloji özellikleri, iklim, hava, sıvı, yerli yaşam, karo) hesaplanır (`src/sim/environs.ts`). Keşif istemez, damar veya derin rezerv bilgisi vermez, bolluk ayarından etkilenmez. Irkın baz elementi gezegenin zeminini belirlemez.
- **Karar 2:** yedi çevresel ve bir yenilenebilir kaynak var. Bakır ve nadirler çevresel değildir. Taş ile silisli kum ayrı kaynaktır; bir toplayıcı aynı saatte yalnız birini alır.
- **Karar 3:** toplayıcı, madenin işçisi ve enerjisiyle çalışır ama verimi zayıftır (taşta madenin 2,5–5 katı, karbon ve borda 20 katından çok maliyet). Karo başına en çok 3 toplayıcı çalışır. Otomasyon yalnız bilinen yatak yoksa toplayıcı kurar.
- **Karar 4:** çevreden gelen kütle açık akış olarak ayrı yazılır (`gross.env`); yatak defterine girmez. Yabani biyokütle karo örtüsünden düşülür, örtünün %60'ı korunur, besin açığında durur.
- **Karar 5:** su, metan ve amonyaktan yakıt ile hava karbonundan yakıt, geri verdiğinden (1.200 kWh/t) çok elektrik ister. Oyunda yakıtı veya biyokütleyi elektriğe çeviren yapı yoktur.
- **Karar 6:** arayüz gövdeye bağlıdır; asteroitlerde aynen kullanılabilir. Havasız gövdede hava, sıvısız gövdede sıvı kaynağı kendiliğinden 0'dır.
- **Karar 7:** kayıt ve şema 18, protokol 15. Eski tür dünyaları jeoloji özelliklerini tohumdan alır; yatakları değişmez.

## DEC-0089 · 2026-12-23 · KABUL — On iki işlenmiş sınıf; yeni sınıflar yardım eder, şart olmaz (ENDÜSTRİ-2A)
- **Karar 1:** eski altı ürün kimliği aynı kalır; `block, highAlloy, refractory, semiconductor, ceramic, composite, cell, nuclearFuel` eklendi. Hiçbir bina yeni sınıf istemez.
- **Karar 2:** bir tarifin tek bedeli tesis süresidir; enerji ve işçilik ondan çıkar, bu yüzden kolonide gerçekten harcananla ayrışamaz.
- **Karar 3:** kalite sınıf başına ağırlıklı ortalamadır. İade, söküm ve araçtan dönen malzeme temel nitelikten ve stoktan iyi sayılmaz.
- **Karar 4:** yeni sınıflar günlük donatımla (inşaat, maden, rafineri, laboratuvar, güneş, batarya) %8–20 katkı verir, araç parçalarında ve reaktörde kullanılır. Yalnız kıt olmayan girdiden ve temel sınıflardan sonra üretilir.
- **Karar 5:** otomatik seçim, kimseyi darda bırakmayan ilk tarifi alır; güç veya işçi azsa en hızlısını. Oyuncu "ucuz / hafif / dayanıklı" veya tek tarif seçebilir. Seçili tarifin girdisi biterse yalnız o sınıf durur.
- **Karar 6:** demir-nikel ve alüminyum taşıyıcı "çelik" diye adlandırılmaz. Biyolif, biyoorganik karşılıklar ve yaşam kimyaları kurgudur; sayılar oyun dengesidir.
- **Karar 7:** nano, süperiletken, meta ve akıllı malzeme açılmadı (IND2-10).

## DEC-0090 · 2026-12-23 · KABUL — Karo başına tek artık yığını; her ton ya stokta ya yığında (ENDÜSTRİ-2B)
- **Karar 1:** madenin çıkardığı kaya, ayrılmamış yan bileşenler ve tesis cürufu karonun tek yığınında toplanır (`Sector.heap`: toplam ton, bileşen tonları, geri doldurulan). Tek tek yük tutulmaz; boyutu yaşla büyümez.
- **Karar 2:** miktarlar damarın toplam çıkarılanından (`Vein.dug`) hesaplanır. Bu yüzden saatlere bölünme kütleyi değiştirmez ve aynı ton iki kez kazanılamaz. Yuvarlama yalnız kayıp yönündedir (damar ömründe madde başına en çok 1 t).
- **Karar 3:** geri kazanım, madenlerin o saat kullanmadığı ayrıştırma işiyle yapılır; ton başına iki kat iş ister, yığın başına saatte en çok 5 t verir. "Yan ürün ayrıştırma", çalışan ve enerjili rafineri gerekir.
- **Karar 4:** yığın 60.000 t'ye kadar bedelsizdir. Sonra taşıma madeni yavaşlatır (60.000 t başına %5, en çok %25). Geri doldurma maden işinin %10'unu alır. Varsayılan "otomatik" daha ucuz olanı seçer; oyuncu "beklet" veya "hep geri doldur" diyebilir. Atık yönetimi zorunlu değildir.
- **Karar 5:** yığının içeriği yalnız sahibine ve yalnız "İleri jeoloji (ölçüm)" varsa görünür; ağ görünümü başkasının yığınını hiç göndermez.
- **Karar 6:** eski kayıtlarda yığın yoktur; geçmişte çıkarılanın artığı uydurulmaz.
- **Bilinçli sadeleştirme:** cürufun içinde kazanılabilir bileşen yoktur (yalnız kütle); kirlenme etkisi yoktur.

## DEC-0091 · 2026-12-23 · KABUL — Sıvıdan mineral: karoda küçük, yavaş yenilenen çözünmüş stok (ENDÜSTRİ-2B)
- **Karar 1:** magnezyum ve lityum yalnız su veya amonyak denizinde, denizde ya da kıyısındaki karoda ve uygun kayada bulunur. Metan denizinde tuz çözünmez. Lityum ayrıca belirgin volkanizma ister.
- **Karar 2:** karo stoku magnezyumda 300 t (günde 6 t yenilenir), lityumda 12 t (günde 0,12 t yenilenir). Stok azaldıkça verim düşer. Araştırma: çözücü kimyası; lityum için ayrıca nadir element çıkarımı.
- **Karar 3:** toplayan yapı yeni bir bina değil, çevre toplayıcıdır; aynı işçi, enerji ve karo başına 3 toplayıcı sınırı geçerlidir.
- **Karar 4:** `METHODS` tablosunda sıvı ve biyolojik yöntem açıldı. Lityum, "nadirler tükenmez değildir" kuralının (DEC-0088) tek ayrımı olarak yenilenebilirdir; sonsuz değildir.
- **Varsayım:** ton sayıları oyun dengesidir, gerçek deniz suyu ölçümü değildir.

## DEC-0092 · 2026-12-23 · KABUL — Güneş şebekesinde gece açığı bataryayla kapanır (ENDÜSTRİ-2 kabul düzeltmesi)
- **Sorun:** otomatik inşa, enerji açığını saatlik ölçüyordu. Güneş şebekesi her gece açık verdiği için her seferinde yeni panel istiyordu. ENDÜSTRİ-2'de sanayi daha çok çalışınca bu hızlandı: `k1-flow` dünyasında (%100) 2. YZ devleti arazisini panelle doldurdu ve 120 günde nüfusu 100.905 yerine 90.545'te kaldı.
- **Karar:** panellerin gün ortalaması (jeotermal düşüldükten sonra) talebin 1,3 katını karşılıyorsa yeni panel istenmez. Eksik gece deposuysa ve teknoloji biliniyorsa batarya istenir. Bağlantısız tüketici varsa eski kural sürer.
- **Etki:** YZ ve otomatik bölgeler. Oyuncunun elle verdiği emirler, enerji üretimi ve tüketimi değişmez.

## DEC-0093 · 2026-12-23 · KABUL — Tek nihai emir, talep grafiği ve üç otomasyon kipi (ENDÜSTRİ-2.1 A)
- **Karar 1:** oyuncu nihai ürünü, sayısını ve önceliğini verir (`Colony.finals`, en çok 8 emir). Tarif, ara madde ve sıra kendiliğinden çözülür. Emir malzeme tutmaz; birimin **bütün** maliyeti stokta olunca tek adımda düşülür. Böylece iki emir birbirinin yarısını kilitleyemez ve aynı ton iki kez ayrılmaz.
- **Karar 2:** talep grafiği tarif tablosundan topolojik sırayla kurulur; döngü varsa hata verir (birim testi 40 tarifi denetler). Talep, hedef stoku yalnız yükseltir. Oyuncunun 0 hedefi, yedek stoku ve tarif kilidi hiçbir kipte ezilmez.
- **Karar 3:** kipler: *tam otomatik* (varsayılan), *yarı otomatik* (ucuz, hafif, dayanıklı, enerji tasarruflu, yerli kaynak), *elle*. Üçü de aynı ekonomik kuralları kullanır. Eski kaydın tercih, hedef ve kilitleri korunur.
- **Karar 4:** seçilen tarif, elverdiği sürece 24 saat tutulur; seçim kayda girer.
- **Karar 5:** otomasyon kendiliğinden bina kurmaz. Eksik tesis, araştırma ve enerji gerekçesiyle yazılır; "Kur" ve "Araştır" düğmesi oyuncunun olağan emridir. Yalnız oyuncunun yetki ve bütçe verdiği tam otomatik bölge kendi kurar.
- **Karar 6:** motor, tekerlek, vida ve sensör stok değildir. Var olan "bileşen" stoku korunur ve tariflerde bir kez sayılır.
- **Karar 7:** depodan uzak atölyeye verilen araç, malzemesi yoldan gelene kadar bekler (depo ekiplerinin yolu ve hızı). **Bilinçli sınır:** koloni stoku gövde genelindedir; kompleksler arası ayrı yerel stok bu pakette kurulmadı.
- **Düzeltilen eski hatalar:** 0 hedefi kayıttan sonra varsayılana dönüyordu; etkin proje yokken kuyruğa alınan araştırma hiç başlamıyordu.

## DEC-0094 · 2026-12-23 · KABUL — Çevresel karbon ve bor verimi değişmedi (ENDÜSTRİ-2.1 A)
- **Soru:** çevresel karbon ve bor madenden 20 kattan pahalı; düşürülmeli mi?
- **Ölçüm:** aynı tohumla 365 gün; doğal 6 koşu, beşte bire indirilmiş zeminde 4 koşu, karbon ve bor yatağı **hiç olmayan** zeminde 5 koşu. Her koşu bugünkü verimle ve yerli çökelde iki katı verimle yapıldı.
- **Sonuç:** yatağı hiç olmayan dünyada da beş koloni tam nüfusa ulaştı; karbon en uzun 66 saat sıfırda kaldı. İki katı verim nüfusu artırmadı, yalnız 500k kolonide 1 – 2 toplayıcı azalttı.
- **Karar:** verim aynı kalır; zengin damarın üstünlüğü bozulmaz. Hava karbonu zaten bedava enerji döngüsünü önleyen üst sınırdadır (`AIR_CARBON_MAX`).
- Borun zorunlu olduğu tarif yoktur; bor yalnız üç ileri tarifin seçeneğidir.

## DEC-0095 · 2026-12-23 · KABUL — Tek araç tasarım verisi, kayıt 20 (ARAÇ-TASARIM-1)
- **Karar 1:** `VehicleDesign` tek şemadır (`schema: 2`): kimlik, sürüm, sınıf, rol, üretim ailesi, parçalar, yuva başına malzeme sınıfı, parça yerleşimi (konum, dönüş, ölçek, simetri), ırk imzası, şablon kimliği. Basit ekran, nihai emir, YZ ve ileride elle yerleşim editörü aynı veriyi kullanır.
- **Karar 2:** hız, menzil, dayanım, maliyet kayda yazılmaz; her zaman tasarımdan hesaplanır. İstemci stat veya maliyet gönderemez; sunucu tasarımı yeniden denetler, ırk imzasını ve yerleşimi kendisi yazar.
- **Karar 3:** üretim emri verildiği andaki tasarımı taşır. Tasarımın yeni sürümü kuyruktaki emri ve yapılmış aracı değiştirmez.
- **Karar 4:** göç 19 → 20 yalnız `schema: 2` ekler. Malzemesi ve yerleşimi yazılmamış eski tasarım eski değerleriyle aynen çalışır.

## DEC-0096 · 2026-12-23 · KABUL — Araçta malzeme sınıfı ve gerçekleşen kalite (ARAÇ-TASARIM-1)
- **Karar 1:** gövde, hareket, depo ve koruma yuvalarında malzeme sınıfı seçilir. Mekanik: yapısal alaşım (temel), hafif alaşım, dayanımlı alaşım, kompozit. Biyoorganik: biyokütle (temel), seramik, kompozit. İleri sınıf daha az ton ister ve kendi araştırmasını bekler; temel sınıf eski sayıları verir.
- **Karar 2:** kalite, malzeme düşülürken **bir kez** okunur: stoktaki tarif karışımının tonaj ağırlıklı ortalaması kütle, dayanım, ısı ve enerji kaybına yansır. Ekran üretimden önce tahmini, üretimden sonra gerçekleşeni tasarım değerinin yanında gösterir.
- **Karar 3:** aynı girdi iki kez sayılmaz: malzeme tek adımda düşülür, iptal kalan emri tam iade eder, yenileme yalnız farkı öder.
- **Karar 4:** parçalar ayrı stok değildir (DEC-0093, karar 6 sürer).

## DEC-0097 · 2026-12-23 · KABUL — Hazır şablonlar ve seçim (ARAÇ-TASARIM-1)
- **Karar 1:** şablonlar: standart, iklim korumalı, hafif, dayanıklı, uzun menzil, çözücü yakıtlı. Yalnız anlamlı olanlar listelenir. Şablon, aynı parçaları elle seçen oyuncununkiyle aynı araçtır; gizli üstünlük yoktur.
- **Karar 2:** sert iklimde kalkan araştırması eksik değilse önerilen şablon iklim korumalıdır. Yoksa standart önerilir ve kısıt yazılır.
- **Karar 3:** YZ aynı şablon, denetim ve maliyetle çalışır. Yeni sürüm en az %10 rol kazancı ve maliyetin üç katı stok ister; en sık 10 günde bir bakar ve girdileri değişmediyse yeniden hesaplamaz.
- **Ölçülen etki:** 120 günde üç YZ devleti kalkanlı araç seçti ve ölçülen araçlar yıpranmadı. Üretim %4 – %31 azaldı (onarım giderinin düşmesiyle uyumlu); nüfus ve arazi değişmedi.

## DEC-0098 · 2026-12-23 · KABUL — Parça yerleşimi ve ırk kimliği (ARAÇ-TASARIM-1)
- **Karar 1:** depo, algılayıcı ve koruma bağlantı noktasına kendiliğinden oturur; konum, dönüş ve ölçek sınırları sunucuda denetlenir. Yerleşim yalnız görünüştür, stat vermez.
- **Karar 2:** ırk imzası oranları, teker/bacak sayısını, kabini, ibiği, gövde dokusunu ve rengi belirler. Aynı baz elementli iki ırk farklı görünür. İmza deterministiktir ve hiçbir değere girmez.
- **Karar 3:** eski araçlar imzasız kalır ve eskisi gibi çizilir.
- **Karar 4:** yabancı araçta malzeme sınıfı ve kalite gönderilmez; yalnız görünen parçalar ve biçim gider.
- **Sınır:** simülasyonda gövdeye özgü yerçekimi değeri yok; şablon yerçekimine göre seçilmiyor (KI-0074).

## DEC-0099 · 2026-12-24 · KABUL — Tek araç tasarımına parçalar ve biçimler, kayıt 21 (ARAÇ-TASARIM-2 A)
- **Karar 1:** `VehicleDesign` tek şema kalır (`schema: 3`). İki isteğe bağlı alan eklendi: `pieces` (yedi yuvanın dışındaki ek parçalar: kimlik, malzeme sınıfı, bağlandığı taraf, konum, dönüş, ölçek, ayna, karşı yan, simetri grubu) ve `forms` (yuvadaki parçanın çizim biçimi). `piecesOf` yuvaları ve ek parçaları tek liste olarak okur.
- **Karar 2:** göç 20 → 21 yalnız sürümü yazar ve hiç çizilmemiş bir yerleşim alanını (gövdeye gömülü numune kolu) siler. Eski tasarım, araç ve emir aynı görünüş ve değerleri korur.
- **Karar 3:** basit ekran ve gelişmiş editör aynı kâğıt (`Sheet`) üzerinde çalışır. Bir parçayı değiştirmek yalnız onu değiştirir; elle yerleşimi yalnız "Yeniden yerleştir" siler.
- **Karar 4:** eksikli tasarım taslak olarak saklanır; üretilemez ve sağlam bir tasarımın üstüne yazılamaz. YZ, nihai emir ve üretim yalnız sağlam tasarımı görür.
- **Karar 5:** protokol 18. Sunucu her parçayı yeniden denetler: bilinmeyen parça, kesirli, sonsuz veya sınır dışı sayı, kilitli araştırma, yabancı ırkın parçası ve gönderilmiş stat reddedilir.

## DEC-0100 · 2026-12-24 · KABUL — Ek parçanın bedeli, simetri ve parça bütçesi (ARAÇ-TASARIM-2 B, D)
- **Karar 1:** ek işlevsel parça (depo, algılayıcı, koruma) yuvadaki parçanın bedelini, kütlesini ve işini aynen ister. Depolar toplanır; ikinci göz iyisinden uzağı görmez. Değer katmayan ek parça editörde adıyla yazılır.
- **Karar 2:** işlevsel ek parça sınırı: 3 depo, 2 algılayıcı, 2 koruma. Süsler yalnız bedel ve kütle ekler.
- **Karar 3:** simetri eşi gerçek bir parçadır; bedeli iki kez ödenir. Konum, dönüş, ölçek, ayna ve biçim hiçbir değere girmez.
- **Karar 4:** işlevsel parçalar üst üste gelemez; süsler gelebilir. Her parça gövdeye değmelidir. Karşı yandaki parça bu yandakiyle çakışmaz.
- **Karar 5:** bir tasarım en çok 24 ek parça taşır. Sınır çizim ölçümüyle doğrulandı (rapor §9) ve ekranda "Ek parça n/24" olarak görünür.
- **Karar 6:** ham madde eşdeğeri yalnız bilgidir: temel tariflerle geriye açılır, "ayrıca ödenmez" diye yazılır, hiçbir stoktan düşülmez.

## DEC-0101 · 2026-12-24 · KABUL — Biçimler, süsler ve ırk alışkanlığı (ARAÇ-TASARIM-2 C)
- **Karar 1:** 22 parçanın 1 – 3 ek çizim biçimi var (kafes iskelet, küre depo, böcek veya memeli bacağı, vatoz, petek göz gibi). Her ırk kendi biçimlerini imzasından alır; oyuncu hepsini seçebilir. Böylece aynı kimyalı ırklar silüetten de ayrılır.
- **Karar 2:** 25 süs var; aileye, araç sınıfına, araştırmaya veya ırkın kimyasına bağlı olanlar yalnız uygun olana açılır.
- **Karar 3:** yabancı oyuncu yalnız görünen geometriyi alır; ek parçanın malzeme sınıfı gönderilmez.
- **Karar 4:** hava ve uzay için veri genişler, bu pakette yeni hareket fiziği yoktur.

## DEC-0102 · 2026-12-24 · KABUL — Araç çizim önbelleği ve hareket (ARAÇ-TASARIM-2 E)
- **Karar 1:** harita, basit ekran ve editör aynı çizimi kullanır. Haritada her tasarımın 12 hareket adımı resim olarak saklanır. Anahtar görünüşün içeriğidir; tasarımın yeni sürümü kendiliğinden yeni resim ister.
- **Karar 2:** saklanan resimler 6 milyon pikselle sınırlıdır (24 MB). Son 1,5 saniyede görünen resim atılmaz; yer kalmazsa araç eskisi gibi doğrudan çizilir. Bir karede en çok 8 yeni resim yapılır (ölçülen takılma nedeniyle; rapor §9).
- **Karar 3:** 13 pikselden kısa araçta küçük ayrıntılar çizilmez. 20 pikselden kısa araçta 6 hareket adımı saklanır; resmi hazır olana dek ek parçaları çizilmez. Görüş dışındaki araç hiç çizilmez. Editör açıkken harita çizilmez, simülasyon sürer.
- **Karar 4:** teker, palet, bacak ve yüzgeç yalnız araç giderken; algılayıcı yalnız araştırma yaparken hareket eder. Duran araç tek resimdir. Kapsamlı animasyon ARAÇ-TASARIM-3'e kaldı.

## DEC-0103 · 2026-12-24 · KABUL — Araç değerlerinin ikinci kuralı, kayıt 22 (ARAÇ-TASARIM-3 A)
- **Karar 1:** yakıt ağırlık taşır (yakıt ve biyokütle 1 kg, batarya kWh başına 1 kg, yeni hücre 0,7 kg). Tüketimin bir kısmı kütleden bağımsız, bir kısmı kütleye bağlıdır; menzil dolu ve boş tüketimin ortalamasından çıkar. Motorun çekebileceğinden ağır araç yavaşlar.
- **Karar 2:** ilk 1.000 kWh'ten sonraki her batarya kapasitesi ayrıca hücre malzemesi ister.
- **Karar 3:** ek algılayıcı görüşe, haritalama kapsamına ve analiz hızına azalan oranla katkı verir; her biri enerji çeker. Süsler kilogramla ölçülür ve değer vermez.
- **Karar 4:** yeni kurallar yalnız yeni üretilen veya dönüştürülen araçta geçerlidir (`fig: 2`). Daha önce yapılmış araç ve ödenmiş emir eski değerlerini korur. Göç 21 → 22 yalnız sürümü yazar. Protokol 19.
- **Karar 5:** aynı paketin B aşamasındaki isteğe bağlı alanlar (`cargo`, `supply` görevi) de şema 22'dedir; 22 paket dışında hiç yayımlanmadı.

## DEC-0104 · 2026-12-24 · KABUL — Gövdeye özgü yerçekimi ve hava (ARAÇ-TASARIM-3 B)
- **Karar 1:** yüzey yerçekimi g = GM / R²; kütle, yörüngelerin F0'dan beri kullandığı yoğunluk modelinden gelir (kaya 5.500, gaz 1.300 kg/m³). Kayda yeni alan yazılmaz; eski dünya da aynı sayıyı verir.
- **Karar 2:** hava yoğunluğu basınç, sıcaklık ve bileşimden ideal gazla hesaplanır; yükseklikle üstel azalır. Değerler aralık dışına çıkarsa kenara çekilir, NaN veya sonsuz oluşmaz.
- **Karar 3:** kara ve sucul araçta yerçekimi ve sıvı yoğunluğu tüketimi ve çekişi sınırlı aralıkta değiştirir. Doğal akışların nüfus, maden ve rafine sonuçları değişmedi.
- **Karar 4:** `gm` ve kaçış hızı ileriki yörünge paketi için hazırdır; delta-v bu pakette yoktur.

## DEC-0105 · 2026-12-24 · KABUL — Atmosferik uçuş ve ikmal seferi (ARAÇ-TASARIM-3 B)
- **Karar 1:** uçuş, ders kitabı bağıntılarıyla bir kez hesaplanır: kaldırma en düşük güvenli hızı, sürükleme ve rotor kuramı gereken gücü verir. Kanat veya rotorun çizim ölçeği kaldırma sağlamaz. Vakumda ve yetersiz havada araç uçmaz; neden ekranda yazılır, tasarım taslak kalabilir.
- **Karar 2:** mekanik: sabit kanat, geniş kanat, rotor, jet. Biyoorganik: kanatlı, böceksi çırpan, süzülen zar kanat. Hepsi `C_FLIGHT` araştırmasını bekler, jet ayrıca `B_PROPELLANT` ister; sucul ırk da aynı araştırma ve ortam koşuluna bağlıdır, kendiliğinden hava aracı almaz.
- **Karar 3:** araç yerden kalkar, tırmanır, en az enerji harcadığı yükseklikte gider, iner. Haritada görünür olması için çizimde yüksek arazinin en az 130 piksel (veya yarıçapın %3'ü) üstünde tutulur; benzetimdeki yükseklik değişmez.
- **Karar 4:** taşıyıcı araç, sahada bekleyen **kendi** aracına stoktan aldığı yakıtı, sıvıyı, biyokütleyi veya bataryayı götürür. Yük gerçek stoktan düşer, kütlesi tüketimi artırır, dönüşte kalan geri yüklenir.
- **Sınır:** genel malzeme taşıma, kompleks bazlı fiziksel stok (IND21-04) olmadan anlamsızdır; açılmadı.

## DEC-0106 · 2026-12-24 · KABUL — YZ'nin çizim masası (ARAÇ-TASARIM-3 C)
- **Karar 1:** YZ en çok 12 aday üretir: ek depo, ek algılayıcı, sert iklimde kalkan, hava aracında ek kanat, büyük depo. Her aday oyuncunun tasarımıyla aynı yerleşim, araştırma ve maliyet denetiminden geçer.
- **Karar 2:** ölçüt, kalan işe yetecek role karşı ömür bedelidir: malzeme (yerelde kıt olan pahalı sayılır), iş, 20.000 km'lik enerji ve onarım. Şablondan ayrılmak için en az %10 kazanç ve malzemenin üç katı stok gerekir.
- **Karar 3:** menzilde hedef kalmadığında kazanç payı aranmaz, yalnız yolu gerçekten kapatan tasarım kabul edilir; iki böyle değişiklik arasında en az 4 gün vardır.
- **Karar 4:** cevap, okunduğu girdilerle saklanır; stok ve yol kaba basamaklarla okunur. Böylece sunucu, yükleme ve tekrar oynatma aynı cevabı verir.
- **Ölçülen etki:** 8 doğal koşu, 24 YZ, 60 gün (`bench/at3/ai/`): 44 aracın 30'u ek parçalı; eklerin hepsi depo. Haritalanan sektör sayısı eski kuralla aynıdır (922 → 922); YZ yalnız kendine uygun aracı seçer, belirgin bir üstünlük kazanmaz.

## DEC-0107 · 2026-12-24 · KABUL — Katmanlı araç çizimi (ARAÇ-TASARIM-3 C)
- **Karar 1:** duran gövde tek resimdir; teker, palet, bacak, kanat, rotor ve algılayıcı ayrı, küçük katmandır. Teker ve palet adımı aracın hızını izler; algılayıcı yalnız iş yaparken döner; duran araç tek adımdadır.
- **Karar 2:** ekranda 14 pikselden küçük araç her durumda tek resimle çizilir. Görüş dışındaki araç çizilmez.
- **Karar 3:** DEC-0102'nin 24 MB'lık resim bütçesi ve kare başına 8 yeni resim sınırı aynıdır. Yer ve zaman önce gövdelere verilir; hareketli katmanın resmi yoksa yalnız o katman doğrudan çizilir.
- **Ölçülen etki:** 200 farklı araç aynı anda ekrandayken ortanca kare süresi uzakta −%86, ortada −%34, yakında −%56 (`bench/at3/ab/all200.jsonl`).

## DEC-0108 · 2026-12-24 · KABUL — Keşif aracı durduğu yerin işini bitirir (ARAÇ-TASARIM-3 C)
- **Sorun:** izsiz bir karoya varan araç, ilerideki daha değerli karo için oradaki analizi bırakıyordu. O karo eldeki yakıtla erişilmez ve iskeleden de menzil dışıysa araç yakıt alıp aynı karoya dönüyordu; döngü bitmiyordu. ARAÇ-TASARIM-2 tabanında da vardı (M7 50k: 59 sefer, 0 analiz).
- **Karar:** ilerideki hedefe eldeki yakıt yetmiyorsa araç önce bulunduğu karoyu analiz eder. Oyuncu ve YZ araçları için aynıdır. Menzil, yakıt ve analiz süresi değişmedi.
- **Kanıt:** `tests/v3ai.test.ts`; aynı tohumda 169.906 → 69.173 km, analiz 41 → 45 karo.

## DEC-0109 · 2026-12-24 · KABUL — Tek fiziksel stok defteri, kayıt 23 (LOJİSTİK-1 A)
- **Karar 1:** her ton malzeme tek yerdedir: bir kompleksin avlusu, bir karonun zemini veya deposu, yoldaki bir yük ya da bir şantiye. Aynı kompleksin tesisleri aynı depoyu kullanır. Gezegen toplamı yalnız bu yerlerin toplamıdır; ondan ödeme yapılmaz.
- **Karar 2:** kapasite tonla ölçülür: avluda genişlik birimi başına 500 t, koloni merkezinde 4.000 t, depo modülü başına 6.000 t. Sıvı yakıt için ayrı tank payı vardır (%10, en az 100 t). Dolu depo üretimi durdurur, malzeme silinmez; eski "taşan stok yok olur" kuralı kaldırıldı.
- **Karar 3:** çözücü ve besin koloninin kendi sarnıç ve ambarında, enerji şebeke bataryalarında kalır. kWh ton sayılmaz ve yük olarak taşınmaz.
- **Karar 4:** ayrılan yük fiziksel miktarın içindedir, ikinci kez sayılmaz. Her kayıp nedeniyle ve miktarıyla yazılır: araç kaybı, karo kaybı, yıkım.
- **Karar 5:** 22 ve önceki kayıtlar açılırken stok, tesislerin ihtiyacı ve yer durumuna göre hep aynı biçimde dağıtılır. Sığmayan miktar o karoda "miras deposu" olarak görünür, zamanla boşalır, yenisi eklenmez. Geçiş ikinci kez çalışınca hiçbir şey değişmez. Kayıt ve şema 23, protokol 20.
- **Kanıt:** `tests/l1stores.test.ts`, gerçek eski kayıt fikstürleri, `bench/loj1/c/books/`.

## DEC-0110 · 2026-12-24 · KABUL — Taşıma: ekipler ve taşıyıcı araçlar (LOJİSTİK-1 B)
- **Karar 1:** oyuncu taşıma emri vermez. Şantiye, araç atölyesi, tesis, iskele ve dolan avlu kendi ihtiyacını ister. Yük şu adımlardan geçer: ayrıldı → yolda veya araçta → gerekirse kapıda bekler → teslim. Her adım kaydedilir.
- **Karar 2:** her kolonide yaya taşıma ekipleri vardır: 10 kişi, 10 t, saatte 450 km; süre mesafeye bağlıdır ve işgücü harcar. Bu yüzden ilk taşıyıcıyı üretmek için taşıyıcı gerekmez. Ücretsiz veya anlık taşıma yoktur.
- **Karar 3:** taşıyıcı araç, ekipten hızlıysa ya da en çok 3 saat yavaşsa yükü alır. Rota, ortam, menzil, yakıt, ağırlık ve iskele kuralları aracın kendi kurallarıdır. Hiçbir taşıyıcı, ikmal seferindeki başka bir taşıyıcıyı beklemez; ikmal zinciri kurulmaz.
- **Karar 4:** hayati ihtiyaç, enerji ve ikmal önce gider. Bekleyen yük 12 saatte bir öncelik kazanır; hiçbir talep sürekli geride kalmaz. 5 tondan küçük yük, birleşmek için en çok 6 saat bekler. Saatte en çok 24 yeni yük planlanır.
- **Karar 5:** otomatik varsayılandır. Oyuncu yarı otomatiği, elle taşımayı, kalıcı rotayı veya bir aracı ayırmayı seçebilir; ayrılan araca otomasyon dokunmaz. Sistem izinsiz bina veya araç yapmaz, yalnız önerir.
- **Karar 6:** hava aracı ancak uçuş araştırılmışsa ve yerdeki en iyi seçenekten en az %25 fazla iş görüyorsa önerilir. YZ aynı kuralları, maliyeti ve bilgiyi kullanır.
- **Karar 7:** yolda yakıtı biten araç kendi karolarımızdaysa yükünü oraya bırakır, başkası götürür. Başka yerdeyse 24 saat sonra sipariş yeniden malzeme ister; araçtaki yük eve döner. Varan araç, dönüş yakıtı yetmese de önce boşaltır.
- **Karar 8:** malzemesi yolda olan şantiye işçi tutmaz; ekip, malzeme gelmeden 2 saat önce toplanır. O süre işçiler başka işte çalışır.
- **Sınır:** yük tek gövde içinde taşınır. Uzay taşımacılığı için yalnız kayıt yapısı uygundur; gezegenler arası aktarma yoktur.
- **Kanıt:** `tests/l1haul.test.ts`, `tests/l1view.test.ts`, `e2e/l1.e2e.mjs`, `bench/loj1/`.

## DEC-0111 · 2026-12-24 · KABUL — Her kaynağın tek ayrıntı ekranı ve tek seferlik malzeme emri (LOJİSTİK-1.1 A)
- **Sorun:** oyuncu yapısal ve hafif alaşım üretemedi. Ekran hangi tesisin, teknolojinin veya girdinin eksik olduğunu söylemiyor, "şu kadar üret" emri de ham ve işlenmiş malzeme için verilemiyordu.
- **Karar 1:** üst çubuk, stok listesi, üretim maliyeti ve eksik malzeme satırı aynı kaynak ayrıntısını açar. Miktarlar, tarifler, girdiler, teknoloji, tesis, enerji, işgücü ve süre doğrudan simülasyon verisinden okunur; ayrı bir metin tablosu tutulmaz.
- **Karar 2:** üretim yoksa neden, simülasyonun kendi denetiminden gelir ve yanında işe yarayan düğme bulunur (Kur, Araştır, Madeni göster, Lojistiği göster). Düğme yalnız oyuncu dokununca iş yapar; sistem izinsiz inşa veya araştırma başlatmaz.
- **Karar 3:** oyuncunun bilmediği yatak yazılmaz; yalnız "bilinen yatak yok" denir.
- **Karar 4:** bütün malzemelere tek seferlik miktar veya sürekli hedef stok verilebilir. Emir mevcut nihai emir planlayıcısından geçer. Gezegen toplamı yalnız göstergedir. Sıfır hedef üretimi durdurur, iptal hedefi geri alır.
- **Kanıt:** `tests/l11make.test.ts`, `e2e/l11.e2e.mjs` (doğal başlangıç, yalnız arayüz), `bench/loj11/a/`.

## DEC-0112 · 2026-12-24 · KABUL — İşi olmayan tesis işçisini bırakır (LOJİSTİK-1.1 A/B)
- **Karar 1:** üç saat boyunca işi olmayan maden, toplayıcı, rafineri ve atölye yalnız beşte bir nöbetçi tutar. Kalan işçiler taşıma, inşaat ve başka tesislere geçer.
- **Karar 2:** nöbet çalışmayı sürdürür; işi nöbete yetmeyecek kadar artınca bütün ekip geri çağrılır ve her saatlik olağan adımla döner. Üç saatlik eşik, ileri geri gitmeyi önler.
- **Karar 3:** işçi bir kez sayılır: dinlenen tesis yalnız nöbetçi kadar yer açar ve yalnız o kadar üretir. Elle ayarlanan işgücü ve oyuncunun yükselttiği iş kolu dokunulmaz.
- **Bilinen sonuç:** dinlenen tesis daha az enerji ister; bu yüzden otomasyon biraz daha az enerji binası kurar ve enerji kompleksi daha seyrek genişler. Üretim azalmaz (`bench/loj11/b/widening-105d.txt`).
- **Kanıt:** `tests/l11rest.test.ts`, `bench/loj11/c/wait/`.

## DEC-0113 · 2026-12-24 · KABUL — Taşımanın tek maliyet modeli (LOJİSTİK-1.1 B)
- **Karar 1:** ekip ve araç aynı ölçüyle karşılaştırılır. Ekipte yolun kişi-saati; araçta yakıt, aşınma, bakım bileşeni, dolum ve yükleme süresi, bir kez de aracın bedeli sayılır. Boşta işçi veya bol malzeme yarı değerle sayılır.
- **Karar 2:** nüfusa göre araç kotası yoktur. Taşıyıcı ancak düzenli yükte bedelini **120 günde**, yük birikmişse 240 günde çıkarıyorsa önerilir. Yürüyerek gidilemeyen yolda bu şart aranmaz.
- **Karar 3:** beklenen yük, 20 günlük ve 2 günlük hareketin küçüğüdür. Bunun ne kadar süreceği de hesaplanır: depolar ve hedef stoklar dolana kadar bugünkü trafik, sonra yalnız günlük tüketim kadar trafik. Bir aracın yerinden varamayacağı yol ona sayılmaz.
- **Karar 3b:** 240 günlük süre yalnız yükün saatlerdir beklediği yola giden araç içindir. Boşta uygun araç varken ve biri yapılırken yenisi önerilmez.
- **Neden:** ilk sürüm doldurma trafiğini kalıcı sayıyordu; YZ sucul 500 bin kişide 60 günde 14 taşıyıcı yaptı ve sonuncular bedelini 75 yerine 200 – 260 günde çıkarıyordu. Düzeltmeyle 4 taşıyıcı yapıyor; bekleme uzamadı.
- **Karar 4:** YZ, oyuncuya gösterilen öneri ve oyuncunun verdiği izin (Lojistik sekmesinde "Kendiliğinden") aynı hesabı kullanır. İzin varsayılan olarak kapalıdır.
- **Karar 5:** DEC-0110 Karar 6'daki hava aracı için "%25 fazla iş" kuralı bu hesapla değişti; hava aracı da diğerleri gibi bedelini çıkarmalıdır. Teknoloji, hava yoğunluğu, yerçekimi ve erişim kuralları aynıdır.
- **Karar 6:** ekipler yetişemiyor ama hiçbir taşıyıcı süresinde bedelini çıkarmıyorsa ekran bunu gün sayısıyla yazar ve düğmeyi yine verir. Karar oyuncunundur; otomasyon ve YZ bu durumda almaz.
- **Kanıt:** `tests/l11legs.test.ts`, `tests/l1haul.test.ts`, `bench/loj11/b/`, `bench/loj11/c/pay-once/` (ilk sürüm), `bench/loj11/c/pay/`.

## DEC-0114 · 2026-12-24 · KABUL — Çok duraklı ikmal (LOJİSTİK-1.1 B, IND21-07)
- **Karar 1:** bir depoya sığmayan yol, yol üstündeki kendi iskelelerimizden geçer. En çok altı durak; önce en az durak, sonra en çok kalan yakıt seçilir.
- **Karar 2:** her etap yükün ağırlığı ve olağan güvenlik payıyla, son etap varıştan sonra bir iskeleye ulaşma payıyla hesaplanır.
- **Karar 3:** durakta gerçekten duran yakıt kullanılır. Yalnız kalan yola yetecek kadar yakıt ayrılır, aynı yakıt iki araca ayrılmaz. İkmal için yeni yük, tesis veya araç doğmaz; karşılıklı ikmal zinciri kurulmaz.
- **Karar 4:** plan her kalkışta yeniden yapılır. Durak boşalır, yıkılır veya yol kapanırsa araç başka duraktan gider ya da güvenli yerde bekler; nedeni ekranda yazar.
- **Kayıt ve ağ:** kayıt ve şema 24, protokol 21. Rakip durakları, taşıma geçmişini, yatırım iznini ve dinlenen tesisleri görmez.
- **Kanıt:** `tests/l11legs.test.ts`, `e2e/l11.e2e.mjs` (`stops`).

## DEC-0115 · 2026-12-24 · KABUL — Araç resimleri kırpılır, resmi hazır olmayan araç sade çizilir (LOJİSTİK-1.1 C)
- **Ölçüm:** 200 farklı araçlı ilk karede sürenin yaklaşık %60'ı çizgilerde, %18'i kırpma maskesinde, %12'si renk geçişindedir. Bellek, resimlerin boş kenarlarıyla doluyordu.
- **Karar 1:** her resim dolu piksellerine kırpılarak saklanır; aynı 24 MB bütçeye daha çok araç sığar.
- **Karar 2:** resmi henüz yapılmamış araç, varsa kendi yakın boydaki resmiyle, yoksa ince çizgileri ve süs parçaları olmadan çizilir. Sıra gelince tam resmi yapılır. Bellek doluysa araç her zaman tam ayrıntıyla çizilir; ayrıntı kalıcı olarak azalmaz.
- **Kanıt:** `tests/v2art.test.ts`, `bench/loj11/c/crowd-200-designs.jsonl`.

## DEC-0116 · 2026-12-24 · KABUL — Üç araştırma ağacı ve baskın bilim maliyeti (BİLİM-1 A/B)
- **Bağlayıcı revizyon:** araştırma üç görünür ana ağaçtadır: **Uzay**, **Gezegen**, **Yaşam ve İleri Bilimler**. Çağ yoktur; başlangıçta üçü de açıktır. F5.0'daki yedi dallı "uzay / gezegen / yaşam eğilimi" sunumunun yerine geçer; eski teknoloji kimlikleri, kayıtlı puanlar ve eğilim seçimi korunur.
- **Karar 1:** üç bilim havuzu (Biyolojik, Teknik, Uzaysal) ayrı kalır ve birbirine çevrilemez.
- **Karar 2:** her teknolojinin fiyatının **%60 – 80'i** kendi ağacının bilimidir. Yalnız başlangıç teknolojileri tek bilimle alınır. Tek istisna Malzeme fiziğidir: ileri fizik teknik ağırlıklıdır ve kodda gerekçesiyle işaretlidir (`mixed`).
- **Karar 3:** teknolojinin ağacını eski kimliğin baş harfi değil, açık alan (`tree`) söyler. Örnek: Malzeme fiziği `B_MATERIALS` kimliğiyle Yaşam ve İleri Bilimler ağacındadır.
- **Karar 4:** "veya" yolları tür ve ortama göre seçilir; kara, sucul ve amfibi tür başka tarafın bilimini almaya zorlanmaz.
- **Karar 5 (B dengesi):** başlangıç zinciri ucuz kaldı, ağacın derin tarafı pahalandı (Göksel ölçüm, Uzay bilimi, Uçuş, Nadir element, Yakıt, Deneysel biyoloji, Malzeme fiziği). Neden: ilk hâlinde 50 bin kişi bütün ağacı 19 günde bitiriyordu ve seçim bir şey değiştirmiyordu.
- **Sınır:** fırlatma ve yörünge **PLAN — kapalı** görünür; araştırılamaz.
- **Kanıt:** `tests/bilim1.test.ts`, `bench/bilim1/strategy/`, teknoloji tablosu [reports/BILIM-1.md](reports/BILIM-1.md).

## DEC-0117 · 2026-12-24 · KABUL — Salt yüzdelik teknoloji yok: donanım (BİLİM-1 A)
- **Kesin kural:** her araştırılabilir teknoloji bina, donanım modülü, araç parçası, tarif, maden, sıvı kaynağı, kompleks gövdesi veya yeni bir işlev açar. Araştırmanın bitmesi duran tesisi iyileştirmez.
- **Karar 1:** eski "+%" düğümleri **donanıma** çevrildi. Donanım malzeme, işçi ve süre ister; bir modüle takılır, haritada ve kompleks ekranında görünür, yalnız takıldığı yerde çalışır. Takılmamış komşu tesis eskisi gibidir.
- **Karar 2:** etki üç menzillidir: tesis (sondaj başlığı, ark fırını), koloni (iş makineleri; sınırlı sayıda şantiyeye hizmet eder), devlet (saha ekiplerine dağıtılan alet).
- **Karar 3:** hangi teknolojinin ne açtığı elle yazılmaz; onu soran kataloglardan okunur (`sim/unlocks`). Hiçbir şey açmayan teknoloji testi düşürür.
- **Karar 4:** bir donanımın kazancı yüzde olabilir; yasak olan, parça olmadan verilen yüzdedir.
- **Kanıt:** `tests/bilim1.test.ts` (her teknoloji için işlev denemesi), `docs/screenshots/BILIM-1/donanim-parcalari.png`.

## DEC-0118 · 2026-12-24 · KABUL — Fiziksel araştırma kapasitesi ve paralel ekipler (BİLİM-1 A/B)
- **Karar 1:** aynı anda birkaç araştırma yürür. Hepsi aynı laboratuvarları, bilim işçisini ve enerjiyi paylaşır; bir ekibin saatlik işi ve toplam kapasite sınırlıdır. Birikmiş puan araştırmayı anında bitirmez.
- **Karar 2:** laboratuvar işçisi azsa önce öncelikli ağacın eksik puanını üreten laboratuvarlar, sonra eksik olan öbür puanlar, en son kimsenin beklemediği puanlar çalışır. Hiçbir puan yoktan doğmaz.
- **Karar 3:** varsayılan paylaşım otomatiktir. Oyuncu isterse ağaç önceliği verir, bir araştırmaya ekip kilitler, duraklatır veya iptal eder. İptalde harcanan puan havuza döner.
- **Karar 4:** laboratuvarsız koloni düşük ama sürekli bir açık araştırma puanı alır; bu yüzden kimse kilitlenmez.
- **Karar 5:** öneri ve YZ önce koloninin gerçek darboğazına (besin, sıvı, enerji, ham madde, depo, şantiye) bakar, işine yaramayan teknolojiyi geri bırakır ve nedenini yazar. Oyuncunun izni olmadan hiçbir araştırma başlamaz. YZ acil durumda oyuncunun da kullandığı ekip kilidini kullanır.
- **Karar 5b:** laboratuvarın bilim türü değiştirilebilir; malzeme ve iş ister, uyan donanım kalır, uymayanın yarısı geri döner.
- **Karar 6:** bir üretim emri uzun araştırma bekliyorsa ekran eksik puanın laboratuvarını önerir; laboratuvar enerjisizse santral önerir.
- **Kanıt:** `tests/bilim1.test.ts`, `tests/bilim1b.test.ts`, `tests/bilim1c.test.ts`.

## DEC-0119 · 2026-12-24 · KABUL — Kayıt 24 → 25: kayıpsız geçiş (BİLİM-1 A)
- **Karar 1:** eski kayıtta araştırılmış ve bugün donanım isteyen teknolojilerin donanımı, o kayıttaki uygun tesislere takılı gelir. Eski yüzdelik kazanç böylece kaybolmaz. Bundan sonra kurulan tesis donanımı kendisi ister.
- **Karar 2:** geçiş yalnız bir kez ve deterministik yapılır; puan, süren araştırma ve kuyruk aynen kalır. Süren araştırma eski fiyatıyla biter.
- **Karar 3:** yeni dünyada başlangıç teknolojisinin donanımı kurucularla gelir; sonra öğrenilenin gelmez.
- **Kayıt ve ağ:** kayıt ve şema 25, protokol 22. Eski istemciye "protokol desteklenmiyor" denir. Rakip araştırmayı, ilerlemeyi ve takılı donanımı görmez.
- **Kanıt:** `tests/bilim1c.test.ts` (sürüm 1 – 24'ün hepsi), `tests/bilim1.test.ts`.

## DEC-0120 · 2026-12-25 · KABUL — YZ, kendini besleyemeyeceği yerde başlamaz (BİLİM-2 A)
- **Kök neden:** ışıkla beslenen tür loş gezegene yerleşiyordu. Tarla verimi ışıkla azaldığı için besin bütün işgücünün iki-üç katını istiyordu; ne inşa edilirse edilsin koloni eriyordu (s2, l1-a, w0, w32, w37, w27, w29, w7).
- **Karar 1:** bir başlangıcın besin yükü tek yerde hesaplanır (`foodLabour`: türün beslenmesinin işgücünden aldığı pay; gerçek tarla/ahır formülü). YZ türü ve gezegeni bu pay ‰650'yi geçmeyecek şekilde birlikte seçilir; olmuyorsa başka tür denenir.
- **Karar 2:** yıldıza uzaklık seçilirken oyuncunun ışıkla beslenen türü yeterince aydınlık uygun yuvayı alır; böyle yuva yoksa eskisi gibi kalır.
- **Karar 3:** hiçbir stok, gizli üretim veya koruma verilmedi. Zorlu başlangıç oyuncuya açık kalır; hazırlık ekranı "Besin zor" veya "Açlık" diye önceden söyler.
- **Sınır:** mevcut kayıtlar değişmez (yalnız yeni dünya kurulumu). Uygun türün zaten çıktığı dünyalar birebir aynıdır.
- **Kanıt:** `tests/bilim2a.test.ts`, `bench/bilim2/ai/` (16 dünya, 48 YZ, 120 gün, eski/yeni aynı seed).

## DEC-0121 · 2026-12-25 · KABUL — Gökyüzü gözlemle öğrenilir (BİLİM-2 B)
- **Karar 1:** başta yıldız ve türün kendi gövdesi bilinir. Kendi doğal uyduları yalnız silüettir. Öbür cisimler üç adımda öğrenilir: **tespit → takip (yörünge) → uzaktan tanıma**.
- **Karar 2:** her gözlemevi kendi karosundan, kendi göğüne bakar: gece/gündüz, hava, hava kalınlığı, ufuk, yıldız parıltısı ve öne geçen cisim gerçek konumlardan hesaplanır. Havasız dünyada gündüz de çalışır. Sıvı üstündeki yüzer platform ışığın %85'ini tutar; sucul ve yeraltı türü yüzey tesisi kurar.
- **Karar 3:** menzili donanım belirler: düz alet, optik teleskop, geniş alan kamerası (yalnız arama), tayfölçer (yalnız uzaktan tanıma), kızılötesi algılayıcı, radar, girişimölçer ögesi (iki ayrı karo). Çağ kilidi yoktur.
- **Karar 4:** radar uzaklığı doğrudan ölçer. Radarsız yörünge için en az üç günlük konum yayı gerekir; beklerken gözlemevi başka cisme bakar.
- **Karar 5:** oyuncu bir hedef seçebilir; arama ve takip ayrı ayrı kapatılabilir. Varsayılan ikisi de açıktır.
- **Karar 6 (kabulde eklendi):** parıltı ve gündüz, o dünyanın aldığı yıldız ışığıyla küçülür. İlk hâlinde yıldızından uzak soğuk dünyaların (metan türleri) göğünde bütün iç gezegenler sürekli "parıltıda" kalıyor, oyuncu kendi uydusundan başka cisim bulamıyordu.
- **Gizlilik:** tespit edilmemiş cisim devletin kendi kopyasında bile adsızdır; ona verilen emir, olmayan cisme verilen emirle aynı yanıtı alır. Yörüngesi ölçülmemiş cisim son görüldüğü yerde durur. Uzaktan tanıma yalnız sınıf verir (sıcaklık 10 K, basınç tek basamak, sıvı, kaya/gaz); yatak, canlı ve arazi yerinde numune ister.
- **Sınır:** dünya üreticisinde kuyruklu yıldız yoktur; icat edilmedi. Üretici birden çok yıldız kurabilir (`starCount`), ama hazırlık ekranı bunu sunmaz ve gözlem bu dünyalarda denenmedi.
- **Kanıt:** `tests/bilim2b.test.ts`, `src/sim/sky.ts`, `src/sim/skyReport.ts`.

## DEC-0122 · 2026-12-25 · KABUL — Gözlem bilimi sınırlı, ileri gökbilim düzenek ister (BİLİM-2 B)
- **Karar 1:** her cismin her adımı bilim havuzuna bir kez puan verir. Aynı ölçüm ikinci kez puan vermez; bütün gök, ağacın onda birinden azdır.
- **Karar 2:** kimsenin beklemediği bilim artık birikmez: havuz dolu ve o bilimi isteyen araştırma yoksa laboratuvar üretmez. BİLİM-1'de bu birikim 120 günde 5 – 30 bin puana çıkıyordu.
- **Karar 3:** üç yeni teknoloji (Kızılötesi gökbilim, Radyo ve radar gözlemi, Girişimölçer dizisi) birer donanım açar ve **deney düzeneği** ister: belirtilen donanım çalışan bir gözlemevinde takılı değilse araştırma başlamaz, süren araştırma durur. Kuyruğa alınabilir.
- **Karar 4:** eski fiyatlar değişmedi; ilk uzay teknolojilerinin zamanı korunur.
- **Karar 5 (kabulde eklendi):** öneri, düzenek isteyen üç teknolojiyi en sona koyar ve havuz 400 yerine 800 puanda dolar. İlk hâlinde Uzay öncelikli 500.000 kişilik koloni atmosferik uçuşu 591 yerine 780 saatte alıyordu; şimdi 613. Havuz yine sınırlı (800 – 1.000; BİLİM-1'de 5 – 12 bin).
- **Kanıt:** `tests/bilim2b.test.ts`, `bench/bilim2/strategy/`.

## DEC-0123 · 2026-12-25 · KABUL — Kayıt 25 → 26 (BİLİM-2 B)
- **Karar 1:** o güne kadar her gözlemevi her cisme erişiyordu. Optiği bilen devletin duran gözlemevleri bu yüzden bir kez teleskopla gelir; erişim kaybolmaz.
- **Karar 2:** bilinen cisimler, haritalar, puanlar, süren araştırma, depo ve emirler aynen kalır. Hiçbir gözlem emri verilmiş sayılmaz.
- **Kayıt ve ağ:** kayıt ve şema 26, protokol 23. Rakip gözlem planını görmez.
- **Kanıt:** `tests/bilim2b.test.ts` (BİLİM-1 koduyla yazılmış gerçek kayıt), `tests/bilim1c.test.ts` (eski kayıtların hepsi).

## DEC-0124 · 2026-12-25 · KABUL — Gökyüzü ekranı ve çizim ölçümü (BİLİM-2 C)
- **Karar 1:** gökyüzü, araştırma ekranının içindedir; ayrı bir uygulama ekranı eklenmedi. Bilim ağacı, laboratuvar satırı, teknoloji kartı ve cisim ayrıntısı oraya gider ve aynı yere döner.
- **Karar 2:** grafik yalnız bilineni çizer. Bulunmamış cismin şekli, adı ve sayısı yoktur; şüphelenilen uydu "?" işaretli kesik çizgidir; yörüngesi ölçülmemiş cisim son görüldüğü yerde, belirsizlik bandıyla durur. Harita da aynı yeri kullanır.
- **Karar 3:** bekleyen her adım tek bir neden söyler (teknoloji, gözlemevi yok, kadro, enerji, onarım, kapalı, eksik donanım, gündüz, hava, ufuk, yıldız parıltısı, örtülme, plan kapalı, yay kısa) ve çaresi varsa oraya götürür.
- **Karar 4:** uydusu bulunan ama kendisi bulunmamış gezegenin kimliği ağ paketinde gönderilmez.
- **Karar 5 (KI-0080):** çizim karşılaştırması artık aynı donmuş dünyanın birebir aynı kareleriyle yapılır (`AB_REPLAY`): saat durur, her kare elle bir adım ve bir çizimdir, piksel okunarak çizimin bittiği beklenir, sürümler dönüşümlü ölçülür. Serbest akan ölçüm, sürümler arasındaki %10'luk farkları ayıramıyor.
- **Kanıt:** `tests/bilim2c.test.ts`, `e2e/b2.e2e.mjs`, `bench/bilim2/draw/`, `docs/screenshots/BILIM-2/`.

## DEC-0125 · 2026-12-26 · KABUL — Yerel deterministik yörünge (YÖRÜNGE-1 A)

- Gövde efemerisi ve bağımsız dönüş aynı zaman tabanını kullanır. Kepler elipsi, gövdenin ebeveynine göre hesaplanır. Dairesel kayıtlarda alanlar yokken eski sayılar korunur.
- Sondanın konum ve hızı km ve km/s, kütlesi kg, itkisi N. Gövdeye özgü GM ve 60 saniyelik tick korunur. RK4 alt adımı en çok 10 saniyedir ve yarıçap/hız/yerçekimine bağlı küçülür. Yüzey teması kısa kirişlerle aranır. Kütleçekim, atmosfer sürüklemesi ve çarpışma yaklaşık.
- Eski demo uydularının sabit dönemli hareketi devam eder. Fiziksel sondanın yakıtı ve bataryası ayrı. İtki kesildiğinde uçuş gövdenin çekimiyle sürer.

## DEC-0126 · 2026-12-26 · KABUL — Üretilen ilk sonda (YÖRÜNGE-1 B)

- `C_LAUNCH`, yerel araçlar, optik ve yerel yakıt araştırmasına bağlıdır. Atmosferik uçak ayrı bir dal olarak kalır. Yeni üretim yolu aynı üç bilim havuzunu kullanır.
- Yerel atölye ve rampa, aynı karoda gerçek depo, işçi ve şebekeyle çalışır. 5 t çelik, 1 t bileşen ve 67 t yakıt montajda bir kez düşer. Sıvı karosunda rampa su yüzeyinden kalkar. Mürettebatsız mekanik sonda için yaşam desteği kurulmaz.
- Ön kontrol ve kalkış aynı yönlendirme ve sürükleme hesabını çalıştırır. Gövdeye bağlı park yörüngesi ve güvenlik payı oluşmazsa fırlatma reddedilir.

## DEC-0127 · 2026-12-26 · KABUL — Yerel manevra ve bilgi sınırları (YÖRÜNGE-1 C/D)

- `C_ORBIT` yerel sonlu yanmaları açar. Otomatik irtifa değişimi, ilk yanmayı, karşı apsisteki beklemeyi ve daireselleştirmeyi planlar. Elle girilen tek düğümde yörünge yönü ve radyal bileşenler ile saatten bağımsız gelecek zamanı seçilir.
- Emir sahiplik, araştırma, tick, itki, yakıt, elektrik ve güvenli yörünge açısından yetkili durumdan doğrulanır. Rakip sonda planı ve telemetri gönderilmez. Ebeveyni bilinmeyen gövdenin yörünge elemanları gönderilmez. Başka gövdelere transfer izleyen paketin kapsamındadır.
- Kayıt 27, protokol 24. Komut, fizik, arayüz ve doğal koşu kanıtı [YÖRÜNGE-1 raporunda](reports/YORUNGE-1.md).

## DEC-0128 · 2026-12-27 · KABUL — Montaj avlusu ve hazır araç (UZAY-ARAÇ-1 A)

- **Bağlam:** oyuncu sondanın nerede üretildiğini bulamadı. Sonda siparişi rampaya bağlıydı; rampa ya da atölye kaybolunca sipariş sonsuza dek kilitleniyordu.
- **Karar 1:** her koloninin bir montaj avlusu (`yard`) var. Araç atölyede ya da biyolojik laboratuvarda kurulur, rampa montaj için gerekmez. Malzeme, araç tamamlandığında bir kez düşer; iptal hiçbir şey harcamaz.
- **Karar 2:** biten araç kendi başına bir eşyadır. Bekler, başka karoya taşınır, sökülür (gövdenin %60'ı ve yakıtın tamamı döner) veya kalkış emri alır. Kayıp tesis aracı kilitlemez.
- **Karar 3:** tek akış ekranı (Üniteler → Uzay) araştırma, tasarım, tesis, üretim ve hazır araçları sırayla gösterir. Her engelin nedeni ve doğru ekrana giden düğmesi vardır. Araştırma kartı ve karo kartı aynı ekrana götürür.
- Kayıt ve şema 28. v27'deki `probeOrder` avluya, hazır sonda hazır araca dönüşür; iş ve yakıt korunur. Ağ protokolü 25: yeni uzay emirleri, görev planı ve avlu eklendi; eski sürümün istemcisi kapıda reddedilir. Avlu ve plan yalnız sahibine gider.
- **Kanıt:** `tests/uzay1a.test.ts`, `e2e/uza1.e2e.mjs`.

## DEC-0129 · 2026-12-27 · KABUL — Analitik süzülme ve planın onayı (UZAY-ARAÇ-1 A)

- **Karar 1:** motoru kapalı ve kararlı yörüngedeki araç kapalı biçimli Kepler çözümüyle ilerler. Yanma, atmosfer ve yüzeye giden yol eskisi gibi alt adımlarla hesaplanır. Kameraya ya da görünürlüğe bağlı kısaltma yoktur.
- **Karar 2:** onaylanan plan, saat ilerlemişse yeniden hesaplanır ve yalnız onaylanan yakıt sınırı içinde kalıyorsa kabul edilir. İptal ve kaza tamamlanmış görev sayılmaz; görev sonucu gerçek yörünge, yakıt ve delta-v'yi yazar.
- **Kanıt:** `tests/uzay1a.test.ts`, `bench/uzay1/tick-*.json`.

## DEC-0130 · 2026-12-27 · KABUL — Uzay sınıfı modüller (UZAY-ARAÇ-1 B)

- **Karar 1:** uzay aracı, yerel araçların tasarım defterini, düzenleyicisini ve maliyet ekranını kullanır; ayrı bir tasarım sistemi yazılmadı. Yeni yuvalar koruma ve yaşam desteği.
- **Karar 2:** kuru kütle, itki, egzoz hızı, depo, yük, enerji ve dayanım yalnız takılan parçalardan çıkar. Rol adı hiçbir yetenek vermez.
- **Karar 3:** mekanik ve biyoorganik parçalar farklı gerçek değerler taşır. Mekanik daha verimli iter ve daha çok güneş enerjisi üretir; biyoorganik parça metal istemez, darbeye daha dayanıklıdır, ama daha ağırdır ve besin rezervi ister.
- **Karar 4:** araç yenilemesi yalnız değişen parçaların bedelini alır; iptal eski aracı geri verir. Yeni parça açılması uçan aracı değiştirmez.
- **Kanıt:** `tests/uzay1b.test.ts`. Sayılar ayarlanabilir oyun dengesidir, kesin tasarım değildir.

## DEC-0131 · 2026-12-27 · KABUL — Uçuşta enerji ve yaşam (UZAY-ARAÇ-1 B)

- Güneş kanadı yıldızın parlaklığı ve uzaklığına göre üretir; gövdenin gölgesinde üretim sıfırdır. Elektrikten itici yakıt çıkmaz.
- Tahmini süre gölge payını da içerir. Batarya azalınca araç uykuya geçer; biterse kumanda ve sensör kapanır, uçuş fiziksel olarak sürer. "Kararlı yörünge" ile "çalışıyor" ayrı yazılır.
- Mürettebat ve canlı araç, koloniden alınan rezervle yaşar. Uyarılar kademelidir. Mürettebatsız mekanik sonda besin tüketmez.
- **Kanıt:** `tests/uzay1a.test.ts`, `tests/uzay1b.test.ts`.

## DEC-0132 · 2026-12-27 · KABUL — Dört fırlatma yolu (UZAY-ARAÇ-1 C)

- **Karar 1:** rampa, kapsül rampası, elektromanyetik fırlatıcı ve tendon mancınığı tek kalkış emrini ve tek hesabı kullanır; fark yalnız veridedir. Üçü ayrı araştırma ister ve ayrı binaların donanımıdır.
- **Karar 2:** fırlatıcı aracı yalnız iter. Yörüngeyi aracın kendi motoru tamamlar; motorsuz kapsül geri düşer.
- **Karar 3:** ivme sınırı, ağırlık, şebeke, hazırlık süresi, isabet dağılımı ve yüzer kurulum yollar arasında farklıdır. Kapsül rampası yakıt, mancınık biyokütle, elektromanyetik fırlatıcı günlerce şebekeden dolan enerji harcar.
- **Karar 4:** kapsülün dayanıklı gövdesi çelik ve refrakterden yapılır. İlk tasarım ileri alaşım istiyordu; doğal koşularda titanyum ve nikel çoğu dünyada zamanında bulunamadığı için "ucuz" yol kapalı kalıyordu.
- Bütün değerler oyun soyutlamasıdır ve denge testine açıktır.
- **Kanıt:** `tests/uzay1c.test.ts`, `bench/uzay1physics.bench.ts`, `bench/uzaynat.bench.ts`.

## DEC-0133 · 2026-12-27 · KABUL — Çekim alanları (UZAY-ARAÇ-1 D)

- Araç bir anda tek gövde tarafından çekilir: etki alanında bulunduğu en içteki gövde, hiçbiri yoksa yıldız. Alan yarıçapı a(1−e)·(m/M)^0,4. Alan değişirken gövdenin konumu ve hızı eklenir; hiçbir sıçrama olmaz.
- **Bilinen sapma:** iki cismin çekimini birlikte hesaplayan bağımsız çözümden, uydunun etki alanına girişte 901–1.869 km (yolun %1,1–3,0'ü) ayrılır. Oyundaki plan ve uçuş aynı modeli kullandığı için birbirini tutar.
- **Kanıt:** `tests/uzay1d.test.ts`, `bench/uzay1physics.bench.ts`.

## DEC-0134 · 2026-12-27 · KABUL — Tek görev yürütücüsü ve planlayıcı (UZAY-ARAÇ-1 D)

- **Karar 1:** elle çizilen ve hesaplanan plan aynı sıralı yanma listesidir ve aynı kod uçurur. Tahmin, gerçek uçuşun kendisidir; yalnız hiçbir şeyin olamayacağı aralıklar atlanır.
- **Karar 2:** planlayıcı yalnız oyuncunun ölçtüğü gövdeleri kullanır. Tahmini uçuşta hedefe varmayan plan gösterilmez; neden yazılır.
- **Karar 3:** "ekonomik" ve "hızlı" yalnız gerçekten farklı iki rota olduğunda gösterilir. Dönüş yakıtı yetmiyorsa bu önceden söylenir.
- **Karar 4:** iptal, bulunulan konumu ve harcanan yakıtı korur. İniş başladıktan sonra iptal edilemez.
- **Kanıt:** `tests/uzay1d.test.ts`, `e2e/uza1.e2e.mjs`.

## DEC-0135 · 2026-12-27 · KABUL — Kontrollü iniş (UZAY-ARAÇ-1 D)

- İniş ayrı bir uçuş aşamasıdır: fren motoru, hava, paraşüt, zemin. Sonucu gerçek temas hızı, iniş ayağı, eğim ve zemin türü belirler; hızlı temas kazadır.
- Havasız gövdede paraşüt işe yaramaz. Isı kalkanı olmayan araç havaya giremez.
- İnen araç karoda durur. Yük yalnız kendi tesisinin olduğu karoda depoya geçer. Yeniden kalkış motor ve yakıt ister. İniş koloni, nüfus ya da maden üretmez.
- **Kanıt:** `tests/uzay1d.test.ts`, `bench/uzay1physics.bench.ts`.

## DEC-0136 · 2026-12-28 · KABUL — YZ'nin uzaya ilk adımı (UZAY-ARAÇ-1 E)

- YZ, oyuncunun emirleriyle ve aynı bedelle tek bir öncü sonda yapar. Yalnız halkı doymuşsa ve stoku rampanın iki katıysa başlar. Filo, başka gövde ve fırlatıcı seçimi stratejisi yoktur.
- **Kanıt:** `tests/uzay1e.test.ts`, 12 YZ devletiyle 120 gün: 8'i yörüngeye ulaştı, aç gün ve reddedilen emir 0 (`bench/uzay1/ai-*.json`).

## DEC-0137 · 2026-12-28 · KABUL — Yörünge ve iniş için ayrı sonda (UZAY-ARAÇ-1.1 A)

- **Karar 1:** ilk sonda tek şablon değildir. Yörünge sondası küçük ve ucuzdur; iniş sondası hedef uyduya yetecek yakıtı ve iniş ayağını taşır. Şablon listesi, bilinen hedef için hangisinin yettiğini gerçek planla hesaplar.
- **Karar 2:** biyoorganik iniş sondası kalkışta ek bir karın taşır. Kalkış, uçuş ve iniş yine aynı fizikle hesaplanır; gizli yakıt ya da itki yoktur.
- **Karar 3:** dönüşü olmayan mürettebatlı görev yalnız oyuncunun açık onayıyla emredilir (`risk`). Host da denetler. Plan yeniden hesaplanınca onay korunur.
- **Karar 4:** küçük deniz kolonisinin laboratuvarı ve depo dolumu işgücü ve taşıma kilidinden kurtarıldı; bedava malzeme verilmez.
- **Kanıt:** `tests/uzay11a.test.ts`, `bench/uzay11/natural-*.jsonl`.

## DEC-0138 · 2026-12-28 · KABUL — Uzaktan yüzey keşfi karo karo (UZAY-ARAÇ-1.1 C)

- **Karar 1:** bir gözlemevi başka gövdenin yalnız kendine dönük, ufkunun üstünde kalan, önü açık, ışıklı ve aletin çözebildiği karolarını görür. Her karo tek tek denetlenir (`sim/skyFace`). Eskiden dönük yarının tamamı bir anda açılıyordu.
- **Karar 2:** görülen karo hemen haritaya geçmez. Açık gözlem saatleri birikir (`mapping`); iyi çözülen karo iki saatte, aletin sınırındaki karo en çok dört kat sürede açılır. Aynı karoya bakan gözlemevleri birbirine eklenir.
- **Karar 3:** haritadaki karolar kalıcıdır ve oyuncuya özeldir. Eski kayıttaki haritalar olduğu gibi kalır; yalnız yeni karolar saat ister.
- **Karar 4:** görüş alanı bir ölçek çizimi değildir. Gövdeler arası uzaklık haritada kısaltıldığı için yelpazenin yarıçapı aletin kendi ölçüsünü (uzaklık / büyüklük, her adım iki kat) gösterir; yönler simülasyondandır.
- **Karar 5:** önizleme bilinmeyen gövdeyi ima etmez. Bilinmeyen bir cisim öne geçtiğinde kart "görülebilir" demeyi sürdürür, ama harita ilerlemez. Bu fark bilinçlidir.
- **Kanıt:** `tests/uzay11c.test.ts`, `e2e/yersec.e2e.mjs`.

## DEC-0139 · 2026-12-28 · KABUL — Son bilinen yabancı yapı (UZAY-ARAÇ-1.1 D)

- **Karar 1:** kayıt bir kopyadır: yer, aile, o sıradaki sahip, saat. Yapının kimliği, hasarı, modülleri ve stoku yazılmaz; kayıt asıl nesneye bağlanmaz.
- **Karar 2:** kaydı yalnız aynı karoya yeni bir gerçek bakış değiştirir ya da siler. Görüş dışındaki yıkım, büyüme ve el değiştirme hiçbir iz bırakmaz.
- **Karar 3:** yüzey haritası çıkarmak yapı görmek değildir. Uzaktan yapı seçmek için alet karodan 32 kat ince çözmelidir (`SITE_BITS`).
- **Karar 4:** soluk "?" işareti haritanın parçasıdır; Faaliyet ve Simgeler düğmesine bağlı değildir. Emir hedefi yapılırsa araç yalnız o karoya gider, yapı doğrulanmış sayılmaz.
- **Karar 5:** devlet başına en çok 256 kayıt tutulur; önce en eskisi silinir.
- **Kanıt:** `tests/uzay11d.test.ts`, `e2e/yersec.e2e.mjs`.

## DEC-0140 · 2026-12-28 · KABUL — Gezegen yakınındaki küçük gövdeler (ASTEROİT-1 A)

- **Karar 1:** ikinci bir asteroit sistemi yoktur. Kuşaktaki `asteroid` gövdesine üç aile eklendi: gezegenin yakaladığı asteroit, gezegen yakını asteroit ve kuyruklu yıldız. Hepsinin kütlesi, yörüngesi, dönüşü, zemini ve sonlu rezervi gerçektir.
- **Karar 2:** ayrı bir rastgele akıştan üretilir ve en son numaraları alırlar. Eski tohumun gövdesi, yatağı ve numarası aynı kalır; eski kayda yeni gövde eklenmez. `asteroidCount = 0` ise bunlar da yoktur.
- **Karar 3:** hiçbiri garanti değildir. Çoğu dünyada evin yanında asteroit yoktur; içindekini herkesle aynı jeoloji belirler.
- **Karar 4:** oyuncu bulmadığı gövdeyi, sayısını ve boş kimlik numaralarını göremez. Renk yalnız gövdenin genel türünü söyler; cevheri ve miktarı yerinde okuma söyler. Haritadaki süs taşları seçilemez.
- **Kanıt:** `tests/asteroit1a.test.ts`.

## DEC-0141 · 2026-12-28 · KABUL — Yaklaşma, tutunma ve eve iniş (ASTEROİT-1 B)

- **Karar 1:** küçük gövdeye yörünge çizilip geçilmez; buluşma, frenleme ve son yaklaşma dakika dakika uçurulur. Tahmin ile gerçek uçuş aynı koddur.
- **Karar 2:** zayıf çekimde iniş ayağı tutmaz. Araç kıskaçla tutunur; dik yamaç, sert temas ya da çok hızlı dönüş reddedilir ve nedeni önceden yazılır. Paraşüt havasız gövdede işe yaramaz.
- **Karar 3:** eve dönüş yörüngede bitmez: ısı kalkanı, hava freni, paraşüt ve iniş ayağıyla kendi karosuna iner. Yükün ağırlığı iniş hızına, menzile ve kalkışa girer.
- **Karar 4:** dönüş yolu önce sekiz günde inen yollar arasında aranır. Uydu çekimiyle haftalarca havaya girip çıkan yol yalnız başka yol yoksa ve en çok dört kez denenir. Bu yollar tek adımda beş saniyeye varan hesap istiyordu.
- **Karar 5:** gidiş dönüş gemisi (`sp_return`) olduğu gibi kaldı. Yanına uydudan dönüp eve inen, ileri alaşım istemeyen `sp_home` eklendi; yalnız havası olan gezegende önerilir.
- **Yaklaşık:** gövdeler nokta kütledir, hareket düzlemdedir, itki kısılabilir sayılır.
- **Kanıt:** `tests/asteroit1b.test.ts`, `tests/uzay11a.test.ts`, `bench/ast1/natural-sp_home.jsonl`.

## DEC-0142 · 2026-12-28 · KABUL — Yerinde çıkarım (ASTEROİT-1 C)

- **Karar 1:** yatak, tenör, yan ürün, ortak rezerv ve saatlik sınır öteki madenlerin aynısıdır. Bir ton, bölmeye girdiği anda zeminden bir kez düşer. Kesirli kısım araçta kilogram olarak bekler ve rezervden düşülmez.
- **Karar 2:** ayrıştırma matkabın içindedir; ayrı bir gemi rafinerisi yoktur. Ayrılan kaya zeminde kalır. İleri ürünler yine evdeki tesislerde yapılır.
- **Karar 3:** kazı koloni kurmaz, sahiplik vermez, işçi istemez; elektrik ister. Işık yetmezse araç bataryasını bekler.
- **Karar 4:** yük yalnız inen araçtan, kendi karonuzdaki depoya, depoda yer olduğu kadar boşalır. Yörüngedeki yük stok sayılmaz.
- **Karar 5:** buz okunur ama çıkarılmaz; su döngüsü ve yörüngede yakıt sonraki paketlere kalır.
- **Kanıt:** `tests/asteroit1c.test.ts`, `bench/ast1/natural-mining.jsonl`.

## DEC-0143 · 2026-12-28 · KABUL — Maden görevi (ASTEROİT-1 D)

- **Karar 1:** görev kendi başına bir yol bilmez. Saatte bir aracın gerçek yerine bakar ve oyuncunun verebileceği sıradaki emri verir. Reddedilen emrin nedeni görevin bekleme nedeni olur.
- **Karar 2:** sefer, yük depoya boşalınca sayılır. Yeniden kalkış için kopan kademe bedeliyle yenilenir ve yakıt depodan alınır.
- **Karar 3:** devlet başına en çok sekiz görev. Her görev saatin kendi dakikasında düşünür; birkaç yol aynı adımda hesaplanmaz.
- **Karar 4:** YZ aynı araştırma, bedel ve emirlerle ve yalnız ölçtüğü bir taş varsa madenci yapar.
- **Karar 5:** kalıcı üs, tanker, yörünge tersanesi ve yörünge değiştirme bu pakette yoktur; bağımlılıkları raporun sözleşme bölümündedir.
- **Kanıt:** `tests/asteroit1c.test.ts`, `tests/asteroit1d.test.ts`, `bench/ast1/ai-mining.jsonl`.

## DEC-0144 · 2026-12-28 · KABUL — Tam yük olmayan son tonların taşınması (ASTEROİT-1)

- **Sorun:** bir asteroit seferi 1 – 6 t getirir. Taşıyıcı en az 5 t'luk yük aradığı için iki depoda duran 3'er t cevher tesise hiç gitmiyordu.
- **Karar:** tesis, hiçbir depoda tam yük yoksa günün ilk saatinde küçük partileri de ister. Yükü yine gerçek araç taşır. Diğer saatlerde kural aynıdır.
- **Kanıt:** `tests/l1haul.test.ts`.

## DEC-0145 · 2026-12-29 · KABUL — Taşıyıcı dönüşe yetecek bataryayla yola çıkar (ASTEROİT-1)

- **Sorun:** yol üstünde durağı olmayan taşıyıcı yalnız gidişe yetecek enerjiyle ayrılabiliyordu. Yükü aldığı depoda batarya yoksa orada kalıcı olarak bekliyordu. Hata LOJİSTİK-1.1'den beri vardı; DEC-0144 taşıma sırasını değiştirince `l11` arayüz testinde ortaya çıktı.
- **Karar:** kalkış için gereken enerji, gidişin tamamı ile yüklü dönüşün ilk ayağının toplamıdır.
- **Etki:** `l11` dünyasında tesis yeniden malzeme alıyor (720 saatte 0 t yerine 122. saatte 56 t); ölçülen başka bir dünyada ilk 40 t 292 yerine 124 saatte geldi. Denenen öteki 10 durum değişmedi.
- **Kanıt:** `tests/l11legs.test.ts` (eski kodda düşer), `l11` arayüz bölümü.

## DEC-0146 · 2026-12-29 · KABUL — Bazı asteroitlerde zengin damar (ASTEROİT-1.1)

- **Sorun:** ölçülen 60 yakalanmış asteroidin yalnız 6'sında stratejik cevher (Ti, Ni, W, Li, U, nadir toprak, bor) işe yarar hızda kazılabiliyordu. Olağan tenörde matkap bu cevherleri saatte birkaç kilogram çıkarıyordu.
- **Karar 1:** gezegen yakını ailelerdeki bazı gövdelere en çok **bir** zengin damar eklenir: metalce zengin gövdede nikel, titanyum ya da volfram (%70 olasılık); kayalıkta titanyum, nadir toprak ya da lityum (%45); karbonluda nikel, bor ya da uranyum (%45). Buzlu gövdede yoktur. Damar aynı sonlu rezervdendir ve 50 – 6.000 t taşır.
- **Karar 2:** ana gezegenin zemini, öteki gövdeler, eski yataklar ve kimlik numaraları değişmez. Asteroit sayısı artmaz.
- **Karar 3:** yeni oyunda `richStones` ayarı açıktır. Ayar yoksa üretim ASTEROİT-1 ile bayt bayt aynıdır; eski kayıtların zeminine dokunulmaz. Şema 30 ve protokol 27 kaldı, çünkü alan isteğe bağlıdır ve yokluğu eski anlamı taşır.
- **Etki:** aynı 200 tohumda yararlı stratejik damarı olan asteroit 6 → 35 (60 içinde). 140 dünyada evin yanında hâlâ hiç asteroit yok.
- **Kanıt:** `tests/asteroit11.test.ts`, `bench/ast11/B/worlds-old.jsonl`, `worlds-new.jsonl`.

## DEC-0147 · 2026-12-29 · KABUL — Asteroit cevherinin değeri evdeki bilinen arzla ölçülür (ASTEROİT-1.1)

- **Sorun:** YZ evinde bol olan demiri altı kez taşıyordu. 6 t için 552 t karbon yakıyor, o yakıt için tesis kuruyordu.
- **Karar 1:** para ya da puan yoktur. Bir cevher evde *bol* (okunmuş, erişilir, en az 500 t), *okunmamış* ya da *yok* sayılır. *Kritik eksik*, o cevher olmadan bilinen bir malzemenin hiçbir tarifinin yapılamamasıdır.
- **Karar 2:** YZ aynı seferi yalnız kritik eksik ve okunmuş bir yatak için tekrarlar. İçeriği bilinmeyen asteroide tek keşif seferi yapabilir; keşif kapanmaz. Yaktığından az karbon getiren sefer karbon için yapılmaz.
- **Karar 3:** oyuncuya engel yoktur. Ekran evi, asteroidi, seferin tahmini maliyetini ve tekrarın uygunluğunu söyler; karar oyuncunundur.
- **Karar 4:** yalnız okunan bilinir. Okunmamış asteroidin cevheri, tenörü ve tonu söylenmez; başka oyuncunun zemini "evde var" sayılmaz.
- **Kanıt:** `tests/asteroit11.test.ts`, `ast11` arayüz bölümü, `bench/ast11/E/ai-mining.jsonl`.

## DEC-0148 · 2026-12-29 · KABUL — Dönüş yolu araması aynı yolu ikinci kez uçurmaz (ASTEROİT-1.1)

- **Sorun:** bir saatlik oyun adımı ağır dünyada 33 s'ye çıkabiliyordu (KI-0085'te yazandan kötü). Dört ayrı giriş yüksekliği ince havada aynı yola düşüyor, aynı uçuş dört kez hesaplanıyordu. Havasız dakikalar da zemin ve ısı hesabıyla uçuyordu.
- **Karar 1:** aynı uçuş bir kez hesaplanır, yerden uzak boşlukta zemin ve ısı hesabı atlanır. Sonuç bit bit aynıdır; dört kayıtlı durumda durum özeti değişmedi.
- **Karar 2:** haftalar süren yollardan bir aramada dört yerine en çok **iki** tanesi sonuna dek denenir (DEC-0141 Karar 4'ü günceller). Bu bir davranış değişikliğidir: araç bazen başka saatte kalkar. Seçilen yol yine tam uçurulur; gerçek uçuşun hiçbir adımı atlanmaz.
- **Kanıt:** `bench/ast11/B/route-capped.jsonl`, `route-uncapped.jsonl`; `tests/asteroit1b.test.ts`.

## DEC-0149 · 2026-12-29 · KABUL — Görev aracı gidebileceği karoya iner (ASTEROİT-1.1)

- **Sorun:** araç kendi karosuna, ama ekibin geçemediği zeminin ötesine inebiliyordu. Atölyeye taşınamadığı için kademesini yenileyemiyor ve süresiz bekliyordu (`w125`, 1.631 saat).
- **Karar:** görev, önce atölyesine ulaşılabilen karolara iniş yolu arar. Öyle bir yol yoksa eskisi gibi herhangi bir uygun karoya iner. Oyuncu iniş karosunu seçtiyse seçimi geçerlidir.
- **Kanıt:** `tests/asteroit11.test.ts`, `bench/ast11/E/no-target.jsonl`.

## DEC-0150 · 2026-12-29 · KABUL — Yaşanabilirlik ve kapalı kit (KOLONİ-1)

- **Sorun:** ev dışındaki gövdelerin neredeyse hiçbiri açık havada yaşamaya uygun değil. Ölçülen dört tohumda bütün uydular havasız, uygun gezegen en çok bir tane.
- **Karar:** hedefin uygunluğu dörde ayrılır: doğal, kapalı kitle, uygun değil, bilinmiyor. Hüküm yalnız devletin ölçtüğü yörünge, okuduğu ışık ve haritaladığı zeminden çıkar. Kapalı kit dışarıyı ve türü değiştirmez; elektriği oldukça belli sayıda kişiyi barındırır.
- **Uzaktan ölçüm payı:** uzaktan sıcaklık ±5 K okunur. Kitin sınırına düşen dünya "bilinmiyor" sayılır; konak oraya insan göndermeyi reddeder, önce sonda ister. (`k4`: gerçek 421 K, 420 okunuyordu, kit sınırı 420; 8 kişi inemeden bekledi.)
- **Yaşam desteği gerçek:** batarya önce yaşama gider, gece payı ayrılır. Kumanya bitince sağlık düşer ve insanlar ölür; küçük nüfusta ödenmeyen öğün borç kalır.
- **Kanıt:** `tests/koloni1a.test.ts` – `koloni1g.test.ts`, [KOLONI-1 raporu](reports/KOLONI-1.md).

## DEC-0151 · 2026-12-29 · KABUL — Yerleşim yalnız taşınan kitle kurulur (KOLONİ-1)

- **Karar:** kişi, kumanya, sıvı ve malzeme tersanede ayrılır, araç kalkınca evin defterinden düşer, yolda aracın içindedir. İniş yerleşim değildir. Karo, kit gerçek iş-saat ve elektrikle kurulduğunda devletin olur. Başlangıç hediyesi, 72 saatlik kuruluş payı ya da uzaktan claim yoktur.
- Devlet başına, gövde başına tek koloni defteri vardır. Hiçbir stok gövdeler arasında paylaşılmaz.
- Dört kit var: mekanik ve biyoorganik yerleşim kiti (8 kişi), mekanik ve biyoorganik insansız karakol kiti. İnsansız kit otonom kontrol için asteroit teknolojisini (`C_ASTEROID`) ister; doğum, işçi ve araştırma vermez.
- Karakol matkabı gövdenin aynı damarından düşer; saatlik tavan araçla ortaktır.
- **Terk (geçici açık karar):** bırakılan karo sahipsiz kalır, oradaki mal kayıp yazılır, kimseye geçmez. Hasar, enerji kaybı ya da ölüm sahipliği değiştirmez; tesis durur. El koyma savaş paketine bırakıldı.
- **Alternatif:** inişle anında sahiplik (reddedildi: bedelsiz genişleme), gövdenin tamamını almak (reddedildi: karo sahipliği kuralını bozar).

## DEC-0152 · 2026-12-29 · KABUL — Tek sefer emri, pencere ve önden giden ikmal (KOLONİ-1)

- **Karar:** oyuncu ve YZ aynı `voyage` emrini verir; yapımdan boşaltmaya kadar her adımı emir yürütür. Gemi tek yöndür, çünkü orada itici doldurulamaz.
- **Pencere:** gemi pencere yakınken, ya da yolcuları rahat yaşayacaksa iki hafta kala kalkar. Uzak pencereye en geç beş günde bir bakılır. (`s2` eski kuralla açık pencereyi uyuyarak kaçırdı.)
- **Önden ikmal:** yerleşimci yoldayken o gövdeye ikmal emredilebilir. İkmal yerleşimcilerden sonra kalkar, erken varırsa yörüngede bekler. Bunun için dairesel yörünge ve 0,4 km/s iniş yedeği ister. Gerekçe: gezegenler arası pencere yaklaşık yılda bir açılıyor, yol 140 – 155 gün sürüyor; yerleşim kurulduktan sonra emredilen ikmal kumanya bittikten sonra varıyordu.
- Yaşayan araç kendi kumanyası bitince ambardaki tayınla beslenir (6 kişi kadar yer).
- **YZ:** yalnız büyüme stratejisi yerleşir; evde bolluk, ölçülmüş hedef ve önceden uçulan yol ister. Kimse zorla kolonileştirilmez.

## DEC-0153 · 2026-12-29 · KABUL — Sıvı, besin ve insan için tek ağırlık (KOLONİ-1.1)

- **Sorun:** ambardaki bir porsiyon 3 kg tartılıyor, ama evin deposundan bir ton düşüyordu (yaklaşık 333 kat). Yolcunun ve kabin kumanyasının ağırlığı uçuşta yoktu.
- **Karar:** tek birim kilogramdır; harita [KOLONI-1-1_CONTRACTS](design/KOLONI-1-1_CONTRACTS.md). Porsiyon 3 kg, tayın 1 kg, yolcu 80 kg. Kayıt 32, protokol 29.
- **Bedeli:** biyoorganik küçük gemiler aynı yükle kalkamadı. Eşik gevşetilmedi; hazır şablonlar daha büyük kademe ve gerçek malzemeyle yeniden boyutlandı.
- **Eski kayıt:** kitteki stok aynı gün sayısını korur; evin eskiden fazla ödediği geri verilmez.
- **Kanıt:** `tests/koloni11a.test.ts`, `bench/koloni1-1/A/`.

## DEC-0154 · 2026-12-29 · KABUL — Önce hedef, sonra iş (KOLONİ-1.1)

- **Karar:** oyuncu gövdeye dokunur, orada anlamlı işlerden birini seçer. Sonda da `voyage` emriyle gider; hazır araç yeniden kullanılır. İlk engel ve onu açan ekran tek satırda söylenir.
- **Sınır:** iptal edilen iş geri ödenmez; araç olduğu yerde kalır.
- **Kanıt:** `tests/koloni11b.test.ts`, arayüz bölümleri `gor` ve `gornat`.

## DEC-0155 · 2026-12-29 · KABUL — Yaşam hattı önceden söylenir, gemi iki yanmayla ayrılır (KOLONİ-1.1)

- **Yaşam hattı:** sefer emrinden önce iniş stoğu, kişi başına kullanım, sonraki ikmalin en erken varışı ve eksik gösterilir. Tarih bugünkü hesaptır, söz değildir. İkmal kendiliğinden tekrarlanmaz.
- **Uzun yanma:** ağır gemi yanmayı bir turun dörtte birine yayınca 1,5 km/s kaybediyordu. Ayrılış ikiye bölündü; ikisi de gerçekten uçulur (kayıp 0,3 km/s).
- **Pay:** inişte 0,1 km/s'den az itici kalacaksa kalkış reddedilir; sefer 0,3 km/s payla sipariş edilir, çünkü pencere aylar sonradır. Uzun elips yerleşimci için varış sayılmaz. (`s2` koşusunda 8 kişi böyle öldü.)
- **Hafif gövde:** `Malzeme fiziği` araştırılınca hazır gemilere kompozit boy eklenir; gerçek kompozit ister.
- **İkinci kit** ilkinin karosuna iner; yatak ve depo oradan açılır.
- **Başkasının toprağı:** yörüngeden görülen kent hatırlanır, oraya ya da yanına yerleşimci gönderilmez. (`s22` koşusunda 8 kişi yabancı karoda öldü.)
- **Kanıt:** `tests/koloni11c.test.ts`, arayüz bölümü `yas`, `bench/koloni1-1/`.

## DEC-0156 · 2026-12-29 · KABUL — Varışta uydular görülür, kıl payı gemi önerilmez (KOLONİ-1.1)

- **Varış:** başka bir gezegenin çekimine giren araç o gezegenin uydularını da görür; yol hedefin çevresinde her saat yeniden denetlenir. Yol bozulmuşsa araç önce uydunun altında kalan bir elipse frenler, sonra iner. (`s46` koşusunda 8 kişi, bilinmeyen bir uydunun büktüğü yolda öldü.)
- **Uydu seferi:** inişte 0,1 km/s'den az itici kalacaksa bir büyük gemi seçilir. Büyük geminin o saat yolu yoksa form bunu söyler, küçüğü önermez. (`s11` koşusunda böyle bir ikmal gemisi 200 gün rampada bekledi.)
- **Köprü ikmali:** ekrandaki gemi sayısı, o pencerede gerçekten giden geminin yüküne bölünür.
- **Biyokütle** tek seferlik emirle istenmez; laboratuvar karbonla yetiştirir, karbon bitince sefer satırı bunu yazar.
- **Sınır:** evin kendi uyduları için kural değişmedi, onları gözlemevi bulur.
- **Kanıt:** `tests/koloni11c.test.ts`, `bench/koloni1-1/natural/`.

## DEC-0157 · 2026-12-30 · KABUL — Yıllık ikmal bütün bekleyişi karşılar, bekleyen gemi nedenini söyler (KOLONİ-1.1)

- **Bakım parçası:** kit günde 3 aşınır, 1 t parça 167 gün kazandırır. Pencere yılda bir açılan hedefe giden ikmal artık bir sonraki varışa kadar yetecek parçayı (kit başına 3 – 4 t) önerir. Eskisi her yerde 1 – 2 t idi; `s2` ve `s46` koşularında kit gemiden haftalar önce durdu ve insanlar öldü. Aşınma ve parça bedeli değişmedi.
- **Boş yatak:** doğumlarla dolacak yatakların tüketimi de eksik hesabına girer; ekran bunu ayrı satırda söyler.
- **Gemideki kumanya yerleşimindir:** kendi yerleşimine boş inen canlı ikmal gemisi, kiler doluyken ambarda kalan yükü günde 6 ağızla yiyordu. `s46` koşusunda 8 kişilik koloninin günde 4,4 yerine 10,4 tayını gidiyordu ve hiçbir hesap bunu göstermiyordu. Gemi artık yalnız kendi kabin stokunu kullanır; o bitince yaşamaz. Yolda, insan taşırken ve maden görevinde eski kural geçerlidir.
- **Rampada geçen aylar:** aylar önce emredilen ikmal, penceresini beklerken geçen günlerin tüketimini de yükler. `s46` koşusunda 117 günlük bekleyiş sayılmadığı için gemiler 200'er tayınla gitti ve koloni sonraki gemiden 90 saat önce aç kaldı.
- **Geminin kendi payı:** yolda plan bozulup yeniden hesaplanırsa yol uzar (`s3`: 146 gün yerine 184), kabini 150 gün yeten canlı gemi de yükten yer. Yıllık hatta canlı ikmal gemisi kendisi için 30 günlük pay da yükler (180 tayın, 36 porsiyon); gecikme olmazsa pay koloniye kalır.
- **Küçük eksik:** yıllık hatta eksik 50'ye yukarı yuvarlanır. Önceden 100'ün altındaki eksik sıfır görünüyordu (`s46`, 60 porsiyon). Uyduya giden ikmalde eski kural kalır.
- **İlk pencerede eşlik eden gemi:** yerleşimcilerle aynı pencerede giden ikmalin yükü deneme uçuşuyla hesaplanır (önceden bir yıl sonraki geminin yükü varsayılıyordu); gereken gemi sayısına bakım parçası da girer.
- **Dolmayan depo:** pencere bekleyen gemi itici deposunu ve dolmama nedenini yazar: stok bitti, rampa karosunun deposunda yer yok, laboratuvarda karbon yok ya da evde tüketimden fazla besin üretilmiyor. Aynı neden hemen kalkabilecek gemide de yazılır; rampanın kendi bekleme notu bunu örtüyordu (`s11` mekanik: evde 939 t yakıt varken 2100 tayınlık ikmal silikat dolu depo yüzünden kalkmadı, 16 kişi öldü). Son nedende kural değişmedi: laboratuvar besini yemekten önce almaz. Oyuncu yeni karo alır ya da toplayıcıya yabani biyokütle hedefi verir.
- **Kayıt:** gözlemevi izlerken bir aracın ölçtüğü cisimde gözlem yayı kalıyor, bu kayıt yüklenmiyordu. Yay ölçümle silinir; eski kayıtlarda yükleme siler. Sürüm numarası değişmedi (32).
- **Kanıt:** `tests/koloni11c.test.ts`, `tests/koloni11m.test.ts`, `bench/koloni1-1/natural/`.

## DEC-0158 · 2026-12-30 · KABUL — Serbest uçuşun yeri tek olur: arama bulduğu yeri bırakmaz (KOLONİ-1.1)
- **Sorun:** doğal koşularda (s40, s3) yoldaki ikmal gemileri 70–110 saatte bir "yol bozuldu: yeniden hesaplanacak" diyordu; yeniden kurulan yol geç kalıyor ya da gemiyi yitiriyordu. Aynı plan bir saatte "varır", üç saat sonra "yitirilir" okunuyordu.
- **Neden:** `src/sim/kepler.ts` `coast()` (UZAY-ARAÇ-1'den beri) doğru yeri buluyor, sonra sürenin yuvarlama artığı aralığın dışını gösterince aralığı ortadan bölüp o yerden uzaklaşıyordu; 60 adım dolunca nerede kaldıysa onu veriyordu. 20.000 rastgele düşüşün 5'inde yer metrelerce–kilometrelerce kayıyordu; aylar sonraki varışta bu yüzlerce km eder.
- **Karar:** kalan adım 1e-11 göreli payın altındaysa arama biter; en küçük artıklı yer verilir. Yeni kaynak, itki, eşik ya da ayar yok; yalnız hesap doğru yeri veriyor. Yalnız + − × ÷ ve karekök kullanıldığından makineler arası aynılık sürer. Kayıt ve protokol biçimi değişmez; eski kayıttaki gemi doğru yoldan sürer.
- **Kanıt:** `tests/koloni11k.test.ts` eski kodda düşer (5 ≠ 0), yeni kodda geçer. s40'ın saklanan durumunda her saat okunan aynı plan: eski kod 27/90 ve 73/90 "varır", yeni kod 90/90 ve 90/90.

## DEC-0159 · 2026-12-30 · KABUL — Hedef ölçülmeden yapılan biyoorganik araç da işini görecek boyda önerilir (KOLONİ-1.1)
- **Sorun:** DEC-0153'ten beri biyoorganik gemi kendi 1,4 t kumanyasını gerçekten taşır. Hedef ölçülünce ekran buna göre daha büyük boyu seçiyordu; ama uydu ölçülmeden yapılan araç en küçük boyda kalıyordu. Doğal koşularda 9 biyoorganik uydu inişinden 6'sı ve 4 eve inişten 3'ü bu yüzden kayboldu.
- **Karar:** hedef bilinmiyorsa biyoorganik iniş sondası, gidiş dönüş gemisi ve eve inen gemi, ağır dünyalarda da işini gören boydan başlar; o boy yerden kalkamıyorsa sıradaki denenir. Boylar, parça bedelleri ve fizik değişmedi; oyuncu büyük boyun bedelini öder (iniş sondası 1.720 → 2.230 iş-saat, 100 → 160 t kademe itkisi).
- **Kanıt:** aynı 16 doğal koşunun 16'sı tabandaki sonucuna döndü; `tests/koloni11a.test.ts` "a design drawn before the moon is measured" eski varsayılanda düşer.
