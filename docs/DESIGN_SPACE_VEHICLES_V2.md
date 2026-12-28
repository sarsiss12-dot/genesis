# GENESIS — Uzay araçları, görevler ve ulaşım mimarisi (V2)
Tarih: 2026-12-28 · Durum: TASARIM / uygulama ve doğrulama bekliyor.
Taban: codex/uzay-arac-1 @ 87fb7cd; UZAY-ARAÇ-1 raporu, DEC-0128–0136, KI-0083, GEN-SPACE-01–10, GEN-FLEET-01–02, GEN-BLD-02/03, VDES-05, AST-01–04. Mevcut öncelik planı ve ayrıntılı görevler silinmez. Bu belge sonraki paketlere tasarım sözleşmesi; hiçbir yeni iş tamamlandı sayılmaz.

## 1. Tasarım ilkeleri
- Uzay yolculuğu tek yıldız sistemi içinde, analitik/sonlu itki yaklaşımıyla; mevcut simülasyonu yeniden yazma yok. Gemi anlık hedefe ışınlanmaz. Otomatik görev en kolay yol, ileri manevra isteğe bağlı.
- Araç türü sabit sınıf ağacı değil, **gövde + donanım + görev şablonu + işletme ortamı**. Mekanik ve biyoorganik ayrı, ileride hibrit; sucul/amfibik/karasal habitat ile üretim tarzı bağımsızdır. Yeni parça/işlev araştırılır; yüzde buff yok. Birimler gerçek fiziksel üretim, stok ve yolculukla meydana gelir.
- Tek araç her işte üstün olmasın. Erken düşük maliyetli, uzayda kalıcı, yüzey erişimli, uzun menzilli ve ağır lojistik tasarımlar arasında ilişki kurulsun; erken sonda ücretsiz dönüşle zorlanmasın.
- Atmosferik uçak ve uzay aracı ayrı sınıf; ileri hava taşıyıcıları taşıma yapabilir ancak her uçak uzaya çıkamaz. Dünyanın yerçekimi, bilinen atmosfer/sıcaklık/sıvı yüzey, çevresel uyum, tesis ve tasarım birlikte belirler.
- İlk keşif→uydu→asteroit→ilk karakol→düzenli ikmal, sektör ölçekli çekirdek oynanış. Gerçekçi ayrıntı yalnız karar değeri taşıyorsa. Mürettebat/biyolojik rezervler grup halinde; tek tek astronot yönetimi zorunlu değil.

