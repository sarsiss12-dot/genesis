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
