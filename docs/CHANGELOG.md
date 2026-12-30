# GENESIS — Değişiklik Günlüğü (CHANGELOG)

Biçim: Keep a Changelog benzeri. Tarihler 2026-12-20'den itibaren.

## [Yayınlanmamış] — KOLONİ-1.1 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **Sıvı hesabı (DEC-0153):** gemiye yüklenen 3 kg'lık bir porsiyon evin deposundan 1 ton düşüyordu. Artık her yerde aynı kilogram sayılır. Yolcu ve kabin kumanyası da uçuşta tartılır.
- **Yoldaki gemi (DEC-0158):** serbest uçuş hesabı seyrek olarak yerini kaçırıyor, gemi "yol bozuldu" diyordu. Hesap düzeldi.
- Bekleyen gemi, dolmayan yükün ve itici deposunun nedenini her durumda yazar.

### Eklendi
- **Hedefe dokun, işi seç (DEC-0154):** gövde kartında sonda, yörünge keşfi, iniş, karakol, koloni, ikmal ve maden seferi. Tek emir yapımdan varışa kadar yürür.
- **Yaşam hattı (DEC-0155, DEC-0157):** yerleşmeden önce ve sonra kalan gün, sonraki geminin en erken varışı, eksik kumanya, sıvı ve bakım parçası.
- **Büyüme sırası:** ikinci kit, yatak ve depo, malzeme, komşu karo aynı kartta.
- Ağır gemi başka gezegene iki yanmayla ayrılır; `Malzeme fiziği` ile kompozit gövde seçeneği gelir.

### Değişti
- Kayıt ve şema 32, protokol 29. Eski kayıtlar (1 – 31) açılır; kitteki stok aynı gün sayısını korur, kaynak hediye edilmez.
- Biyoorganik gemiler kendi kumanyasını taşır: hazır boylar büyüdü, asteroit madencisi sefer başına daha az cevher getirir (DEC-0159).

## [Yayınlanmamış] — KOLONİ-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Başka gövdelere yerleşim (DEC-0150, DEC-0151):** yerleşim gemisi 8 kişiyi, kumanyayı ve kapalı habitat kitini taşır. Kit gerçek iş ve elektrikle kurulunca karo sizin olur. İnsanlar ve mallar evin defterinden düşer.
- **Yaşanabilirlik hükmü:** açık havada yaşanır, kapalı habitatla yaşanır, uygun değil ya da bilinmiyor. Yalnız ölçülen bilgiden çıkar.
- **Kalıcı maden karakolu:** insansız kit asteroidde veya uyduda kendi deposuna kazar; madenci oradan yükleyip eve getirir.
- **Üç yeni hazır araç:** yerleşim gemisi, karakol gemisi, ikmal gemisi; mekanik ve biyoorganik.
- **Yerleşimler ve seferler ekranı (DEC-0152):** tek emir yapımdan boşaltmaya kadar yürür. Her yerleşimin kendi kartı var.
- İkmal, yerleşimcilerle aynı pencereye hazırlanabilir; onlardan sonra kalkar, erken varırsa yörüngede bekler.
- Büyüme stratejisindeki YZ devletleri uydularına yerleşir ve ikmali yeniler.

### Değişti
- Kayıt ve şema 31, protokol 28. Eski kayıtlar (1 – 30) açılır.
- Küçük nüfusta ödenmeyen öğün borç kalır; birkaç kişilik yerleşim artık aç kalıp sonsuza dek yaşamaz.

## [Yayınlanmamış] — ASTEROİT-1.1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Zengin damarlar (DEC-0146):** yeni oyunda bazı gezegen yakını asteroitler bir stratejik cevheri yüksek tenörde taşır. Eski kayıtların zemini değişmez.
- **Görev ekranında karşılaştırma (DEC-0147):** evdeki bilinen arz, asteroitteki tenör ve kazı süresi, seferin tahmini bedeli ve tekrarın uygunluğu.
- Biyoorganik madenciye tek paraşütlü ve kompozit boylar; daha hafif aracın hangi araştırmayı beklediği ekranda yazar.

### Değişti
- YZ yalnız evinde olmayan kritik cevher için sefer tekrarlar; bilinmeyen asteroide tek keşif seferi yapar.
- Dönüş yolu araması aynı yolu ikinci kez hesaplamaz ve haftalar süren en çok iki yolu dener (DEC-0148).

### Düzeltildi
- Görev aracı atölyesine ulaşamayacağı karoya inip süresiz beklemiyor (DEC-0149).

## [Yayınlanmamış] — ASTEROİT-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Gezegen yakınındaki küçük gövdeler (DEC-0140):** yakalanmış asteroit, gezegen yakını asteroit ve nadir kuyruklu yıldız. Gerçek kütle, yörünge, dönüş ve sonlu rezerv taşırlar. Hiçbir dünyada garanti değildirler.
- **Yaklaşma ve tutunma (DEC-0141):** araç küçük gövdeye kıskaçla tutunur. Sert temas, dik yamaç ve hızlı dönüş reddedilir; nedeni önceden yazılır.
- **Üç yeni hazır araç:** asteroit tarama sondası, hafif madenci ve uydu yörüngesinden dönüp kendi karonuza inen gemi. Mekanik ve biyoorganik sürümleri var.
- **Yerinde çıkarım (DEC-0142):** madenci cevheri gövdenin rezervinden alır, bölmesinde taşır, ağırlaşmış haliyle eve iner ve depoya boşaltır.
- **Maden görevi (DEC-0143):** Üniteler → Uzay → Maden görevi. Asteroit, gemi, cevher, en az yük ve tekrar bir kez seçilir; gerisi normal emirlerle yürür. Duraklatılabilir ve iptal edilebilir.
- YZ devletleri aynı bedel ve kurallarla asteroit madenciliği yapar.
- Asteroit madenciliği araştırması (`C_ASTEROID`), kıskaç, matkap ve tarayıcı parçaları.

### Değişti
- Çok sayıda asteroit uzaktan küme işaretiyle çizilir.
- Tesisler, tam yük oluşmayan küçük cevher partilerini de günde bir kez ister (DEC-0144).
- Kayıt ve şema 29 → 30, protokol 26 → 27. Eski kayıtlara yeni gövde eklenmez.

### Düzeltildi
- Taşıyıcı, dönüşe yetmeyecek bataryayla yola çıkıp yükün başında kalmıyor (DEC-0145).
- Fırlatılıp dönen araç avluya alınınca haritada boş bir kart kalmıyor.

## [Yayınlanmamış] — UZAY-ARAÇ-1.1 ve YER-SEÇİM-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Yörünge sondası ve iniş sondası (DEC-0137):** iki ayrı şablon ve bilinen hedefe hangisinin yettiğini söyleyen liste. Dönüşü olmayan mürettebatlı görev açık onay ister.
- **Maden yeri seçimi:** kurmadan önce hayalet ve kart, madenin ulaşacağı karoları, bilinen yatakları ve neden alınamayanları gösterir. Kurulu madenlerin alanı **Faaliyet** ile görünür.
- **Gözlemevi yeri seçimi:** hayalet, gökyüzünde nereye bakılabileceğini, menzili ve bilinen cisimleri gösterir. Araştırılmamış aletler kilitli görünür. Kurulu gözlemevinin alanı ve şu an gördüğü karolar **Faaliyet** ile görünür.
- **Son bilinen yapılar (DEC-0139):** görüş dışında kalan yabancı yapı soluk "?" olarak kalır. Kartı o sıradaki türü, sahibi ve gözlem saatini söyler.

### Değişti
- **Uzaktan yüzey keşfi karo karo ilerler (DEC-0138):** yalnız gerçekten görülen yüz açılır; arka yüz ve bilinmeyen karolar tamamen kapalıdır.
- Kayıt ve şema 28 → 29, protokol 25 → 26. Eski kayıtlardaki haritalar korunur.

## [Yayınlanmamış] — UZAY-ARAÇ-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Tek uzay akışı (DEC-0128):** Üniteler → Uzay ekranı araştırma, tasarım, tesis, üretim ve hazır araçları sırayla gösterir. Kilitli olan görünür; nedeni ve doğru ekrana giden düğmesi yanındadır.
- **Hazır araç:** biten araç bekler, başka karoya taşınır, sökülür veya fırlatılır. Kaybolan tesis onu kilitlemez.
- **Modüler uzay araçları (DEC-0130):** mekanik ve biyoorganik toplam 43 parça; sonda, kargo aracı, iniş aracı ve fırlatma kapsülü şablonları; yerel araç düzenleyicisiyle serbest tasarım, yükleme ve ücretli yenileme.
- **Uçuşta elektrik ve yaşam (DEC-0131):** yıldız ışığı, gölge, uyku, kalan süre ve kademeli uyarı; mürettebat ve canlı araç için rezerv.
- **Dört fırlatma yolu (DEC-0132):** rampa, kapsül rampası, elektromanyetik fırlatıcı ve tendon mancınığı.
- **Başka gövdeye görev (DEC-0133, DEC-0134):** hareketli uyduya ve gezegene transfer, yakalanma, çok düğümlü plan, gelecek zaman kaydırıcısı, toplu görevde her aracın kendi yeterliliği.
- **Kontrollü iniş (DEC-0135):** motor, ısı kalkanı, paraşüt, ayak ya da duba; inen aracın yeniden kalkışı ve kendi tesisinde yük boşaltma.
- **YZ'nin ilk sondası (DEC-0136):** oyuncunun emirleri ve bedeliyle.

### Değişti
- Kararlı yörüngedeki araç kapalı formülle ilerler (DEC-0129). Simülasyon adımının maliyeti 50 ve 200 araçta yaklaşık yarıya indi.
- Montaj artık rampa istemez; rampa yalnız kalkış için gerekir.
- Kayıt ve şema 28, ağ protokolü 25. Eski sonda siparişi ve hazır sonda, işi ve yakıtıyla yeni avluya geçer.

