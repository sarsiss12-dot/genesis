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

## KI-0012 · AÇIK · Orta — Emülasyonda yüksek DPR'de düşük FPS
Headless, GPU'suz (SwiftShader) Chromium'da CPU 4× yavaşlatılmışken DPR 2'de ~25–31 FPS, DPR 1'de ~55–58 FPS (TR-008). Gerçek cihazda GPU rasterleştirmesiyle farklı olabilir. Gerçek Android ölçümü yapılana kadar karar verilmedi (DEC-0010). Olası çözümler: uyarlanabilir çözünürlük (DPR sınırı), statik katmanların önbelleğe alınması, WebGL.

## KI-0013 · AÇIK · Düşük — Tarayıcı zamanlayıcı çözünürlüğü
`performance.now()` tarayıcıda 0,1 ms'ye yuvarlanıyor. Tick süresi istatistikleri (özellikle p95) bu yüzden kuantize. Hassas tick ölçümü için Node benchmark'ı kullanılır.
