# GENESIS kalite yol haritası

1 Ocak 2027 · Güncel kabul ve yol planı (30 Aralık denetimine dayanır) · [Denetim ve kanıt](../reviews/GENESIS-QUALITY-AUDIT.md)

Güncel sıra **Q1-04 doğrulama kapısı → QUALITY-2 → AG-03 ilk dilim → QUALITY-3 → UZAY-LOJİSTİK-1 yeniden onay**. Saha kabulü cihaz ve ağ erişimine bağlı. S/M/L göreli eforu gösterir. Bu adlar denetim paketleri için öneridir. 175 ana görev kimliği ve mevcut kabul durumu, Save32 ve protokol29 geçerli.

## Güncel karar — 1 Ocak 2027

[QUALITY-1 bağımsız kabulü](../reviews/GENESIS-QUALITY-1-KABUL.md) · [teslim raporu](../reports/GENESIS-QUALITY-1.md). `codex/genesis-quality-1@96bbb0f81ee2353a1acbfde0cd207581b108f3e8`, son kaynak `636efda`. Q1-01/02/03 teknik/emülasyon tamam, Q1-04 kısmi; 1512/1512 verify, UI 716 son + 928 ilk aday = 1644 iki-build kapsam. Bu güncel bölüm eski denetim sırasına önceliklidir.

1. **Q1-04 kapısı:** final tek build'de 39 UI bölümü; aynı eşik ve önceki hata kayıtları. 640 eski audit fixture / doğal 863 %120 kapatma ayrımı; ilk karar açıkken hedefleme, ? ve kamera, odak/scroll, pregame özet erişimi; 3k sucul öneri yokluğu kullanıcı denemesi. Yoğun 60 kare p95 arttı; 120 karede yön değişti. Uzun eşli doğal/200+200 ON/OFF, p95/p99, render/tick/layout, hit ve bellek; tekrarlanabilir yeni gerileme veya regresyon varsa Q1 düzelt, aksi halde Q2 adayı. Fiziksel saha öncelikli ama erişim yoksa açık kalır.
2. **QUALITY-2 (bekliyor):** P0.3/P0.4 ilk geliştirme adayı. `Hud.panelLayout.read()` CSS alanı, yakın/orta/uzak envanter, yetkili tür/sayı, dairesel rol/lider; her gerçek yapı temsil edilmeli, seçili ve kritik kaybolmamalı; gerçek/plan, modül/inşa durumları, maden çıktısı ve optik açı/menzil, görülen bölge, menzil kaybında geçmiş konum '?' ve güncel veri sızıntısı 0. 12 sektör etiketi ≠ 12 fiziksel bina. Aynı build regresyon ve performans bütçesi. 
3. **AG-03 (bekliyor):** P1.1 dört ilk varyasyon (mekanik/biyo × maden/gözlemevi), AG-01 orijinal konsept düzeyine gerçek oyun sahnesiyle yaklaş, sanat kullanıcı onayı; sonraki P1.2/P2.1 çevre/gezegen, ırk, modül, araç/bilim.
4. **QUALITY-3 (bekliyor):** P1.3–5 ekonomi, bilim ve keşfin karar/ödül halkası, fiziksel sefer ve yıllık s46 profili.
5. **UZAY-LOJİSTİK-1 (ertelenmiş):** Q1 ve Q3, gerekirse Q2 güvenli harita, sonra tekrar ikmal/tanker/çekici/tahliye; kullanıcı onayı. Sonra koloni öz yeterliliği, yörünge altyapısı ve ana yol.

P0.1 audit kaydı tarihsel: doğal 640×360 HUD100 tabanda çalışıyordu; özel cache/selection teşhisi fixture. Doğal 863×360 HUD120 engeli gerçekten bulundu ve 7 düzen/50 ek kontrolle teknik düzeltildi. Q1-02'nin beşli pregame ve 18 hash eşli ilk maden koşusu ilk geniş kaynak; son kaynak ek rafineri/3k maden ve hedef regresyonlarıyla kontrol edildi. P0.1/P0.2 kod/emülasyon kabulü, gerçek cihaz ve yeni insan henüz yok. P0.3/P0.4, P1 ve P2 bekliyor. Yayın öncesi Android, PWA/OS geri, LAN/WAN, Safari/Firefox ve 15–30 dk insan testi zorunlu; koşulmuş sayılmaz. Save32/protokol29. Yeni prompt/uygulama onayı verilmedi.

