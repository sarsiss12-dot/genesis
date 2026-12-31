# GENESIS QUALITY-1

31 Aralık 2026 · Ayrı uygulama dalı `codex/genesis-quality-1`

[Uygulama görevi](../prompts/GENESIS-QUALITY-1.md) · [Önce/sonra kareleri](../screenshots/GENESIS-QUALITY-1/README.md) · [Koşular ve ham ölçümler](../../bench/quality1/README.md)

| Aşama | Durum | Kabul kanıtı |
| --- | --- | --- |
| Q1-01 Mobil panel ve geri | **TAMAM** | Gerçek kapatma engeli ve düzeltme, 7 düzen, 50 ek panel kontrolü |
| Q1-02 Pregame sonuçları | **TAMAM** | Beş gerçek Başlat, önizleme ile tick 0 durumunun eşleşmesi |
| Q1-03 İlk karar, inşa ve üretim | **TAMAM** | 3k/50k/500k gerçek işler, iptal, yerel stok ve teknolojiye gidip geri dönme |
| Q1-04 Regresyon, performans ve saha | **KISMEN** | Tam `verify` ve arayüz matrisi. Yoğun sahne ölçümleri değişken, saha kabulü açık |

## Taban ve kapsam

| Referans | Commit |
| --- | --- |
| Planlama kabulü | `072ec76f82ff616ec9355ac6e6bd71af4da8d82e` |
| Görev tabanı | `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58` |
| Kabul edilen denetim | `f739b14fe5243b7b2ce005e778d209df4dc0196c` |
| Oyun teslimi ve önceki son test kaynağı | `f768135ccfc926bee02aafa05b4f7b404fd900c3` / `e797ee78cc6402495fd200fda55c59ab59ea3629` |
| İlk geniş doğrulamada kullanılan Q1 oyun kaynağı | `5e51d0407eda146df7914cac8c49af8fab45dde1` |
| Son oyun kaynağı | `636efda245693af8471016ff12f3f7721cdb0c1b` |
| HUD görünürlük testi | `c72e9941835a03b822893cb3267ac55f93b93f5f` |
| Son test ve ham kanıt teslimi | `c46209f0ae7d5d2a1ba5c1248d0764349036208d` |

Save32 ve protokol29. Simülasyon, ağ, kayıt ve dünya üretimi ayrımı korunur. Yeni kullanıcı eylemleri mevcut komutu görünür kılacak sunum durumudur. Yeni varlık/üretim/araştırma emri ancak oyuncunun mevcut onayıyla gider. [Planlama kararı](../reviews/GENESIS-QUALITY-AUDIT-KABUL.md)

## Q1-01 · Panel sahipliği

640×360 HUD %100 doğal `k1-sea` tekrarı, tabanda kapatma merkezinde doğru paneli buldu. Önceki denetimde kullanılmış sürücünün özel `cardKey` alanını boşaltıp seçimi silen adımı ayrıca uygulandığında, eski DOM gerçek kartı görünür bırakıyordu. Bu teşhiste `(599,83)` tekrar `#card` ve dokunuş zaman aşımı. Bağımsız doğal blokaj 863×360 HUD %120'de, aynı 3k sucul bor/amonyak oyunu ve gerçek inşa komutuyla bulundu. Burada `(529,99)` merkezini sağ kart tutuyordu. Sorun, sabit 240 px boşluk varsayımı ile gerçek CSS zoom'lu kartın ve kenar payının ayrışması. Açık kartın görünürlük güncellemesi de cache erken dönüşünden sonra kalıyordu. [Ham taban hit testi](../../bench/quality1/baseline/panel.json) · [Açıklamalı eş](../screenshots/GENESIS-QUALITY-1/economy-hit-compare.png)

Panel sahibi gerçekten kesişen CSS kutuları üzerinden seçilir. Açıldığı zaman önceliği alan panel, kartın seçimini ve kaydırma konumunu silmeden çakışmayı çözer. Gizlenen katman `inert` olur. Ayrık masaüstü panelleri yan yana kalabilir. Sağ ünite çekmecesi açıkça açıldığında hak sahibi olur. Panel kapatma ile seçim kapatma ayrı. Geri önce açılır menü, detay, aktif hedefleme/inşa veya bağlı malzeme/araştırma bağlamını kapatır. Kaybolan/yetkisiz nesne mevcut görüş kurallarıyla yeniden denetlenir. Zorlamasız dokunuşla 640/863'te üç HUD ölçeği ve masaüstünde yedi Ekonomi kapanışı geçti. Aynı matriste Ekonomi kaydırma, canlı Yaşam, Bilim, Araç, Harita, Üniteler, seçimli çekmece ve 640'ta malzeme geri dönüşü **50/50** geçti. [Ana hit testi](../../bench/quality1/panel.json) · [Geniş matris](../../bench/quality1/panel-broad.json)

