# GENESIS — Bilinen Sorunlar ve Eksikler (KNOWN_ISSUES)

Biçim: kimlik · durum (AÇIK / KAPALI) · etki · açıklama · ilgili görev.

## KI-0001 · AÇIK · Yüksek — Gerçek Android cihaz testi yok
Tüm dokunmatik, yatay arayüz ve performans doğrulamaları masaüstü Chromium'un mobil emülasyonuyla yapılmaktadır. Bu, gerçek Android doğrulaması **değildir**. İlgili: F0-09, F10-04.
- KOMPLEKS-2.1: maden sembolleri (16–17 px), maden katmanı ve bolluk ayarı yalnız 640×360 ve 863×360 emülasyonunda denendi. Gerçek cihaz yok.
- F3.0: Nüfus/Yaşam paneli, zar ve oyun öncesi eklemeleri yalnızca Pixel 7 yatay ve 640×360 emülasyonunda denendi (TR-026). Gerçek cihaz yok.

## KI-0002 · AÇIK · Yüksek — Gerçek ağ testi yok
Çok oyunculu sınır, yalnızca süreç içi bellek taşımasıyla test edilmektedir. WebSocket/WebRTC, NAT, paket kaybı ve gerçek gecikme test edilmemiştir. İlgili: F0-08, F8.

## KI-0003 · AÇIK · Orta — Fiziksel modeller yaklaşık
Normal dünya üretimi dairesel analitik yörüngeler kullanır. Gövde efemerisi eliptik test yörüngelerini destekler. Sonda uçuşunda yerel iki cisim yaklaşımı, meteor ve kraterlerde DEC-0007 geçerlidir (DEC-0125).

## KI-0004 · AÇIK · Orta — Motorlar arası determinizm doğrulanmadı
Hash eşitliği yalnızca Node (V8) ve Chromium'da (V8) doğrulanabilir. JavaScriptCore (Safari) ve SpiderMonkey (Firefox) ile çapraz motor testi yapılmadı. İlgili: DEC-0005, F8-06.

## KI-0005 · AÇIK · Düşük — Çarpma defteri sınırsız büyüyor
`state.impacts`, her meteor için kalıcı bir kayıt tutar (tekrarı önlemek için). Uzun oyunlarda kayıt boyutu ve hash süresi artar. Çözüm önerisi: eski kayıtları özet defterine sıkıştırmak ve tekrar korumasını `nextId` sınırıyla yapmak (F10-03).

## KI-0006 · AÇIK · Düşük — Iskalayan meteorlar 2 gün sonra siliniyor
Iskalayan meteorlar yörüngede izlenmez; 2880 tick sonra kaldırılır. Meteor yakalama, tespit ve madencilik fazlarında (F1-10, F3-15) gözden geçirilecek.

## KI-0007 · AÇIK · Orta — Snapshot'lar büyük ve pahalı
800 tick sonra tam görünüm snapshot'ı ~91,5 KB JSON tutuyor. Host tarafında projeksiyon, hash ve serileştirme, istemci tarafında ayrıştırma ve hash doğrulaması birlikte ~6,7 ms sürüyor (Node 22, bu konteyner). Her tick'te gönderim, istemci başına ~0,9 MB/sn eder; mobil için uygun değil. F0 testlerinde snapshot'lar 5–10 tick'te bir gönderiliyor. Delta snapshot ve sıkıştırma F8-02/F8-04'te.

## KI-0008 · AÇIK · Düşük — Tarayıcı UI'ı host/istemci sınırını kullanmıyor
Tek oyunculu demo, `Session` nesnesini doğrudan kullanıyor. `Host`/`Client` sınırı yalnızca Node test düzeneğinde koşuyor. Tarayıcıda yerel bir host ile istemci görünümü üzerinden render etmek F8 kapsamındadır.

## KI-0009 · AÇIK · Düşük — Tüm UI metinleri sabit Türkçe
Yerelleştirme altyapısı yok. Kaynak adları (silicate, iron…) İngilizce gösteriliyor. F10-02/F10-05.

## KI-0010 · AÇIK · Orta — Meteor çarpışmasında geniş faz yok
Her meteor her gövdeye karşı test ediliyor. En büyük yapılandırmada (241 gövde, ~200 meteor) tick ~2,3 ms (TR-008). Uzamsal ızgara veya hiyerarşik sınır testi F10-03'te.

## KI-0011 · AÇIK · Düşük — Hash ve kayıt maliyeti
Kanonik hash ~10 ms, kaydet+yükle ~38 ms (varsayılan sistem ve 343 çarpma kaydıyla; TR-008). Otomatik kayıt ve snapshot sıklığı buna göre sınırlanmalı. Artımlı hash F10-03'te.

## KI-0012 · AÇIK · Orta — Emülasyonda yüksek DPR'de düşük FPS (F1.0: KI-0020 ile birlikte izleniyor)
Headless, GPU'suz (SwiftShader) Chromium'da CPU 4× yavaşlatılmışken DPR 2'de ~25–31 FPS, DPR 1'de ~55–58 FPS (TR-008). Gerçek cihazda GPU rasterleştirmesiyle farklı olabilir. Gerçek Android ölçümü yapılana kadar karar verilmedi (DEC-0010). Olası çözümler: uyarlanabilir çözünürlük (DPR sınırı), statik katmanların önbelleğe alınması, WebGL.

## KI-0013 · AÇIK · Düşük — Tarayıcı zamanlayıcı çözünürlüğü
`performance.now()` tarayıcıda 0,1 ms'ye yuvarlanıyor. Tick süresi istatistikleri (özellikle p95) bu yüzden kuantize. Hassas tick ölçümü için Node benchmark'ı kullanılır.

## KI-0014 · AÇIK (emülasyonda düzeltildi, cihazda doğrulanmadı) · Yüksek — Gerçek Android ekranında gövdeler ve yörünge halkaları elips
Kaynak: kullanıcının Render ekran görüntüleri (TR-010). F1.0-01'de yeniden üretilecek ve düzeltilecek. Kök neden henüz doğrulanmadı. İncelenecek aday: tuvalin CSS boyutu `100vw×100vh`, arka belleği ve kamera ise `innerWidth×innerHeight`. Mobil tarayıcıda araç çubuğu görünürken `100vh` ≠ `innerHeight` olabilir; bu da tuvalin dikey olarak gerilmesine yol açar.
F1.0-01 güncellemesi (TR-011): Mekanizma emülasyonda yeniden üretildi (oran 0,846) ve düzeltildi; tuval artık ölçülen kutusundan boyutlanıyor. Gerçek cihazda doğrulama bekliyor.
- **F6.1-01:** HUD ölçeği %70–120 (`--hud-z`), kısa ekran sınıfları, kilitte pinch+pan; Pixel 7 emülasyonunda (640×360, 863×360) android e2e 42/42. Gerçek cihazda doğrulama hâlâ yok; durum değişmedi.

## KI-0015 · AÇIK · Orta — Tarayıcı arayüzü oyun alanını daraltıyor
Ekran görüntülerinde tarayıcı adres çubuğu ve sistem çubukları yatay ekranda alanın önemli bir kısmını kaplıyor. F1.0-01: ⛶ tam ekran düğmesi ve tam ekran olmadığında PWA kurulum rehberi eklendi; manifest zaten `display: fullscreen`. Gerçek cihazda doğrulanmadı.
- **F6.1-01:** %70 ölçekte üst çubuk 33,6 px; oyun alanı payı arttı (emülasyon). Gerçek cihaz/PWA doğrulaması yok.

## KI-0016 · AÇIK · Orta — Sis ve oyuncu başına bilgi sınırı UI'da yok
Tarayıcı demosu tüm gövdeleri ve sektörleri gösteriyor. GEN-EXP-01..03 ile F1-06, F1-12 ve F8-05 uygulanana kadar yeni görsel özellikler gizli veri göstermemeli; F1.0 yalnızca F0'da zaten görünen veriyi kullanır. Snapshot filtresi (F0-08) yalnızca stokları gizliyor. F1.0-03: yeraltı alanları (yatak, derinlik, yuvalar, yeraltı binaları) artık başka devletlere ve seyirciye gönderilmiyor; arayüz yeraltı hücrelerini yalnızca kendi sektörlerinde çiziyor. F2.0-05: diğer devletlerin türü ve bulunulmayan gövdelerdeki yerli yaşam projeksiyonda gizli; arayüz başka türün dünyasında yaşam çizmiyor. Tek oyunculu arayüz hâlâ tam durumu kullanıyor (diğer devletlerin sektörleri görünür).
- **F2.1-06 (KISMEN):** Tür kipinde (oyun öncesinden başlayan oyun) her devletin sektör bilgisi var. Keşfedilmemiş sektörler arayüzde karartılıyor; sahip, bina, flora, kaynak ve deniz tabanı çizilmiyor ve seçimde gösterilmiyor. Projeksiyon bu alanları `null` yapıyor (protokol 5). Klasik kip (`seed=` bağlantısı, eski kayıtlar) bilinçli olarak sissiz. Diğer gövdelerin uzaktan gözlemi ve telemetri yok (F5/F7).
- **F3.0 (protokol 6):** fauna ve toprak da sis alanlarına eklendi. Keşfedilmemiş sektörde projeksiyon bunları `null` yapıyor. Sektör ayrıntısındaki biyom, toprak, fauna, hava ve hasat satırları yalnızca bilinen sektörde gösteriliyor. Yakın zoom hava çizimi de yalnızca bilinen sektörlerde yapılıyor. Başka devletin kolonisi (stok, refah, iş) projeksiyonda gizli (testli). Klasik kip hâlâ sissiz.

## KI-0017 · KAPALI (F4.0-03) · Düşük — F0 kaynak adları GEN-ECO-03 kataloğuyla uyumsuz
F0 kaynakları: water, silicate, carbon, iron, nickel, iridium, platinum. `silicate` bir element değil, mineral sınıfıdır; `iridium` önerilen katalogda yok. Katalog F3'te kesinleşince bir kayıt migrasyonuyla dönüştürülecek.
- **F4.0-03 kapanış:** Eski kimlikler (silicate dahil) kayıt ve meteor bileşimi uyumu için korundu; `silicate` arayüzde "Silikat (taş)" olarak, mineral grubu diye gösteriliyor. Katalog bakır, alüminyum, titanyum, tungsten, altın, lityum, uranyum ile genişletildi. Nadir/stratejik gruplar (iridyum, platin, tungsten, altın, lityum, uranyum) F5'e kadar kilitli, nedeni panelde yazıyor (DEC-0029).

## KI-0018 · KAPALI (F4.0-03/05/06) · Düşük — Yeraltı binalarının oyun etkisi yok
F1.0-03 prototipi kazı, yuva, doluluk ve çarpmada çökme davranışını simüle ediyor. Ancak yeraltı binaları üretim, nüfus veya korunma sağlamıyor; F0'da yüzey binalarının da etkisi yok. Ekonomi (F3) ve GEN-LAYER-02 ile tanımlanacak. Yeraltı birimleri ve tünel yok.
- F3.0: Binalar artık işçi istiyor. Çiftlik, pompa, depo ve konutun gerçek etkisi var; yeraltındaki konut ve depo da sayılıyor. Maden, atölye ve rampa yalnızca işçi talebi yaratıyor; üretim zinciri yok (F4).
- **F4.0 kapanış:** Yeraltı maden yeraltı yatağından çıkarıyor; yeraltı rafineri, jeotermal, batarya ve depo gerçek üretim/enerji/kapasite sağlıyor. Kazı ve yeraltı inşaatı iş emri (zaman, işçi, malzeme). Tünel ve yeraltı birimleri hâlâ yok (ayrı kapsam).

## KI-0019 · AÇIK · Düşük — Protokol sürümleri birbiriyle uyumsuz (v1–v5)
Yeraltı alanları ve bilgi sınırı nedeniyle `PROTOCOL_VERSION` F1.0'da 2'ye, gövde dönüş yönü nedeniyle F2.0-01'de 3'e, türler ve iklim nedeniyle F2.0-03..05'te 4'e çıktı. Eski istemci sürüm denetiminde reddedilir. Canlı Render sürümü (F0) değiştirilmedi, bu yüzden aynı anda yalnızca bir sürüm kullanılmalı.
- F2.1-01/06: tür modeli v2, flora, yaşam ekonomisi ve keşif bilgisi nedeniyle protokol 5. Canlı Render sürümü F2.0 adayı `5c351ca` (protokol 4); F2.1 dağıtılmadı.
- F3.0: Koloni defteri, iş gücü, fauna, toprak ve yaşam döngüsü nedeniyle şema, kayıt ve protokol 6 oldu. v5 kayıtlar dönüştürülüyor (DEC-0027 Karar 8). Protokol 5 istemcisi reddedilir. F3.0 dağıtılmadı.

## KI-0020 · AÇIK (çarpma kısmı azaltıldı, F2.0-02) · Orta — Organik dokular yavaş CPU/yazılım rasterında F0'dan yavaş
- **Ölçüm (TR-015, TR-017; emülasyon, CPU 4×, yüksek kalite):**
  - Çarpmasız 1×: F0 27,5 FPS, F1.0 20,7, F2.0 adayı 20,5.
  - 10× hız ve yoğun meteor (aynı 60 çarpma): F0 23,6 FPS, F1.0 10,4, aday **18,6**. Kare p95: F1.0 150 ms, aday 83 ms.
- **Çözülen kısım (F2.0-02, DEC-0019):** Çarpma artık dokuyu baştan üretmiyor, yalnızca kirli dikdörtgeni yamalıyor (piksel olarak tam üretimle aynı, testli). Bulutlar çarpmayla yenilenmiyor. Üretim ~1k piksellik adımlara bölündüğü için kare bütçesi yavaş CPU'da da korunuyor.
- **Açık kalan kısım:**
  - Çarpmasız çizimde döndürülmüş doku ve bulut blit'i yazılım rasterında F0'dan ~%25 yavaş. Otomatik kalite bunu düşük kaliteye geçerek azaltıyor (DEC-0017); kodla çözülmedi.
  - Yoğun çarpmada aday hâlâ F0'ın altında (18,6'ya karşı 23,6 FPS).