## 2. Görev şablonları
Şablon herhangi bir modüle bedava yetenek vermez; gereksinimler karşılanıyorsa özel tasarım birden fazla görevi yerine getirir. Başlangıç kataloğu az, bağımlılıklar açıldıkça eklenir. Tarihsel dönem/çağ şartı yok.
| Görev | Asıl iş | Özellik / sınır | Gerekli donanım veya altyapı | Paket |
|---|---|---|---|---|
| Mikro kapsül | Tek yönlü hafif yük / sensör | Ucuz, dış fırlatıcıya bağımlı, düşük yük; mürettebatsız, garantili iniş/dönüş yok | Uyumlu kapsül, kontrol, enerji ve uygun yörünge itki modülü | 1.1 |
| Yörünge sondası | Uyduları, gezegenleri uzaktan gözlemek | Hafif ve uzun süreli; iniş zorunlu değil | Sensör, iletişim, enerji, yörünge itki | 1.1 |
| İniş sondası | Hedef yüzeyi ölçme/numune | Tek yönlü ucuz tasarım mümkün; güvenli iniş şartı, geri dönüş ayrı | İniş ayakları/şamandıra, hedefe uygun koruma, yeterli itki/enerji | 1.1 |
| Yüzey-yörünge mekiği / iniş gemisi | Mürettebat, küçük yük taşıma; tekrar kalkma | Yük ve yerçekimi arttıkça maliyet artar; her dünyaya inemez | Kabin ve yaşam desteği, kalkış itkisi, iniş sistemi, tesis veya uygun yüzey | 1.1+KOLONİ |
| Yörünge kargo gemisi | İstasyon ve araçlar arası tonaj | Büyük taşıma kapasitesi, yüzeye inme zorunluluğu yok; yüksek dolulukta rota değişir | Kargo bölmeleri, uygun yanaşma, itici, enerji | LOJİSTİK |
| Derin uzay araştırma gemisi | Uzak hedefler ve uzun görev | Uzun görev süresi, düşük/orta faydalı yük; geri dönüş opsiyonel | Gelişmiş sensör, uzun süre enerji, veri aktarımı, varsa yaşam desteği | AST/KOLONİ sonrası |
| Asteroit madencisi | Tarama, sabitlenme, kazı, numune/yük | Düşük çekimde etkin; kargo ve enerji kısıtlı; yüksek çekimli gezegene kendi başına inmek zorunda değil | Anchor/sabitleme, sondaj, kargo, gerekirse ayrıştırma | AST |
| Koloni kapsülü/gemisi | Nüfus, yaşam kiti, başlatma malzemesi | Hedefe özgü tek yönlü veya tekrar kullanılan; otomatik koloni oluşturmaz | Uygun yaşam desteği, iskan kiti, gerçek yük, iniş veya aktarma | KOLONİ |
| Tanker | Fiziksel yakıt ikmali | Yakıt uyumu ve yakın buluşma şartı, sınırsız üretim yok | Depolar, aktarım ve yanaşma | LOJİSTİK |
| Servis/kurtarma çekicisi | Mahsur araç, onarım, enkaz, çekme | Kurtarılan toplam kütle ve yakıta bağlı; yapamadığı çekişi göster | Bağlantı/kıskaç, servis modülü, yeterli itki | LOJİSTİK |
| Yolcu gemisi | Göç, turizm, sefer | Yaşam desteği, güvenli rota, süre; seferler fiziksel | Kabin, yaşam desteği, otomasyon | KOLONİ/LOJİSTİK |
| Yörünge ana gemisi / modüler büyük taşıyıcı | Çoklu görev, küçük araçları taşıma | Yeryüzünden tek parça fırlatma gerektirmez; büyük yapı, bakım ve liman gerektirir | Yörünge tersanesi, modüler bağlantı, hangar, güç ve stok | YÖRÜNGE-ALTYAPI |
| Askeri keşif/önleme/eskort/kuşatma | Özel görev ve savunma | Sivil çekirdeğe bağımlı; her savaş gemisi yüzeye inemez | Sensörler, koruma, göreve uygun savaş modülleri, ikmal | SAVAŞ; şimdi uygulama yok |

## 3. Modüler araç tasarımı ve özellikler
Sınırlı, tekrar kullanılabilir parça aileleri; mevcut editör ve tasarım/üretim hattı korunur.
- Gövde: kapsül, hafif, basınçlı, yük, ağır/modüler (organik gövde eşdeğerleri). Yuvada işlev, fiziksel bağlantı, çakışma testi, görsel ağırlık merkezi/uyum uyarısı.
- Hareket: yüzey kalkış motoru, yörünge/transfer motoru, hassas manevra/iniş. Motor sınıfı ile itici depoları uyumlu. Önerilen ileri aileler: yüksek itişli kısa görev, ekonomik düşük itişli elektrikli uzun transfer, organik kas/atım ve kimyasal eşdeğer, ileri reaktör destekli. Hiçbiri otomatik tüm koşullarda çalışmaz; yavaş ekonomik motor yüzey kalkış motoru değildir.
- Enerji: batarya, güneş paneli/biyolojik ışık toplayıcı, ileride reaktör veya organik metabolizma. Güç tüketimi motor, sensör, yaşam desteği ve servislerden gelir. Gölge/uzaklık, rezerv, görev süresi açık. Enerji, itici ve yaşam çözücüsü ayrı stoklar; biyolojik yakıt bedava değil.
- Yük, görev: kargo, kabin, bilim sensörü, numune/sondaj, koloni kiti, aktarım bağlantısı, servis/hangar. İniş ayağı, şamandıra, ısı/kimya kalkanı, paraşüt veya kontrollü iniş donanımı hedef ortamına uygun. Uyumsuz özellik araştırma ile açılır ve gerçek yeni üretim/retrofit ister; mevcut uçuşta bedava değişmez.
- Gösterilecek ana değerler: boş ve yüklü kütle, faydalı yük, kalkış uygunluğu, mevcut/planlanan delta-v ve güvenlik rezervi; enerji ömrü, mürettebat/yük kapasitesi, yaşam süresi, iniş uyumu, maliyet/üretim süresi, iniş sonrası kalkış ve dönüş uygunluğu. İleri panelde itki, parça dayanımı, sıcaklık/atmosfer sınırı, yakıt cinsi. Basit yeşil/sarı/kırmızı; renk tek işaret değil, gerekçe ve çözüm.
- Şablon seçildiğinde hedef/dünya/gerçek bilinen araştırma/depoya göre uygulanabilir öneri. Şablonun vaat ettiği rolü ölçümler doğrulamalı; "yörünge sondası" ile "iniş sondası" ayrı. Kaydedilmiş tasarımlar isim zarına, varyantlara, maliyet ve gerçek build snapshot'a sahip. Bir görev için tasarım seçmek zorunlu editör dersi değildir.
- Ölçek: küçük kapsül→orta mekik→büyük taşıyıcı→istasyon montajı. Büyük gemiler için kütle/üretim/bağlantı sınırlarını fiziksel doğrula; tek bir dev parça ile ücretsiz genişleme yok.