Eski HUD kontrolü ayrıntı açıldığında kartın yalnız `hidden` sınıfını okuyordu. Kart artık kaydırmayı korumak için DOM'da durur. Aynı test, gerçek CSS görünürlüğünün kapalı ve kartın inert olduğunu sınar. Önceki konum, kamera ve çakışma kontrolleri korunur. [Eşdeğer arayüz testi](../../e2e/hudui.e2e.mjs)

### QUALITY-2 için panel sınırı

`Hud.panelLayout.read()` görünür yüzeylerin `{ id, x0, y0, x1, y1 }` sınırlarını viewport CSS pikselinde verir. Ölçüm CSS zoom, gerçek kenar/safe-area ve yerleşmiş boyutları içerir. Aç/kapat, boyut, HUD/safe-area, class/style ve resize ölçümü geçersiz kılar. Aynı tick/karede sorgu önbellekten okunur. `data-panel-covered` ve `inert` açık seçimin örtüldüğünü gösterir. İlk karar düğmesi de görünürken ölçülür. Harita görünürlüğünün ve bilgi yetkisinin sahibi simülasyon ve mevcut keşif sözleşmesidir.

## Q1-02 · Başlat öncesi sonuç

Sağ özet seçili tür, baz, çözücü, habitat ve üretim tarzını bir arada gösterir. Gerçek üretilecek dünyadan nüfus, uyum, yerel tayın/sıvı stoku, işgücü ve ilk şebekenin **planı** okunur. Kimlik/iklim ayrıntıları ve riskler açılır. Debounce sırasında eski dünyaya dayanarak Başlat etkin kalmaz. Zorlu uyumsuzluk açık uyarı ve ikinci dokunuş, Rastgele uyumlu mevcut geriye dönüş kuralı ile denenmiştir. 3k, 50k, 500k, amfibi ve Zorlu olmak üzere beş doğal Menü → Başlat koşusu, önizleme ile oyun durumunu tick 0'da birebir karşılaştırdı. [Taban](../../bench/quality1/baseline/pregame.json) · [Aday](../../bench/quality1/pregame.json)

## Q1-03 · İlk karar, inşa ve sonuç

İsteğe bağlı İlk karar düğmesi mevcut koloni/işgücü hesaplarından ve `suggestBuild` kararından beslenir. Haritada yalnızca yetkili yer seçilir. Ekonomi katalog ve önizlemesine götürür, otomatik emir vermez. Tesisin yerini, gerçek işi ve maliyeti, enerji/altyapıyı ve mevcut teknik kilitleri gösterir. Kullanıcı farklı tesis veya yer seçebilir. Sucul 3k başlangıçta mevcut öneri hesabı karşılanmamış hedef bulmadı. Katalog açık, maden seçimi oyuncuya ait.

Rafineri örneğinde 50k ve 500k için kuyruk emri, ekip bekleme, sahaya ayrılmış/harcanmış malzeme, kalan iş ve yaklaşık süre, tamamlanma ve gerçek yapı kartı görüldü. 50k örneği tick 1'de `0/12.000`, tick 1.801'de `6.754/12.000` iş, tick 3.601 kontrolünde tamamlandı. Gerçek üretim ve o saat için plan, mevcut koloni hesaplarına göre ayrı. Maden ve optik izinli menzil korundu. [Doğal yönlendirme ve takip](../../bench/quality1/guided.json)

3k sucul `k1-sea` madeninde ilk 8.941 tick'te modül gövdeyi bekliyordu. Son eşli koşuda gerçek maden onayının ardından 3.000 tick aralıklarla izlendi. Önce malzeme bekleyen gövde, sonra modül iş aldı. Tick 24.001 kontrolünde iki build'de de kuyruk boş ve maden **Çalışıyor**. Aday kartında önceki saatin karbon çıktısı `+1 t/sa` ve güç tüketimi `−50 kW`. Taban ve son aday 12/12 eşit hash ve 12/12 doğal dokunuş verdi. Bu koşu normal tick sürücüsüyle hızlandırıldı. [Taban](../../bench/quality1/baseline/sea-finish.json) · [Son aday](../../bench/quality1/sea-finish.json) · [Gerçek üretim kartı](../screenshots/GENESIS-QUALITY-1/after/sea-finish-k1-sea-finished.png)