### Düzeltildi
- Rampası veya atölyesi kaybolan sonda siparişi sonsuza dek kilitli kalmıyor.
- İptal edilen veya kazayla biten uçuş tamamlanmış görev sayılmıyor.

## [Yayınlanmamış] — YÖRÜNGE-1

- Deterministik gövde efemerisi, eliptik test yörüngeleri ve gövdeye bağlı 2B sonda uçuşu eklendi. Normal dünya üretimi dairesel.
- Kara ve yüzer rampa, araştırma ve yerel atölye üzerinden mürettebatsız sonda üretir. Sonlu kalkış ve manevralar yakıt harcar. Şebekeden doldurulan batarya ayrı hesaplanır.
- Sonda kartı apsisleri, yakıtı ve bataryayı gösterir. İrtifa değişimini hesaplar, beklemeli elle manevra düğümünü ve iptali destekler.
- Kayıt ve şema 27, ağ protokolü 24. Geçiş, eski demo uydularına motor ya da yakıt vermez.

## [Yayınlanmamış] — BİLİM-2 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Gözlemle öğrenilen gökyüzü (DEC-0121):** her cisim tespit, yörünge ve uzaktan tanıma adımlarından geçer. Gece, hava, ufuk, parıltı ve örtülme gözlemi etkiler.
- **Altı gözlem aleti:** teleskop, geniş alan kamerası, tayfölçer, kızılötesi, radar ve girişimölçer; üç yeni teknoloji ve deney düzeneği şartı.
- **Gökyüzü ekranı (DEC-0124):** bilinen sistemin grafiği, cisim kartları, gözlem emri, arama ve takip otomasyonu, bekleme nedeni ve çözüm düğmesi.

### Değişti
- Yörüngesi ölçülmemiş cisim haritada son görüldüğü yerde durur.
- Kimsenin beklemediği puan artık birikmez; laboratuvarın işçisi başka işe geçer (DEC-0122).
- Bilim önerisi, deney düzeneği isteyen teknolojileri sona koyar.
- Kayıt ve şema 26, ağ protokolü 23. Eski gözlemevleri bir kez teleskopla gelir.

### Düzeltildi
- YZ devleti kendini besleyemeyeceği dünyada başlayıp eriyordu (DEC-0120).
- Bulunmamış ana gezegenin kimliği ağ paketinde görünüyordu.
- Yıldızından uzak soğuk dünyalarda iç gezegenler hiç bulunamıyordu.

## [Yayınlanmamış] — BİLİM-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Tam ekran araştırma ağacı (DEC-0116):** Uzay, Gezegen, Yaşam ve İleri Bilimler. Parmakla kaydırılır ve yakınlaşır; dar ekranda liste de var. Biyolojik, Teknik ve Uzaysal puanın stoku ve geliri ayrı yazar.
- **Donanım (DEC-0117):** araştırma 23 yeni donanım açar. Bir modüle tek tek, hepsine birden veya otomasyonla takılır; malzeme ve iş ister, haritada görünür.
- **Paralel araştırma (DEC-0118):** birkaç teknoloji aynı anda ilerler; hepsi aynı laboratuvarı, bilim işçisini ve enerjiyi paylaşır.
- Kilitli teknolojinin eksik yolunu sıralayan düğme; kaynak, bina ve araç kilitlerinden ağaca bağlantı.
- Üretim emri, araştırması yavaşsa hangi laboratuvarın veya santralin gerektiğini söyler.
- İnşa kataloğunda "Bilim" bölümü; laboratuvarın bilim türünü değiştirme.

### Değişti
- Teknolojiler artık tek başına yüzde vermez; eski 20 yüzdelik etki gerçek donanıma veya işleve çevrildi.
- Her teknolojinin maliyetinde kendi ağacının puanı baskındır (en az %60).
- YZ devletleri araştırmayı koloninin darboğazına göre seçer; her YZ'nin ağaç eğilimi farklıdır.
- Kimsenin istemediği puanı üreten laboratuvar dinlenir.
- Kayıt ve şema 25, ağ protokolü 22. Eski kayıtlarda bilinen teknolojiler, puanlar ve üretim aynen kalır.

### Düzeltildi
- Enerjisiz laboratuvar araştırmayı sessizce yavaşlatıyordu; ekran artık nedenini ve çözümünü yazar.
- Büyük YZ kolonileri yaşam desteğini çok geç araştırıyordu.
- Bazı kilit yazıları teknoloji adı yerine kod gösteriyordu.

## [Yayınlanmamış] — LOJİSTİK-1.1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Kaynak ayrıntısı (DEC-0111):** her malzemenin stoku, tarifleri, araştırması, tesisi ve üretilememe nedeni tek ekranda; yanında işe yarayan düğme. Üst çubuktan, stoktan, maliyetten ve eksik satırından açılır.
- Her malzemeye tek seferlik üretim emri veya sürekli hedef stok.
- **Taşıyıcı önerisi (DEC-0113):** günde kaç ton, kaç kişi, kaç günde kendini öder. İsterseniz otomasyona bırakırsınız; varsayılan kapalı.
- **Çok duraklı ikmal (DEC-0114):** taşıyıcı yol üstündeki depolarda gerçek yakıt alır.

### Değişti
- İşi olmayan tesis işçisini bırakır; iş gelince ekip döner (DEC-0112).
- YZ büyük kolonilerde de taşıyıcı yapar, ama yalnız kendini ödeyeceğini hesapladığında.
- Kalabalık araç görünümü daha hızlı çizilir; resmi hazır olmayan araç birkaç kare sade görünür (DEC-0115).
- Kayıt ve şema 24, ağ protokolü 21.

### Düzeltildi
- Yakıtı yetmeyen gözcü sürekli eve dönüp onarım bileşeni harcıyordu.

## [Yayınlanmamış] — LOJİSTİK-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Yerel stok (DEC-0109):** her kompleksin kendi deposu var; malzeme gerçekten bir karoda durur, ayrılır veya yoldadır. Gezegen toplamı yalnız göstergedir.
- **Otomatik taşıma (DEC-0110):** nihai üretim emri, bina ve tesisler ihtiyaçlarını kendisi ister. Yaya ekipler ve kara, sucul, hava taşıyıcıları götürür; ek emir gerekmez.
- **Lojistik sekmesi:** karo doluluğu, yoldaki yük, tahmini varış, sorun ve çözümü. Yarı otomatik, elle taşıma, kalıcı rota ve araç kilidi.
- Haritada yük simgeleri ve taşıma yolları.
- Hazır uzun menzilli taşıyıcı şablonu.

### Değişti
- Başka karodaki işin malzemesi yolda zaman geçirir; tahmini süre bunu sayar.
- Dolu depo üretimi bekletir. Eskiden taşan malzeme yok oluyordu.
- Malzemesi yolda olan şantiye işçi tutmaz.
- YZ aynı kurallarla taşıyıcı üretir.
- Kayıt ve şema 23, ağ protokolü 20. Eski kayıtların stoku karolara dağıtılır; sığmayan kısım "miras deposu" olarak görünür.

### Düzeltildi
- Ağda iki kez gelen aynı emir yalnız bir kez uygulanır.
- Bataryası azalan depo, yolda kalan araca elindeki kadar enerjiyi parça parça götürür.

## [Yayınlanmamış] — ARAÇ-TASARIM-3 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Gezegen fiziği (DEC-0104):** her gövdenin yüzey yerçekimi kütle ve yarıçaptan, hava yoğunluğu basınç, sıcaklık ve bileşimden hesaplanır; hava yükseklikle incelir.
- **Atmosferik uçuş (DEC-0105):** sabit kanat, geniş kanat, rotor ve jet; biyoorganikte kanatlı, böceksi çırpan ve süzülen zar kanat. Araç kalkar, tırmanır, seyreder, iner. Uçamayan tasarımın nedeni ekranda yazar.
- **İkmal seferi:** taşıyıcı araç, sahada yakıtsız kalan kendi aracınıza stoktan aldığı yakıtı götürür.
- **YZ kendi aracını tasarlar (DEC-0106):** ek depo, algılayıcı, kalkan veya kanadı oyuncuyla aynı kural ve maliyetle seçer.

### Değişti
- **Araç dengesi (DEC-0103):** yakıt ağırlık taşır, ek batarya hücre malzemesi ister, ağır araç yavaşlar. Üç ek depo artık dört kat değil, yaklaşık üç kat menzil verir ve %45 pahalıdır. Eski araçlar eski değerleriyle çalışır.
- İkinci algılayıcı görüşe ve taramaya azalan katkı verir ve enerji çeker. Süsler hafif ve ucuzdur.
- Araç çizimi katmanlı (DEC-0107): gövde sabit, teker, kanat ve algılayıcı ayrı hareket eder; adım hıza bağlıdır, duran araç durur.
- Kayıt ve şema 22, ağ protokolü 19.

### Düzeltildi
- Editörde süs listeden fırlatıldıktan sonraki ilk dokunuş artık algılanıyor.
- 640×360'ta değerler paneli açılınca araç küçülmüyor.
- Keşif aracı aynı karoya yakıt alıp sonsuza dek gidip gelmiyor (DEC-0108); oyuncu araçlarında da geçerlidir.

## [Yayınlanmamış] — ARAÇ-TASARIM-2 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Gelişmiş Tasarım (DEC-0099, DEC-0100):** isteğe bağlı 2.5D araç editörü. Parçalar dokunarak veya fareyle seçilir, sürüklenir, döndürülür, ölçeklenir, çoğaltılır ve simetriyle eşlenir.
- Ek depo, algılayıcı ve koruma; 25 süs; 22 parçada ek çizim biçimi (DEC-0101). Süs ve biçim değer vermez.
- Geri al, ileri al, kopyala, taslak olarak sakla, "Yeniden yerleştir".
- Ham madde eşdeğeri (bilgi) ve değer katmayan ek parça uyarısı.