## 4. Mekanik, biyoorganik, hibrit
| Boyut | Mekanik | Biyoorganik |
|---|---|---|
| Üretim | metal, alaşım, elektronik, atölye | biyokütle, çözücü, besin, organ yetiştirme/laboratuvar |
| İyi olduğu görevler | ağır yük, tekrar kullanılan standart parçalar, uzun/öngörülebilir sefer | ucuz hafif erken keşif, uygun çevre, biyolojik fırlatıcı, ileride kendini onarma |
| Sınırlama | karmaşık malzeme zinciri, enerji, servis, yıpranma | büyüme süresi, beslenme/yaşam rezervi, çevresel hassasiyet, ağır taşıma/uzun karanlık görev |
| Görsel | motor, tank, panel, mekanik modül, küçük animasyon | kabuk, organ, ışık toplayıcı, böceksi/hayvansı form; küçük nabız/solunum/itki animasyonu |
Mekanik her görevde daha iyi, biyoorganik yalnız kozmetik veya dezavantaj olmamalı. Bio başlangıç sonda maliyeti ve bekleme süresi uygun doğal dünyada avantajlı; iniş aracı yapılabilir olmalı, eski template'nin yakıt vaadi düzeltilir. İleri biyoorganik ağır ve uzun süreli araçlar farklı parçalarla mümkün; sınırsız rejenerasyon yok, onarım gerçek besin/biokütle, zaman ve uygun ortam ister. Hibrit (ileride): iki araştırma hattı ve gerçek uyum arayüzleriyle; bedava en iyi parçaların birleşimi yok. Türün başlangıç biyokimyası uyumlu organik tarifleri belirler; her gezegen için aynı araştırmayı tekrarlatma yok.