## Tarihsel bağımsız planlama kararı (2026-12-30)
[Denetim kabulü ve kanıt sınırları](../reviews/GENESIS-QUALITY-AUDIT-KABUL.md). Sıra desteklendi: QUALITY-1 (sıradaki aday, onay bekliyor) → QUALITY-2 → AG-03 **ilk dilim** → QUALITY-3 → UZAY-LOJİSTİK-1 yeniden değerlendirme/onay. Kapsam sadece plan; oyun kodu değişmedi. Q1/2 sonrasında gerçek Android/yeni insan oyuncu denemesi mümkünse yapılır; yayın öncesi gerçek cihaz/ağ kapısı açık.
- 12 yakın aday **sektör etiketleridir, 12 fiziksel bina değil**; yeni %100 kabul envantere göre hesaplanır. Uzak gruplarda +N diğer yalnız taşma; bütün yetkili türler/sayılar erişilebilir, seçili ve kritik durum gizlenmez. Görünürlük cache riski henüz kanıtlanan sızıntı değil; test şartı. Kullanıcının kutu-kutu kesişimi yeniden üretilemedi; ayrı regresyon.
- AG-03 mockup'ı yalnız simge/durum/yerleşim şemasıdır; **nihai sanat hedefi olarak onaylanmadı**. Orijinal AG-01 sanat dili ve konseptleri gerçek oyunda uygun ölçek/LOD ile kalite çıtası; maden/gözlemevi, mekanik/biyoorganik ilk dört varyasyon ve gün/gece, zemin/ışık, gerçek çalışma animasyonu kullanıcı tarafından gerçek oyun ekranında onaylanmadan geniş kapsam başlamaz.
- KOLONİ-1.1 verisi: 16 doğal maden senaryosunda 11 teslim; biyo toplam 100→65 t, toplam 236→201 t. Tek madenci yükü değil. Doğal erişim/dengenin somut teknolojiyle izlenmesi, fizik geri alınmaz. %100 sayım ölçütü ve performans bütçesi Q2; canlı kısa ölçüm fiziksel cihaz FPS değil.
- AG-03 tüm katalog bitmeden lojistik başlayabilir, gerekli Q1/3 ve gerektiğinde Q2 kapıları ve ortak dosya koordinasyonu sağlanırsa. Onay bekler; yeni uygulama promptu yok. Eski KI ve 175 görev korunur.

## P0 · Oynanışı kesen ve karar vermeyi engelleyen