### Değişti
- Kayıt ve şema 21, ağ protokolü 18. Eski tasarım, araç ve emirler aynı görünüş ve değerlerle çalışır.
- Haritadaki araçlar saklanan resimlerle çizilir (DEC-0102); 200 araçlı sahneler hızlandı.
- Teker, palet, bacak ve yüzgeç yalnız giderken; algılayıcı yalnız araştırırken hareket eder.

### Düzeltildi
- Küçük ekranda tasarım önizlemesi bütün görünüyor.
- "Üretim akışı" bölümü, panel yenilenirken de ilk dokunuşta açılıyor.

## [Yayınlanmamış] — ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Tek nihai emir (DEC-0093):** "5 keşif aracı" demek yeter; tarif, ara madde ve sıra kendiliğinden çözülür. Tam otomatik, yarı otomatik ve elle kipleri.
- Üretim özeti: ne üretiliyor, ne eksik, ne yapılmalı; "Kur" ve "Araştır" düğmeleri. Malzeme kataloğu.
- **Hazır araç şablonları (DEC-0097):** standart, iklim korumalı, hafif, dayanıklı, uzun menzil, çözücü yakıtlı; her birinin rol başarımı yazılı.
- **Araçta malzeme sınıfı ve kalite (DEC-0096):** kütle, dayanım ve ısı sınırı değişir. Üretilen araçta gerçekleşen değerler tasarımla yan yana görünür.
- **Irka özgü araç görünüşü (DEC-0098):** aynı kimyalı ırklar da ayırt edilir. Değerleri etkilemez.

### Değişti
- Kayıt ve şema 20, ağ protokolü 17. Eski tasarımlar ve araçlar aynı değerlerle çalışır.
- Seçilen tarif en az 24 saat tutulur.
- YZ çok sıcak veya çok soğuk dünyada kalkanlı araç yapıyor; araçları çok daha az yıpranıyor.

### Düzeltildi
- 0 stok hedefi kayıttan sonra varsayılana dönmüyor.
- Etkin proje yokken kuyruğa alınan araştırma artık başlıyor.

## [Yayınlanmamış] — ENDÜSTRİ-2 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Çevresel kaynaklar (DEC-0088):** damar bulmadan da taş, kum, kil, organik çökel ve biyokütle toplanır; yataktan pahalıdır. Haritada ∞, ↻ ve ◆ işaretleri.
- **Sekiz yeni malzeme sınıfı ve 40 tarif (DEC-0089):** tarif karşılaştırma, "ucuz / hafif / dayanıklı" tercihi, isteğe bağlı reaktör.
- **Artık yığını ve geri kazanım (DEC-0090):** ayrılmamış bileşen sonradan alınabilir; üç atık yolu.
- **Deniz tuzundan magnezyum ve çok az lityum (DEC-0091).**
- Ekonomi panelinde son saatin üretim akışı.

### Değişti
- Kayıt ve şema 18, ağ protokolü 15. Eski dünyaların yatakları aynı kalır.
- 200 araçlı dünyada simülasyon adımı %19 ucuzladı.
- Yakıt sudan, metandan ve amonyaktan da yapılır; geri verdiğinden çok elektrik ister.

### Düzeltildi
- Karbonu biten koloni artık yapısal malzemesiz kalmıyor; yerli karbon veya alüminyum kullanıyor.
- Güneş şebekesinde otomatik inşa her gece yeni panel istemiyor; gündüz yetiyorsa batarya kuruyor (DEC-0092).

## [Yayınlanmamış] — KOMPLEKS-3.1 + ENDÜSTRİ-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **15 cevher ailesi (DEC-0081):** silisyum, magnezyum, fosfat, bor ve nadir toprak yeni. Hangi dünyada ne çıkacağı gövdenin yapısına bağlı; nadirler çoğu dünyada yok.
- **Tenör ve yan bileşen (DEC-0082):** yatakların bileşimi var; maden kartı ad, yöntem, derinlik, tenör, cevher kütlesi ve bileşenleri gösterir.
- **"Yan ürün ayrıştırma" (DEC-0083):** çalışan rafineri aynı cevherden yan bileşeni de ayırır.
- Harita filtresinde yan bileşene göre arama.
- Deniz tabanında galeri ve maden (DEC-0080).
- Gözcünün gidecek yeri kalmayınca ve küçük kolonide bilim işçisi yetmeyince öneri.

### Değişti
- Yarım görevle limana dönen araç, kısa şebekede sınırlı şarj payı alır (DEC-0079); bekleme çok azaldı.
- Hafif alaşım magnezyumdan da yapılır.
- Kayıt ve şema 17, ağ protokolü 14. Eski dünyaların zemini aynı kalır.
- Simülasyon adımı hızlandı; sonuçlar aynı.

### Düzeltildi
- Cevhersiz kalan koloni son çeliğini bileşene çevirip bir daha maden kuramıyordu (DEC-0084).
- Menzil dışındaki hedef, YZ aracını süresiz park ettiriyordu.

## [Yayınlanmamış] — KOMPLEKS-3 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Mimari seçimi:** pregame'de "Üretim ve mimari" yapıların mekanik veya biyoorganik görünümünü belirler; işlev ve ekonomi aynıdır.
- **Irk imzası (DEC-0074):** beden planından türeyen kalıcı silüet; kayıtla ve yapıyla taşınır.
- **Yerli doğa (DEC-0075):** baz element, çözücü ve iklime göre 28 büyüme biçimi; kara ve deniz dibi ayrı.
- **Görünür modüller (DEC-0076):** her modül kompleksin hacmini ve silüetini değiştirir.
- YZ yeraltı madenciliği; ağ görünümünde adsız derin belirti.

### Değişti
- **Otomasyon (DEC-0077):** stok hedefleri nüfusa göre; bölgeler zeminlerini birlikte planlıyor; dolu kompleksler genişliyor.
- Gözcüler bilinen izleri önce araştırıyor; ilk yeni element daha erken bulunuyor.
- Küçük biyoorganik YZ kolonileri araç üretiyor (DEC-0078).
- Kayıt ve şema 16, ağ protokolü 13.

### Düzeltildi
- Birimler gittikleri yöne bakıyor.
- Ekonomi panelinde inşa listesi, üstteki kartlar uzayınca bazen sıçrıyordu; okunan satır artık yerinde kalıyor.
- Pregame'de bazı seçimler (mimari, üretim, tükenme, başlangıç haritası) dokunuştan sonra eski düğmeyi seçili gösteriyordu.

## [Yayınlanmamış] — KOMPLEKS-2.1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Maden bolluğu (DEC-0068):** pregame'de başlangıç gezegeninin toplam rezervi %50–200.
- **İki tarama derinliği (DEC-0069):** 1.200 m ve "Bilimsel aletler" ile 3.000 m; daha derini adsız belirti.
- Karo kartında dokunulan damarın tonu ve derinliği; maden kurarken erişilecek elementler.

### Değişti
- **Jeoloji (DEC-0067):** yeni dünyalarda seyrek, kümeli, doğal biçimli damarlar ve boş karolar. Eski kayıtların zemini aynı.
- **Maden görünümü (DEC-0070):** normal görünüm etiketsiz; "Kaynak" katmanının adı "Maden", semboller küçük ve sabit boyda; taranmamış yeraltı karanlık.
- YZ, rezervi azalınca bilinen damara doğru genişliyor (DEC-0071).
- Kayıt ve şema 15.

### Düzeltildi
- "Devam Et", gövde sayısı farklı dünyaların kaydında çöküyor veya yanlış devleti veriyordu (DEC-0072).
- Analizle boş olduğu bilinen zemine maden kurulamıyor; neden yazıyor.
- Haritaya tek dokunuş, yavaş cihazda açılan kartın düğmesine de basmıyor.
- Kayıt yüklenince haritada önceki dünyanın damarları kalabiliyordu.

## [Yayınlanmamış] — KOMPLEKS-2 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Otomatik keşif:** tek dokunuşla uygun boş ekip bilinmeyen karolara gider, haritalar ve numune alır.
- **Element keşfi (DEC-0063):** analizsiz yataklar taralı "?"; analizden sonra renkli damar ve kare sembol. İlk bulunan element için görsel bildirim ve günlük.
- **Derin tarama:** yeraltı ayrı bilgi; teknoloji, sonda ve yeraltı madeni ister.
- **Karakol (DEC-0064):** komşu boş karo ücretli ve süreli iş emriyle alınır.
- **Maden hedefi (DEC-0065):** kompleks başına otomatik ya da seçilen element; yandaki karoya erişim; ortak saatlik kota.

### Değişti
- **Birim hızları (DEC-0062):** km/oyun saati; yaya ekip Dünya boyunda gezegeni 6–10 günde turlar. Varış süresi gösterilir.
- **Sağ panel (DEC-0066):** görsel ve 2–4 sayı önde; ayrıntılar açılır bölümlerde.
- Kayıt ve şema 14; eski kayıtlarda konum, görev ve emirler korunur.

### Düzeltildi
- Bildirimler açık karo kartını ve Onayla düğmesini örtmüyor.
- Dağ karosunda "sektör dolu" yerine gerçek arazi nedeni yazıyor.

## [Yayınlanmamış] — KOMPLEKS-1.1 / TERRAIN-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Doğal yer şekilleri (DEC-0061):** yeni tür dünyalarında ova, tepe, dağ ve kanyon; deniz altında sahanlık, engebe, sırt ve hendek. Dağ ve sarp yamaç inşaatı engelliyor.
- Karo kartında arazi türü, metre cinsinden ret nedeni ve en yakın uygun yer önerisi.

