# GENESIS QUALITY-1

31 Aralık 2026 · Ayrı uygulama dalı `codex/genesis-quality-1`

[Uygulama görevi](../prompts/GENESIS-QUALITY-1.md) · [Önce/sonra kareleri](../screenshots/GENESIS-QUALITY-1/README.md) · [Koşular ve ham ölçümler](../../bench/quality1/README.md)

## Taban ve kapsam

| Referans | Commit |
| --- | --- |
| Planlama kabulü | `072ec76f82ff616ec9355ac6e6bd71af4da8d82e` |
| Görev tabanı | `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58` |
| Kabul edilen denetim | `f739b14fe5243b7b2ce005e778d209df4dc0196c` |
| Oyun teslimi ve önceki son test kaynağı | `f768135ccfc926bee02aafa05b4f7b404fd900c3` / `e797ee78cc6402495fd200fda55c59ab59ea3629` |
| Q1 uygulama kaynak ucu | `5e51d0407eda146df7914cac8c49af8fab45dde1` |
| Arayüz regresyon sözleşmesi | `c72e9941835a03b822893cb3267ac55f93b93f5f` |

Save32 ve protokol29. Simülasyon, ağ, kayıt ve dünya üretimi ayrımı korunur. Yeni kullanıcı eylemleri mevcut komutu görünür kılacak sunum durumudur. Yeni varlık/üretim/araştırma emri ancak oyuncunun mevcut onayıyla gider. [Planlama kararı](../reviews/GENESIS-QUALITY-AUDIT-KABUL.md)

## Q1-01 · Panel sahipliği

640×360 HUD %100 doğal `k1-sea` tekrarı, tabanda kapatma merkezinde doğru paneli buldu. Önceki denetimde kullanılmış sürücünün özel `cardKey` alanını boşaltıp seçimi silen adımı ayrıca uygulandığında, eski DOM gerçek kartı görünür bırakıyordu. Bu teşhiste `(599,83)` tekrar `#card` ve dokunuş zaman aşımı. Bağımsız doğal blokaj 863×360 HUD %120'de, aynı 3k sucul bor/amonyak oyunu ve gerçek inşa komutuyla bulundu. Burada `(529,99)` merkezini sağ kart tutuyordu. Sorun, sabit 240 px boşluk varsayımı ile gerçek CSS zoom'lu kartın ve kenar payının ayrışması. Açık kartın görünürlük güncellemesi de cache erken dönüşünden sonra kalıyordu. [Ham taban hit testi](../../bench/quality1/baseline/panel.json) · [Açıklamalı eş](../screenshots/GENESIS-QUALITY-1/economy-hit-compare.png)

Panel sahibi gerçekten kesişen CSS kutuları üzerinden seçilir. Açıldığı zaman önceliği alan panel, kartın seçimini ve kaydırma konumunu silmeden çakışmayı çözer. Gizlenen DOM `inert`; ayrık masaüstü panelleri yan yana kalabilir. Sağ ünite çekmecesi açıkça açıldığında hak sahibi olur. Panel kapatma ile seçim kapatma ayrı. Geri önce açılır menü, detay, aktif hedefleme/inşa veya bağlı malzeme/araştırma bağlamını kapatır. Kaybolan/yetkisiz nesne mevcut görüş kurallarıyla yeniden denetlenir. Zorlamasız dokunuşla 640/863'te üç HUD ölçeği ve masaüstü ana Ekonomi matrisi geçti. [Aday hit testi](../../bench/quality1/panel.json)

Eski HUD kontrolü ayrıntı açıldığında kartın yalnız `hidden` sınıfını okuyordu. Kart artık kaydırmayı korumak için DOM'da durur. Aynı test, gerçek CSS görünürlüğünün kapalı ve kartın inert olduğunu sınar. Önceki konum, kamera ve çakışma kontrolleri korunur. [Eşdeğer arayüz testi](../../e2e/hudui.e2e.mjs)

### QUALITY-2 için panel sınırı

`Hud.panelLayout.read()` görünür yüzeylerin `{ id, x0, y0, x1, y1 }` sınırlarını viewport CSS pikselinde verir. Ölçüm CSS zoom, gerçek kenar/safe-area ve yerleşmiş boyutları içerir. Aç/kapat, boyut, HUD/safe-area, class/style ve resize ölçümü geçersiz kılar. Aynı tick/karede sorgu önbellekten okunur. `data-panel-covered` ve `inert`, kapalı seçim anlamına gelmez. Harita görünürlüğünün ve bilgi yetkisinin sahibi simülasyon ve mevcut keşif sözleşmesidir. Faaliyet/Simgeler yerleşimi bu paketin dışındadır.

## Q1-02 · Başlat öncesi sonuç

Sağ özet seçili tür, baz, çözücü, habitat ve üretim tarzını bir arada gösterir. Gerçek üretilecek dünyadan nüfus, uyum, yerel tayın/sıvı stoku, işgücü ve ilk şebekenin **planı** okunur. Kimlik/iklim ayrıntıları ve riskler açılır. Debounce sırasında eski dünyaya dayanarak Başlat etkin kalmaz. Zorlu uyumsuzluk açık uyarı ve ikinci dokunuş, Rastgele uyumlu mevcut geriye dönüş kuralı ile denenmiştir. 3k, 50k, 500k, amfibi ve Zorlu olmak üzere beş doğal Menü → Başlat koşusu, önizleme ile oyun durumunu tick 0'da birebir karşılaştırdı. [Taban](../../bench/quality1/baseline/pregame.json) · [Aday](../../bench/quality1/pregame.json)