Rafineri emrindeki İşgücü bağlantısından aynı iş ve aynı durum hash'iyle dönüldü. Bir iptal emri kuyruktaki işi kaldırdı. Ayrı hazırlanmış eksik demir durumunda onay kilitlendi, malzeme ekranı ve geri dönüş aynı önizlemeye ulaştı. Fixture geri yüklendiğinde onay açıldı, enerji/araştırma/stok için kendiliğinden emir yoktu. [Gerçek iptal](../../bench/quality1/cancel.json) · [Açıklanmış malzeme fixture'ı](../../bench/quality1/fixture-shortage.json)

Doğal 50k başlangıçta kilitli Jeotermal tesis onayı kapalıydı. Bağlantı `B_GEOTHERMAL` düğümünü açtı. Geri aynı önizlemeyi ve uyarıyı getirdi. Durum hash'i aynı kaldı ve komut günlüğü boştu. [Teknoloji kilidi ve geri dönüşü](../../bench/quality1/tech-return.json)

İlk geniş adayda 863×360 yerel rafineri onayından hemen sonra aynı koordinat kuyrukta bir kompleks satırını açıyordu. Son sürüm onayı aynı noktada devre dışı bırakır. 122 ms arayla iki doğal dokunuş aynı düğmeye geldi. Seçim korundu ve komut günlüğüne bir inşa emri girdi. Oyuncu **İşi izle** ile kuyruğu kendisi açar. [Önce](../../bench/quality1/tests/double-before-fix.json) · [Sonra](../../bench/quality1/double.json)

Eşli doğal maden emrinde üç başlangıç × altı eşit tick, **18 tam eşleşme**. Durum hash'i, normal komut, maliyet, kalan/ayrılan iş, stok, işgücü, maden ve teknoloji karşılaştırıldı. İlk hızlı sürücü, simülasyon olaylarına kare saatinden ileri ayrı zaman damgası verdiğinde taban ve adayın her üçünde de çarpma halkasının negatif yarıçapı kaydedildi. Kaynak haritası mevcut render'daki çarpma çemberine işaret ediyor. Oyun kareyle aynı saat damgasını kullanır. Eşli sürücü aynı kare saatini kullandığında her iki build sıfır sayfa hatası verdi. İlk sürücü hataları iki ayrı ham teşhis kaydında saklandı. [Ham karşılaştırma](../../bench/quality1/compare.json)

Aynı elle seçilen ilk maden için başarılı ve toplam dokunuş, taban ve ilk adayda sırasıyla 50k `7/7 → 7/7`, 3k `11/11 → 11/11`, 500k `7/7 → 7/7`. Menü girişinden iş emrine ölçülen süre sırasıyla `26,8 → 21,7`, `28,3 → 25,9`, `19,9 → 23,6` saniye. Bu tekil sürücü süreleri başlatma ve tarayıcı beklemelerini de içerir. İlk karar önerisindeki **İşi izle** yalnız öneri akışına ait ayrı bir dokunuştur. [Taban](../../bench/quality1/baseline/early.json) · [İlk aday](../../bench/quality1/early.json)

**Canlı 1× denemesi.** `k1-flow` 50k oturumunda ilk maden onayı ve bir normal komut tick'inden sonra 1×. Taban 0/1/5/15 duvar dakikasında tick 3/599/2.993/8.967, aday 1/601/2.991/8.970. Her iki koşuda 2→2→1→0 bekleyen inşa emri. Adayda Başlat ve ilk emir ilk yaklaşık 12 sn içinde. 15 dk bütünü duvar saatiyle gözlendi ve iki koşuda konsol hatası 0. [Taban](../../bench/quality1/baseline/paced.json) · [Aday](../../bench/quality1/paced.json) · [Aday 15. dakika](../screenshots/GENESIS-QUALITY-1/after/paced-k1-flow-minute-15.png)

## Q1-04 · Teslim ve doğrulama

Taban ve ilk geniş aday `npm ci` ve `npm run verify` koşusunda 127 dosya ve 1.512/1.512 Vitest ile geçti. Son aday `636efda` tam `npm run verify` koşusunda lint, TypeScript, 127 dosyada **1.512/1.512 test** ve üretim build'ini geçti. [Taban verify](../../bench/quality1/baseline/verify.txt) · [İlk aday verify](../../bench/quality1/tests/candidate-verify.txt) · [Son aday verify](../../bench/quality1/tests/final-verify.txt)