### Değişti
- Binalar yerel dikeye göre duruyor; kama temeller yerine arazi renginde küçük dolgu. 1/2/3 yuvalık yer bir bütün olarak ölçülüyor.
- Kayıt ve şema 13. Eski kayıtlar arazilerini ve yapılarını aynen koruyor.

### Düzeltildi
- Yüzen canlılar ve birimler su yüzeyinin üstünde değil, içinde çiziliyor; dokunma ve simge aynı noktada.
- Açık birim paneli, sonra dokunulan karonun kartını örtmüyor.
- Yamaçtaki direkler zemine oturuyor; seçim çizgisi araziyi izliyor.
- YZ, tesis karoları dolunca depo yeri bulamadığı için araç üretemeden kalmıyor.

## [Yayınlanmamış] — KOMPLEKS-1 (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Makro yuva, kompleks ve modüller (DEC-0060):** karoda 3 yuva; Normal/Gelişmiş/Mega (1/2/3 bitişik yuva, 5/10/15 modül); 7 aile; maliyetli ve süreli kurma, modül ekleme/sökme/kapatma, büyütme, iptal ve yıkım.
- **Karo paneli:** yuva kartları (2/3 yuva tek kart), hayaletle gerçek dokunarak yerleştirme, maliyet/iş/ETA/depo ve ret nedeni, Onayla/Vazgeç. Sol panelde kompleks listesi.
- **Geniş, ırka özgü kompleks siluetleri:** tek gövde, tek dokunma alanı; deniz tabanında kazıklı temel.