## 5. Yüzeyden uzaya fırlatma
Fırlatma yöntemi gemi rolünden ayrıdır, e.g. uygun kapsül farklı fırlatıcıları kullanabilir. Mevcut dört yöntemi değiştirme yerine dengele, ardından gerçek ihtiyacı olan yeni yöntemler.
| Yöntem | Farklı karar ve maliyet | Sınır / avantaj | Durum |
|---|---|---|---|
| Normal roket rampası | Araç kendi motoru ve yakıtı, tesisten servis | Esnek, ağır/mürettebatlı mümkün; yüksek kalkış bedeli | Mevcut |
| Basınçlı kapsül rampası / top tipi | Harici fırlatma, küçük sağlam kapsül | Düşük tesis maliyeti, hafif insansız yük; gemi yörüngeyi tamamlamalı | Mevcut |
| Elektromanyetik kütle sürücü (rail/coil temalı) | Ağır tesis, güç şebekesi, ileri malzeme, hazırlık | Sık uygun yük seferi için avantaj; ani ivmeye hassas yük/mürettebat sınırlı, çevreye uygun altyapı | Mevcut; nadirliği koru, AST sonrası tekrar dengele |
| Biyoorganik tendon/spor fırlatıcısı | Büyütülmüş organik tesis, biyokütle, iyileşme/dolum süresi | Az metal, küçük ve hafif uyumlu yük, düşük sefer sıklığı, canlı yük ancak uygun ileri koruma | Mevcut |
| Hidrotermal/geyzer destekli yüzey kompleksi | Yerel jeotermal enerji, sucul/uygun dünya için fiziksel tesis | Sualtı medeniyetine bağımsız yol avantajı; doğal geyzer tek başına uzaya göndermez | AST/KOLONİ sonrası; açık UZA1-07 |
| Yüzer rampa | Sucul tür için erişilebilir yüzer altyapı | Sıvı üstünde iniş/sonraki kalkış gerekli tesis ve uyum; sıvıda motorla kendiliğinden kalkış yok | Mevcut temel, uygunluk testi 1.1 |
| Hava taşıyıcısı | Atmosferdeki uygun taşıyıcı ayrı araca ilk aşamada yardımcı | Atmosfer şartı, hafif görev, kendi yörünge motoru halen gerekir | İleri paket |
| Yeniden kullanılabilir fırlatıcı/kademe | İlk maliyet, yakıt, fiziksel geri kazanım ve bakım | Çok seferde avantaj; kaybolan kademe otomatik dönmez | İleri paket |
| Uzay asansörü / yörünge transfer bağı | Büyük sabit altyapı ve bakım, hedefe özgü, gerçek bağlantı | Sık kargo için avantaj; her gezegen uygun değil; erken oyunda yok | Megayapılar |
Fırlatma uygunluğu kütle, yük türü, ivme toleransı (oyun içi sınıf), gezegen/atmosfer, itki, hazırlık, gerçek tesis-stok-güç, bilgiye göre hesaplanır. Araç tek başına yörüngeye yetmiyorsa harici fırlatıcı da uygun yörünge tamamlayıcı ister; başarısız kalkış = tamamlandı değil. Kullanıcı yöntemleri aynı hedef ve yük için maliyet/ETA/yakıt rezerviyle karşılaştırır. İleri elektromanyetik tesis erken uzay için zorunlu değil; makul tarif alternatifleri AST erişimiyle ölçülecek, şimdilik her dünyaya bedava ileri alaşım yok.

## 6. Uçuş, transfer, iniş ve dönüş
Durum zinciri: TASARIM → ÜRETİM → TESİSE TAŞIMA → HAZIRLIK → KALKIŞ → PARK/YOL YÖRÜNGESİ → TRANSFER/SÜZÜLME → HEDEF YAKALAMA veya YAKIN GEÇİŞ → İNİŞ/BAĞLANMA ya da YÖRÜNGEDE GÖREV → BOŞALTMA/İKMAL → gerekiyorsa TEKRAR KALKIŞ/DÖNÜŞ. Kaza, mahsur, imdat, enkaz ve kayıt tutma ayrı durumlar.
- Oyun zamanı akarken hedef hareketi; rota penceresi, maliyet ve varış öngörüsü. Otomatik güvenli/ekonomik/hızlı seçenek; isteğe bağlı çok düğümlü plan ve iptal. Plan yalnız bilinen veri; hedef bilgi eksikliği açık, gerçek ve tahmin ayrımı, onay anında tekrar doğrulama.
- Havasız uydu/asteroit: kontrollü motorlu iniş, küçük gövdede yaklaşma/sabitleme; paraşüt çalışmaz. Atmosferli katı yüzey: modül/çevreye göre motorlu iniş veya koruma ve paraşüt + kontrollü son aşama; ileri hava freni ayrı iş. Sıvı: uygun şamandıra/kalkan, habitat ve yüzer platform; tekrar kalkış yalnız fiilen mümkünse. Gaz devi: katı yüzey yok, yörünge veya ileride atmosferde uygun platform. Her senaryoda yük ve yaşam korunumu.
- Kargo gemisini gereksiz yere yüzeye indirme: yörüngede kal, mekik/kapsül ile yük aktar; aktarım/docking gerçektir. İniş alanı seçimi keşif bilgisi, izin (varsa diplomasi kuralları), arazi ve altyapıya bağlı. Bilinmeyen alanlar ve riskli iniş açık uyarı; iniş keşif eylemini anlamsız kılmaz.
- Bir görev için ayrı üç uygunluk: hedef yörüngesi, hedef yüzeyi, güvenli dönüş (iniş sonrası yeniden kalkış dahil). Tek yönlü sondalar isteyerek gönderilir; mürettebatlı riskli seferde açık onay. Sıvıda iniş→kalkış uygunluk ekranı ve gerçek komut aynı kuralları kullanmalı. Dönüş mümkün değilse hangi modül/stok/tesis eksik göster.
- Yakıt biterse araç yörüngede/savrulmada, enerji ve yaşam durumu sürer. Kayıp/uyku/imdat/kurtarma, ileri paketlerde tanker/çekici. Otomatik yakıt yenileme/ışınlanma yok. Kayıt ve deterministik fizik korunur.