Tabanın tam Chromium koşusunda iki K2 dokunuş zaman aşımı sonrası 1.616 başarı ve 2 hata vardı. 863/640 sucul keşif ve diğer K2 senaryoları tek başına aynı eşiklerle 72/72 geçti. Bu bölümün tekrarıyla taban 39 bölüm ve 1.644/1.644 kontrol. İlk geniş adayda K2 ilk seferde 1 dokunuş zaman aşımı verdi, tek başına tekrar 72/72 geçti. Son adayın geniş inşa/ekonomi grubunda K2 **72/72** geçti. Önceki 39 bölüm / 1.644 UI arşivi ile audit 93 Vitest ve 477 UI kontrolleri ayrı kanıt kümeleridir. [Taban UI](../../bench/quality1/tests/ui-baseline.json) · [İlk aday K2 tekrarı](../../bench/quality1/tests/ui-candidate-k2-retry.json) · [Son aday geniş inşa/ekonomi grubu](../../bench/quality1/tests/ui-final-buildctx.json)

YERSEC-D'de ilk geniş aday 640×360'da aynı hatayı iki kez verdi. İlk karar önerisi `x=284,95` ve `y=90,18` konumunda çizilmiş `?` işaretinin üzerine uzanıyordu. Dokunuş öneri düğmesine ulaşıyordu. Öneri kutusunun sağ kenarı `388,80` CSS px'den `248` CSS px'e çekildi ve kutu görünür HUD alanı olarak kaydedildi. Aynı noktada doğal dokunuş `canvas#view` üzerinden yetkili son bilinen kartı açtı. 640 ve 863'te mevcut YERSEC-D'nin **24/24** kontrolü geçti. Faaliyet anahtarı, keşif durumu ve kartın gösterdiği bilgi korunur. [İlk ham hata](../../bench/quality1/tests/ui-candidate-yersecd-retry.json) · [Önceki hit](../../bench/quality1/tests/trace-before-fix.json) · [Aday hit](../../bench/quality1/tests/trace-after-fix.json) · [Son YERSEC-D koşusu](../../bench/quality1/tests/ui-final-yersecd.json)

Son adayın ilk HUD grubunda CLOSE-05 hedefleme denemesi, yeni hedefleme yüzeyi açılmadan ölçülen noktaya dokundu. Tekrarda o nokta haritayı buldu ve birim seçmedi. Aynı hava aracının güncel diski `x=268,47`, `y=113,17` noktasında tek hareket emriyle s14'ü hedefledi. Pan/dönüş ölçümünde açılır öneri kutusu ideal yayın üstündeydi. Engellerle çakışmama matrisi korundu. Engelsiz dönüş kontrolünden önce yerel kapatma düğmesi kullanıldı. `0,5` radyanlık dönüş ve mevcut toleransı korundu. Yalnız CLOSE-05'in 14 kontrolü yeniden koşuldu ve geçti. [İlk HUD koşusu](../../bench/quality1/tests/ui-final-hudctx-first.json) · [Ara teşhis](../../bench/quality1/tests/ui-final-close05-before-dismiss.json) · [Son CLOSE-05](../../bench/quality1/tests/ui-final-close05-retry.json) · [Test kaynağı](../../e2e/close.e2e.mjs)

Tabanın gerçek oyun menüsünden yazdığı Save32 kaydı aday girişinde aynı tick/durum hash'iyle açıldı. Repo Save31 ay yerleşimi örneği aday girişinde 32'ye göç etti. [Ham yükleme](../../bench/quality1/save.json)

Aday Chromium kapsamı **39 bölümde 1.644/1.644**. Son kaynakta etkilenen 16 bölümden 716 kontrol, önceki adaydan 23 bölümde 928 kontrol kullanıldı. İndeks her parçanın kaynağını ve build SHA'sını verir. Arayüz kapsamı sonda hedefi, kuyruk ve keşif kartı, doğal asteroit ve Ay yerleşimi koşularını içerir. Karasal ve sucul doğal koloni koşusunda 100 kişi-gün = 300 kg yaşam sıvısı yükte ve iniş kartında görüldü. Host yetkisi, kayıt/protokol ve simülasyon ayrı Vitest sözleşmeleriyle sınandı. `src/sim`, `src/persist`, `src/net`, renderer, Faaliyet/Simgeler, maden/görüş işaretleri, sanat kaynakları ve bağımlılık dosyaları için taban farkı boş. [39 bölümlük indeks](../../bench/quality1/tests/ui-candidate-coverage.json) · [Korunan kaynak yolları ve blob'lar](../../bench/quality1/tests/protected-diff.json)

### Performans

