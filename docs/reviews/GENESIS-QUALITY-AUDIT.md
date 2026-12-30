# GENESIS kalite denetimi

30 Aralık 2026 · Ürün, oynanış ve sanat yönü · İnceleme dalı `codex/genesis-quality-audit`

## Sürüm ve kanıt

Planlama tabanı `0fb038f50b0fcf702e39166e1b39453945b4f36c`, yalnız görev belgesini ekleyen dal ucu `db0bdf679bb347b396bf1782539a0666331c577f`. KOLONI-1.1 teslimi `f768135ccfc926bee02aafa05b4f7b404fd900c3`, arşivde test edilen oyun kaynağı `e797ee78cc6402495fd200fda55c59ab59ea3629`. Mevcut üretim build'i uygulama girişinden Chromium 156 ile açıldı. Kod, asset, paket, test, Save32 ve protokol29 denetim dışında. [Görev](../prompts/GENESIS-QUALITY-AUDIT.md) · [KOLONI-1.1 kabul incelemesi](KOLONI-1-1.md)

Kanıt etiketleri **D** doğal, hediyesiz başlangıç; **E** çalışan uygulamanın emülasyonunda gözlem; **F** açıklanmış sahne/kurulum fixture'ı; **K** kaynak incelemesi; **A** arşiv doğrulaması; **T** tasarım değerlendirmesi veya hipotez. Gerçek cihaz ve bağımsız yeni oyuncu kabulü için **KOŞULMADI**. Süreler simülasyon saati veya duvar süresi olarak ayrı kaydedildi. Simülasyon kilometre taşlarında sürücü normal komutlar ve hızlandırılmış saat kullandı.

## A. Yeni oyundan aya

| Koşu | Başlangıç ve giriş | Gerçek ilerleme | Sürtünme ve ölçüm |
| --- | --- | --- | --- |
| **D** `k1-flow` | 50.000, karbon/su, kara mekanik. Dokunmatik 863×360. | Home s2 maden önizlemesi üç sektöre ve Al, C, silikat, Fe analizli rezervlerine erişim gösterdi. Klavye/betiktan kamera yönlendirmesi sonrası Jeoloji ağacı açıldı. İki inşa emri başladı, ilk 49 oyun saati sonunda bir inşa emri sürüyordu. | 16 başarılı dokunuş ve yaklaşık 53 sn sürücü duvar süresi. Bu sayı 6 Faaliyet karşılaştırma dokunuşunu içerir. Tohum ve nüfus alanlarına metin girişi ile doğrudan kamera yönlendirmesi ayrı kaydedildi. Bazı komşu oyun alanları eğimden kilitliydi. |
| **D/E** `k1-sea` | 3.000, bor/amonyak, sucul biyoorganik. Dokunmatik 640×360. | Home s3 maden yerleştirme ve inşa komutu. İlk koşu Ekonomi kapatma dokunuşuna takıldı. İkinci koşu aynı kapatma hedefinde arazi kartını tespit etti, denetim için paneli kapatıp bilim ve 49. oyun saatine ilerledi. | İlk koşuda 22, tekrar koşusunda 23 başarılı dokunuş. Dört pregame sekme geçişi ve altı Faaliyet geçişi sayıya dahil. `elementFromPoint(599,83)` arazi kartını döndürdü, kapatma tekrarları 6,5 sn sonunda kesildi. Kaçış/teknik kapatma adımı kayıtlı. |
| **D** `s11` | 500.000, karbon/su, masaüstü 1280×720. | Yeni Oyun → Dünya → Başlat, doğal ana HUD. | 3 başarılı tıklama ve yaklaşık 15 sn sürücü duvar süresi, tohum ve nüfus düzenlemeleri ayrı. |
| **D** `s11` sonda | 500.000, karasal mekanik 640×360 ve sucul biyo 1280×720. | Doğal ilk maden ve gözlemevi, yörünge ölçümü 341/413 sa, sonda görevi 601/723 sa içinde sonuçlandı. 34/34 kontrol. | Sonda koşusu akışta seçili 11 tıklamayı saydı. Toplam ekran, scroll ve başlangıç dokunuşlarına genellenemez. |
| **D** `s11` koloni | 500.000, karasal mekanik 863×360 ve sucul biyo 640×360. | Karada rampa 696, iniş 891, koloni 915, inceleme 1.037 sa. Suda 1.928/2.472/2.521/2.643 sa. Sekiz kişiyle ayrı koloni kartı, destek, depo ve ikmal. 36/36 kontrol. | Sucul biyo yolunun bekleme pencereleri fiilen daha uzun. `s11` tek tohum ve 500 bin örneğidir. Erzak ve rota kartı uzun ömürlü yerel öz yeterliliği göstermiyor. |

Doğal başlangıçta hedef seçerken oyuncu biyokimya ile habitat için bağımsız alanlar görüyor. İnşa seçimi, saha kilidi ve birim arayüzü ayrı bağlamlarda. Örnekte madenin eriştiği malzemeleri harita verdi, ancak elde edilen malzemenin ilk işleme tarifine ve kilidine aynı yerden gidilemedi. Derin koşuda gökcismi kartı gözlemi ve gerekli teknolojiyi adlandırabildi. Koloni kartında yol, itici, kapalı yaşam desteği ve risk onayı bir arada görüldü. Bu iki akıştaki açıklık bir sonraki paket için korunacak davranış.

[Doğal 50 bin akışı](../../bench/quality-audit/play.json) · [3 bin kapatma tekrarı ve devamı](../../bench/quality-audit/play-sea.json) · [Kapatma çakışması, gerçek oyun](../screenshots/GENESIS-QUALITY-AUDIT/raw/sea-economy-obstruction.png) · [Sonda ölçümleri](../../bench/quality-audit/gornat.json) · [Koloni ölçümleri](../../bench/quality-audit/kolnat.json)

İlk checkpoint doğal başlangıçlar ile sonda ve koloniyi kaydeder. Sabit duvar süresi, B1/B2 paftaları ve teknik ölçüm sonraki checkpoint'lerde.
