# GENESIS — Ana Tasarım Belgesi (MASTER_DESIGN)

Sürüm: 0.1 (FOUNDATION.0) · Tarih: 2026-12-20
Kaynak: [docs/prompts/FOUNDATION.0.md](prompts/FOUNDATION.0.md). Belirsizlik olduğunda kaynak belge geçerlidir; bu belge onu yorumlar ve genişletir, hiçbir gereksinimi düşürmez.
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

## 9. Sunum (F0-06)

- Canvas 2D renderer: yıldızlar, yörünge çizgileri, küresel görünümlü (radyal gradyan ve yıldıza göre terminatör gölgesi) dönen gezegenler, çevre boyunca sektör renk halkası, sembolik gruplanmış bina ikonları ("×N"), kara birlikleri, atmosfer halkasındaki uçaklar, yörüngedeki uydular, iz bırakan meteorlar, kraterler.
- Kamera: kaydırma, yakınlaştırma, gövdeye odaklanma ve takip (çift dokunma/çift tık; ⌂ ana gezegen, ☉ sistem). Kamera simülasyon durumunun parçası değildir.
- Görsel ölçek (`src/app/scale.ts`): barycentric yörünge mesafesi `160·√(r/AU)` görünüm birimi; uydu yörüngeleri ebeveynin görsel yarıçapına göre sıralı; gövde yarıçapları abartılı (kayalık 5–14, gaz 12–20, uydu 2,5–4,5); meteorlar en yakın gövdeye göre `(d/R)^0,35` ile sıkıştırılarak gösterilir. Gezegen yüzeyi kutupsal görünüm olarak (sektör dilimleri) çizilir ve dönüşle birlikte döner.
- Girdi: Pointer Events; tek parmakla kaydırma, iki parmakla yakınlaştırma, uzun basma (≥500 ms, ≤10 px hareket) ile ayrıntı/bağlam paneli; fare tekerleği ve sağ tık ile aynı işlevler.
- Yatay arayüz: dikey (portrait) konumda "cihazı döndürün" katmanı gösterilir.
- PWA: manifest (`orientation: landscape`), app-shell için önbelleğe alan service worker.

## 10. Performans ölçümü (F0-09)

Kare süresi (rAF deltası), render süresi ve tick süresi için kayan ortalama, p95 ve maksimum tutulur. Değerler `window.__genesis.perf` üzerinden açılır. Playwright betiği; ortamı (CPU, tarayıcı sürümü, headless), iş yükünü (gövde/birim/meteor sayısı, hız) ve ölçümleri TEST_REPORT'a yazar. Masaüstü emülasyonu gerçek Android ölçümü **değildir**.

## 11. Sonraki fazlar (özet; ayrıntı ROADMAP'te)

F1 yaşayan sistem · F2 biyoloji · F3 ekonomi · F4 uygarlık · F5 araçlar · F6 YZ/diplomasi · F7 askeri · F8 çok oyunculu · F9 mühendislik · F10 denge/erişilebilirlik/optimizasyon/içerik/gerçek cihaz kabulü. Kaynak belgedeki tüm maddeler ROADMAP'te kararlı kimliklerle listelenmiştir.

## 12. Onay bekleyen / açık konular

- Diplomasi ayrıntılı önerileri (F6-05..F6-08) ve ekoloji önerileri (F4-08..F4-11): ayrıntılı onay bekliyor.
- YZ mimarisi, çok oyunculu protokol, performans hedefleri ve oyun öncesi yapılandırmanın son hali bekliyor.
- Ay'a iniş süresi (60–90 dk) oyun testiyle doğrulanacak.
- Tick süresi ve hız kademeleri prototip değerleridir.