İlk eşli ABBA matrisi `5e51d04` üzerinde 16 oturum. Doğal 500k ile hazırlıklı 200 yerel + 200 uzay, Faaliyet açık/kapalı, 863×360 CSS piksel ve DPR 2. Hazırlıkta aynı `perf500k` tohumu, 2400 CSS px kamera yarıçapı, yüksek kalite ve sıcak cache. Her oturumda eşit 60 sürücü karesi ve 10 saniye 10× canlı oyun, CDP 4× CPU. İlk AB eşinde aynı makinedeki diğer test yükü BA'dan daha yüksekti ve canlı örnekler 6–43 kare aralığındaydı. Ham kayıt render/tick, kare p50/p95/p99/maksimum, cache, bellek, layout/style ve 48 panel çevrimini içerir. [İlk matris](../../bench/quality1/performance.json)

Tek tarayıcı işi ile ikinci eşli ABBA, Faaliyet açık ve 20 saniye canlı pencere. Taban `e3c3142` ve son aday `636efda`. Tabloda hücreler taban → aday, süreler ms. [İkinci ham matris](../../bench/quality1/performance-activity-repeat.json)

| Sahne ve sıra | Canlı kare sayısı | Canlı p50/p95/p99/maks. | Render / tick p95 | Sabit kare p95 |
| --- | ---: | ---: | ---: | ---: |
| Doğal AB | 128 → 117 | 150,0/183,4/216,7/233,3 → 166,7/233,4/283,3/283,4 | 20,6/0,1 → 27,3/0,1 | 35,4 → 39,3 |
| Doğal BA | 100 → 122 | 200,0/266,7/316,6/316,6 → 150,1/200,1/250,0/283,3 | 30,8/0,1 → 23,8/0,1 | 40,1 → 33,8 |
| 200+200 AB | 85 → 75 | 233,3/333,3/366,7/366,7 → 249,9/466,7/633,3/633,3 | 71,3/4,3 → 73,6/4,4 | 43,0 → 54,9 |
| 200+200 BA | 68 → 65 | 283,4/450,0/483,3/483,3 → 300,0/466,7/516,6/516,6 | 109,3/5,7 → 89,6/6,1 | 41,4 → 57,4 |

24 aç/kaydır/kapat çevrimi tamamlandı. Medyan aç/kaydır/kapat ms `3.037/1.010/3.234 → 3.382/1.022/3.004`. Doğal oturumlarda üç çevrim boyunca CDP layout `87–92 → 88–92`, style `105–111 → 107–111`. Yoğun sahne layout `113–137 → 125–138`, style `127–150 → 140–151`. CDP JS heap örneği `15,3–23,5 → 17,2–25,8 MiB`. Panel süresi Playwright bekleme ve emüle tarayıcı karelerini de içerir. Doğal sahne farkının yönü iki sırada değişti. Yoğun sahnede eşit kare koşusunun p95'i iki sırada da yükseldi. Cihaz FPS'si ve neden için saha kanıtı açık. [Ölçüm yöntemi](../../bench/quality1/README.md)

Yoğun sahne için ek altı 120-kare eşinde, taban / son aday / İlk karar düğmesi gerçek dokunuşla gizlenmiş son aday p95 değerleri ilk sırada **42,0 / 45,0 / 48,2 ms**, ters sırada **47,0 / 46,0 / 43,9 ms**. Tabanla fark iki sırada yön değiştirdi. Düğmenin gizlenmesi de kare süresini iki sırada farklı yönde etkiledi. Bu koşu 60-kare oturumlarındaki artışın kalıcı olduğunu veya İlk karar düğmesinden kaynaklandığını doğrulamadı. [120-kare teşhis kayıtları](../../bench/quality1/performance-layout.json)

Fiziksel Android, yeni insan oyuncu, kurulu PWA/OS geri, gerçek ağ/MP ve Safari/Firefox **KOŞULMADI**. 1× duvar saati Playwright koşusudur. Eski `s46` yıllık pencere bu pakette yeniden koşulmadı. KI-0079/0085/0087/0088 açık. [Koşu yöntemi](../../bench/quality1/README.md) · [Bilinen sorunlar](../KNOWN_ISSUES.md)

**15–30 dk saha kontrolü**

- Fiziksel Android yatayda 640 ve 863 CSS genişliğine yakın iki cihazda, mekanik ve sucul başlangıcı dene. Başlat öncesi sonucu bulmayı, ilk iş ve bekleme nedenini, kaydırmayı ve işletim sistemi geri hareketini kaydet.
- 1, 5, 15 ve mümkünse 30. dakikada oyuncunun kararını, hata veya yardım istediği noktayı ve oyun saatini yaz. Kare süresi, ekran ve güç durumunu aynı oturumda ölç.