| İş ve kanıt | Oyuncu etkisi ve kök neden | Öneri ve bağımlılık | Efor ve kabul |
| --- | --- | --- | --- |
| **P0.1 Mobil katman, kapat ve geri** · [Kapatma çakışması](../screenshots/GENESIS-QUALITY-AUDIT/raw/sea-economy-obstruction.png) | Audit 640×360 fixture'ında, doğal tabanda 863×360 HUD %120'de arazi kartı Ekonomi kapatmayı yakaladı; Q1 teknik düzeltmesi var. Benzer konumdaki kartlar ortak aktif katman sözleşmesi taşımıyor. | QUALITY-1. Kart/panel sahibini ve ekran güvenli alanını HUD düzeyinde belirle. Geri dönüş için seçim, scroll ve odak sakla. | **S/M**. Doğal `k1-sea` aynı konumda fiziksel dokunma ve emüle dokunmayla kapanır. 640/863, 70/100/120'de tüm ana eylemler gerçek hit testten geçer. |
| **P0.2 İlk hedef ve eylem nedeni** · [50 bin ve 3 bin koşuları](../../bench/quality-audit/play.json) | İlk emrin tamamlanması ve kilidin nedeni birkaç panelde dağınık. Pregame koşulları başlangıç hamlesini tek yerde anlatmıyor. | QUALITY-1. Var olan maliyet, koşul ve tahminden bağlamsal yol, bir sonraki eylem ve iptal. Başlangıç profiline göre en yakın doğal hedef. | **M**. 3k/50k/500k ve iki üretim tarzında ilk iş emri, bekleme nedeni ve çözülebilir sonraki eylem görünür. Yeni oyuncu testi denetimden ayrı. |
| **P0.3 Faaliyet envanteri ve seçili önceliği** · [Aktif sahne paftası](../screenshots/GENESIS-QUALITY-AUDIT/boards/activity-evidence.png) | Yoğun yakında 11/12 aday eleniyor, seçili uzak etiket HUD altında kaybolabiliyor. Sektör etiketi işlev ve tesis kimliğini birleştiriyor. | QUALITY-2. Önce yetkili envanter sözleşmesi, sonra daireli rol simgesi ve sayılabilir gruplar. P0.1 güvenli alanını kullan. | **L**. Üç LOD'da %100 izinli envanter, birbirinden bağımsız rol/durum, seçili hedef her LOD'da erişilebilir, taşma sayacı çözülür. |
| **P0.4 Bilgi ve gecikme kapısı** · [YERSEC koşuları](../../bench/quality-audit/yersecd.json) | Kamera, saat, panel veya gözlem değişiminde yeni gösterge oyuncuya yanlış sayı ya da yetkisiz bilgi verebilir. Yoğun çerçevede artan maliyet dokunmayı geciktirir. | QUALITY-2. Yerleşimi render profilinden ayrı ölç, görünürlük revizyonu ve sınırları regresyona bağla. P0.1 ve P0.3. | **M**. Yetkisiz veri 0, kayıp seçili 0, maden ve optik kapsamı değişmez; doğal ve 200+200 sıcak eşli ölçüm. Platforma göre kabul sayıları ilk dilimde yeniden ölçülür. |

## P1 · Kimlik, dünya ve sistem bağı

| İş ve kanıt | Oyuncu etkisi ve kök neden | Öneri ve bağımlılık | Efor ve kabul |
| --- | --- | --- | --- |
| **P1.1 AG maden ve optik dilimi** · [Karşılaştırma](../screenshots/GENESIS-QUALITY-AUDIT/boards/ag01-vs-current.jpg) | İşlev ve yapım tarzı yakınlaştırma dışında güçsüz; temeller ve jeoloji sahnede aşırı ağırlık alıyor. B1 ile B5/B6 ertelendi. | AG-03. Aynı doğal karbon/su sahnesi, mekanik ve biyoorganik imza ve ortak görsel veri. QUALITY-2 sonuna bağlı. | **M**. Dört bina varyasyonu gündüz/gece ve ON/OFF eşlerinde ayırt edilir, gerçek menzil korunur, kullanıcı sanat onayı. |
| **P1.2 Canlı işlev ve kurulum ölçeği** · [Modül büyümesi](../screenshots/GENESIS-QUALITY-AUDIT/boards/art-matrix.jpg) | Banka büyürken ritim tekrar ediyor. Çalışma, kapanma ve ek modülün fiziksel sonucu uzaktan zayıf. | AG-03 ikinci/üçüncü dilim. Durum olaylarıyla sınırlı animasyon, yakın cache, ortam geçişleri, doğal ırk ve katman karşılaştırması. P1.1 ve P0.4. | **M/L**. 1/3/5/10/15 ve aç-kapa yan yana okunur. Sualtı, yeraltı ve yabancı yapıda yapımcı imzası korunur. |
| **P1.3 Ekonomi → bilim → hedef** · [Bilim testleri](../../bench/quality-audit/science.json) | Bir sonraki tarif ve gerçek teknoloji faydası parçalı. 3k ile 500k aynı üretim ve iş önceliğine sahip görünse de süre farkı büyük. | QUALITY-3. Doğru stok/üretim sebebinden bir tıkta onarım, araştırma veya tedarik; dönüş aynı kaynak/tesis. QUALITY-1/2. | **M**. Hafif alaşım, enerji, işgücü ve yerel stok için en az birer gerçek tıkanma ve kalıcı odak. Üç nüfus ölçeğinde yeniden oynanır. |
| **P1.4 Uzay son kilometrelerinin okunması** · [Doğal konum ve koloni](../../bench/quality-audit/kolnat.json) | Sonda, ilk ay ve ikmal hissi ancak ayrı kartlara dönünce fark ediliyor. Yaşam, kiler ve tek yön/pencere kararları zor karşılaştırılıyor. | QUALITY-3. Bir sonraki güvenli görev, ödül ve açık maliyet. UZAY-LOJİSTİK-1 tüketebileceği güvenli rota/veri sözleşmesi. P1.3 ve ölçüm. | **M**. Kütle, itici, ETA, pencere, varış riski ve stok durumu doğru kalır. Kayıtlı doğal iki yol ve negatif biyo hedefi açıkça ayrılır. |
| **P1.5 Yıllık pencere ve uçuş gecikmesi** · [KI-0085/0088](../KNOWN_ISSUES.md) | Çizim tıkanması ile görev/wait tick zirveleri farklı nedenlerle bir kareyi kilitleyebiliyor. | QUALITY-3 teknik dilimi. Rota hesap yükü için aynı seed/pencere ve yükte ayrı profil; harita kolunda P0.4. | **M/L**. S46 yıllık pencere, 200+200 ve doğal koşu ayrı raporlanır. Rota, sonuç ve güvenlik eşiği eşdeğerliği ile p95/p99/maks iyileştirmesi. |

