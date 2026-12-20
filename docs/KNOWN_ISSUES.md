# GENESIS — Bilinen Sorunlar ve Eksikler (KNOWN_ISSUES)

Biçim: kimlik · durum (AÇIK / KAPALI) · etki · açıklama · ilgili görev.

## KI-0001 · AÇIK · Yüksek — Gerçek Android cihaz testi yok
Tüm dokunmatik, yatay arayüz ve performans doğrulamaları masaüstü Chromium'un mobil emülasyonuyla yapılmaktadır. Bu, gerçek Android doğrulaması **değildir**. İlgili: F0-09, F10-04.

## KI-0002 · AÇIK · Yüksek — Gerçek ağ testi yok
Çok oyunculu sınır, yalnızca süreç içi bellek taşımasıyla test edilmektedir. WebSocket/WebRTC, NAT, paket kaybı ve gerçek gecikme test edilmemiştir. İlgili: F0-08, F8.

## KI-0003 · AÇIK · Orta — Fiziksel modeller yaklaşık
Dairesel analitik yörüngeler, kütleçekimsiz meteorlar ve basitleştirilmiş krater ölçeklemesi kullanılmaktadır (DEC-0007). Bunlar gerçekçi fizik değildir.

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

## KI-0015 · AÇIK · Orta — Tarayıcı arayüzü oyun alanını daraltıyor
Ekran görüntülerinde tarayıcı adres çubuğu ve sistem çubukları yatay ekranda alanın önemli bir kısmını kaplıyor. F1.0-01: ⛶ tam ekran düğmesi ve tam ekran olmadığında PWA kurulum rehberi eklendi; manifest zaten `display: fullscreen`. Gerçek cihazda doğrulanmadı.

## KI-0016 · AÇIK · Orta — Sis ve oyuncu başına bilgi sınırı UI'da yok
Tarayıcı demosu tüm gövdeleri ve sektörleri gösteriyor. GEN-EXP-01..03 ile F1-06, F1-12 ve F8-05 uygulanana kadar yeni görsel özellikler gizli veri göstermemeli; F1.0 yalnızca F0'da zaten görünen veriyi kullanır. Snapshot filtresi (F0-08) yalnızca stokları gizliyor. F1.0-03: yeraltı alanları (yatak, derinlik, yuvalar, yeraltı binaları) artık başka devletlere ve seyirciye gönderilmiyor; arayüz yeraltı hücrelerini yalnızca kendi sektörlerinde çiziyor. F2.0-05: diğer devletlerin türü ve bulunulmayan gövdelerdeki yerli yaşam projeksiyonda gizli; arayüz başka türün dünyasında yaşam çizmiyor. Tek oyunculu arayüz hâlâ tam durumu kullanıyor (diğer devletlerin sektörleri görünür).

## KI-0017 · AÇIK · Düşük — F0 kaynak adları GEN-ECO-03 kataloğuyla uyumsuz
F0 kaynakları: water, silicate, carbon, iron, nickel, iridium, platinum. `silicate` bir element değil, mineral sınıfıdır; `iridium` önerilen katalogda yok. Katalog F3'te kesinleşince bir kayıt migrasyonuyla dönüştürülecek.

## KI-0018 · AÇIK · Düşük — Yeraltı binalarının oyun etkisi yok
F1.0-03 prototipi kazı, yuva, doluluk ve çarpmada çökme davranışını simüle ediyor. Ancak yeraltı binaları üretim, nüfus veya korunma sağlamıyor; F0'da yüzey binalarının da etkisi yok. Ekonomi (F3) ve GEN-LAYER-02 ile tanımlanacak. Yeraltı birimleri ve tünel yok.

## KI-0019 · AÇIK · Düşük — Protokol sürümleri birbiriyle uyumsuz (v1–v4)
Yeraltı alanları ve bilgi sınırı nedeniyle `PROTOCOL_VERSION` F1.0'da 2'ye, gövde dönüş yönü nedeniyle F2.0-01'de 3'e, türler ve iklim nedeniyle F2.0-03..05'te 4'e çıktı. Eski istemci sürüm denetiminde reddedilir. Canlı Render sürümü (F0) değiştirilmedi, bu yüzden aynı anda yalnızca bir sürüm kullanılmalı.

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

## KI-0021 · AÇIK · Düşük — Tür etkileri ve görünümü sınırlı
F2.0-03 beş sınırlı etki uyguluyor (hareketlilik, dayanıklılık, inşa maliyeti, sıcaklık toleransı, besin ihtiyacı). Tür bedeninin görsel temsili yok; editör ve oyun yalnızca rengi kullanıyor. Bilinç ekseni (GEN-BIO-01) ve kültürel doktrin yok. Değerler denge testi görmedi.

## KI-0022 · AÇIK · Orta — Besin yalnızca özet düzeyinde
Uyum özetindeki besin düzeyi ve kaynakları (ışık, jeotermal, yerli yaşam) simülasyonda kullanılmıyor; besin ihtiyacı etkisi de yalnızca risk metninde. Besin ekonomisi F3-07, besin ağı GEN-WORLD-02 ile gelecek.

## KI-0023 · AÇIK · Düşük — İklim modeli basit
Tek ortalama sıcaklık; mevsim, enlem, jeotermal ve gelgit ısınması yok. Ana gezegen dışındaki gövdelerin sera etkisi atmosfer kalınlığından kaba tahmin. Biyom haritası yok (deniz/kara ve renk). "Rastgele" ana gezegen su dışı çözücüler için çoğu zaman yaşanamaz; bu bilinçli (özet açıklıyor, ikinci onay isteniyor). Sıcaklık sıvı aralığı dışındaysa deniz donmuş çiziliyor.

## KI-0024 · AÇIK · Orta — YZ devletleri davranışsız
YZ türleri ve başlangıçları üretiliyor, ancak YZ ekonomisi, ordusu ve genişlemesi yok (F6). Uygun başka gövde yoksa YZ ana gezegeni oyuncuyla paylaşıyor (yedek, testli).