### Değişti
- Kayıt ve şema 12 (v11'den kayıpsız göç). Başlangıç kiti, bölge otomasyonu, YZ ve eski inşa komutu aynı kompleks kurallarına uyuyor. Direk karo başına en çok 3.
- "Odakla" artık çizilen zemine ve açık kartın yanındaki boş alana gidiyor.

### Düzeltildi
- **Yetkisiz maden çıkarımı (P0):** yabancı, sahipsiz veya analizsiz damar karolarından üretim yapılmıyor.
- Dağınık karada bazı başlangıç karoları hiçbir depodan erişilemiyordu.
- HUD %120'de dar ekranda seçim kartı üst çubuğu örtmüyor; kaynak değerleri düğmelerinden taşmıyor.

## [Yayınlanmamış] — F6.3-CLOSE (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Harita rol piktogramları (CLOSE-05, DEC-0059):** uzak/orta zoomda kâşif ekibi, kara/hava/sualtı aracı ve işçi ekibi siyah/altın disklerle; dış radyal izdüşüm, lider çizgi, gerçek adetli gruplar, dokununca aynı birim kartı, "Simgeler" aç/kapa.
- **Sualtı kompleks şablonları ve sınırlı maden/rafineri otomasyonu (CLOSE-03, DEC-0057):** sıvı sektörde yaşam/araştırma şablonu; otomasyon duruş nedenleri; kaynak başına en az rezerv.
- **Üniteler çekmecesi grup komutları (CLOSE-04):** Hepsi: Hareket et / Keşfet / İkmal / İptal ve grubun sınırlayan menzili; tek araç "İkmal".
- **Araştırma grafiği iki parmak kaydırma (CLOSE-04):** parmak merkezine bağlı pinch + pan, 1↔2 parmak geçişi, touchcancel.
- **Faaliyet "gerçekleşen" (CLOSE-04, DEC-0058):** son tamamlanmış saat; yalnız plan varsa "plan/tahmini".

### Değişti
- **Yakın görünüm çizim maliyeti (CLOSE-01):** near2400 çizim −%26, stress10k −%21 (SwiftShader A/B); flora zemine gerçek eğri ve normalle oturuyor; ince hava perdesi.

### Düzeltildi
- **Yeni araç tesisten boş çıkınca bekliyordu; organik araçlar beslenmiyordu (CLOSE-02):** kurtarma çağrısı, besleme sapması, gevşek yakıt tamponu (`Colony.looseFuel`); M7 bor 50k araçları 0 km → 13.758 km.
- **Menzil dışı doğrudan hareket emri saatte bir hareket/ikmal arasında gidip geliyordu (CLOSE-06):** artık nedeniyle duruyor.
- **%70–90 HUD'da güvenli alan şeridi çentik altına kayıyordu (CLOSE-01, KI-0063 emülasyon).**
- **Kayıt yüklemede `looseFuel` doğrulanmıyordu (CLOSE-06).**

## [Yayınlanmamış] — F6.3 CONTINUE (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Başlangıç şebekesi (F6.3-01, DEC-0054):** bütün yaşanabilir başlangıç sektörleri t=0'da şebekede; 20k+ başlangıçta %20 yedek santral; şebeke erişim durumu (bağlı/kısa/hasarlı/altyapı gerekli/uzak); otomatik şebeke uzatma (kayıtlı tercih, gerçek maliyet, iptalde iade).
- **Keşif ve ikmal (F6.3-02):** hedef rezervasyonu, menzil dışı hedef için ileri depo önerisi, YZ ileri depo ve uzun menzil revizyonu, stoktan gerçek yakıtla kurtarma, araç başına telemetri ve boşta nedeni.
- **Keşif ekipleri (F6.3-03):** "Keşif ekibi hazırla" (20–50 kişi, 8 sa, besin/sıvı maliyeti), iptal/dağıtma; yakın zoomda iş ve ünite ilerleme çubukları.
- **Kompleks (F6.3-04):** haritada yerleştirme hayaleti, bütün kompleksi yıkma, "Faaliyet" karo etiketleri, eğimde kaide, büyük önizleme.
- **Üniteler (F6.3-05, DEC-0055):** sağ çekmece (gövde akordiyonu, gruplar, filtreler), haritadan hedefleme çubuğu, karodan en erken güvenli bitişle atama; araştırma grafiğinde iki parmak yakınlaştırma.
- **Görsel (F6.3-06/07):** araç malzemesi türün baz elementine göre; eklemli bacak, zar kanat, kanat/nacelle, omurga, dalış dümeni; yakın zeminde yumuşatılmış siluet ve katmanlar; "Renk derecelendirme" ayarı (varsayılan kapalı).

### Düzeltildi
- **YZ araçları yol almıyordu (KI-0060):** M1'de araçlı 0 km koloni 7/12 → 0/12, mahsur araç-saati 839 → 2.
- **Eski binaların görünümü sahiple değişiyordu (KI-0062, DEC-0056).**
- **Seçim kartı üst HUD'un altına taşıyordu (640×360)**; kart ve çekmece üst çubuğun altında kalıp içeride kayıyor.
- **Arka plandan dönüşte yerleşim (KI-0063):** tek birleştirilmiş yerleşim eşitlemesi (yalnız emülasyonda doğrulandı).

## [Yayınlanmamış] — F6.3-ART (geliştirme dalında; dağıtılmadı)

### Eklendi
- **Baz element bina grameri (F6.3-06, DEC-0053):** salon tipi binalar tek parametrik tariften çiziliyor. A/B/C aile gövde planını, baz element (karbon, silisyum, bor, C-Si) çatı, taşıyıcı ve panel dilini veriyor. Deniz tabanında mühürlü kabuk ve kapak. Kart, hayalet ve harita aynı çizici.
- **Kayıtlı yapı sanatı profili:** `BuildingSite.art` inşa anında yazılıyor, sahip değişince korunuyor. Kayıt v11 değişmedi.
- **Kompleks koridoru:** aynı kompleksin bitişik üyeleri düz zeminde alçak koridorla bağlanıyor.

### Değişti
- Kamera en yakın yakınlaştırma 400 → 2400; bina çizim üst sınırı 42 → 96 px.

## [Yayınlanmamış] — F6.2 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **Santraller işçisiz çalışıyordu (F6.2-01):** güneş/jeotermal üretimi artık hizmet işçisi kadrosuyla ölçekleniyor; hizmet işçisi bir kez sayılıyor, önce santraller dolduruluyor. Elle dağılımda santral açığı uyarısı.
- **Aynı kWh iki kez (F6.2-01):** araç şarjı saatlik defterden (fazla, depolanan, deşarj sınırı) ve yalnız kendi bileşeninin bataryalarından; şebekesiz liman enerji vermiyor.
- **Limanda mahsur kalan araç (F6.2-03):** yakıtı liman sektöründe biten araç ikmal sonrası göreve dönüyor (önceden ikmal alıp sonsuza dek "mahsur" kalıyordu).
- **F6.1 raporu düzeltmesi:** iş gücü yumuşatması saatte %5'tir (%20 yazılmıştı).

### Eklendi (oynanış)
- **Kompleks şablonları (F6.2-02):** yaşam (3 konut), bilim (biyolab + teknoloji lab + gözlemevi), maden/sanayi (maden + rafineri + depo); bitişik 3 yuva, sınır/çakışma/eğim denetimi, grup iptali ve tam iade; tamamlanınca tek kompleks.
- **Yedek depo ekibi (F6.2-02):** en yakın depo meşgulse menzildeki sıradaki ulaşılabilir deponun ekibi yürüyerek geliyor.

### Eklendi (arayüz)
- **Araştırma grafiği (F6.2-04):** üç ağaç, Kara/Sucul/Yeraltı/Ortak şeritleri, VE/VEYA kenarları, düğüm durumları, düğümden ayrıntı ve komutlar, yakınlaştırma.
- **İnşa kartları (F6.2-05):** prosedürel yapı resmi, element simgeli maliyet (Fe, Cu…), işçi ve kilit nedeni; kompleks kartları.
- **İşgücü sekmesi (F6.2-05):** 6 kategori çubuk ve ▲●▼ ile ilk görünümde; kısa kategori adı, doluluk yüzdesi çubuğun içinde. İnşa kartında "N işçi".

### Teknik
- Bench: keşfedilen/ölçülen sektör, ikmal seferi, mahsur araç-saati. airsub e2e: her tick katman denetimi, ikmal seferi, faaliyet ortasında UI kaydet/yükle; atlanan tur PASS sayılmıyor.
- Komut `buildComplex`; iş emrine isteğe bağlı `group`/`foot` (kayıt v11 değişmedi).

## [Yayınlanmamış] — F6.1 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **İlk rafine ürün (F6.1-03, KI-0046 kapandı):** hibrit 3k koloni artık ilk rafine ürünü yapıyor (M1: 730 t, ilk 62. saat). Boştaki atölyenin işçi talebi ilk rafineri kapısını tıkamıyor; atölye rafineri yokken çelik/tel yedeği bırakıyor.
- **500k karbon bilim (F6.1-03):** YZ tek havuza kilitlenmiyor; araştırma 11 → 28, laboratuvarlar o4/t1/b1.
- **Biyo-organik YZ araçları (F6.1-03):** biyolab yalnız aracın doğabileceği sektöre kuruluyor; B50k M7: 0 → 2 araç.
- **Araç sınır salınımı (F6.1-05):** hedef sektöre uzak kenardan giren araç sınırda gidip gelip yakıt yakıyordu; artık merkezde duruyor.
- **Hızlı araç menzili (F6.1-05):** uçak saatte birkaç sektör geçtiği için saatlik dönüş denetimi kabaydı; artık her sektör sınırında. Yakıtı biten uçak karaya iniyor ya da hasarlı acil iniş yapıyor; yerde duran uçak acil iniş yapmıyor.
- **Canlı panel formları (F6.1-05):** yerinde yamalama sonrası araç tasarım adı/sınıfı kayboluyordu ("önce bir ad verin"); düzeltildi.
- **Biyolab araç büyütmesi** bilim işçisiyle çalışıyor (6 kategori ayrımı sonrası sanayi işçisi bekliyordu).

### Eklendi (oynanış)
- **Android HUD ölçeği (F6.1-01):** %70–120, kısa ekran katlama, canlı listelerde kaydırma/odak korunuyor, kilitli kamerada pinch+pan.
- **İstihdam (F6.1-02, KI-0027 azaltıldı):** 6 iş kategorisi, yüksek/normal/düşük öncelik (Yaşam paneli ▲●▼), güvenlik tabanı, kapanan binada anında serbest kalma, iş gücü özeti satırı.
- **Keşif menzili (F6.1-05):** tam depo gidiş-dönüş menzilinin ötesindeki hedefler seçilmiyor; açık neden mesajı.

### Teknik
- Kayıt v11, şema 11, protokol 11; v10 → v11 göçü (iş bölme, öncelik, günlük komutları) ve v10 fikstürü.
- Yeni testler: f61android (3), f61labor (8), f61industry (5), f61vehicles (5); yeni e2e: android (42 denetim), airsub (5 denetim).
- Bench: `bench/f61-scenarios-M1|M6|M7.json`.

## [Yayınlanmamış] — F5.1 + F6.0 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **Bilgi sınırı (F5.1-01, KI-0042):** gizli gövdeler artık gönderilmiyor; tespit edilen gövdeler düzeyli izin listesiyle; haritalanmamış kara yüksekliği gönderilmiyor; görüş dışındaki yabancı birim/nüfus/bina bilgisi yok; hata mesajları gizli nesneyi ele vermiyor.
- **Bina oturması (F5.1-02, KI-0045):** her bina kendi yuvasında ve kendi zemininde (sıvıda deniz tabanı) çiziliyor ve seçiliyor; seçim vurgusu arazi profilini izliyor; hava bandı yumuşak pus; ince mülkiyet halkası.
- **Kısa ekran modül şeridi:** Araçlar düğmesi eklenince "Diğer modüller" görünüm dışına taşıyordu; Otomasyon kısa ekranda katlanıyor.

### Eklendi (oynanış)
- **Bina yerleşimi ve kompleksler (F5.1-02):** hayalet önizleme ve yuva seçimi, eğim sınırı, beş kompleks türü ve genişletme indirimi.
- **Depo ağı (F5.1-03):** depo başına ekip kapasitesi, gerçek yürüyüş mesafesi, habitat erişimi, kendi topraklarında feribot/geçit; YZ geçiş teknolojisi ve depo uzatma.
- **Maden damarları (F5.1-04):** ortak rezerv, saatlik debi sınırı, 0/360 bütünlüğü, meteor tortusu, derinlik bandı.
- **Araştırma hızı (F5.1-05):** açık araştırmada yumuşak kapasite, laboratuvar 8 puan/sa, saha ödülleri 12/60, bağışlanan/araştırılan ayrımı.
- **Yerel araçlar (F6.0):**
  - mekanik veya biyo-organik üretim tarzı (pregame);
  - parça kataloğu v1 ve hazır şablonlar;
  - tasarım revizyonları ve görsel tohum;
  - atölye/biyolaboratuvar üretim kuyruğu, iptal iadesi, retrofit;
  - kara, deniz, sualtı ve hava sınıfları;
  - git, devriye, keşif + numune, eve dön, ikmal görevleri;
  - yalnız hareketle yakıt, ayrı güç ve yaşam rezervi;
  - en yakın uygun limanda ikmal ve göreve dönüş;
  - tek sınıflı gruplar;
  - YZ keşif aracı tasarlar, üretir ve keşfe gönderir.
- **Araştırma:** C_VEHICLES eklendi; B_PROPELLANT (sentetik yakıt tarifi) ve C_FLIGHT araştırılabilir. C_LAUNCH ve C_ORBIT F7'ye kilitli.

### Eklendi (arayüz)
- **Araştırma paneli:** sabit başlık ve gezinme, kompakt öncelik seçimi, sayımlar, durum filtresi, önkoşul işaretleri.
- **Araçlar modülü:** Tasarım, Üretim ve Filo sekmeleri; 2.5D araç önizlemesi; kilit nedenleri; ad zarı; JSON dışa ve içe aktarma.
- **Harita:** yakında 2.5D araç modeli, uzakta ikon ve "×N"; seçim kartında görev ve üç rezerv.
- **Ana gezegen kenar oku.**

### Uyumluluk
- Kayıt v10, şema 10, protokol 10.
- v9 → v10 geçişi (site'ler ve damarlar; tek ton taşınmaz) gerçek v9 fikstürüyle testli. v1–v8 zinciri korunur.
- F6.0 alanları isteğe bağlı; ek sürüm artışı yok.

## [Yayınlanmamış] — F5.0 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **KI-0038:** başlangıçta dolu iki batarya; ilk gece enerji açığı yok.
- **KI-0039:** brüt üretim defteri, emir kapasitesi nüfusla, YZ rafineri başlangıcı; 500k YZ ilk saatte rafine ürün.
- **KI-0040:** yeraltı katman portu (pilon); eski kayıtlara uyumluluk pilonu.
- **Bilgi sızıntısı:** analizsiz yatak artık tahmin göstermiyor; keşfedilmemiş gövdeler projeksiyonda sisli; bilinmeyen gövdeye çarpma bildirilmiyor.

### Eklendi (oynanış)
- **Araştırma (F5.0-04):** 3 ağaç, 3 havuz, 33 teknoloji (4 gelecek paketi), 3 paralel proje, kuyruk, duraklat/iptal (tam iade), laboratuvarlar (biyoloji, teknik, gözlemevi), türe göre başlangıç bilgisi, gerçek kilit ve oran etkileri, numune/anomali ödülü.
- **YZ araştırması (F5.0-09):** üç öncelik profili (gezegensel gelişim, gözlem/uzay, yaşam/uyum), profile göre laboratuvar.
- **Keşif (F5.0-06):** kâşif "Keşif + analiz", "Eve dön"; element sembolleri.
- **Göksel keşif (F5.0-07):** gizli gövdeler, uydu silüetleri, gözlemevi taraması, yörünge ölçümü ve bakan yüz haritası.
- **Depo hizmeti (F5.0-08):** inşa menzili, ekip yolu ("ekip yolda").
- **Pregame (F5.0-02):** başlangıç haritası profili (bölge/kısmi/yüzey); yeni oyunda kara/sucul/amfibik.

### Eklendi (arayüz)
- Araştırma paneli ve bilim çipi; C sekmesinde Gökyüzü; bina kartı (dokunarak seçim); Türkçe birim durumu ve katman; koyu açılır listeler; kısa ekranda katlanan modül; isteğe bağlı vinyet.

### Uyumluluk
- Kayıt v9, şema 9, protokol 9; v8 → v9 geçişi (gerçek v8 fikstürüyle testli).

## [Yayınlanmamış] — F4.1 + HUD.1 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **KI-0036:** 500k karasal/amfibik etçil başlangıcı artık merayı tüketmiyor. Meralar sürdürülebilir kapasitede, açık kapalı yetiştirmeyle kapanıyor. f40-s 500k: 30 günde +%8,1, 120 günde YZ +%19–23, yönetimsiz +%11,6.
- **Gece güneşi:** `solarKw` gece negatif üretim veriyordu; artık 0'ın altına inmiyor (KI-0037).
- **Küçük koloni sanayisi (F4.1-02):** 3k koloniler aynı kurallarla rafineriye ulaşıyor (YZ geçici öncelik komutunu kullanıyor; güç kullanıcıları şebekeye yerleşiyor).

### Eklendi (oynanış)
- **F4.1-01 Besin işlevleri:** yabani, mera, açık su kafesi, tarım ve kapalı yetiştirme (`ranch`: işçi, yaşam sıvısı, 3× bakım, taşıma kapasitesi). Türün bağlamına göre tesis adı. YZ marjinal kazançla seçiyor.
- **F4.1-02 İş gücü:** yaşam güvenliği tabanı → geçici öncelik (`boostLabor`, en çok 168 sa) → inşaat ekibi → sanayi. Tür panelinde "Geçici öncelik".
- **F4.1-03 Sıvılar:** akışkan kaydı (faz, erime/kaynama), tank yapısı (ortam/ısıtmalı/basınçlı/kriyojenik profil, hasar, taşma), yakıt rezervi (`setFuelReserve`), F5'e kilitli yakıt tarifleri. Tür panelinde "Sıvılar ve tanklar".
- **F4.1-04:** bölge şablonları (kaydet/önizle/uygula/sil), bölge fırçası, sektör inşa durumu (habitat/alan/enerji), harita katmanları (bölge, şebeke, kaynak araştırması), enerji uyarısı %90/%98 histerezis ve bir günlük sessiz dönem.

### Eklendi (arayüz, HUD.1)
- Koyu antrasit / bronz / fildişi tasarım belirteçleri, yerel SVG simgeler.
- Tek satırlık üst çubuk: kapsam (Yerel/Toplam), Enerji/Madde/Besin/Nüfus düğmeleri ve canlı açılır menüleri, saat, hız (duraklat/1/2/5/10; dar ekranda açılır), tam ekran, Menü (kaydet, yükle, ayarlar, ana gezegen, sistem, geri, geliştirici katmanı, ana menü).
- Sol modül şeridi (İnşa, Ekonomi, Tür, Otomasyon, Harita, Birlikler; Araştırma ve Diplomasi kilitli), tek etkin panel.
- Sağ alt seçim kartı (İnşa, Yakın odak, Ayrıntı); birim hızlı seçimi (sabitle/kaldır, odak).
- Yakın yüzey odağı: sektör serbest alanın %68'inde (ayarla %50), yüzey yukarı bakar, gövdeye kilitli.
- Görünüm ayarları: geliştirici katmanı (FPS/tick, meteor demosu; varsayılan kapalı), arayüz saydamlığı ve ölçeği, yakın odak konumu.
- Etiketler HUD altına çizilmiyor; ×adet etiketleri küçük.
- Mimari stil aileleri A kafes / B katman / C kabuk; eski `fiber` stili A'ya eşleniyor. YZ habitata uygun aile seçiyor.

### Değişti
- Kayıt v8 / şema 8 / protokol 8 (v7 depo sıvı günleri tanka dönüşür).
- Eski bilgi satırı ve emoji düğmeleri kaldırıldı; kaydet/yükle Menü'de.
- Yaşam sıvısı katı depoda tutulmuyor.

## [Yayınlanmamış] — F4.0 (geliştirme dalında; dağıtılmadı)

### Düzeltildi
- **Yaşam saati (F4.0-01):** Tick 0'da saatlik/günlük işlem çalışmıyor; her saat ve gün gerçekten geçtikten sonra bir kez işleniyor. Yarıda kayıt, hız ve duraklatma testli.
- **KI-0026:** YZ yalnızca denetçisi YZ olan devlet için komut üretiyor; devralma ve geri devir yalnız host komutuyla.
- **KI-0030:** "Rastgele uyumlu" ana gezegen yaşanabilir (≥ %50); uyumsuz dünya yalnız "Zorlu" seçimiyle.
- **KI-0029:** 3.000 kişilik bor-amonyak sucul koloni YZ yönetiminde 100+ gün sürdürülebilir.

### Eklendi (oynanış)
- **F4.0-02 Yerel defter:** Malzemeler devlet + gövde kolonisinde; rezerv ayrı ve atomik; depo kapasitesi ve görünür taşma; gövdeler arası ışınlanma yok. v6 global stok toplam korunarak dağıtılıyor.
- **F4.0-03 Kaynaklar:** Yeni metaller (bakır, alüminyum, titanyum…), nadirler kilitli. Tohumlu yüzey/yeraltı yatakları, garanti başlangıç yatağı, kâşifle yatak analizi, tahmin/sis, zamana-işçiye-güce-depoya bağlı madenler, tükenme ayarı (sonlu/uzun/sonsuz).
- **F4.0-04 Tarifler:** Çelik, tel, hafif alaşım, bileşen; ikame girdi, hedef stok, girdi tabanı, durma nedenleri; yıkımda net kayıplı geri kazanım.
- **F4.0-05 Enerji:** Güneş, jeotermal, batarya, dağıtım direği; 0/360 sarmalı şebeke, öncelikli adil kısıntı, batarya; temel yaşam enerjisiz çalışıyor.
- **F4.0-06 İnşa:** İnşa/kazı/yıkım iş emri (önizleme, rezerv, süre, ekip, kuyruk, duraklat/iptal/başa al, hasar); gövde boyutu ve eğime göre sektör kapasitesi.
- **F4.0-07 Bölgeler:** Açı aralığı bölgeleri (sarma, katman, tür, elle/öneri/otomatik, bütçe), toplu yıkım önizlemesi ve kritik onayı.
- **F4.0-08 Mimari:** Dört mimari dil; oyun öncesi seçimi; YZ farklı dil; işleve göre prosedürel biçim, inşaat/hasar/kesinti görseli, üç düzeyli LOD.
- **F4.0-09 Arayüz ve YZ:** Ekonomi paneli (Kaynak/İnşa/Kuyruk/Enerji/Bölge), üst satırda yerel stok, sektör ayrıntısında analiz ve katalog; YZ aynı komutlarla ekonomi kuruyor (strateji: büyüme/koruma/teknik üretim).
- **F4.0-10:** Kayıt v7 / şema 7 / protokol 7; yabancı ekonomi projeksiyonda gizli; host komut doğrulaması testi (bilinmeyen kimlik, taşma, yabancı gövde/sektör, geçersiz katman); ekonomi ve senaryo benchmark'ları; A/B'ye 10.000 binalı stres senaryosu.

### Değişti
- Yakın zoom mimarisi sınırlı sprite önbelleğiyle çiziliyor; şebekesiz sektörler saatte bir hesaplanıyor (10k bina stresinde FPS F3.0 düzeyinde).
- YZ ve inşa önizlemesi çiftliği marjinal verime göre yerleştiriyor.
- Koloni kaybı olayı kaybedilen malzemeyi de kaydediyor; HUD ipucunda bütün kolonilerin toplamı ("nakliye henüz yok").
- Pregame metni: YZ aynı komutlarla ekonomi kuruyor.
- Şema 7, kayıt v7, protokol 7.

### Bilinen
- 500k karasal etçil başlangıcında mera tükeniyor (F3.0'dan kalma, KI-0036).

## [Yayınlanmamış] — F3.0 (geliştirme dalında; dağıtılmadı)

### Eklendi (oynanış)
- **F3.0-01 Nüfus defteri:**
  - Seçilen başlangıç nüfusu (3.000–500.000) aynen kullanılıyor.
  - Oyun öncesinde "Devlet başına / Gezegen toplamı" kapsamı seçilebiliyor. Gezegen toplamında pay 3.000'in altına düşerse oyun başlamıyor ve neden yazılıyor.
  - Her devletin her gövdede ayrı bir kolonisi var: yerel besin ve yaşam sıvısı stoku, sağlık, refah. Stoklar gövdeler arasında ışınlanmıyor.
- **F3.0-02 İş gücü:**
  - Çalışabilir ve bağımlı nüfus ayrı gösteriliyor.
  - Dört iş kategorisi var: besin/sıvı, çıkarım/üretim, inşa/bakım, hizmet/keşif. Her bina işçi istiyor ve üretim dolulukla ölçekleniyor.
  - Dağıtım otomatik, öncelik sıralı ya da elle yapılabiliyor; dağılım saatlik ve yumuşak değişiyor.
  - Üretim sınırlıysa neden yazılıyor: işçi eksik, çözücü yok, habitat uygunsuz, depo dolu.
- **F3.0-03 Sağlık, refah, üreme, kriz:**
  - Refah nedenleriyle listeleniyor ve iş verimini ve üremeyi etkiliyor.
  - Yaşam döngüsü (yavaş / dengeli / hızlı) seçilebiliyor. Büyüme konut ve besinle sınırlı.
  - Etçil ve hepçil türlerde seyrek bir kıtlık krizi var; varsayılan olarak önleniyor ve nötr metinle bildiriliyor.
  - Aşırı hasatta ekoloji uyarısı veriliyor.
- **F3.0-04 Ekoloji:**
  - Biyom, toprak ve fauna stoku eklendi.
  - Her sektörde hasat modu seçilebiliyor: sürdürülebilir, agresif, koruma, restorasyon.
  - Aşırı hasat çölleşmeye yol açıyor; restorasyon iş gücüyle toprağı yavaşça geri kazandırıyor.
  - Besin yolu metabolizmaya, beslenmeye, habitata ve çözücüye göre farklı.
- **F3.0-05 Stratejik kimlik:** Oyun öncesi özeti, gerçek tablolardan en çok 3 güçlü ve 3 zayıf yön gösteriyor.
- **F3.0-06 Hava:**
  - Deterministik bölgesel hava var; atmosfersiz dünyada hava yok. Yağış gezegenin kendi sıvısından oluyor.
  - Hava ışık, yenilenme ve iş verimini hafifçe etkiliyor.
  - Yakın zoomda bulut, sis, toz ve yağış görülüyor. Bozulmuş toprak tonlu çiziliyor, avlanmış bölgede hayvan görünmüyor.
- **F3.0-07 YZ ve adlar:**
  - YZ devletleri aynı komutlarla seyrek ve bütçeli kararlar veriyor: iş, hasat, pompa/çiftlik/konut, keşif.
  - Tür ve şablon adının yanında klavyeyi açmayan bir zar var.
  - Ad sicili adları normalleştiriyor; YZ adları tekrarlanmıyor. Eski kayıttaki ad çakışması yeniden adlandırılmadan uyarı olarak gösteriliyor.
- **F3.0-08 Arayüz:**
  - HUD'daki 👥 düğmesi ya da yaşam satırı, kompakt bir "Nüfus / Yaşam" paneli açıyor. Panelde koloni seçimi, sayılar, iş dağılımı denetimleri, kriz politikası ve ekoloji özeti var.
  - Sektör ayrıntısında biyom, toprak, fauna, hava ve hasat modu düğmeleri var.

### Değişti
- Şema 6, kayıt v6, protokol 6, tür şablonu v3.
  - v5 kayıtlarda stoklar kolonilere toplam korunarak bölünüyor. Klasik (`life: null`) kayıtlar dönüştürülmüyor.
- Başlangıçtaki çiftlik sayısı, sektör başına bir yerine toplam ihtiyaca göre hesaplanıyor.

### Düzeltildi
- Amfibik türler artık derin deniz tabanında değil, kara ve sığ kıyıda başlıyor. Önceden 30 günde nüfusun yaklaşık üçte ikisi kayboluyordu.
- Dar ekranda HUD iki satıra kaydığında Nüfus/Yaşam paneli üst düğmelerin üstüne açılıyordu. Panel artık HUD'un altında açılıyor.
- Oyun öncesinde nüfus alanına sınır dışı bir sayı yazılınca değer kırpılıyor ve bu bir notla bildiriliyor.

### Bilinen sınırlar
- Gerçek Android testi yok (KI-0001). Denge değerleri oyun testi görmedi (KI-0029).
- İş gücü sektör değil gövde düzeyinde (KI-0027).
- YZ çok oyunculu devirde komut vermeye devam edebilir (KI-0026).
- Türe hiç uymayan "rastgele" ana gezegende başlangıç sürdürülemez. Oyun öncesi "çok zor" uyarısı gösteriyor ama başlatmayı engellemiyor (KI-0030).

## [Yayınlanmamış] — F2.1 (geliştirme dalında; dağıtılmadı)

### Eklendi (oynanış)
- **F2.1-07 Ana menü:** "GENESIS" yazısı ve yavaş dönen engebeli gezegen arka planı.
  - Yeni Oyun ve Ayarlar (kalite, çözünürlük sınırı) var.
  - Devam Et yalnızca kayıt varsa etkin; yoksa "kayıt yok" yazıyor.
  - Çok Oyunculu "henüz mevcut değil" olarak devre dışı. Tam ekran düğmesi var.
  - `seed=` bağlantıları eskisi gibi oyunu doğrudan başlatıyor.
- **F2.1-07 Oyun öncesi üç sütun:**
  - Solda Biyoloji / Anatomi / Özellikler / Gezegen sekmeleri ve simgeli kartlar.
  - Ortada canlı, döndürülebilir tür önizlemesi; dur, yürü, yüz ve uç örnekleri.
  - Sağda dünya önizlemesi; yaşanabilirlik, °C, yerçekimi, besin ve risk özeti.
  - Kaydet/Yükle, Baştan/Önceki (geri al) ve Başlat düğmeleri.
  - Menüye dönünce tasarım korunuyor.
- **F2.1-01 Tür modeli v2:**
  - Baz ve çözücünün ölçülebilir avantajları ve bedelleri var.
  - Heterotroflar için otçul / etçil / hepçil seçimi var.
  - Dört gövde planında sınırlı organ sayıları: göz, kol, bacak, yüzgeç, kanat, dokunaç.
  - Boyut, baş, duyu, tutucu, örtü ve kuyruk seçilebiliyor.
  - Sucul tür karaya çıkamıyor. Kara için bacak veya dokunaç, sıvı için yüzgeç, dokunaç veya yüzgeçli kuyruk gerekiyor.
  - Şablon sürümü 2; eski şablonlar dönüştürülüyor.
- **F2.1-02 Prosedürel canlı:** Kodla çizilen 2.5D canlıda baza göre malzeme (silisyum plaka/kristal, bor lif) ve çözücü/habitat/sıcaklığa göre renk var. Hareket döngüleri de var. Oyunda yakın zoomda birimler türün siluetiyle görünüyor.
- **F2.1-05 Biyosfer:** Sektör başına yerli bitki örtüsü var. Yakın zoomda bitki aileleri (ağaç, çalı, su altı, mantar, mineral) ve bölgesel hayvanlar görünüyor; yalnızca bilinen yerlerde.
- **F2.1-06 Tarımsal başlangıç:**
  - Yeni oyunda demo uçak/uydu yok. Başlangıçta konut, çiftlik, yaşam sıvısı pompası, depo, yönetim, maden, atölye; iki kara birimi ve bir keşif birimi var.
  - Besin ve türün kendi yaşam sıvısı saatlik üretilip tüketiliyor. Eksiklik sağlığı ve nüfusu düşürüyor; arz dönünce toparlanıyor.
  - "Keşfet" emri birimi en yakın bilinmeyen erişilebilir bölgeye götürüyor. Bilinmeyen sektörler karartılıyor.
- **F2.1-03 Arazi:** Yakın zoomda gezegen kenarı dağları, vadileri, kıyıları ve kalıcı kraterleri gösteriyor. Bilinen denizlerde deniz tabanı kesiti var. Birimler ve binalar zemine oturuyor.
- **F2.1-04 Kamera:**
  - Çift dokunma gövdeyi kilitliyor; görünen yüzey açısı korunuyor.
  - Gövdenin yakınında sürükleme döndürüyor; uzakta kilidi bırakıp kaydırıyor.
  - Pinch ve tekerlek açıyı koruyor. Alt çubukta kilit düğmesi var.

### Değişti
- Kayıt v5, şema 5, protokol 5. F2.0 (v4) ve daha eski kayıtlar açık migrasyonla aynen devam ediyor: besin döngüsü ve sis kapalı, bedava stok yok.

### Düzeltildi
- YZ türleri artık ana gezegenle aynı uyum kurallarıyla yerleştiriliyor (F2.0 incelemesi).
- Ad, tohum veya nüfus alanına yazıp hemen bir karta tıklayınca tıklama kayboluyordu.
- F2.1-08: Kamera kilidi altında gövde aydınlatması sürekli yeniden üretiliyordu (emülasyonda 10× meteorda çizim 17 ms). Aydınlatma artık 3° adımlı, çeyrek çözünürlüklü önbellekten çiziliyor (TR-023).

## [Yayınlanmamış] — F2.0 (geliştiriliyor)

### Eklendi (oynanış)
- F2.0-01: Gezegenler ve asteroitler artık saat yönünde veya tersine dönebiliyor; yön tohumdan deterministik seçiliyor. Uydular yörüngelerine kilitli kalıyor. Ayrıntı panelinde dönüş yönü yazıyor.
  - Kayıt sürümü 3: eski kayıtlar açık migrasyonla mevcut yönü (+1) koruyor ve aynen devam ediyor (F1.0 ve F0 kayıtlarıyla testli).
  - Protokol 3.
- F2.0-03..05: Tür modeli. Biyokimya (karbon; silisyum, melez, bor spekülatif), çözücü, metabolizma, yaşam alanı, beş anatomi yuvası ve puan bütçeli pasif özellikler. Türün hızı, inşa yeri ve maliyeti, kazı maliyeti ve çarpma kayıpları oyunu etkiliyor.
  - Ana gezegen türe göre üretiliyor: metan türü ~100 K, formamid türü ~330 K dünyada başlıyor. Denizler türün sıvısıyla, yerli yaşam türün biyokimyasıyla renkleniyor.
  - YZ türleri tohumdan, yaşayabilecekleri gövdelerde üretiliyor; yaşanamaz başlangıç yok.
  - Kayıt sürümü 4 ve protokol 4. Eski F0 ve F1.0 kayıtları açık migrasyonla aynen devam ediyor.
- F2.0-06: Tür şablonları cihazda kaydedilip yüklenebiliyor; bozuk şablon gerekçesiyle reddediliyor.
- F2.0-07: Oyun öncesi tür editörü (Biyoloji, Anatomi, Özellikler, Dünya). Ana gezegen önizlemesi, dönüş yönü oku ve açıklaması, yaşanabilirlik/besin/risk/zorluk özeti. Yaşanamaz dünya ikinci onayla başlatılıyor. URL'de `seed` varsa oyun eskisi gibi doğrudan başlıyor.
- Ayrıntı panelinde gövde iklimi (sıcaklık, basınç, ışık, denizler, bilinen yaşam) gösteriliyor; inşa düğmeleri türün kurallarını ve maliyetini kullanıyor.

### Değişti
- F2.0-02 (KI-0020): Bir çarpma artık gezegen dokusunu baştan üretmiyor, yalnızca etkilenen bölgeyi yamalıyor. Sonuç tam üretimle piksel piksel aynı (testli). Bulutlar çarpmayla yenilenmiyor. Doku üretimi küçük adımlara bölündü, kare bütçesi yavaş CPU'da da korunuyor.
  - Emülasyonda (CPU 4×, aynı 60 çarpma) 10,4'ten 18,6 FPS'e çıkıldı; F0 23,6 FPS.
  - Çarpmasız çizim maliyeti değişmedi; KI-0020 açık kalıyor (TR-017, DEC-0019).

### Düzeltildi
- Hasarı tavandaki bir sektörde yalnızca yükseklik değiştiğinde gezegen dokusu yenilenmiyordu (F1.0'dan kalma).

### Eklendi
- F2.0-00: DESIGN_ADDENDUM_07..14, DESIGN_DISCIPLINARY_RESEARCH, DESIGN_NONLINEAR_PROGRESSION ve ROADMAP_PRIORITY_V2 main'den dosya olarak alındı (merge yok; main'deki eski STATUS alınmadı). 23 yeni GEN kimliği MASTER_DESIGN §2.5, ROADMAP ve STATUS'a işlendi (toplam 64). Paket talimatı docs/prompts/F2.0.md olarak kaydedildi. F2.0-00..08 görev blokları ve DEC-0018 eklendi. ROADMAP_PRIORITY_V2'ye dal uzlaştırması eklendi.

## [Yayınlanmamış] — F1.0 (aday; dağıtım onay bekliyor)

### Eklendi
- F1.0-00: DESIGN_ADDENDUM_01..06 ve F1.0 talimatı main'den dosya olarak alındı (merge yok). 41 GEN kimliği bağımlılıkları ve BEKLİYOR durumuyla MASTER_DESIGN §2.5, ROADMAP ve STATUS'a işlendi. Çakışma çözümleri MASTER_DESIGN §2.7 ve DEC-0012'de. F1.0-00..06 görev blokları eklendi. Kullanıcının F0 saha kanıtı TR-010'a yazıldı. KI-0014..0017 eklendi. Belge testi GEN kapsamasını ve F1.0 durum eşleşmesini denetliyor.

### Düzeltildi
- F1.0-01: Tuval gerilmesi (KI-0014). Arka bellek ve kamera artık tuvalin ölçülen CSS kutusundan boyutlanıyor; CSS `100dvh` kullanıyor; işaretçi koordinatları kutuya göre hesaplanıyor.

### Eklendi (F1.0-01)
- ⛶ tam ekran düğmesi: giriş/çıkış durumu ve webkit yedeği. Reddedildiğinde veya desteklenmediğinde PWA kurulum rehberi ve `beforeinstallprompt` düğmesi.
- Kompakt tek satırlık HUD.
- `e2e/aspect.mjs` (kalibrasyon dairesiyle en-boy ölçümü), `e2e/viewport.e2e.mjs` (20 kontrol), `tests/viewport.test.ts` (10 test).

### Değişti / Eklendi (F1.0-02)
- Dilimli ("pizza") gezegen yüzeyi kaldırıldı. Yerine deterministik, önbellekli prosedürel dokular geldi: kıtalar, sıvı, adalar, dağlar, çöller, buz, bulutlar, havasız uydu regoliti, gaz devi bantları ve fırtınası. Kenarda sektör otoritesi korunuyor.
- Krater ve sektör hasarı artık dokunun parçası.
- Seçim, kenarda kısa bir yay olarak gösteriliyor; merkezden kenara üçgen yok.
- İsteğe bağlı sektör ızgarası (hata ayıklama).
- ⚙ görünüm ayarları: kalite, DPR sınırı, ızgara, performans paneli. ⏱ düğmesi bu panele taşındı.
- `tests/terrain.test.ts` (8), `e2e/art.e2e.mjs` (10 kontrol).

### Eklendi / Değişti (F1.0-03)
- Katman seçici (sağ alt): Yüzey, Yeraltı, Yörünge ve ✂ Kesit.
  - Yeraltı görünümü yuva hücrelerini ve gömülü katman çizgisini yalnızca oyuncunun kendi sektörlerinde gösterir; diğer sektörler bilinmiyor taramasıyla çizilir.
  - Yörünge görünümü yüzeyi karartır, binaları ve yüzey birimlerini gizler.
  - Kesit yalnızca istenince açılır; manto ve çekirdek şematiktir.
- Binalar zoom'a göre gösterilir: uzakta gizli, orta zoom'da sektör başına tek işaret, yakında türüne göre şekilli glif ve ×N.
- Yeraltı yuvası prototipi:
  - `excavate` komutu (30 t demir + 60 t silikat) ve `build` için `layer: 'underground'`.
  - Yuvalar çarpmada çöker.
  - Ayrıntı panelinde "Kazı yap", yeraltı inşa düğmeleri ve yuva bilgisi.
- **Sürüm artışları:** durum şeması 2, kayıt v2 (gerçek v1→v2 migrasyonu), protokol v2. Yeraltı alanları snapshot'ta başkalarına gizli (DEC-0015).
- `tests/underground.test.ts` (8), `tests/layers.test.ts` (5), F0 koduyla üretilmiş v1 kayıt fikstürü, 14 yeni e2e kontrolü.

### Eklendi (F1.0-04)
- ⌂, ☉ ve çift dokunuş için yumuşak kamera uçuşları (650 ms). Uçuş hareketli hedefte biter, kullanıcı girdisi uçuşu keser, azaltılmış hareket tercihinde geçiş anlıktır (DEC-0016).
- Krater, gece/gündüz ve ölçek ayrımı için `tests/living.test.ts` (6) ve 3 yeni e2e kontrolü.

### Eklendi / Değişti (F1.0-05)
- Otomatik grafik kalitesi (varsayılan): yavaş karelerde bir kez düşük kaliteye geçer ve bildirim gösterir. Elle seçilen kalite korunur. ⚙ panelinde Otomatik / Yüksek / Düşük seçenekleri var.
- Aydınlatma gradyanları gövde başına önbellekli bir sprite'ta (DEC-0017).
- Performans betiği:
  - duraklatma, 2×, açık yüksek/düşük kalite senaryoları;
  - JS heap ve doku belleği;
  - ısınmada doku üretiminin bitmesini bekleme.
- Node benchmark'ına doku üretim süreleri eklendi.
- Yeni testler: 1 birim testi (sprite önbelleği), 4 e2e kontrolü (sprite, otomatik kalite).
- Ölçüm ve regresyon raporu TR-015; bilinen sorun KI-0020.

### Teslimat (F1.0-06)
- Temiz `npm ci && npm run build`.
- `docs/screenshots/F1.0/` altında 11 ekran görüntüsü (emülasyon).
- STATUS'a eklendi: Render build ayarları, aday dal ve Android kabul listesi.
- MASTER_DESIGN §9 F1.0 sunumuyla güncellendi (sürüm 0.3); README'deki kontroller güncellendi.
- Main'e merge yapılmadı; Render canlı sürümü değişmedi.

## FOUNDATION.0

### Eklendi
- F0-02: TypeScript 6.0.3 / Vite 8.4.4 / Vitest 5.1.2 / ESLint 10.17 projesi; deterministik olmayan API'leri simülasyonda yasaklayan lint kuralları; PWA kabuğu (manifest, service worker, ikonlar); README; belge senkronizasyon testi.
- F0-09: Playwright performans betiği (masaüstü, CPU yavaşlatmalı Pixel 7 emülasyonu, DPR 1 tanı senaryosu), Node simülasyon benchmark'ı (`npm run bench`), ölçüm sonuçları (JSON) ve TEST_REPORT tabloları.
- F0-06: Canvas 2D renderer (dönen kutupsal yüzey, küresel gölgelendirme, sahiplik halkası, kraterler, gruplanmış bina simgeleri, kara/hava/uydu birimleri, meteor izleri, çarpma parlamaları), görsel ölçek eşlemesi, kamera (takip, çapalı yakınlaştırma), DOM'dan bağımsız jest tanıyıcı (kaydırma, iki parmakla yakınlaştırma, uzun basma, dokunma, çift dokunma), seçim (pick), HUD (hız/duraklatma, kaydet/yükle, demo meteoru), ayrıntı/bağlam paneli ve komut düğmeleri, Playwright UI e2e betiği.
- F0-08: `src/net`: protokol v1, yetkili `Host` (issuer bağlama, erken ve uygulama anı doğrulaması, hız izin politikası, izleyiciye göre filtrelenmiş ve hash'li snapshot'lar), `Client` (eski ve bozuk snapshot'ları atma), gecikme ve jitter destekli olay güdümlü `LoopbackNetwork`.
- F0-07: süpürülmüş meteor çarpışması (stabil kök + Newton inceltmesi), çarpma/airburst/emilme/yıldız türleri, çadır fonksiyonlu yerel hasar, kalıcı kraterler, kütle korunumlu birikinti defteri, gömülü yatakların açığa çıkması, tek seferlik uygulama koruması, tohumlu rastgele meteor üreticisi, `aimedMeteor` yardımcısı.
- F0-05: koordinat modeli testleri (sarma, dönen yüzey, katman çerçeveleri, irtifa bantları, 1/2/3 yıldızlı yörüngeler).
- F0-04: `genesis-save` v1 biçimi (kanonik JSON ve bütünlük hash'i), migrasyon zinciri, yapısal durum doğrulaması, localStorage yuvaları.
- F0-03: komut doğrulama ve uygulama (`moveUnit`, `build`, `extract`, `spawnMeteor`), sabit tick `step()`, `Session` (komut kuyruğu ve günlüğü), `replay`, birim hareketi (okyanusta takılma gerekçesiyle), `FixedStepClock` (duraklatma/hız, tamsayı muhasebe).
- Simülasyon yapı taşları (testleri F0-03'te tamamlanacak): `dmath`, `rng` (sfc32), `sha256`, `canonical`, `types`, `orbit`, `coords`, `worldgen`.
- F0-01: MASTER_DESIGN, ROADMAP, CHANGELOG, KNOWN_ISSUES, TEST_REPORT, DECISIONS oluşturuldu; STATUS genişletildi.

### Notlar
- `main` @ a7532b0'daki DESIGN_ADDENDUM_01 kayda alındı (DEC-0011); uygulanmadı ve merge edilmedi.

### Commit'ler (claude/inspiring-archimedes-ote1wf)
ea5a594 F0-01 · af31876 F0-02 · 6ea43ef F0-03 · 8e3f4ac F0-04 · 20eac3e F0-05 · 841131e F0-07 · fd3253b F0-08 · e6e47d0 F0-06 · c587175 F0-09

## Önceki
- 745fd31 FOUNDATION.0 talimatı eklendi.
- 1904965 İlk STATUS kaydı.