## Q1-03 · İlk karar, inşa ve sonuç

İsteğe bağlı İlk karar düğmesi mevcut koloni/işgücü hesaplarından ve `suggestBuild` kararından beslenir. Haritada yalnızca yetkili yer seçilir. Ekonomi katalog ve önizlemesine götürür, otomatik emir vermez. Tesisin yerini, gerçek işi ve maliyeti, enerji/altyapıyı ve mevcut teknik kilitleri gösterir. Kullanıcı farklı tesis veya yer seçebilir. Sucul 3k başlangıçta mevcut öneri hesabı karşılanmamış hedef bulmadı. Katalog açık, maden seçimi oyuncuya ait.

Rafineri örneğinde 50k ve 500k için kuyruk emri, ekip bekleme, sahaya ayrılmış/harcanmış malzeme, kalan iş ve yaklaşık süre, tamamlanma ve gerçek yapı kartı görüldü. 50k örneği tick 1'de `0/12.000`, tick 1.801'de `6.754/12.000` iş, tick 3.601 kontrolünde tamamlandı. Gerçek üretim ve o saat için plan, mevcut koloni hesaplarına göre ayrı. Maden ve optik izinli menzil korundu. Küçük sucul örnekte sonraki maden emri 8.941 tick'te hâlâ bekliyordu. [Doğal yönlendirme ve takip](../../bench/quality1/guided.json)

Rafineri emrindeki İşgücü bağlantısından aynı iş ve aynı durum hash'iyle dönüldü. Bir iptal emri kuyruktaki işi kaldırdı. Ayrı hazırlanmış eksik demir durumunda onay kilitlendi, malzeme ekranı ve geri dönüş aynı önizlemeye ulaştı. Fixture geri yüklendiğinde onay açıldı, enerji/araştırma/stok için kendiliğinden emir yoktu. [Gerçek iptal](../../bench/quality1/cancel.json) · [Açıklanmış malzeme fixture'ı](../../bench/quality1/fixture-shortage.json)

Eşli doğal maden emrinde üç başlangıç × altı eşit tick, **18 tam eşleşme**. Durum hash'i, normal komut, maliyet, kalan/ayrılan iş, stok, işgücü, maden ve teknoloji karşılaştırıldı. İlk hızlı sürücü, simülasyon olaylarına kare saatinden ileri ayrı zaman damgası verdiğinde taban ve adayın her üçünde de çarpma halkasının negatif yarıçapı kaydedildi. Kaynak haritası mevcut render'daki çarpma çemberine işaret ediyor. Oyun kareyle aynı saat damgasını kullanır. Eşli sürücü aynı kare saatini kullandığında her iki build sıfır sayfa hatası verdi. İlk sürücü hataları iki ayrı ham teşhis kaydında saklandı. [Ham karşılaştırma](../../bench/quality1/compare.json)

**Canlı 1× denemesi.** `k1-flow` 50k oturumunda ilk maden onayı ve bir normal komut tick'inden sonra 1×. Taban 0/1/5/15 duvar dakikasında tick 3/599/2.993/8.967, aday 1/601/2.991/8.970. Her iki koşuda 2→2→1→0 bekleyen inşa emri. Adayda Başlat ve ilk emir ilk yaklaşık 12 sn içinde. 15 dk bütünü duvar saatiyle gözlendi ve iki koşuda konsol hatası 0. [Taban](../../bench/quality1/baseline/paced.json) · [Aday](../../bench/quality1/paced.json) · [Aday 15. dakika](../screenshots/GENESIS-QUALITY-1/after/paced-k1-flow-minute-15.png)

## Q1-04 · Teslim ve doğrulama

Taban `npm ci` ve `npm run verify` geçti. 127 dosya ve 1.512/1.512 Vitest. Önceki 39 bölüm / 1.644 UI ve audit 93/477 ayrı kanıt kümeleri. Yerel Chromium 156. **Güncel geniş UI, aday tam doğrulama ve performans koşuları denetim dalında ayrıca izleniyor.** [Taban verify](../../bench/quality1/baseline/verify.txt) · [Arşiv, taban ve korunan kaynak diff'i](../../bench/quality1/baseline/verification.json)

Tabanın gerçek oyun menüsünden yazdığı Save32 kaydı aday girişinde aynı tick/durum hash'iyle açıldı. Repo Save31 ay yerleşimi örneği aday girişinde 32'ye göç etti. [Ham yükleme](../../bench/quality1/save.json)

Gerçek fiziksel Android, gerçek insan oyuncu, kurulu PWA/OS geri, gerçek ağ/MP ve Safari/Firefox **KOŞULMADI**. Playwright'taki 1× duvar saati insan oyuncu kabulü değildir. Eski `s46` yıllık pencere bu pakette yeniden koşulmadı. KI-0079/0085/0087/0088 açık. [Koşu yöntemi](../../bench/quality1/README.md) · [Bilinen sorunlar](../KNOWN_ISSUES.md)

**15–30 dk saha kontrolü**. Fiziksel Android yatayda 640 ve 863 CSS genişliğine yakın iki cihazla mekanik ve sucul başlangıç; Başlat öncesi seçim sonuçlarını bulma; ilk iş, bekleme ve geri; kaydırma ve OS geri; 1/5/15 ve mümkünse 30. dakika gerçek karar/hata; performans için kare süresi ve ekran/güç durumunu kaydet. Oyuncunun kendi seçimini, yardım istendiği noktayı ve doğal simülasyon saatini ayır.