- **F2.0 son ölçüm (TR-021, aynı koşu):** 10× yoğun meteor F0 23,1 / F1.0 11,5 / F2.0 18,9 FPS; 1× çarpmasız 20,7 / 13,8 / 16,4. Tür ve iklim işi gerileme getirmedi; açık kısım aynı.
  - Gerçek Android cihazda (GPU tuvali) ölçüm yok (KI-0001).
- **F2.1-08 (aynı A/B düzeneği, TR-023):** F2.1 adayı ilk ölçümde 10× yoğun meteorda çizim süresini 3,6 ms'den 17 ms'ye çıkardı. Nedeni, gövdeye göre kamera kilidi altında aydınlatma sprite'ının sürekli yeniden üretilmesiydi. Çözüm: 3° adımlı, çeyrek çözünürlüklü, eksene hizalı sprite (DEC-0025 Karar 5, a3f6eb0 → 6bd69b8). Son kodla (medyan, 3 tekrar): 1×'te 21,7 FPS (F2.0 20,7); 10× meteorda 21,9 FPS (F2.0 23,2), çizim 4,0 ms (F2.0 2,7). 10×'te küçük fark kaldı; F0 hâlâ en hızlısı (TR-023). Açık kısım (çarpmasız yazılım rasterı, gerçek cihaz) değişmedi.
- **F3.0-09 (TR-027, aynı düzenek, F2.1 6bd69b8 ↔ F3.0 d243af6, 3 tekrar medyanı):** 1× 18,6 → 18,9 FPS; 10× meteor 18,1 → 19,4 FPS (çizim 5,3 → 4,8 ms); 500k yakın yüzey 6,9 → 8,4 FPS. Yaşam/ekoloji/hava gerileme getirmedi. Açık kısım (çarpmasız yazılım rasterı, F0 farkı, gerçek cihaz) değişmedi.
- **F4.0-10 (TR-030, aynı düzenek, F3.0 30d758d ↔ F4.0, 3 tekrar medyanı):** 1× 16,0 → 17,3 FPS; 10× meteor 14,5 → 17,4; 500k yakın yüzey 6,9 → 7,3; 10.000 binalı stres ilk ölçümde 6,6 → 5,9 (yakın mimari çizimi), sprite önbelleğinden sonra 7,2 → 7,1. Ekonomi gerileme getirmedi; açık kısım değişmedi. Gerçek cihaz ölçümü yok.

## KI-0021 · AÇIK · Düşük — Tür etkileri ve görünümü sınırlı
F2.0-03 beş sınırlı etki uyguluyor (hareketlilik, dayanıklılık, inşa maliyeti, sıcaklık toleransı, besin ihtiyacı). Tür bedeninin görsel temsili yok; editör ve oyun yalnızca rengi kullanıyor. Bilinç ekseni (GEN-BIO-01) ve kültürel doktrin yok. Değerler denge testi görmedi.
- **F2.1 (azaltıldı):** sekiz etki (yaşam sıvısı, algı ve kazı eklendi), gövde planına göre organ sayıları, habitat ↔ hareket kuralı (DEC-0023) ve kodla üretilen 2.5D canlı görseli (DEC-0026) var. Hâlâ açık: bilinç ekseni (GEN-BIO-01), kültür/doktrin, denge testi; görsel kalite kullanıcı ve gerçek cihaz değerlendirmesi görmedi (KI-0025).
- F3.0: Yaşam döngüsü (yavaş/dengeli/hızlı) gerçek büyüme, çalışan payı ve stresle seçilebiliyor. Oyun öncesi gerçek tablolardan en çok 3 güçlü ve 3 zayıf yön gösteriyor (DEC-0028 Karar 5). Denge testi ve bilinç ekseni hâlâ yok.

## KI-0022 · AÇIK · Orta — Besin yalnızca özet düzeyinde
Uyum özetindeki besin düzeyi ve kaynakları (ışık, jeotermal, yerli yaşam) simülasyonda kullanılmıyor; besin ihtiyacı etkisi de yalnızca risk metninde. Besin ekonomisi F3-07, besin ağı GEN-WORLD-02 ile gelecek.
- **F2.1-06 (azaltıldı):** Tür kipinde çalışan küçük bir besin ve yaşam sıvısı döngüsü var: çiftlik/pompa üretimi, nüfusa bağlı tüketim, depo kapasitesi, kıtlıkta sağlık ve nüfus kaybı, toparlanma; heterotrof hasadı florayı azaltıyor, flora yenileniyor (DEC-0024, testli). Hâlâ açık: tarif zincirleri, ticaret, kaynak kataloğu (F4), ayrıntılı nüfus/üreme/mutluluk (F3), çölleşme ve ekosistem dönüşümü (F3). Klasik kip ve eski kayıtlarda döngü kapalı.
- **F3.0 (büyük ölçüde azaltıldı):** gövde başına koloni ve yerel stok var; dört işte iş gücü ve otomatik/öncelik/elle dağıtım var. Refah, sağlık, üreme ve kriz eklendi. Yabani hasat ile flora/fauna stokları ve çölleşme de var (DEC-0027/0028). Hâlâ açık:
  - tarif zincirleri, ticaret ve kaynak kataloğu (F4);
  - gövdeler arası taşıma (F4/F7);
  - sektör başına iş gücü (KI-0027);
  - değerler oyun testi görmedi.

## KI-0023 · AÇIK · Düşük — İklim modeli basit
Tek ortalama sıcaklık; mevsim, enlem, jeotermal ve gelgit ısınması yok. Ana gezegen dışındaki gövdelerin sera etkisi atmosfer kalınlığından kaba tahmin. Biyom haritası yok (deniz/kara ve renk). "Rastgele" ana gezegen su dışı çözücüler için çoğu zaman yaşanamaz; bu bilinçli (özet açıklıyor, ikinci onay isteniyor). Sıcaklık sıvı aralığı dışındaysa deniz donmuş çiziliyor.
- F2.1-05: sektör başına yerli flora örtüsü (iklim, yükseklik ve kıyıdan türetilir) ve bölgesel fauna rolleri var. Biyom haritası, mevsim ve enlem hâlâ yok.
- F3.0: Biyom türetimi, toprak, fauna ve deterministik bölgesel hava eklendi. Hava ışık, yenilenme, iş verimi ve barınaksız maruziyete etki ediyor. Mevsim, enlem ve gerçek atmosfer dinamiği hâlâ yok; uydu güneş yönü yaklaşık (KI-0028).

## KI-0024 · AÇIK · Orta — YZ devletleri davranışsız
YZ türleri ve başlangıçları üretiliyor, ancak YZ ekonomisi, ordusu ve genişlemesi yok (F6). Uygun başka gövde yoksa YZ ana gezegeni oyuncuyla paylaşıyor (yedek, testli).
- F2.1-05/06: YZ yerleşim hatası düzeltildi (aynı `assess` kuralları; yedek: oyuncunun türüyle bağımsız devlet ana gezegende, sonra açık hata). YZ devletleri oyuncuyla aynı tarımsal başlangıcı ve besin döngüsünü alıyor. Karar veren YZ (inşa, keşif, genişleme) hâlâ yok.
- **F3.0 (azaltıldı):** YZ devletleri 6 saatte bir, devlet başına en çok 4 doğrulanmış komutla karar veriyor (iş modu, hasat, gerekli pompa/çiftlik/konut, izinli keşif; DEC-0028 Karar 6). Testli: deterministik, bütçeli, reddedilen komut yok. Hâlâ açık:
  - genişleme, diplomasi ve ordu (F6/F9);
  - çok oyunculu oyunda insan oyuncuya devredilen YZ devleti (KI-0026).
- **F6.1-03:** YZ laboratuvar dengesi (henüz kurulmamış havuz önce; odak havuzu 150k nüfus başına ek), boş alan şebeke dışındaysa yerel üretici, hazır sınıfa göre araç tasarımı/revizyon, biyolab yalnız doğum sektörü uygunsa. 500k karbon: araştırma 11 → 28. İleri depo kurma ve genişleme hâlâ yok (KI-0055).

## KI-0025 · AÇIK · Orta — Canlı, menü ve yakın zoom görselleri kullanıcı/gerçek cihaz değerlendirmesi görmedi
F2.1-02/05/07 görselleri yalnızca masaüstü Chromium ve emülasyon ekran görüntüleriyle kontrol edildi (docs/screenshots/F2.1). Bilinen zayıflıklar:
- Canlı biçimleri okunabilir ama stilize; referans görsellerdeki fotogerçekçi düzeyde değil.
- Bazı izinli organ birleşimleri tuhaf görünebilir (ör. sucul türde kol + yüzgeç).
- Menü gezegeninin dokusu büyük ölçekte yumuşak, kıyılar basamaklı.
- Biyota yalnızca yakın zoomda (r ≥ 520 px) çiziliyor.
- Tohum `e2e`'nin ana gezegeninde sağ kenarda kısa, koyu, dikdörtgen bir leke görünüyor. Aynı leke F2.0 yapısında da var (F2.1 gerilemesi değil); nedeni incelenmedi.
- **F4.1/HUD.1:** Kalıcı HUD (koyu antrasit/bronz, tek satır üst çubuk, açılır menüler, modül şeridi, kart) uygulandı; 640×360, 863×360 ve PC'de e2e. Gerçek cihazda ve kullanıcıyla değerlendirilmedi.

Kullanıcı beğenisi ve gerçek Android performansı bilinmiyor (KI-0001).
- F3.0: Yakın zoom hava (bulut/sis/toz bantları ve yağış çizgileri), bozulmuş toprak tonu ve avlanmış bölgede hayvan gösterilmemesi eklendi (DEC-0028 Karar 4). Baz/çözücüye göre flora şekli/dokusu iyileştirmesi yapılmadı. Hava bantları ince ve silik; kullanıcı değerlendirmesi yok.

## KI-0026 · KAPALI (F4.0-01) · Orta — YZ türü devleti çok oyunculuda insan oyuncuya verilirse YZ komut göndermeye devam eder
`isAiState`, tür kaydının kökenine (`origin: 'ai'`) bakar. İleride bir istemci YZ türünün devletini devralırsa YZ o devlet için de komut üretir. Şu anki çok oyunculu altyapı (bellek içi, KI-0002) tür kipinde devlet devri sunmadığı için bugün tetiklenmiyor. Çözüm: devlet başına "kontrol eden" alanı (F8).
- **F4.0-01 kapanış:** Her devletin kayıtlı `controller` alanı var (`human` / `ai`). YZ yalnızca `controller === 'ai'` devletler için komut üretir. Denetçi yalnızca host komutuyla (`setController`) değişir. Bir istemci katılınca devlet insana geçer, bağlantı kopunca insan kalır, `handBack` ile YZ'ye döner. Aynı tick'te devralma YZ turundan önce uygulanır. v6 → v7: F3.0 YZ türleri YZ kalır. Testler: `tests/f40sim.test.ts` (5 test). Gerçek ağ üzerinde doğrulanmadı (KI-0002).

## KI-0027 · AÇIK (F6.1-02 ile azaltıldı) · Düşük — İş gücü koloni (gövde) düzeyinde
İşçiler gövde içinde serbestçe dağılır: bir sektördeki çiftliğe diğer sektörün nüfusu çalışır, yürüme/ulaşım yok. Sektör başına iş gücü ve lojistik F4'te ele alınacak. Bina işçi tablosu (`BUILDING_JOBS`) F4 rezervasyon API'sinin temeli; rezervasyon işlevi henüz yok.
- **F6.1-02 (azaltıldı):** 6 iş kategorisi (besin ve yaşam sıvısı, enerji ve hizmet, maden, sanayi ve üretim, inşa ve bakım, bilim), kategori başına yüksek/normal/düşük öncelik (`laborLevel` komutu), güvenlik tabanı (besin/enerji önce), kapanan binada fazla işçinin aynı saatte serbest kalması; kayıt v11 göçü (eski sanayi işi bina ağırlığıyla bölünür). 50k/500k tablolarında tüm kategoriler tam kadrolu (f61labor, 8 test). Kalan: işçiler hâlâ gövde içinde serbest dolaşıyor (sektör/yürüme yok), bina başına slot rezervasyonu yok.

## KI-0028 · AÇIK · Düşük — Uyduların güneş yönü ve hava modeli yaklaşık
`sunlight()` uydularda ebeveyn gezegenin yörünge açısını kullanır; tutulma ve gölge yok. Hava 6 saatlik dönemlerde değişen hash tabanlı bölgesel durumdur. Cephe, rüzgâr ve mevsim yok. Değerler oyun varsayımıdır.

## KI-0029 · AÇIK (küçük koloni krizi giderildi, F4.0-01) · Düşük — Denge değerleri oyun testi görmedi
F3.0 sayıları (iş başına işçi, büyüme, kriz eşikleri, hasat yüzdeleri, refah etkenleri) senaryo testleriyle sınırlandı: temsilî türler 30 günde sürdürülebilir, 10× hızda patlama yok. Gerçek oyuncu testi ve uzun süreli (100+ gün) denge ölçümü yapılmadı.

- **Küçük koloni gözlemi (60 gün, 3.000 kişi, oyuncu müdahalesi yok):**
  - Silisyum-metan sucul otçul: besin üretimi 64/sa, tüketim 75/sa. Stok 3.536'dan 2.832'ye iniyor; 60 günde bitmiyor.
  - Bor-amonyak sucul etçil: stok 6.995'ten 1.281'e iniyor; yaklaşık 66. günde biter.
  - Neden: küçük kolonide iş gücü sınırlı (besin işine 1.100–1.300 kişi; talep 2.000).
  - Düzeltme: oyuncunun çiftlik kurması veya iş önceliğini besine vermesi gerekiyor.
  - 7–30 gün sürdürülebilir başlangıç ölçütü karşılanıyor. Uzun dönem dengesi F4 inşa/ekonomiyle birlikte ayarlanmalı.
- **F4.0-01:** 3.000 kişilik bor-amonyak sucul etçil koloni YZ denetiminde 100 günü krizsiz geçiyor (`tests/f40sim.test.ts`; 120 günlük senaryo reports/F4.0 §5). Çözüm sınırsız stok değil: YZ açken önce besin/sıvı binası öneriliyor, sanayi yalnız boşta işçi varken kuruluyor, inşa ekibi elle paylarla ayrılıyor. Yönetilmeyen (insan, müdahalesiz) küçük koloni hâlâ besin açığına girebilir; bu bir oyun kararı. Gerçek oyuncu denge testi hâlâ yok.