## P2 · Genişletme ve saha kabulü

| İş ve kanıt | Oyuncu etkisi ve kök neden | Öneri ve bağımlılık | Efor ve kabul |
| --- | --- | --- | --- |
| **P2.1 AG donanım, araç ve UI** · [AG-01 ve güncel kareler](../screenshots/GENESIS-QUALITY-AUDIT/boards/ag01-vs-current.jpg) | Gözlemevi modülü, fit parçası, araç ve düğüm ikonları tek aileyi doğal olarak çağrıştırmıyor. | AG-03 son dilim. `fitArt`/`techArt`, araç/piece art ve ölçüm paneli için aynı malzeme/LOD dili. P1.1–2, QUALITY-1 odak sözleşmesi. | **L**. Örnek mekanik/biyo parça, araç, bilim ve gözlem kartı aynı işlev dilini taşır, kullanıcı görsel kabulü. |
| **P2.2 Saha ve cihaz** · [Denetim sınırları](../reviews/GENESIS-QUALITY-AUDIT.md) | Tarayıcı emülasyonu gerçek Android güç/ısı, kaydırma, Firefox/Safari ve ağ davranışını kapsamaz. Yeni oyuncu kararlarının kendiliğinden çıkması ölçülmedi. | QUALITY-1/2 ardından erken 15–30 dk kullanıcı denemesi. Daha sonra Save32 mevcut kayıt, PWA, çok oyunculu ağ ve gerekli tarayıcı matrisi. | **M**. Cihaz/OS, build, FPS, dokunuş, geri/scroll, ağ ve kullanıcı ilerlemesi ayrı rapor. Erişim ve katılımcı gerekir. |

## Paketler ve onaylanabilir dilimler

### QUALITY-1 · Temel mobil UX ve ilk karar

Teknik kabul/Q1-04 kısmi: `codex/genesis-quality-1` dalında. Q1-01..04 için gerçek oyun girişi, Chromium regresyonu, performans ve saha sınırı [QUALITY-1 raporunda](../reports/GENESIS-QUALITY-1.md). P0.3/4 ve sonraki paketler ayrı karar ister.