## 7. Uzay ekonomisi ve otomasyon
- Tek görev emri (örn. "asteroiti tara", "ay yüzeyine sonda indir", "bu iki istasyon arasında kargo") otomatik rota, kalkış/iniş ve uygun ikmal ile işler; istenirse oyuncu elle manevra. Tek sefer/tekrarlı rota, minimum yük ve rezerv, hazır araç seç, kısıt varsa dur ve sebep göster.
- Kargo, insan/nüfus ve yakıt gerçek kaynak; rezervasyon, yükleme/boşaltma, yolda kayıp ve hurda fiziksel korunumla. Yörünge aktarma noktaları, yüzey mekikleri, tanker ve büyük kargo seferleri anlamlı iş bölümü. Asteroit madenini aynı gemide işleme veya cevher taşıma ayrı modül/kapasite; mevcut sınırlı maden ve stratejik malzeme ekonomisi korunur, mikro malzeme eklenmez.
- Filo: rol/uyum, en yavaş veya yakıtı en düşük üye, ortak yol için bireysel uygunluk; doluluk, heterojen itici ve yaşam rezervi uyarıları. Yakıt eşitleme yalnız yakın, yanaşabilir uyumlu araçlar ve korunumla. Ayrılma/bekle/ikmal/daha güvenli rota tercihli; sessizce terk etme yok.
- AI aynı üretim/araştırma/fizik/izin/özerklik koşullarında akıllı şablon seçer. Erken 3.000 nüfus ve farklı habitatlar için başlangıç rotası gerçek hesapla, ücretsiz malzeme/teknoloji yok. Otomasyon ekonomiyi açlığa sokmamalı.
- Mobil UI: Üniteler > Uzay; şablon/özel tasarım; görev kartı (hedef, iniş, dönüş, risk, sebep, çözüm, ETA); kritik uyarılar + yöntem karşılaştırması. Yakın görünüm sembolik/prosedürel özgün 2.5D araç, aktif modül küçük animasyon; orta/uzak görünüm rol piktogramı ve lider çizgisi, sayılar; simülasyon çizim sayısına bağlı değil. AG sanat dosyalarına müdahale yok; AG'ye sözleşme üzerinden görev.

## 8. Bağımlılık sıralaması (önerilen iş planı)
1. **UZAY-ARAÇ-1.1 — kabul ve erken araç dengesi:** KI-0083 / UZA1-08 / UZA1-05. Mekanik + biyoorganik yörünge sondası/iniş sondası, 3.000 sucul erişim, hedefe göre şablon önerisi ve yüklü performans, iniş/dönüş hesap tutarlılığı, gerçek hata sebepleri ve mobil performans kontrolü. UZA1-03 EM nadir kalır; AST sonrası yeniden test. Ücretsiz malzeme ve tüm şablonları aynılaştırma yok. Tüm ilerideki araç kataloğunu burada uygulama.
2. **ASTEROİT — AST-01..04:** gerçek cisimler, tarama, ulaşım, sabitlenme/iniş, sondaj ve taşıma, küçük ilk madencilik döngüsü. Kargo indirimi/ikmal için doğal gösterim; EM ileri malzeme erişimini yeniden değerlendir. Dönüşlü bir maden görevini aynı ekonomiyle kanıtla. Kalıcı üs ayrıntıları altyapı/koloniye bağımlı.
3. **KOLONİ-1:** hedefe uygun koloni gemisi/kapsülü, keşif verisi, mürettebat/yaşam kiti ve yük, fiziksel karakol kurma, tek veya tekrar kullanılabilir mekik. İlk ikmal seferi; her iniş koloni oluşturmaz. GEN-SPACE-09/10.
4. **UZAY-LOJİSTİK-1:** otomatik tekrarlı taşıma, kargo/aktarma, yanaşma, tanker/çekici, filo/fiziksel yakıt eşitleme, kurtarma ve kayıp; UZA1-06, GEN-FLEET-01/02, GEN-SPACE-04/08. KOLONİ-1 için gerekli asgari aktarma sözleşmesi önceden uygulanabilir ve takip edilir.
5. **YÖRÜNGE-ALTYAPI-1:** istasyonlar, yörünge tersanesi, modüler büyük taşıyıcı, hangar, onarım; fiziksel kaynakla. İleri hidrotermal/hava taşıyıcısı/yeniden kullanım, kütleçekim yardımı/hava freni (UZA1-07, GEN-SPACE-07) ihtiyaç ve bağımlılıkla ayrı alt paket. Yörünge station inventory mevcut fiziksel stok esasına uyar.
6. **İLERİ / SAVAŞ / MEGAYAPI:** araştırma odaklı yeni motorlar ve hibrit tasarım, özel askeri gemiler ve savaş/ikmal, uzay asansörü/bağ; mevcut roadmap paket 10/ileri bağımlılıkları korunur. Erken dikey dilim gecikmesin.