## KI-0030 · KAPALI (F4.0-01) · Orta — Yaşanamaz "rastgele" ana gezegende başlangıç sürdürülemez
- **Durum:** Oyun öncesinde "rastgele" ana gezegen seçilir ve gezegen türe hiç uymazsa başlangıç çöker. Bu durumda pregame "Yaşanabilirlik %0 · Risk: çok zor" ve soğuk/sıcak uyarısını gösteriyor, ama oyunu başlatmaya izin veriyor.
- **Örnek (F3.0 senaryo S8b):**
  - Tohum `f30-u1`: karbon-su türü, 207 K amonyak dünyası.
  - Çiftlikler türün yaşayamadığı bölgede kaldığı için üretmiyor (besin 0/1.532 sa).
  - 10 günde nüfus 50.000 → 36.755; sağlık ve refah 0.
- **Karşılaştırma:**
  - Aynı düzenekte yaşanabilirliği %55 olan dünya (`f30-u0`, 333 K) sürdürülebilir: 10 günde +%2,4, sağlık %91.
  - Varsayılan "türüme uygun" ana gezegen her zaman sürdürülebilir (S2).
- **Eksik:** otomatik korunma (kapalı habitat, ilk yıl desteği) ya da başlatmadan önce açık onay.
- **Öneri:** yaşanabilirlik 0 iken "Başlat" ek onay istemeli veya en yakın uygun ayarı önermeli. Kapalı yaşam alanı ise F4 inşasıyla gelecek.
- **F4.0-01 kapanış:** "Rastgele uyumlu" ana gezegen tohumdan en çok 8 deneme yapar ve yaşanabilirliği en az %50 olan ilk dünyayı seçer; bulamazsa "türüme uygun" kuralına döner. Uyumsuz dünya yalnızca açık "Zorlu (uyumsuz olabilir)" seçimiyle başlar; normal başlangıçta "Başlat" uyumsuz dünyada kilitli ve nedeni yazıyor. Testler: her tasarım ve 12 tohumda habitability ≥ 50; challenge testi.

## KI-0031 · AÇIK · Orta — Ekonomi dengesi ve küçük koloni sanayisi oyun testi görmedi
F4.0 sayıları (maden hızı 20 t/sa/bina × doluluk × güç, rafineri 4 parti/sa, atölye 2 parti/sa, iş emri ekibi 200 kişi, en çok 3 aktif emir, depo 4.000 + 6.000/depo t, güneş 150 kW × ışık, jeotermal 180 kW, batarya 1.000 kWh / 200 kW) senaryo testleriyle sınırlandı, oyuncuyla denenmedi. Küçük kolonilerde (3k) işçi yaşam işlerine gittiği için sanayi çoğu zaman boş durur; panel nedenini "personel yok" diye yazar. 10.000 bina yük testinde işçi doyduğu için üretim düşük kalır (maliyet testi, denge değil).
- **F4.1:** 3k kolonilerde sanayi yaşam güvenliği tabanından sonra kadrolanıyor; YZ 60 günde rafineriyle çelik ve tel yapıyor, oynanış akışında maden/rafineri/tank/depo 6 günde bitti. Denge hâlâ oyuncuyla denenmedi; 500k ürün gecikmesi KI-0039.
- **F6.1-03:** atölye rafineri yokken çelik 60 / tel 30 t yedek tutuyor; ilk rafineri kapısı hizmet payını da sayıyor; M1/M6/M7 senaryolarında kıtlık/kriz 0. Oyuncuyla denge testi hâlâ yok. M6 laboratuvarsız 30 günde "made" 60 → 30 (yedek nedeniyle; bilinçli).