1. 640×360 Ekonomi/karo çakışması, tek aktif yüzey, geri/odak, scroll ve gerçek hit test. P0.1 ile başlanabilir.
2. Pregame uyumluluk ve başlangıç özeti. Karbon/su kara, bor/amonyak sucul ve nüfus ölçekleri için doğrulanabilir mevcut sonuç.
3. İlk inşa emrinin gerekçesi ve ardından gelen doğal hedef. Kalan iş, eksik girdi, iptal ve bekleme. İki doğal başlangıcın ilk 15–30 dakikasında kullanıcı kabulü ayrı.

### QUALITY-2 · Faaliyet ve keşif okunabilirliği

1. Envanter ve durum veri sözleşmesi. Kompleks, bağımsız tesis, banka, camp/claim, katman, inşa, gerçek/plan ve sis için kanıt tablosu.
2. Radyal yerleşim, sayılabilir kümeler, seçili önceliği, Simgeler ve dokunulan detay. Yakın/orta/uzak, 640/863 ve HUD %70/%100/%120 eşleri.
3. Maden ve gözlem görünürlüğü, aynı saatte görünürlük yenileme, erişilebilirlik ve ayrı render/tick performans kapısı. P0.4.

### AG-03 · Onaylı görsel dile yaklaşım

1. **İlk küçük dilim**. `baseArt`, `moduleArt`, `complexArt` ve `render` ile doğal karbon/su, mekanik/biyoorganik maden ve gözlemevi. Aynı gün/gece, Faaliyet ON/OFF kareleri. Maden yalnız kazıda, optik yalnız takipte hareket eder. Temel, temas gölgesi ve yukarıdaki dilim için kullanıcı görsel kabulü. [Uygulanmamış hedef pafta](../screenshots/GENESIS-QUALITY-AUDIT/mockups/ag03-slice.png)
2. B1 arazi kesiti, strata, rölyef ve gerçek sis/ışık. `render` ve yerel flora için ortak palet, düşük LOD. Doğal kara/sucul/yeraltı ve dört bazın ayrı habitat karşılaştırması.
3. İnşa ve ölçek. 1/3/5/10/15, çalışan/duran fabrika ve ilk inşa/bitirme, yerli/yabancı imza. Statik cache ve yakın LOD'un cihazda ölçümü.
4. B5/B6 ve C için `fitArt`, `techArt`, araç/piece art ve gözlem paneli. Ortak optik/rol simgeleri. Gözlem verisi ve teknoloji açılım kuralları mevcut sözleşmeyi kullanır.

### QUALITY-3 · İlerleme, ekonomi ve uzay

1. Tarif ve araştırmanın görünür kilitleri. Bir yerel stok nedenini ekibine, enerjisine ve tarifine bağla. Hafif alaşım ve kararın geri dönüşü.
2. Oynanış ödül sınırları. 1/5/15/30 dakika gözlemleri, doğal sonda, asteroit ve ilk ay. Keşif bulgusu ilk işe yarar açılım veya yatırım kararına götürür.
3. Uçuş ve koloni veri sözleşmesi. Rota penceresi, risk, kiler, kütle/itici, yerel inşa ve takviye nedenleri. Beklenen rota maliyeti ve yıllık kuyruk ölçümü aynı profilde kayıtlı.

## UZAY-LOJİSTİK-1 için karar

Gereken girdiler **QUALITY-1.1** mobil geri/odak, **QUALITY-3.1** doğru yerel stok ve bekleme nedeni, **QUALITY-3.3** güvenli ve fiziksel rota/varış/risk sözleşmesi ve yıllık pencere ölçümü. Haritadan yeni tekrarlı rota kontrolü kapsamda olursa **QUALITY-2.2** sahiplik ve odak gerekir. AG görsel dil kullanıcı onayında paralel ilerleyebilir. UZAY-LOJİSTİK-1'in askıda kalması veya devam etmesi kullanıcı kararı. Mevcut sözleşme, dört eşzamanlı sefer sınırı, doğal görünürlük ve güvenlik eşikleri kabul tabanı. [Öncelik V3](../ROADMAP_PRIORITY_V3.md) · [KOLONI-1.1 incelemesi](../reviews/KOLONI-1-1.md)