## 9. Kabul ölçütleri ve denge protokolü
- 1.1: kara/sucul/amfibi × mekanik/biyoorganik × mevcut 3 nüfus grubu; normal ekonomiyle erişim. Her uygun başlangıç sınıfı gerçek kaynakla ilk yörüngeye erişilebilen tasarıma sahip; en azından aynı sınıflarda uygun hedef için iniş yapabilen şablon doğal senaryolarda denenir. Tüm yörünge sondaları zorla iniş yapmaz; biyomekanik ilk ucuz sonda bir avantaj sunmalı, iniş versiyonu ayrı gerçek bedel. Önceki 18 doğal koşu karşılaştırılır; başarısızlıklar gizlenmez. Sabit süreler ve sayısal maliyetler test sonucuna göre ayarlanır, garanti edilmeyen görev süreleri dürüst raporlanır.
- Her rol için normal oyuncu yolu (üretim→fırlatma→hedef→işlem→gerekiyorsa dönüş); hazır test fixture'ları ayrı. UI iddiaları gerçek host doğrulamasıyla aynı, yüklü/boş ve yanlış fırlatıcı/iniş ortamı, yanlış izin/boş depo/enerji tükenmesi, tek yönlü ve geri dönebilir görevler. Vatandaş yükü/yaşam güvenliği, fiziksel stok toplamı, protokol, save/load, deterministik replay ve eski kayıtlar korunur.
- Doğal ekonomi ve AI: 3k sucul bio terk edilmez, bio/mekanik herkesin erişimi gerçek ancak maliyet ve hız profilleri farklı; EM sefer ekonomisi uygun gelişmiş altyapıda avantajlı, diğerleri erken bağımsız. 41 doğal koşu tabanını ve 1.184 UI kanıtını geriletme; ham raporda yeni/başarısız test sayıları.
- Mobil 640×360 ve 863×360 emülasyon, gerçek Android mümkünse ayrıca; 50/200 gemi ve 200 yer aracı ile önce/sonra p50/p95 ve FPS. Çizim LOD/kümeleme ve gerçek cihaz riski. Gerçek Android/ağ/yeni oyuncu yapılmadıysa açıkça KOŞULMADI.
- Her paket ayrı dal, değişiklikleri Git'e kaydet, ROADMAP/STATUS/KNOWN_ISSUES ve rapor güncellensin; yeni özelliklerin testi olmadan tamamlandı denmesin. Main merge, deploy, ücretli iş yok. AG sanat sahipliği korunur.

## 10. Açık denge kararları
Bu tasarımda roller ve bağımlılıklar önerilir; sayısal fiyat, kütle limitleri, ivme toleransı ve teknoloji maliyeti mevcut oyun ayarlarından başlayarak testle belirlenir. İleri yöntemler (hibrit, hava taşıyıcı, asansör, uzun süreli reaktör, ileri savaş) bugün uygulanmış sayılmaz. Yol planı ana dalda henüz birleştirilmedi.