## KI-0032 · AÇIK · Orta — Mimari görseller sade 2D silüet
Dört mimari dil (eklemli kabuk, kıvrımlı kafes, katmanlı mineral, organik lif) biçim olarak ayrışıyor, yalnızca renk değil. İşleve göre silüet ve süs, gölge/yan yüz, inşaat iskelesi, yıkım işareti, hasar (çatlak, kararma, duman) ve şebekesiz sanayi simgesi var. Eksik: sucul ve yeraltı ortamına özel biçimler, malzeme dokusu, işletme animasyonu, yakın kamera/çerçeveleme iyileştirmesi, kullanıcı görsel değerlendirmesi. Yakın düzey yalnızca sektör yayı ≥ 36 px iken çiziliyor.
- **F4.1:** Stil kaydı kabul edilen üç aileye eşlendi (A kafes, B katman, C kabuk; eski `fiber` A'ya eşlenen eski stil), YZ habitata uygun aile seçiyor. Yakın kamera odağı ve etiketlerin HUD altında gizlenmesi yapıldı. Çizim aynı; yeniden çizim ayrı ART paketi.

## KI-0033 · KAPALI (F4.1-04, HUD.1-03) · Düşük — Ekonomi paneli ara çözüm
Panel beş sekmeli, kalıcı HUD tasarımı değil (HUD seçimi kullanıcıda). 640×360'ta dikey kaydırma gerekiyor. Enerji/rezerv harita katmanı, uyarı eşik/histerezis ve gruplama, bina şablonu kaydet/uygula yok. Uzak gövde kolonisine geçiş panelde koloni düğmeleriyle; gövdeler arası nakliye yok ("nakliye henüz yok", F8).
- **F4.1 kapanış:** Panel HUD modül şeridine bağlandı (İnşa → İnşa sekmesi, Otomasyon → Bölge sekmesi), 640×360'ta iç kaydırma ve sabit başlık. Bölge şablonu kaydet/önizle/uygula/sil, bölge fırçası, sektör inşa durumu; Harita modülünde bölge/şebeke/kaynak katmanları; enerji uyarısı %90/%98 histerezis, gruplu olay ve bir günlük sessiz dönem. Kalan: sorun listesi filtresi yok (rapor F4.1-HUD.1 §2).

## KI-0034 · KAPALI (F4.1-01/03) · Düşük — Sıvı/gaz tankı, yakıtlı üretim ve besin tesisi ayrımı yok
Sanayi deposu yalnız kuru katı. Yaşam sıvısı F3.0 yaşam defterinde kalıyor ve pompayla alınıyor, kazılmıyor. Yakıtlı jeneratör kilitli (oksitleyici modeli yok). F3.0 besin yolları (otçul ekim, etçil sürü/akuakültür) ayrı tesis türlerine bölünmedi; çiftlik binası türün besin yolunu kullanıyor.
- **F4.1 kapanış:** `fluids.ts` akışkan kaydı (faz, erime/kaynama), tank yapısı (ortam/ısıtmalı/basınçlı/kriyojenik profil, hasar, taşma), yaşam sıvısı tankta, yakıt rezervi aynı fiziksel stoktan bir kez sayılıyor; yakıt tarifleri F5'e kilitli (gerçek yakıt üretimi yok, bilerek). Besin işlevleri ayrı: yabani, mera, açık su kafesi, tarım, kapalı yetiştirme (`ranch`). Kayıt v8.

## KI-0035 · AÇIK · Düşük — v6 kayıtlarına uyumluluk bağışı
v6 → v7 geçişinde her koloniye, yeni oyundaki gibi, başlangıç şebekesi (1–2 güneş veya 1 jeotermal + 1 direk) ve ana sektöre asgari başlangıç yatağı veriliyor; aksi halde eski koloniler enerji ve maden yolu olmadan kalıyordu. Eski global mineral stoku toplam korunarak dağıtılıyor (fazladan malzeme yok). Bu bağış raporda ve DEC-0029'da açık.

## KI-0036 · KAPALI (F4.1-01) · Orta — Büyük karasal etçil başlangıcında mera taşıma kapasitesi aşılıyor
F4.0-11 senaryosunda (S1, tohum `f40-s`) 500.000 kişilik bor-amonyak amfibik etçil koloni 30 günde YZ yönetiminde −22 %, yönetimsiz −31 % nüfus kaybediyor; aynı dünya F3.0 koduyla (`30d758d`) de −31 % (F3.0'dan kalma, F4.0 gerilemesi değil). Karasal etçil çiftliği yabani floradan beslenen meradır; 10 kara sektöründe 500k etçilin mera ihtiyacı floranın yenilenmesini aşıyor ve üretim günler içinde ~20,6k/sa'e iniyor (tüketim 25k/sa). Başlangıçta sektör havasıyla boyutlama ve ek çiftlik denendi (347 → 420), yalnızca birkaç gün kazandırdığı için geri alındı. F4.0'da kalan: YZ ve önizleme çiftliği marjinal verime göre yerleştiriyor (doymuş merada kazanç 0). Çözüm yolları: başlangıçta mera kapasitesine göre daha çok sektör veya kıyı akuakültürü, sürü yemi için ayrı tesis (KI-0034), oyuncuya erken uyarı.
- **F4.1 kapanış:** Kök neden: başlangıç meraları el değmemiş yabani örtüye göre boyutlanıyor, başlangıç verimi verimlilik/hava/konfor bandını yok sayıyordu. Meralar artık sürdürülebilir kapasitede, açık girdili kapalı yetiştirmeyle (işçi, yaşam sıvısı, 3× bakım, taşıma kapasitesi) kapanıyor; YZ marjinal kazançla seçiyor. f40-s 500k: 30 günde 540.506 (+%8,1); 120 günde üç tohumda yönetimsiz 558.000, YZ 596.700–612.900; hiçbir senaryoda başlangıçtan düşüş yok (`bench/f41-scenarios-M1/M2.json`).

## KI-0037 · KAPALI (F4.1) · Orta — Gece güneş üretimi negatifti
`solarKw` işaretli güneş değerini kullandığı için gece güneş üretimi negatif çıkıyor ve şebekeden güç düşüyordu. HUD enerji açılır menüsü "Üretim: −" gösterince bulundu; `Math.max(0, sun)` ile düzeltildi, `tests/hud1data.test.ts` testli. F4.0 enerji sayıları gece biraz kötümserdi.

## KI-0038 · KAPALI (F5.0-01) · Düşük — Başlangıç şebekesinde batarya yok, ilk gece enerji açığı
**F5.0-01:** güneşle başlayan koloni 3 toplayıcı ve 2 dolu batarya ile başlar; 3k ve 50k'da 72 saatte karşılanmayan talep 0 (testli).
Güneşle başlayan kolonilerde gece şebeke açığı oluşuyor (M4 akışında −130 kW / 130 kW talep). Uyarı histerezis ve bir günlük sessiz dönemle bir kez çıkıyor, ama oyuncu ilk gece sanayi kısıntısı yaşıyor. Çözüm yolu: başlangıçta küçük batarya veya jeotermal tercihi; denge kararı oyuncu testinden sonra.

## KI-0039 · KAPALI (F5.0-01) · Orta — 500k YZ kolonisi 30 günde ilk sanayi ürününü çıkarmıyor
**F5.0-01:** brüt üretim defteri, nüfusla artan emir kapasitesi ve YZ rafineri başlangıcı; M1'de dört 500k koloni ilk rafine ürünü 1. saatte, 30 günde 966–1.072 t.
M1'de dört türün 500k kolonileri 30 günde kıtlıksız büyüyor ama YZ konut ve besin emirlerine öncelik verdiği için ilk rafine ürün yok; hesaplanan boşta iş gücü 78k–181k. Bölgesel iş gücü (KI-0027) ve YZ strateji ayarı ile birlikte ele alınmalı. 3k'da YZ yönetimsiz koloniden biraz yavaş büyüyor (%36,5 / %41,9, 120 gün).

## KI-0040 · KAPALI (F5.0-01) · Düşük — Yeraltı ve deniz tabanı için şebeke katman portu yok
**F5.0-01:** yeraltı tüketicisi kendi sektöründeki pilon üzerinden bağlanır (DEC-0033); eski kayıtlara uyumluluk pilonu. Yüzen platform ve tesviye hâlâ açık (F12).
F4.1-04'ün isteğe bağlı maddesi yapılmadı: şebeke yüzey sektörleri üzerinden; yeraltı/deniz tabanı tüketicileri için ayrı katman portu ve fiziksel bağlantı/kopma yok. Yüzen platform ve tesviye de açık.

## KI-0041 · KAPALI (F5.1-04) · Orta — Bağlı damar / yatak kimliği modeli yok (F5.0-06)
**F5.1-04:** damar modeli (DEC-0040): ortak rezerv, saatlik debi sınırı, 0/360 bütünlüğü, meteor tortusu, derinlik bandı; v9 → v10 kütle korunarak (testli). Kalanlar KI-0049'da.
Yataklar hâlâ sektör başına ayrı stok; birden çok sektöre yayılan damar, `depositId` ve ortak rezerv, çok tesisin aynı damarı paylaşması ve çift sayım/tükenme senaryosu yok. Bilgi sözleşmesi (DEC-0034) buna hazır, model yazılmadı.

## KI-0042 · KAPALI (F5.1-01) · Düşük — Göksel keşif sınırları (F5.0-07)
**F5.1-01:** gizli gövde artık hiç gönderilmiyor (kimlik/sayı dahil); düzeyli `sky` listesi; analitik gövde engeli; ana gezegen kenar oku; YZ yalnız keşfettiği gövdeleri adlandırıyor (DEC-0037, testli). Uydu başlangıcı F7'ye; kalanlar KI-0047'de.
Gözlem engeli yalnız yıldız parlama konisi (gece/gündüz, gövde arkası yok); ana gezegen yönü için ekran kenarı işareti yok; pregame uydu başlangıcı yok; tespit edilen gövdenin kaba yüzey görüntüsü yok (yalnız harita bandı); YZ gözlemevi kuruyor ama gökyüzü bilgisini kullanmıyor. Projeksiyonda gizli gövdelerin sayısı ve kimliği görünür (ad/iklim/arazi yok).

## KI-0043 · KAPALI (F5.1-02/03) · Orta — Kompleks/footprint ve fiziksel işçi yolu yok (F5.0-08)
**F5.1-02/03:** bina site'leri ve beş kompleks türü (DEC-0038); depo ekip kapasitesi, gerçek yürüyüş mesafesi ve habitat erişimi (DEC-0039). Kalanlar KI-0048'de.
Depo menzili ve ekip yolu (DEC-0036) var; bina kompleksleri, gerçek footprint, A/B/C kompleks varyantları, bireysel işçi ataması, menzil harita katmanı ve yük taşıma yok.

## KI-0044 · KAPALI (F5.1-05) · Düşük — Açık araştırma oranı denge riski
**F5.1-05:** açık araştırmada yumuşak kapasite (DEC-0041); laboratuvarsız 3k koloni 30 günde 8–10 teknoloji araştırıyor (bağışlar hariç). Oyuncu testi hâlâ gerekli (KI-0031).
Laboratuvarsız 3k koloni yalnız açık araştırmayla 30 günde 15–16 teknoloji açıyor (M1). Oyuncu testinden sonra açık oran veya maliyetler ayarlanmalı.

## KI-0045 · KAPALI (F5.1-02) · Düşük — Bina başına arazi oturması ve harita çizgileri (F5.0-03)
**F5.1-02:** her site kendi yuvasında, kendi zemininde (sıvıda deniz tabanı) ve arazi eğimiyle çiziliyor ve seçiliyor; eğim sınırı; yumuşak hava pusu ve ince mülkiyet halkası.
Binalar sektör başına zemin çarpanıyla oturuyor; bina başına `terrainAt` normal/tanjant/footprint ve eğim sınırı yok. Mülkiyet çizgisi araziyi izlemiyor; gri hava çizgisinin kaynağı incelenmedi; bulut/flora zoom uyumu yok.

## KI-0046 · KAPALI (F6.1-03) · Orta — Hibrit 3k koloni 30 günde ilk rafine ürünü çıkaramıyor (F5.1-05 sonrası)
M1'de hibrit-formamid yeraltı kemotrof 3k koloni 30 günde 55 t rafine ürün yaptı (F5.0: 830 t); ilk üretim saati yok, tamamlanan emir 1. Diğer üç 3k koloni 790–966 t. Olası neden: açık araştırma yavaşlayınca rafineri/çıkarım önkoşulları (B_EXTRACTION, B_LOGISTICS) 30 günde bitmiyor. Çözüm yolu: tür başlangıç bağışı veya YZ öncelik sırası; oyuncu testinden önce karar verilmedi.
- **F6.1-03 (kapandı):** kök neden boştaki atölyenin işçi talebinin ilk rafineri kapısında sayılması ve atölyenin başlangıç çelik/telini pilon ve üreticiye bırakmadan tüketmesiydi. Düzeltme sonrası M1 hibrit 3k: 730 t rafine ürün, ilk üretim 62. saatte (bench/f61-scenarios-M1.json; f61industry testleri).

## KI-0047 · AÇIK · Düşük — Bilgi sınırı kalanları (F5.1-01)
- Son görülen bilgisi yalnız birimler için; yabancı koloni/tesis için son görülen hafızası yok (görüş dışında hiçbir şey gösterilmiyor, sızıntı yok).
- Yerel tek oyunculu istemci tam durumu sis ve aynı görüş kuralıyla çiziyor; gerçek ağ istemcisinin DTO'dan çizmesi bağlanmadı (KI-0002).
- Uydu başlangıcı ve geleceğe dönük efemeris F7.

## KI-0048 · AÇIK · Düşük — Yerleşim ve depo ağı kalanları (F5.1-02/03)
- Her bina tek yuva kaplar; çok yuvalı geniş footprint yok. Yeraltı binalarının site'i yok.
- Kapasiteyi aşan sektörlerde (eski kayıt, büyük başlangıç kiti, çarpmayla küçülen kapasite) site'ler son yuvanın ötesine istiflenir; görsel çakışma olabilir.
- Eğim sınırı kara yuvalarının yaklaşık %1–2'sini reddeder; temel adaptasyonu yok.
- Ekip hızı sabit (600 km/oyun-saati); depo stok kapasitesi ayrı sınır değil; bölge otomasyonu "neden kuramadı" açıklaması mevcut bekleme nedenleriyle sınırlı.
- Orta zoomda (863×360 kaynak katmanı) mülkiyet halkası hâlâ belirgin mavi bant gibi okunuyor; sağ kenarda gri bir hava/sınır çizgisi seçilebiliyor; arazi kenarı yer yer sivri. Kullanıcı görsel değerlendirmesi yapılmadı.
- **F6.1-04:** bu pakette yeni kod yok (bütçe P0'a ayrıldı). Mevcut: kompleks site'leri (F5.1-02), ekip ETA'sı (`order.arrive`), deniz tabanı portu testi. Çok yuvalı footprint ve en yakın ulaşılabilir depo seçimi F6.2'ye.
- **F6.2-02:** üç kompleks şablonu (yaşam, bilim, maden/sanayi) bitişik 3 yuvayı tek emirle ayırıyor: sınır aşımı, çakışma, bekleyen emir ve eğim reddediliyor; grup iptali bütün iadeyi yapıyor. En yakın depo meşgulse menzildeki sıradaki ulaşılabilir deponun ekibi geliyor. Kalan: kompleksin toplu yıkımı yok (üyeler tek tek yıkılıyor); şablonlar sabit üç örnek; deniz tabanı/sualtı şablonu için ayrı test yok; şablon önizlemesi gezegende hayalet olarak çizilmiyor (kartta yuva aralığı yazıyor).
- **F6.3-04:** kompleksin tamamı tek komutla yıkılabiliyor (`demolishComplex`: üye başına bir yıkım emri, tek grup, birini iptal etmek hepsini iptal eder, kritik bina onayı, hurda iadesi; f63complex). Kompleks yerleştirme hayaleti haritada (yeşil/kırmızı + neden). Eğimde bina en fazla küçük bir eğimle durur, büyük eğimde kaide; sıvı tabanda kazık. Kalan: çok yuvalı geniş footprint; şablonlar hâlâ sabit üç örnek; 863×360'ta hayalet küçük.
- **F6.3-CLOSE-03 (`d238248`):** sualtı kompleks şablonları (yaşam: 2 konut + depo; araştırma: 2 biyolab + teknolab; yalnız sıvı sektörde, her üye normal kurallarla) ve maden/rafineri otomasyon sınırları (`industryLimit`: bekleyen sipariş, hedef/en az rezerv, depo tamponu, iş gücü, enerji, bilinen rezerv, girdi, debi, YZ için 24 sa bekleme; her duruşta neden). Çok yuvalı footprint ve yeraltı site'i hâlâ yok.
- **KOMPLEKS-1 (DEC-0060):** çok yuvalı geniş footprint geldi (3 makro yuva, 1/2/3 yuvalık kompleks); üst üste istifleme kalktı, sığmayan eski yapı görünür `legacy` kompleks. Hayalet gerçek footprint üstünde; hazır planlar düzenlenebilir. Dağınık karadaki başlangıç karoları depo menzili dışında kalmıyor. Kalan: yeraltı site'i yok; ekip hızı sabit.

## KI-0049 · AÇIK · Düşük — Damar kalanları (F5.1-04)
Malzeme hedef stoğuna göre otomatik maden yerleşimi yok; meteor tortusunun damara katılması ve YZ'nin damar hedefi seçmesi ayrı testle doğrulanmadı.
- **F6.1-04:** yeni kod yok; otomatik maden yerleşimi ve YZ damar hedefi açık.
- **KOMPLEKS-1 P0:** yabancı, sahipsiz ve analizsiz damar üyelerinden çıkarım kapatıldı (`tests/k1vein.test.ts`). Kalan (KOMPLEKS-2): global saatlik damar kotası, maden hedefi seçimi, erişim maskesi.

## KI-0050 · AÇIK · Orta — Araç taşıma rolü yalnız veri sözleşmesi (F6.0-04)
Taşıma tasarımı yük kapasitesi (`cargoT`) taşır ve üretilebilir, fakat yükleme/boşaltma ve ekip taşıma emri yok. Filo içi yakıt aktarımı yok (yalnız limandan ikmal).
- **F6.1-05:** taşıma emri ve grup özeti bu pakette yapılmadı; F8'e (lojistik) ertelendi.

## KI-0051 · AÇIK · Düşük — Araç ortam fiziği basitleştirildi (F6.0-04/05)
Düşük yerçekimi verim etkisi yok; uçak için ayrı acil iniş yok (güvenli park); organik bakım/yaşam desteği tek rezerv; liman şarjı şebeke talebine eklenmiyor (yalnız fazlayı kullanır). Biyolojik hareket profili yalnız hız/yakıt değerleriyle farklı.
- **F6.1-05:** hava aracı için acil iniş eklendi (yakıt biterse en yakın karaya iniş, yoksa hasarlı acil iniş, sıvıda çift hasar); hızlı araç her sektör sınırında eve dönüş payını kontrol ediyor; park hâlinde yakıt harcanmıyor (testli). Düşük yerçekimi ve organik yaşam desteği hâlâ basit.

## KI-0052 · KAPALI (F6.1-05) · Düşük — Hava ve sualtı araçları e2e'de denenmedi (F6.0-07)
Hava/sualtı sınıfları simülasyon testlerinde (sınıf geçişi, `bodyBlock`, grup) var; arayüz e2e'si ve ekran görüntüleri kara aracıyla. Kâşif birimleri araç sözleşmesine taşınmadı (ayrı tür). AI M1'de keşif kilometresi çoğu koloni için 0 (karada keşfedilmemiş sektör kalmamış).
- **F6.1-05 (kapandı):** `e2e/airsub.e2e.mjs` (sabit tohum, PC): sınıf seçimi, şablon, ad, kaydet, Üret ×1, doğum, filo sekmesinden Keşif, ikmal ve hareket — hava ve sualtı için 5/5 PASS. Kurulum beyan edilmiştir (teknolojiler, kıyı sektörü, atölye + jeotermal + depo, 3 sektör bilinmez yapılır). Bu tur sırasında bulunan sınır salınımı hatası düzeltildi.

## KI-0053 · AÇIK · Düşük — Araç teknoloji ağacı tek düğüm
C_VEHICLES tek giriş düğümü; mekanik/organik ve kara/su/sualtı ayrı alt dalları yok (parça kilitleri C_SONAR, C_FLIGHT, B_PROPELLANT gibi mevcut düğümlere bağlı). Tasarım karşılaştırma görünümü yok.


## KI-0054 · AÇIK · Düşük — Yakın zoomda site başına çizim maliyeti (F5.1-02)
A/B'de (Pixel 7 emülasyonu, CPU 4×, 3 tekrar medyan) yakın zoom çizimi pahalandı:
- 500k yakın: çizim ort. 7,57 → 8,47 ms;
- 500k + 10.000 bina: 10,78 → 14,11 ms; FPS 7,5 → 7,1.

Neden: binalar artık tek tek kendi yuvalarında çiziliyor; 10k bina senaryosunda grup sayısı 109 → 192.

Ölçüm sırasında bulunan iki hata giderildi ve çizim 20,7 ms'den 14,1 ms'ye indi:
- yuva gruplarının her karede O(n²) kopyalanması;
- dönen açıdan türeyen sprite tohumu nedeniyle önbelleğin her karede kaçması.

Kalan seçenekler: yakın zoomda grup sayısı tavanı ya da sektör başına önbellekli katman. Gerçek cihazda ölçülmedi (KI-0001).
- **F6.3-08:** `near2400` A/B senaryosu eklendi (aynı 500k dünya, ekrandaki ev yarıçapı 2400 px). F6.2 → F6.3: çizim 9,63 → 13,49 ms (+%40), FPS 8,2 → 7,4, p95 150 → 166,7 ms. Neden: zemin katmanları (4 bant, her karede yol), yumuşatılmış siluet/deniz tabanı, başlangıç şebekesi direkleri (+11 grup). Olası düzeltme: katman yollarını kamera açısı değişmedikçe önbelleklemek, düşük kalitede katmanları kapatmak. SwiftShader; gerçek cihaz yok.
- **F6.3-CLOSE-01 (`57f802e`):** yumuşak siluet/katman/deniz tabanı yalnız görüşe girebilen yayda (`nearWindow`), görüş dışı yay kaba çokgen; flora sprite önbelleği 256 giriş + çeyrek oktav boy kovası; ince hava perdesi. Final A/B (`3cd959d` ↔ `9bac353`, SwiftShader, 3 tekrar medyanı): near2400 çizim 13,02 → 9,66 ms (**−%26**, p95 27 → 19,8; kare p95 166,7 → 150), stress10k 14,1 → 11,19 ms (−%21). F6.2 +%10 hedefinin (~10,6 ms) altında. Gerçek cihaz yok; önem Düşük, açık kalıyor (kalan: araç gövde önbelleği, KI-0064).

## KI-0055 · AÇIK · Düşük — Keşif araçları tam depo menzilinin ötesindeki hedeflere gidemiyor (F6.1-03/05)
Kalan keşif hedefleri tek depolu gidiş-dönüş menzilinin ötesinde olduğunda araç artık döngüye girmiyor, açık neden gösteriyor ("menzil içinde keşfedilecek alan kalmadı"). Ancak ne oyuncu ne YZ ileri depo/ikmal noktası kuruyor; M1/M7 senaryolarında birçok YZ aracı 30 günde 0 km. Çözüm: YZ'nin ileri depo kurması ve daha uzun menzilli tasarım seçmesi (F6.2/F8).
- **F6.2-03:** bench artık keşfedilen/ölçülen sektör, ikmal seferi ve mahsur araç-saatini ölçüyor (bkz. KI-0060). Oyuncu ve YZ için ileri depo planı hâlâ yok; e2e'de uçağın 11+ sektör ötedeki hedefe çıkmadığı doğrulandı (tek depo menzili dışında).
- F6.1 bench: silisyum-metan YZ keşif kilometresi düştü (500k 32.400 → 5.002 km). Bir kısmı F6.0'daki sınır salınımının sahte kilometresi; keşfedilen sektör sayısı ölçülmediği için kalanın erken dönüşten mi geldiği doğrulanmadı.
- **F6.3-02:** hedef rezervasyonu, menzil dışı hedef için ileri depo önerisi ("İleri depo kur"), YZ'nin daha uzun menzilli revizyon ve ileri depo (direk zinciriyle) kurması, menzil içinde stoktan gerçek yakıtla kurtarma. M1 (30 gün): araçlı olup 0 km olan koloni 7/12 → 0/12; toplam km 16.323 → 203.219; ölçülen sektör 16 → 67. Kalan: bazı araçlar 30. günde "daha büyük depolu tasarım gerekir" / "ileri depo kurun" nedeniyle boşta; M7 bor biyo 50k'da 2 deniz aracı 0 km ("besleme bitti"). Önem Orta → Düşük.
- **F6.3-CLOSE-02 (`fb49678`):** liman dışında yakıtsız duran araç (yeni araç tesisten boş çıkar) kurtarma çağırıyor; organik araç yaşam rezervi çeyreğin altına inince limana besleniyor; liman açılan tonu koloni başına gevşek tampona alıyor (`Colony.looseFuel`, toplam korunur); YZ ortamında işi bitmiş sınıfı işi olan sınıfa çeviriyor, hedefe yakın ileri limana taşınıyor. M1 final (30 gün, aynı tohumlar): 12/12 rafine, kriz 0, **19/19 araç hareket etti** (F6.3: 2 araç 0 km), toplam km 203.219 → 219.187, mahsur 2 → 10 sa (karbon 50k 8 sa). M7 bor 50k: 2 deniz aracı 0+0 → 7.504+6.254 km, 3 ikmal, 1 ölçüm. Kalan: Si 50k ikinci denizaltı 0 km; 30. günde M7 araçlarının nedeni "s61 için ara sektör yok; daha büyük depolu tasarım gerekir (en az 1127 kapasite)" ve YZ bu öneriyi henüz uygulamıyor. Araç haritalama payı 0 (harita gözcülerden açık). **F6.3-CLOSE-06 (`69c45ae`):** limanda dolu tankla menzil dışına verilen doğrudan hareket emri saatte bir hareket/ikmal arasında sessizce gidip geliyordu; artık nedeniyle duruyor.
- **KOMPLEKS-2:** yeni tempoda M1 yolu 330.648 → 287.042 km, ikmal 79 → 60. Boş kalan araçların çoğunun nedeni aynı: hedefe giden yolda sahip olunan ara karo yok, daha büyük depo gerekir. M7'nin 3k kolonilerinde ve M1'in hibrit 3k kolonisinde araç yok.

## KI-0056 · AÇIK · Düşük — %70 HUD ölçeğinde en küçük dokunma hedefi 28 px (F6.1-01)
%70'te en küçük düğme 28×28 ekran pikseli; 36 px tavsiyesinin altında. Kilit düğmesi geçişini koruyor, kaydırma ⌂ ile sıfırlanıyor. Kullanıcı %80+ seçebilir; gerçek cihazda dokunma doğruluğu ölçülmedi.

## KI-0057 · KAPALI (KOMPLEKS-3) · Düşük — 3k Si/B biyo-organik koloniler aracı geç alıyor (F6.1-03)
M1'de 3k silisyum/bor biyo-organik koloniler C_VEHICLES'i ~27–30. günde açıyor; araç sırası ilerliyor, kilitlenme yok, ancak 30 günde araç doğmayabilir. 50k bor biyo-organik (M7) 2 araç yapıyor.
- **KOMPLEKS-3 (`264786c`):** kapandı. İki kök neden: (1) YZ araç teknolojisine 7. günde ve jeolojiden sonra başlıyordu; (2) biyoorganik koloni laboratuvarsız başlıyor, kurulan laboratuvarın kadrosunu boşta duran sanayi tutuyordu. M7 (30 gün): 3k silisyum ve 3k bor biyoorganik koloni 0 → 2 araç, kriz 0. Kalıcı test: `tests/k3auto.test.ts`. Oyuncunun yönettiği küçük biyoorganik kolonide bilim önceliğini oyuncu vermelidir.

## KI-0058 · AÇIK · Düşük — Denizaltı batarya ikmali yalnız şebeke fazlasından (F6.1-05)
Limanda batarya stoğu yalnız şebeke fazlasıyla doluyor; fazla düşükse sualtı aracı uzun süre "ikmal bekleniyor" durumunda kalıyor (e2e'de bu yüzden 3 oyun günü). İkmal önceliği/şebeke talebine ekleme yok.

## KI-0059 · AÇIK · Düşük — Rastgele başlangıçta laboratuvar şebeke payı sıfır olabiliyor (F6.2-08)
Rastgele dünya ile koşan araç e2e'sinde (863×360, biyolojik) biyolab siparişi 68 oyun saati boyunca "tesis enerjisiz" bekledi: şebeke açığında laboratuvarlar önceliğin en altında kaldığı için pay 0 oldu. F6.2-01 nedeni değil (6 tohumda başlangıç kolonilerinin santral kadrosu ‰1000). Test kurulumu tesisin yanına jeotermal ekliyor (beyan edilen kurulum). Oyunda: şebeke açığında laboratuvar/araç tesisi için açık uyarı ya da öneri yok.
- **F6.3-01:** başlangıç şebekesi artık bütün yaşanabilir başlangıç sektörlerini kapsıyor ve 20k+ başlangıçta %20 yedekle boyutlanıyor (DEC-0054); M1 12/12 koloni 30 gün boyunca talep = karşılanan, açık 0. Rastgele dünyada laboratuvar önceliği ve "tesis enerjisiz" uyarısı değişmedi: tekrar üretilmedi, açık kalıyor.

## KI-0060 · KAPALI (F6.3-02) · Orta — YZ araçları çoğu kolonide yol almıyor; bir araç 839 saat mahsur (F6.2-03)
Yeni bench ölçümleri (M1, 30 gün): 12 koloninin 9'unda YZ'nin 2 aracı var ama toplam 0 km; keşfedilen 32–43 sektör eski gözcü birimlerinden geliyor. Silisyum-metan 50k'da 16 ikmal seferi ve 839 mahsur araç-saati var (bir araç ~35 gün mahsur). Neden: yakın bilinmeyen sektör kalmayınca hedefler tek depo menzili dışında (KI-0055) ve mahsur aracın kurtarılması yok. F6.2-03'te limanda mahsur kalan araç ikmal sonrası göreve dönüyor; liman dışında mahsur araç için çekici/ikmal aracı yok.
- **F6.3-02 (kapandı):** M1 30 gün, aynı tohumlar: araçlı olup 0 km 7/12 → 0/12; mahsur araç-saati 839 → toplam 2; ikmal seferi 22 → 65; ölçülen sektör 16 → 67. Kalan 2 kolonide araç yok ve nedeni kayıtlı (bor 3k: üretimde 1 sipariş; hibrit 3k: C_VEHICLES araştırılmadı). Haritalama (keşfedilen sektör) değişmedi: başlangıç haritası gözcülerden geliyor, araçların harita payı 0; araç katkısı ölçüm (numune) ve ikmal. Silisyum 3k'da km 2.501 → 1.250 (tek denizaltı; ikinci tasarım yok). Kalan kısım KI-0055'te.

## KI-0061 · AÇIK · Orta — Baz element binaları oyun içinde küçük okunuyor (F6.3-06)
Sektör başına ~125 slot olduğundan en yakın yakınlaştırmada (2400) bile salon 1280×720'de ~30–40 CSS px, 640×360'ta daha küçük. Çatı/taşıyıcı farkı seçilebiliyor; referanstaki pencere/eklem ayrıntısı yalnız kart ve karşılaştırma paftası ölçeğinde görülüyor. Seçili bina için büyük ayrıntı görünümü yok. Gerçek cihazda okunabilirlik denenmedi. İlgili: F6.3-06, KI-0001.
- **F6.3-04:** seçili bina/kompleks ve yerleştirilen kompleks için büyük önizleme kartı; bina eğimde kaide üstünde. Haritadaki ölçek değişmedi (maxZoom 2400, SITE_MAX_PX 96 korundu). Gerçek cihaz yok.
- **F6.3-CLOSE-05 (`e108dc9`):** uzak/orta zoomda birimler rol piktogramlı disklerle okunuyor; bina ölçeği değişmedi.
- **KOMPLEKS-1:** kompleks, ayrılan yuvanın %76'sı genişlikte tek yatay siluettir (2 ve 3 yuvada aynı oranla geniş). Haritada artık okunuyor; modül doluluğunun görünüşü ve ileri katalog KOMPLEKS-3'te. Gerçek cihaz yok.

## KI-0062 · KAPALI (F6.3-06) · Düşük — Eski binalarda kayıtlı sanat profili yok (F6.3-06)
F6.3 öncesi kayıtlardaki binalarda `art` alanı yok; bunlar sahibin güncel profiliyle çizilir. Sektör el değiştirince bu eski binaların görünümü yeni sahibe göre değişir (yeni binalarda değişmez). Göç bilinçli yapılmadı: v11 şeması korunsun diye. İlgili: DEC-0053.
- **F6.3-06 (kapandı):** yüklemede `stampLegacyArt` sahipli art'sız siteye kurucunun profilini yazar (DEC-0056); sonraki sahip değişimi görünümü değiştirmez. Gerçek F6.2 v11 kaydıyla test edildi (tests/f63save, fikstür `save-v11-f62-species.json`).

## KI-0063 · AÇIK · Orta — Android'de arka plandan dönüşte HUD/kanvas yerleşimi (F6.3-05, saha bildirimi)
Kullanıcının cihazında uygulama arka plandan/tam ekrandan dönünce HUD ve harita ölçüsünün kaydığı bildirildi. Kök neden hipotezi: dönüşte `resize`/`visualViewport` olayları ölçüler oturmadan gelir veya hiç gelmez; tek seferlik ölçüm eski değeri tutar. Yapılan: `syncLayout` — resize, orientation, visualViewport resize/scroll, visibilitychange, pageshow, fullscreenchange tek birleştirilmiş eşitlemeye bağlandı; dönüşten sonra tek zamanlayıcıyla sınırlı yeniden ölçüm; güvenli alan ölçümü istatistikte. Yalnız Chromium emülasyonunda (görünürlük/pageshow/boyut olayları) doğrulandı; **gerçek cihaz KOŞULMADI**. Kapatma: gerçek Android'de K1 kontrol listesinin 6. adımı.
- **F6.3-CLOSE-01 (`57f802e`):** CSS zoom'lu HUD köklerinde güvenli alan payı `--hud-z`'ye bölünüyor (%70–90'da şerit çentik altına kayıyordu). `e2e/close.e2e.mjs` matrisi: 640×360/863×360 × HUD %70/80/100/120, tam ekran giriş/çıkış, visibility/pageshow/visualViewport, 30 sn arka plan, CDP güvenli alan geçersiz kılma, dokunma hizası: hepsi PASS (emülasyon). **Gerçek cihaz KOŞULMADI**; açık kalıyor.

## KI-0064 · AÇIK · Düşük — 200 araçlı sahnede çizim kazancı yok (F6.3-CLOSE-01)
CLOSE-01 hedefi vehicles200 için F6.3'e göre ≥%10 düşüştü. İki ayrı final A/B koşusunun 6 tekrarı birlikte (medyan): çizim 9,96 → 10,02 ms (değişim yok), çizim p95 15,8 → 18,5 ms, FPS 9,0 → 8,2, sim tick 0,317 → 0,350 ms. Simgeler kapalı ayrı build'de 10,31 ms: piktogramlar maliyeti açıklamıyor. Araç gövdesi için statik geometri+materyal önbelleği yapılmadı (prompt madde 01.2); tick artışı CLOSE-02/03 saatlik araç/otomasyon kontrollerinden. Tekrarlar arası oynama büyük (aynı build 9,8–16,4 ms). SwiftShader; gerçek cihaz yok.

- **TERRAIN-1:** aynı sahnede çizim 9,16 → 10,07 ms (3/3 tekrar daha yavaş; `bench/t1-ab/`). Profilde arazi ve çapa hesabı ihmal edilebilir; neden ayrıştırılmadı.
- **KOMPLEKS-2:** iki koşu (`bench/k2-ab/`). vehicles200 11,62 → 12,64 ve 15,80 → 12,97 ms; near2400 de iki koşuda ters yönde: sonuç yok. stress10k iki koşuda da ~%7 yavaş (12,16 → 13,10; 10,83 → 11,60). Uzak görünümdeki damar maliyeti `3de3410` ile giderildi (high1x 5,97 → 5,93).
- **KOMPLEKS-2.1:** (`bench/k21-ab/`) vehicles200 yine iki koşuda ters yönde (10,43 → 11,99; 14,81 → 12,64 ms): sonuç yok. stress10k 13,06 → 10,21 ms, gürültü içinde. Uzak görünümde cevher izlerinin yol açtığı FPS düşüşü `f842b74` ile giderildi (high1x FPS 19,9 → 22,7).

## KI-0065 · AÇIK · Düşük — Otomasyon doğal akışta seyrek geniş kompleks kuruyor (KOMPLEKS-1)
40 günlük doğal koşularda (3k/50k/500k × kara/sucul, `bench/k1-flow-*.json`) otomasyon hiçbir kompleksi 2 veya 3 yuvaya büyütmedi: önce boş modülü dolduruyor ve başlangıç komplekslerinde yer bol. Büyütme yolu birim testinde (planAuto) ve oyuncu panelinde (gerçek dokunuş) doğrulandı; doğal otomasyonda görülmedi.

- **TERRAIN-1:** yeni arazide de değişmedi (`bench/t1-flow-*.json`): 40 günde bütün kompleksler tek yuvalık.
- **KOMPLEKS-2:** değiştirilmedi, kapsam dışıydı.
- **KOMPLEKS-3 (`264786c`):** kök nedenler giderildi (DEC-0077): nüfusa göre hedef, ortak planlanan bölgeler, büyüme yuvasını boş bırakma, genişlik teknolojisi önerisi. 120 günlük doğal koşularda ilk 2 ve 3 yuvalı kompleksler görüldü. **Büyüme ihtiyaca bağlıdır:** 3.000 nüfuslu kolonilerin çoğu ve bazı büyük koloniler 120 günde hâlâ tek yuvalık; başlangıç kompleksleri dolmuyor. Önem değişmedi.

## KI-0066 · AÇIK · Düşük — Fetih/karo devri hâlâ yok; komplekslerin el değiştirmesi denenmedi (KOMPLEKS-1)
Simülasyonda karo sahipliği yalnız dünya üretiminde atanıyor. Modülün sanat profili inşa eden türe bağlı saklanıyor, fakat gerçek bir devir olmadığı için yabancı kompleksin yönetimi yalnız yetki reddi testiyle kanıtlı. Kapsamı: KOMPLEKS-2 karakolları ve sonrası.
- **KOMPLEKS-2:** sahipsiz komşu karo karakolla alınabiliyor (DEC-0064). Dolu karonun devri ve fetih hâlâ yok; açık kalıyor.

## KI-0067 · AÇIK · Düşük — Arazi platformu görsel; bazı kolonilerde Mega yeri yok (TERRAIN-1)
Bina altındaki dolgu yalnız çizimdir: kazı, tesviye, maliyet ve arazi değişimi yok. 60 oyuncu başlangıcının 8'inde koloninin kendi toprağında bitişik üç boş ve düz yuva bulunmuyor (tabanla aynı sayı; `bench/t1-start.json`). Çok küçük uydularda YZ başlangıçlarının 6/60'ı `legacy` kompleksle başlıyor (taban aynı). Komşu karo edinimi KOMPLEKS-2'de geldi (karakol); başlangıçtaki yer eksikliği aynı. Eski kayıtlar eski, testere dişli araziyi korur.

## KI-0068 · AÇIK · Düşük — Keşif ve genişleme kalanları (KOMPLEKS-2)
- M1'de bekleyen araç-saati 25 → 108; yolda mahsur 0 (`bench/k2-scenarios-M1.json`, `strandedH`). İncelenen silisyum-metan 500k kolonisinde (54 saat) neden limanda batarya (kWh) şarjı; kalan saatler tek tek incelenmedi.
- 80 başlangıcın 4'ünde gözcünün ulaşabileceği keşif hedefi yok (iki yanı su); nedeni kartta yazıyor.
- YZ yeraltını taramıyor ve yeraltı madeni kurmuyor. **KOMPLEKS-2.1:** aynı; YZ artık yüzeydeki bilinen damara karakolla ilerliyor (DEC-0071), ama %50 bollukta yüzey rezervi bitince seçeneği az (120 günde bir devlet −%5 nüfus).
- Derin tarama ve analiz tek adım. Maden erişimi karo çözünürlüğünde: kendi karosu ve yanındaki iki karo (%70 verim).
- Aynı saatte biten iki karakolda düşük devlet sırası öncelikli.
- **KOMPLEKS-3 (`8ba80af`):** YZ bilinen yüzey madeni azalınca araştırma, derin tarama, galeri ve yeraltı madeni zincirini oyuncu komutlarıyla kuruyor (`tests/k3deep.test.ts`, yalıtım testi). Doğal 60 günlük koşularda galeri kurmaya ihtiyaç doğmadı. **Sucul koloniler deniz dibini kazamıyor**; yeraltı seçeneği yalnız kara karolarında.
- **KOMPLEKS-3.1 (`052182f`):** sucul koloniler deniz dibinde galeri ve maden kurabiliyor (DEC-0080). Doğal 200 günlük koşu, sucul 500k, %50 bolluk: maden yok → 48. günde maden, yeraltından 38.355 t. Kapanan kısım: sucul derin maden.
- **KOMPLEKS-3.1 (`52f16d8`):** bekleme nedenleri telemetriyle ayrıldı ve azaltıldı; bkz. KI-0070.

## KI-0069 · AÇIK · Düşük — Seyrek jeolojinin denge kalanları (KOMPLEKS-2.1)
- Bolluk ayarı ilk 40 günde üretimi değiştirmiyor (`bench/k21/flow-*.json`): başlangıç rezervi bu süreye yetiyor. Etki toplam zeminde ve uzun oyunda.
- İlk yeni element çoğu başlangıçta daha geç: kara 3k/50k 72 → 108. saat, sucul 3k/50k 14 → 173, sucul 500k 20 → 393. Kara 500k'da erken (206 → 141).
- Kara 500k doğal akışında rafine ürün 1.346 → 1.096 t. Neden: başlangıç toprağında artık alüminyum ve titanyum yok, alaşım için önce bulunmaları gerekiyor; çelik, tel ve bileşen hedefleri dolu.
- 1.200 m altındaki adsız belirti çok oyunculu ağ görünümünde gönderilmiyor; oyuncu yalnız taradığı karonun okunabilen damarlarını görür.
- Damar biçimi görseldir; kompleksin damara karo içi uzaklığı verimi etkilemez.
- **KOMPLEKS-3 (`07fbd3f`):** gözcüler bilinen yüzey izlerini önce izliyor; jeoloji ve rezerv aynı. İlk yeni element, 12 tohum, ortanca saat: sucul 500k 235 → 103 (en geç 266 → 183), kara 500k 96 → 56, sucul 3k 238 → 144. Gösterilen 393 saatlik örnek ~135 saat. 12 kara tohumunun 5'inde ve 12 sucul tohumun 3'ünde yürüyerek ulaşılabilen yeni yüzey elementi yok.
- **KOMPLEKS-3, ödünleşim:** gözcüler uzaktaki izlere gittiği için ilk 12 günde analiz edilen karo 17 – 27 → 13 – 20; araştırma puanı %8 – %15 az (3 dünya).
- **KOMPLEKS-3 (`8ba80af`):** adsız derin belirti artık ağ görünümünde de var; tür, ton, derinlik ve karo dışı konum gönderilmiyor. Bellek içi taşımayla denendi; gerçek ağ KOŞULMADI (KI-0002).
- **KOMPLEKS-3.1 (`052182f`):** yürünecek yer kalmayınca gözcü boş durmuyor, kendi zemininin altını tarıyor; oyuncuya araştırma ve ulaşım önerisi çıkıyor. Yol üstü örnekleme 12. gündeki araştırma puanını artırdı: kara 358,5 → 372, sucul 204 → 253,5 (8 tohum). İlk yeni element saati aynı (61 / 103).
- **ENDÜSTRİ-1:** yeni jeolojide ilk yeni element daha sık ve erken: kara 4/8 → 8/8 tohum (ortanca 61 → 43. saat), sucul 5/8 → 7/8 (103 → 67). En geç örnek uzadı: sucul 155 → 341. saat.

## KI-0070 · AÇIK · Düşük — KOMPLEKS-3 kalanları
- Mimari ve doğa yalnız Chromium emülasyonunda görüldü; gerçek Android'de okunurluk ve hız ölçülmedi (KI-0001).
- Bir kompleksin en çok 15 modülü çizilir; eski kayıtlardan gelen aşırı dolu komplekslerde fazlası panelde sayı olarak kalır.
- Yabancı koloninin görünümü yalnız birim testinde ve beyan edilmiş görüntü sahnesinde var; doğal oyunda başka biyokimyalı koloni kurma yolu henüz yok (fetih/devir KI-0066).
- Simülasyon adımı K2.1'e göre pahalı: oyuncu 500k %11, YZ %6 – 28 (daha çok araç, daha çok planlama); ölçüm `docs/reports/KOMPLEKS-3.md` içinde.
- M1'de araçların yakıt/batarya bekleme süresi 107 → 375 araç-saate çıktı (toplam sürenin %2,2'si). Bor 500k kolonisinde limanda batarya stoku beklendiği görüldü; kök neden kapatılmadı.
- **KOMPLEKS-3.1 (`b298534`):** simülasyon adımı K3'e göre ortalama %10 – %28 ucuzladı, altı dünyada durum özeti aynı. Bu madde A sürümünde kapandı; ENDÜSTRİ-1 sonrası beş dünyada hâlâ %11 – %31 ucuz, 200 araçlı dünyada K3 ile aynı (−%1).
- **KOMPLEKS-3.1 (`52f16d8`):** M1 bekleme 2.224 → 192 araç-saat (3 tohum, 36 koloni, 30 gün). Kök neden: kısa şebekede limandaki araç sanayiden sonra enerji alıyordu (DEC-0079). M7'de bekleme zaten 0.

## KI-0071 · AÇIK · Düşük — ENDÜSTRİ-1 kalanları
- Yeni ailelerin (silisyum, magnezyum, fosfat, bor, nadir toprak) bugün tek kullanımı magnezyumlu hafif alaşım. Varsayılan stok hedefleri 0; oyuncu hedef seçmezse çıkarılmazlar. Kullanım alanı ENDÜSTRİ-2'de.
- Yan ürün doğal uzun oyunda az: 365 günde 6 koloninin 2'sinde görüldü (114 t demir; 6 t altın). YZ yan ürün için ayrıca maden seçmiyor.
- Teknoloji açılmadan çıkarılan bileşen geri kazanılamıyor (artık yığını yok).
- Aşırı kıtlıkta (kontrollü: %50 bolluğun zemini beşte bire indirildi) sucul 500k koloni karbonsuz kalıp çelik üretemiyor; elindeki 13.416 t demir işlenmeden bekliyor. Nüfus ve besin sürüyor, büyüme duruyor.
- Bakır yatağı eskisinden seyrek (karo başına ~1.230 → 558 t). 365 günlük koşularda stok sıfırlanmadı.
- Eski dünyalar yeni aileleri içermez; oradaki gövdeler yeniden kurulmaz.
- Maden kartının okunurluğu yalnız emülasyonda denendi; gerçek Android KOŞULMADI (KI-0001).
- **ENDÜSTRİ-2 (`0c6e01d`):** silisyum, magnezyum, bor ve nadir toprağın kullanım alanı var. Ayrılmamış bileşen artık yığınından geri kazanılıyor. Karbonsuz kalan sucul 500k koloni çelik üretmeye devam ediyor (kontrollü kıtlıkta nüfus 658.800 → 854.880). Fosfat ve gerçek cihaz maddesi sürüyor.

## KI-0072 · AÇIK · Düşük — ENDÜSTRİ-2 kalanları
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Yeni kartların okunurluğu yalnız emülasyonda görüldü.
- Fosfatın kullanım alanı yok.
- Doğal 365 günde çevre toplayıcı yalnız 500k kolonilerde kuruldu. Deniz tuzundan magnezyum ve lityum doğal koşuda hiç kullanılmadı; yalnız birim ve arayüz testinde çalıştı.
- Artık yığını haritada çizilmiyor. Tesis cürufundaki bileşenler geri kazanılamaz.
- Biyoorganik kolonide malzeme adları ortak (IND2-08 KISMEN).
- Kara 500k başlangıcında 40 günde nüfus %0,6 az; %200 bollukta çıkarılan maden %15 az (36.187 → 30.583 t), rafine ürün fazla.
- Simülasyon adımı ENDÜSTRİ-1'e göre araçsız beş dünyada ortalama %5 – %11 pahalı; 200 araçta %19 ucuz (`c2571c2`, çiftli ölçüm).
- Kontrollü kıtlıkta bor 50k kolonisinde çelik 10 saat, tel 2 saat sıfıra indi.

## KI-0073 · AÇIK · Düşük — ENDÜSTRİ-2.1 A kalanları
- ~~Koloni stoku gövde genelindedir. Depodan uzak atölye malzemeyi yol süresi kadar bekler; kompleksler arası ayrı stok ve taşıma aracı yoktur.~~ **ÇÖZÜLDÜ** (LOJİSTİK-1, DEC-0109, DEC-0110).
- Beş araçlık nihai emir üç durumda doğrudan emirden yavaştır (kara 3k hazır tesis 161 → 198 saat, sucul 50k doğal 306 → 346, sucul 3k doğal 291 → 295; sucul 3k'da ilk araç 113 → 156). Yeni rafineri aynı sanayi işçisini paylaşır. Yol haritasında IND21-05.
- Tarif değiştirme sayısı 60 günde bor 500k'da azalmadı (20 → 20); sucul 500k'da 18 → 14. Değişimlerin çoğu stok bitince olur.

## KI-0074 · AÇIK · Düşük — ARAÇ-TASARIM-1 kalanları
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Tasarım ekranı ve araç görünüşleri yalnız emülasyonda görüldü.
- Simülasyonda gövdeye özgü yerçekimi değeri yok; şablonlar iklime, çözücüye, teknolojiye ve malzemeye göre seçiliyor. Yol haritasında VDES-06; sahte değer eklenmedi.
- ~~640×360 ekranda önizleme ilk ekranda kısmen görünüyor.~~ **ÇÖZÜLDÜ** (ARAÇ-TASARIM-2, `513d7a7`): basit ekranda önizleme bütün olarak ilk ekrandadır; gelişmiş editör 640×360 ve 863×360'ta, HUD %70, %100 ve %120'de aracı bütün gösterir (emülasyon).
- Biyoorganik kolonide stok sınıfı adları ortak (IND2-08).
- ~~Elle yerleşim yok.~~ **ÇÖZÜLDÜ** (ARAÇ-TASARIM-2). Gövde, hareket ve gücün yeri aracın yapısına bağlıdır; hareket ve güç sınırlı kaydırılır.
- Doğal 120 günde hiçbir YZ ileri malzeme sınıfına geçmedi (ılıman dünyada kazanç %10 eşiğinin altında); geçiş yalnız birim testinde çalıştı. Yol haritasında VDES-07.
- 200 araçta çizim yaklaşık %4, 3k YZ kolonisinde simülasyon adımı %6 pahalı (tick başına 0,0006 ms).

## KI-0075 · KAPANDI (ARAÇ-TASARIM-3) — ARAÇ-TASARIM-2 kalanları
- **Kapanış:** fırlatma sonrası dokunuş ve 640×360 küçülmesi `5096e59`; üç depo dengesi DEC-0103; YZ ek parçası DEC-0106; uzak görünüm p95'i DEC-0107 (ölçüm: ARAÇ-TASARIM-3 raporu §10). Gerçek Android ve ağ maddesi KI-0001, KI-0002 ve KI-0076'da sürer. Aşağıdakiler o günkü bulgulardır.
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Editörün parmakla kullanımı yalnız emülasyonda denendi.
- Listeden süs fırlatır gibi bırakılırsa Chromium bir sonraki dokunuşu "kaydırmayı durdur" sayar ve tıklama göndermez (0,1 saniye sonra her zaman, 0,5 saniye sonra bazen; 1,5 saniye sonra hiç). Bir an durup bırakınca olmaz.
- Üç ek küçük depo %112 maliyetle %179 rol verir; hazır "Uzun menzil" şablonu %114 maliyetle %167. Ek depo sayısı 3 ile sınırlı.
- YZ ek parça kullanmaz.
- 200 farklı tasarım aynı anda ilk kez görünürse ilk kare yavaş: 24 parçada 129 ms, parçasız araçta 113 ms (×4 yavaşlatma, yapay sahne).
- 200 ayrı 24 parçalı tasarımda simülasyon adımı ortalama %4 pahalı (tick başına 0,003 ms); uzak görünümde çizim p95'i yaklaşık %7 pahalı, ortalaması %8 ucuz.
- 640×360'ta değerler paneli açıkken araç küçülür.
- Kapsamlı animasyon ve hava araçları ARAÇ-TASARIM-3'te (VDES-04).

## KI-0077 · KAPALI · Orta — Keşif aracı aynı karoya gidip geliyordu
- Araç, izsiz karoda analiz yapmadan yakıta dönüp yine aynı karoya gidiyordu; yakıt ve biyokütle boşa gidiyordu. ARAÇ-TASARIM-2'de de vardı. DEC-0108 ile kapandı.

## KI-0076 · AÇIK · Düşük — ARAÇ-TASARIM-3 kalanları
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Uçuş, ikmal ve editör yalnız emülasyonda denendi.
- ~~Kargo yalnız kendi araçlarınıza ikmaldir.~~ **ÇÖZÜLDÜ** (LOJİSTİK-1, IND21-04, VDES-09).
- YZ yalnız keşif aracı tasarlar; taşıyıcı, ikmal seferi ve doğal koşularda hava aracı kullanmaz. Doğal koşularda ek olarak yalnız depo seçiyor.
- YZ'li 50k ve 500k dünyalarında simülasyon adımının p95'i %13 – %15 pahalı (0,003 – 0,008 ms); tek bir ağır yer yok (rapor §9).
- Dağınık 200 araçlı yakın görünümde çizim p95'i %11 yüksek ölçüldü, tekrar aralıkları örtüşüyor; 200 farklı aracın ilk karesi 50 – 120 ms sürer (rapor §10).
- YZ'nin özel tasarımı 60 günlük doğal koşularda haritalamayı hızlandırmıyor (rapor §6).
- Depodan bataryalı araca ikmal, o an şebekede boşta güç yoksa bekler.
- Hava aracı en iyi yüksekliğini bir kez seçer; hava durumu ve rüzgâr uçuşu etkilemez. Kaldırma kuralı basitleştirilmiştir, gerçek uçak hesabı değildir.
- Biyoorganik iç organların (manto, yağ, metabolizma) nabzı haritada durur; yalnız bacak, kanat, yüzgeç ve göz hareket eder.

## KI-0078 · AÇIK · Düşük — LOJİSTİK-1 kalanları
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002). Panel, harita ve taşıma yalnız emülasyonda denendi.
- ~~3.000 kişilik kolonilerde araç emri çoğunlukla geç bitiyor (altı koloninin dördünde ortanca 33 → 104, 83 → 192, 3 → 95, 112 → 312 saat).~~ **BÜYÜK ÖLÇÜDE ÇÖZÜLDÜ** (LOJİSTİK-1.1, DEC-0112): kalan bulgu KI-0079'da.
- Sucul 3.000 kişilik bir kolonide (`l1-b`) ilk 40 günde üretilen ürün %20 az; 120 günde fark kapanıyor.
- ~~Sucul 500.000 kişide kontrollü kıtlıkta bir yılda üretilen ürün %33 az; nedeni kanıtlanmadı.~~ **AÇIKLANDI** (LOJİSTİK-1.1): tabandaki yüksek üretim, boşa gidip gelen gözcülerin tükettiği bileşenlerdendi.
- Kara 500.000 kişide çıkarılan maden %10 – %13 az; üretilen ürün aynı.
- ~~Otomasyon daha seyrek geniş kompleks yapıyor: on iki doğal dünyanın yedisi yerine dördünde.~~ **AÇIKLANDI** (LOJİSTİK-1.1): tesisler daha az enerji istiyor; hata değil.
- ~~Taşıyıcı yol üstünde yakıt almaz; bir depoyla gidip dönebildiği karolara çalışır.~~ **ÇÖZÜLDÜ** (LOJİSTİK-1.1, IND21-07, DEC-0114).
- YZ doğal koşularda hava taşıyıcısı seçmedi.
- Simülasyon adımı tabana göre ortalama %16 – %36 pahalı (0,002 – 0,009 ms; 5 çift).
- Harita çizimi ortalama en çok %7, p95 en çok %17 pahalı; 200 ayrı tasarımın birlikte çiziminde fark yok.
- Taşıma tek gezegen içindedir; gezegenler arası aktarma yoktur.

## KI-0079 · AÇIK · Düşük — LOJİSTİK-1.1 kalanları
- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Kaynak ekranı, nedenler ve üretim yalnız emülasyonda denendi.
- Taşıyıcının geri ödeme tahmini iyimser: kara 500.000 kişide 104 gün deniyor, aynı hızla 166 – 290 gün sürüyor. İlk kazı döneminden sonra trafik beklenenden hızlı düşüyor (IND21-09).
- **Biyoorganik kolonide hiç taşıyıcı yapılmıyor.** Canlı taşıyıcı 10 ton taşır (mekanik 20) ve ton başına yaklaşık 44 kg biyokütle yer; ekiplerden ucuz değildir. Laboratuvarı ana komplekslerden 5 – 8 karo uzağa kurulunca standart şablon yükün yanına tek depoyla varamaz. Bir yıllık üretim mekanikle aynı düzeyde ama 3.000 kişilik sucul kolonide bekleme p95 19 → 38 saat. Denge kararı kullanıcınındır (IND21-10).
- ~~Hafif alaşım doğal başlangıçta 700 – 1.100 saat sürüyor (dört araştırma).~~ **BÜYÜK ÖLÇÜDE ÇÖZÜLDÜ** (BİLİM-1): 50.000 kişide 100 – 440 saat; küçük ve çok büyük kolonilerde kalan bulgu KI-0080'de.
- YZ doğal koşularda hava taşıyıcısı seçmedi.
- 200 farklı araç yakından çizilirken kare hâlâ ağır (yaklaşık 38 ms); hareketli ilk kare aynı kaldı (137,6 → 134,5 ms, ölçüm aralığı geniş). Resmi hazır olmayan araç yaklaşık 25 kare boyunca ek dikiş ve süsleri olmadan çizilir.
- YZ dünyalarında simülasyon adımı %17 – %29 pahalı (mutlak en çok 0,08 ms ortalama).
- Taşıma tek gezegen içindedir; gezegenler arası aktarma yoktur.

## KI-0080 · AÇIK · Orta — BİLİM-1 kalanları
- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Araştırma ekranı yalnız emülasyonda denendi.
- ~~Bütün ağaç bitince puanların kullanımı kalmıyor. 50.000 kişide ağaç 21 – 28 günde, 3.000 kişide 41 – 81 günde bitiyor; bir yıl sonunda her havuzda 15 – 28 bin puan birikiyor. BİLİM-2'nin yeni teknolojileri bu puanı kullanmalı (BIL2-02).~~ **KISMEN ÇÖZÜLDÜ** (BİLİM-2, DEC-0122): puan artık birikmiyor; ağacın erken bitmesi KI-0081'de.
- **Bir ağaca öncelik vermek geçici bir üstünlük.** İlk 2 – 6 haftada belirgin; ağaç bitince üç strateji de aynı yere varır.
- Hafif alaşım: 500.000 kişilik kolonide araştırma değil alüminyum bekletiyor (kara, 45 günde 50 tonun 47'si; sucul 901 saat). 3.000 kişilik kolonide kara `b` 60 günde 29/50; `l1-a` ve `t1-a-b` LOJİSTİK-1.1'e göre %5 – %8 geç (774 → 816, 755 → 816 saat).
- Bor kimyalı 3.000 kişilik kolonide (`saha`) araştırma erken bitince ekip önce toplayıcıyı kuruyor; ilk yapısal alaşım 325 → 517 saat.
- Taşıma işi arttı: 50.000 kişilik kara kolonide 40 günde 58 bin → 114 bin kişi-saat; ekipler araştırma için daha çok malzeme taşıyor. Bekleme p95 2 → 9 saat. Kriz veya durma yok.
- Biyoorganik sucul 3.000 kişilik kolonide (`l1-b`) 40 günde üretim %22 az, bekleme p95 38 → 58 saat (IND21-10'daki taşıyıcı sorunuyla aynı koloni).
- ~~YZ türü kendini besleyemeyeceği dünyada başlayabiliyor: 10 dünyanın ikisinde bir YZ kolonisi (sucul `s2` ve `l1-a` dünyaları) 120 günde 50.000'den 141'e, 500.000'den 1.462'ye düşüyor. LOJİSTİK-1.1'de de aynısı oluyor; bu pakette düzeltilmedi (BIL1-08).~~ **ÇÖZÜLDÜ** (BİLİM-2, DEC-0120, `078a18f`).
- ~~Bir büyük YZ kolonisi (sucul 500.000, `l1-a`) 120 günde laboratuvar kurmuyor; açık araştırmayla ilerliyor. LOJİSTİK-1.1'de de aynı.~~ **ÇÖZÜLDÜ** (BİLİM-2, `078a18f`).
- ~~Uzak ve orta görünümde çizim olasılıkla %7 – %11 yavaşladı (iki ölçüm sırasının ortalaması; aralıklar geniş). Neden bulunmadı; haritada görünen donanım parçaları aday. 4 YZ'li 500.000 kişilik dünyanın simülasyon adımı %6 – %8 pahalı.~~ **ÇİZİM GERİLEMESİ DOĞRULANMADI** (BİLİM-2, DEC-0124): birebir aynı karelerde tekrarlanabilir fark yok (%2'den küçüğü ölçülemez); önceki bulgu ölçüm oynamasıydı.
- Fırlatma teknolojisi ağaçta "sonra" etiketiyle görünür, araştırılamaz (YÖRÜNGE-1).

## KI-0081 · AÇIK · Orta — BİLİM-2 kalanları
- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Gökyüzü ekranı yalnız emülasyonda denendi.
- **50.000 kişi eski ağacı yine 22 – 25 günde bitiriyor.** Puan birikmesi durdu, gözlem uzun sürüyor; ağacın uzaması yeni paketlerin teknolojilerini bekliyor (BIL2-02).
- Atmosferik uçuş bazı stratejilerde BİLİM-1'den geç geliyor; en kötü ölçüm raporun §5'inde.
- Girişimölçer iki ayrı karoda gözlemevi ister; otomasyon ikinci gözlemevini kurmaz.
- **Üretilmiş adlar ipucu veriyor:** "Planet 5 II" bulunan cismin sırasını söyler (BIL2-04, karar kullanıcıda).
- 500.000 kişilik kara kolonisinde ilk iki ay enerji uyarısı uzun sürüyor (BİLİM-1'de de aynı); ilk cisim 40. günden sonra bulunuyor.
- 3.000 kişilik bir YZ kolonisi (`w0`) 120 günde laboratuvar kuramıyor: 57 karo ve 28 pilon işgücünün yarısını alıyor. Küçük koloni üretimi sorununun parçası.
- 4 YZ'li 500.000 kişilik dünyanın simülasyon adımı BİLİM-1'e göre +%7 ve +%1 (iki set; en çok 0,007 ms): küçük bir artış olası.
- Gökyüzü grafiğinde ev gezegeni ile uydusunun adı üst üste gelebiliyor.
- Kuyruklu yıldız yok; ikinci yıldızlı sistem denenmedi (BIL2-03).
- Değişmeden açık kalanlar: biyoorganik taşıyıcı (IND21-10), YZ hava taşıyıcısı, yatırım tahmini (IND21-09), küçük koloni üretimi, 200 aracın yakın çizimi (KI-0079).

## KI-0082 · KISMEN ÇÖZÜLDÜ · Orta — YÖRÜNGE-1 kapsamı ve saha kabulü

- **UZAY-ARAÇ-1:** modüler araçlar, dört fırlatma yolu, kontrollü iniş, çok düğümlü plan ve başka gövdeye transfer eklendi. Fiziksel uçuşun simülasyon maliyeti yaklaşık yarıya indi (DEC-0128 – DEC-0135). Kalanlar KI-0083'te. Aşağıdaki maddeler YÖRÜNGE-1 teslimindeki durumdur.

- Rastgele gövde eksantrikliği kapalı. Mevsim ve yaşam uyumu doğrulanana kadar normal üretim dairesel kalır. Üç yıldızlı üretim fizik testlerinde yer alır. Hazırlık ekranı ve kuyruklu yıldız BIL2-03'te açık.
- İlk mekanik sonda, tek tip rampa ve yerel park yörüngesi var. Modüler uzay araçları, biyolojik sondanın yaşam desteği, farklı fırlatıcılar, atmosferik iniş, ikmal, kurtarma, filo ve gezegenlerarası görevler izleyen işlere ait. Bazı ağır gövdelerde mevcut sonda güvenli yörüngeye erişemez ve kalkış öncesinde gerekçe gösterilir.
- Elle girilen tek düğüm ve yerel gelecek tahmini var. Çok düğümlü zaman çizelgesi, hedef efemerisi belirsizliğiyle transfer, diğer gövdelere komut ve tam uzay YZ'si açık. Seri adların verdiği ipucu BIL2-04'te kalır.
- 50 fiziksel sonda ve 200 araç yükünde orta görünüm çizim p95’i, 288 ve 800 karelik ölçümlerde arttı. JavaScript kısmı farkın küçük bölümünü açıklıyor. Kesin neden açık.
- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu koşulmadı. Emülasyon ve süreç içi bilgi sınırı kanıtı [paket raporunda](reports/YORUNGE-1.md).

## KI-0083 · AÇIK · Orta — UZAY-ARAÇ-1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Bütün ekranlar yalnız emülasyonda denendi.
- **Elektromanyetik fırlatıcı doğal oyunda çok zor.** İleri alaşım ister; titanyum, nikel ve volfram çoğu dünyada uzak ya da kapalı karolarda. 12 dünyada yapılan 100 günlük 13 doğal koşunun yalnız birinde (`k21`) kurulabildi. Aynı alaşım büyük roketi de geciktirir. UZAY-ARAÇ-1.1 istemi alaşımın nadirliğini korudu. **ASTEROİT-1 ölçümü:** `k6` dünyasında yalnız asteroitten getirilen titanyumla 174. ve 203. günde kuruldu. 200 dünyanın yalnız 5'inde eve bağlı asteroitte titanyum var; alaşım çoğu dünyada hâlâ nadir.
- ~~**3.000 kişilik sucul biyoorganik koloni 100 günde sonda fırlatamıyor:** işgücü takviyesiyle araç 1.200. saatte bitti, ama deposunu dolduracak biyokütleyi biriktiremedi. Küçük koloni üretimi sorununun parçası.~~ **ÇÖZÜLDÜ** (UZAY-ARAÇ-1.1, `d6d94cc`): doğal koşuda 1.432. saatte yörüngede, 1.493. saatte uyduda.
- ~~Biyoorganik sonda uydunun yörüngesine girer, ama inmeye yakıtı yetmez.~~ **ÇÖZÜLDÜ** (UZAY-ARAÇ-1.1): iniş sondası 9/9 indi. Uydudaki mekanik sonda da çoğunlukla geri dönemez; başka gövdede yakıt üretimi ve ikmal yok.
- Kapsüller çoğunlukla yalnız yörüngeye ulaşır; uzak görev için sonda ya da daha büyük araç gerekir.
- **Yaklaşık çekim:** araç bir anda tek gövde tarafından çekilir. İki cismin çekimini birlikte hesaplayan çözümden uydunun etki alanına girişte 901 – 1.869 km ayrılır (yolun %1,1 – 3,0'ü). Etki alanı itki sırasında değişirse geçiş dakikanın sonunda yapılır.
- Deniz seviyesinin altındaki çukurlar inişte ortalama yüzey sayılır. Isı kalkanı tek bir sınır değeridir; kanatlı iniş ve hava freni yok.
- Bazı gezegenler hiçbir araçla erişilemez: iki ve üç yıldızlı `c` dünyasında ekonomik yol bulunamadı. Oyun nedeni yazar.
- Uzak görünümde 200 uzay aracıyla kare süresi %14 arttı: sonda artık kare yerine kendi biçimiyle çiziliyor (50 araçta %3).
- Uzak görev planı tek seferde ölçülen örneklerde 3 – 50 ms, yol bulunamadığında yaklaşık 500 ms sürer; zayıf telefonda takılma olarak görülebilir.
- YZ yalnız bir öncü sonda yapar; hedef, fırlatıcı ve filo seçimi yok. 120 günde 12 devletten 8'i yörüngeye ulaştı.
- Yörünge tersanesi, büyük modüler gemi, tanker, çekici, kurtarma, kütleçekim yardımı ve filo manevrası yok (UZA1-06).
- Uzay teknolojileri araştırma ağacının erken bitmesini (KI-0081) çözmüyor.
- Cisim adlarının verdiği ipucu değişmedi (BIL2-04, karar kullanıcıda).

## KI-0084 · AÇIK · Orta — UZAY-ARAÇ-1.1 ve YER-SEÇİM-1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Safari ve Firefox da denenmedi (KI-0004).
- **Güvenli dönüş, KISMEN ÇÖZÜLDÜ (ASTEROİT-1, DEC-0141):** yeni eve inen gemi (`sp_home`) uydu yörüngesinden dönüp 7/7 doğal koşuda kendi karosuna indi; ileri alaşım istemez, havası olan gezegen ister. Eski gidiş dönüş gemisi hâlâ yörüngede kalır. Uydu **yüzeyinden** yüklü dönüş yok; ikmal ya da istasyon ister (UZA1-06).
- **Uzaktaki yabancı yapı doğal oyunda görülmüyor:** devletler henüz başka gövdede koloni kurmuyor. Kural hazır sahneyle sınandı; KOLONİ'den sonra doğal koşuyla doğrulanmalı.
- **Bilinmeyen cisim öne geçerse** kart "görülebilir" demeyi sürdürür, harita ilerlemez. Cismi ele vermemek için bilinçli (DEC-0138).
- 10x hızda görüş yelpazesindeki hedefler en çok yarım oyun saati eski olabilir. Keşif hesabı etkilenmez.
- Çok gözlemevli dünyada saat başı adımı 0,7 – 0,9 ms ağırlaştı (92 gözlemevinde 1,25 → 1,9 ms). Faaliyet açıkken bütün gezegen ekrandaysa on yelpaze kareyi 2,6 ms uzatır (11,1 → 13,7 ms).
- 500.000 kişilik sucul biyoorganik koloni ilk yörüngeye 20 saat geç ulaşıyor (440 → 460).
- Büyük kara kolonisinde uyduya iniş hâlâ uydunun ölçülmesini bekliyor (1.200. saatten sonra).

## KI-0085 · AÇIK · Orta — ASTEROİT-1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Safari ve Firefox da denenmedi (KI-0004).
- **Asteroit madenciliği her dünyada yok.** 200 dünyanın 60'ında evin çevresinde asteroit var. 16 doğal koşunun 4'ünde 100 günde ölçülmüş asteroit bulunamadı, ikisinde biyoorganik madenci ölçülen asteroitten yük getiremeyeceği için yola çıkmadı. Bilinçli: erişim garanti edilmez.
- **Boş dönen sefer:** üç doğal koşuda madenci tutunduğu asteroitte kazılabilir yatak bulamadı ve boş döndü. İçerik önceden bilinmediği için keşfin riski budur. Tarama sondası bu riski azaltır, ama ayrı bir uçuş ister.
- ~~YZ evinde bol olan cevheri tekrar tekrar taşıyordu.~~ **ÇÖZÜLDÜ** (ASTEROİT-1.1, DEC-0147).
- **Yük küçük:** sefer başına mekanik madenci en çok 6 t, biyoorganik madenci 1 – 5 t getirir; seferler 8 – 47 gün sürer. Biyoorganik yük kalkış saatine göre değişir. Ekrandaki deneme yalnız o anki konumu hesaplar; görev uygun saati bekler.
- **Nadir malzeme başka işe gidebilir:** günlük parça üretimi ileri alaşımı harcar. Alaşım biriktirmek için oyuncunun rezerv koyması gerekir; `k6` koşularında rezerv normal emirle konuldu.
- **Yol hesabı takılması:** uzak bir dönüş yolu aranırken tek adım genelde 0,1 – 0,4 s sürer. Dört koşu birlikte çalışırken 1,8 s de görüldü. Zayıf telefonda takılma olarak görülebilir. **KISMEN ÇÖZÜLDÜ (ASTEROİT-1.1, DEC-0148):** gerçek en kötü durum burada yazandan ağırdı (`s28`: bir oyun saatinde 10,9 ve 33,3 s). Ölçümler [ASTEROİT-1.1 raporunun](reports/ASTEROIT-1-1-EKONOMI.md) performans bölümünde.
- **Eve iniş bekleyebilir:** araç tek bir karoya indiği için uygun geçişi yörüngede 22 güne kadar bekler.
- Devlet başına en çok sekiz görev var. 20 ve 50 madencilik ölçüm bu sınırı aşan hazır sahnedir.
- **Kuyruklu yıldız (BIL2-03):** gerçek gövde olarak üretilir ve görülür. Kuyruklu yıldıza doğal bir uçuş yapılmadı; süblimleşme ve özel görev yok.
- Buz okunur ama çıkarılmaz; başka gövdede yakıt üretimi yok.
- YZ 120 günde sekiz dünyanın altısında asteroit cevheri getirdi. ~~Biyoorganik YZ madencisi görülmedi.~~ ASTEROİT-1.1'de bir biyoorganik YZ devleti (`q38`) hediyesiz 3 t demir getirdi; tek örnek, KI-0086.
- Deposunda batarya kalmayan bir karoda duran taşıyıcı kurtarılmıyor. DEC-0145 buraya düşmeyi önler, düşmüş aracı kurtarmaz.
- Yan ürünler ana cevherin yanında sayılır ve rezervden ayrıca düşülmez (ENDÜSTRİ-1 kuralı, değişmedi).
- Kalıcı maden üssü, tanker, yörünge tersanesi, filo yükü ve asteroit yörüngesini değiştirme yok (AST-04 kalanı).

## KI-0086 · AÇIK · Orta — ASTEROİT-1.1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Safari ve Firefox da denenmedi (KI-0004).
- **Dönülemeyen asteroit:** `s28` dünyasında iki yapım biçimi de asteroide varıyor, ama uydu çekimi dönüş yollarını bozuyor. Görev bunu "dönüş yolu yok" diye yazar ve yük getirmez. Tabanda da böyleydi.
- **Biyoorganik sefer hâlâ pahalı:** 260 t biyokütleyle 2 – 5 t yük gelir. 3 t'dan çok yük için çoğu dünyada kompozit malzeme araştırması (`B_MATERIALS`) gerekir; ekran bunu söyler. Biyoorganik YZ'nin doğal teslimatı tek dünyada görüldü ve stratejik cevher değildi (demir).
- **Işıksız asteroit:** araç dönmeyen ya da gölgede kalan karoda yalnız bataryasıyla kazar (yaklaşık 14 saat, zengin damarda 4 – 5 t). Batarya bitince ışığı yoksa döner. Ekran bunu başlatmadan önce söyler.
- **3.000 kişilik koloni** 120 günde asteroit madenciliğine ulaşamadı; bu pakette hedef değildi.
- **İleri alaşım nadir kalıyor:** ev çevresinde asteroidi ve evde alaşım cevheri olmayan 11 dünyanın 3'ünde asteroit açığı kapatıyor (eskiden 2). Kalanında ticaret ya da daha uzak görev gerekir. Fırlatıcı ölçümü yalnız `k6` dünyasındadır ve bu pakette hızlanmadı.
- Oyuncunun ekranındaki süre ve maliyet **tahmindir**; ışık payı okunan karonun ortalamasıdır, "Yolu dene" yalnız o anki konumu hesaplar.
- Eski kayıtlarda zengin damar yoktur; yeni denge yalnız yeni oyunda görülür.

## KI-0087 · AÇIK · Orta — KOLONİ-1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Safari ve Firefox da denenmedi (KI-0004).
- **Kendi kendine yeten koloni doğal olarak görülmedi.** Kapalı kit suyu ve besini kısmen döndürür; gerisi ikmalle gelir. Çiftlik 50 t silikat ister, komşu karo 120 t silikat ve 20 t çelik ister; tek kitin deposu 80 t olduğu için ilk genişleme ek kitle yapılır.
- ~~**Biyoorganik gezegen yerleşimi uzun yaşamadı** (`s5`, ~210 gün); kart sonraki pencereyi hatırlatmıyordu.~~ **ÇÖZÜLDÜ** (KOLONİ-1.1, DEC-0155 – DEC-0158): kart sonraki pencereyi ve eksiği yazar; doğal koşular KI-0088'de ve [raporda](reports/KOLONI-1-1.md). Her pencere için emri yine oyuncu verir.
- **Kapalı kitle gezegene gidiş kanıtlanmadı:** `k4` dünyasında sefer itici ya da pencere yüzünden hiç başlamadı. Üç doğal gezegen yerleşiminin üçü de havası uygun gezegenedir.
- **Tek yön:** yerleşim, karakol ve ikmal gemileri geri dönmez; tahliye ve kurtarma yok. Aynı anda en çok dört sefer yürür.
- **YZ** yalnız uyduya yerleşti; doğal YZ karakolu ve YZ'nin gezegen yerleşimi görülmedi.
- **Terk kuralı geçici:** bırakılan karo sahipsiz kalır, oradaki mal kayıp yazılır. Karar kullanıcıda (DEC-0151). KOLONİ-1.1'de değişmedi.
- **Yavaş saat:** `s0` dünyasında en yavaş oyun saati 1,3 s. Tabanda da aynı (1,3 – 1,4 s); KI-0085'in parçasıdır. **KISMEN ÇÖZÜLDÜ** (KOLONİ-1.1, DEC-0158): aynı makinede 1,0 → 0,5 s.
- **Sınırda birim testi:** `tests/e2heap.test.ts` ("won back once") 20 s sınırına yakın. Yavaşlayan makinede hem tabanda hem yeni kodda zaman aşımına uğradı; YZ'nin sefer planlaması testi %7 – 20 uzatıyor. Sınır yükseltilmedi.
- Mürettebatlı asteroit karakolu, ikinci kitle büyüme ve komşu karo alma yalnız hazır sahneyle sınandı.

## KI-0088 · AÇIK · Orta — KOLONİ-1.1 kalanları

- Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (KI-0001, KI-0002). Safari ve Firefox da denenmedi (KI-0004). Hedefe dokunarak sonda gönderme akışını gerçek bir kişi denemedi.
- **Kendi kendine yeten koloni yok.** Her yerleşim ikmalle yaşar; gezegen yolunda pencere yılda bir açılır ve her biri oyuncunun emrini ister. Tekrarlayan rota UZAY-LOJİSTİK-1'in işi.
- **Pay ince:** kabin ve kiler 200 gün, yol 137 – 165 gün. İlk pencere kayarsa rezerv birkaç gün eksik kalabilir. `s3` biyoorganik koşusunda ikmal ~23 gün geç kalktı ve 8 kişiden 1'i öldü; sonra doğumla yeniden 8 oldular. Ekran bu riski önceden sayı olarak gösterir, engellemez.
- **Alınmış karo:** gemi doğrudan girişteyken hedef karo başka devletin olursa yerleşimciler kurulamaz. Kalkıştan önceki denetim bunu yalnız o ana kadar görür.
- **Sert hava girişi:** bazı günlerde "hava girişi araç için çok sert" yazar; gemi uygun günü bekler.
- **Biyoorganik geminin iticisi ve parçası biyokütledir.** Laboratuvar besini yemekten önce almaz; evde fazla besin üretilmiyorsa gemi rampada bekler ve nedenini yazar.
- **Biyoorganik asteroit madenciliği zayıfladı:** madenci kendi 576 kg kumanyasını gerçekten taşır. 16 doğal koşuda biyoorganik teslim 100 → 65 t; `c5` dünyasında hiçbir hazır madenci en az 1 t ile dönemiyor (8 → 0 t). Sayıyı geri getirecek ayar yapılmadı.
- **`s5` biyoorganik gezegen yolculuğu artık yapılamıyor:** KOLONİ-1'de insanlar ve kumanya ağırlıksızdı; gerçek ağırlıkla 762 denemenin hepsi "itici yetmiyor" oldu. `s2` biyoorganik uydu yerleşimi de yalnız kompozit gövdeyle oluyor.
- **Yavaş saat:** yıllık pencere haftalarında bekleyen gemi günde bir kez gerçek kalkışını dener. `s46` koşusunda ~2.000 günde 35 saat 350 ms'yi geçti, en kötüsü 1,1 s. `s0`'daki eski takılma 1,0 → 0,5 s'ye indi. KI-0085'in parçasıdır.
- **Terk kuralı geçici** ve kullanıcının kararını bekler (DEC-0151).
