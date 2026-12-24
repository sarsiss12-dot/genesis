# BİLİM-1 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: LOJİSTİK-1.1 (oyun kodu `8eaf7ff`, kapanış `b584d4d`).
**Test edilen oyun kodu: `a71ea68`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `fd78f06`, B `3182220`, C ara `ec86f08`, C kod `a71ea68`, C kabul `a212592`. Her aşama kendi testlerini geçtikten sonra gönderildi.
İstem: [prompts/BILIM-1.md](../prompts/BILIM-1.md) (main `ab5ea35`) · Kararlar: DEC-0116 – DEC-0119
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A üç ağaç, üç havuz, baskın maliyet | TAMAMLANDI | `fd78f06`, `3182220` | 34 (32 araştırılabilir, 2 kapalı plan) teknoloji; eski kimlik ve puanlar korunur |
| A yüzdelik teknolojilerin denetimi | TAMAMLANDI | `fd78f06` | hepsi gerçek donanıma, tarife veya işleve çevrildi (§4) |
| A paralel ekipler, fiziksel kapasite | TAMAMLANDI | `fd78f06` | laboratuvar, bilim işçisi ve enerji ortak sınırdır |
| A eski kayıtlar | TAMAMLANDI | `fd78f06`, `ec86f08` | sürüm 1 – 24'ün hepsi açılır, kazanım kaybolmaz |
| B tam ekran araştırma ağacı | TAMAMLANDI (emülasyon) | `3182220` | ağaç, liste, arama, önkoşul sırası, neden kilitli |
| B denge ve YZ | **KISMEN** | `3182220`, `a71ea68` | öneri ve YZ darboğaza bakar, baskın strateji yok; ağaç erken bitiyor, puan birikiyor (§13) |
| C kabul | TAMAMLANDI (emülasyon) | `a71ea68`, `a212592` | eksi stok ve çift harcama yok; iki YZ kolonisi eskisi gibi çöküyor (§7) |
| Fırlatma ve yörünge | **PLAN — kapalı** | — | ağaçta görünür, araştırılamaz |
| Gerçek Android, ağ, yeni oyuncu | **KOŞULMADI** | — | §14'teki liste |

## 2. Oyuncu için ne değişti

**Araştırma ekranı artık tam ekran bir ağaç.** Üç ana bölge var: Uzay, Gezegen, Yaşam ve İleri Bilimler. Üstte üç puanın stoku ve günlük geliri yazar. Parmakla kaydırılır ve yakınlaştırılır. Dar ekranda aynı bilgi liste olarak da açılır.

**Her araştırma gerçek bir şey açar:** bina, donanım, araç parçası, üretim yöntemi, maden, kompleks gövdesi veya yeni bir işlev. "+%10 hız" veren teknoloji kalmadı.

**Araştırmanın bitmesi eski tesisinizi iyileştirmez.** Yeni donanımı takmanız gerekir: malzeme, işçi ve süre ister. İsterseniz otomasyon veya "hepsine tak" düğmesi yapar. Donanım yalnız takıldığı tesiste çalışır ve haritada görünür.

**Birkaç araştırma aynı anda yürür.** Hepsi aynı laboratuvarları, bilim işçisini ve enerjiyi paylaşır. Birikmiş puan araştırmayı anında bitirmez.

**Hedef seçebilirsiniz.** Kilitli bir teknolojide "Önkoşulları sırala" eksik yolu tek dokunuşla sıraya koyar. Kaynak, bina ve araç ekranlarındaki kilit sizi doğrudan o teknolojiye götürür; geri dönünce aynı yerdesiniz. Siz dokunmadan hiçbir araştırma başlamaz.

**Laboratuvarın türü değiştirilebilir.** Malzeme ve iş ister; uymayan donanımın yarısı geri döner.

**Kayıt ve ağ.** Kayıt ve şema 25, protokol 22. Eski kayıtlar açılır; eski istemci yeni sunucuya bağlanamaz ve bunu söyler.

## 3. Teknolojiler: fiyat, önkoşul, gerçek açılım

B / T / U: Biyolojik, Teknik ve Uzaysal puan. "Baskın": fiyatta kendi ağacının payı. Tablo koddan üretildi (`bench/b1table.bench.ts`); açılımlar elle yazılmaz, onları soran kataloglardan okunur.

### UZAY

| Teknoloji | Dal | B / T / U | Baskın | Önkoşul | Açtığı |
|---|---|---:|---:|---|---|
| Gözlem (`C_OBSERVATION`) | Gökbilim | 0 / 0 / 30 | %100 | — | bina: Gözlemevi |
| Göksel ölçüm ve takip (`C_CELESTIAL`) | Gökbilim | 0 / 50 / 200 | %80 | Gözlem | donanım: Geniş alan kamerası; işlev: Yörünge belirleme ve sürekli takip |
| Uzay bilimi (`C_ASTRONOMY`) | Gökbilim | 0 / 80 / 320 | %80 | Göksel ölçüm ve takip | donanım: Tayfölçer |
| Bilimsel aletler (`C_INSTRUMENTS`) | Gökbilim | 0 / 60 / 130 | %68 | Gözlem + Temel jeoloji | donanım: Hassas ölçüm takımı; işlev: 1.200 m altını okuyan tarama |
| Optik algılama (`C_OPTICS`) | Algılama | 0 / 20 / 80 | %80 | Gözlem | donanım: Optik donatım tezgâhı; araç parçası: Optik algılayıcı; araç parçası: Keskin gözler |
| Akustik algılama (sonar) (`C_SONAR`) | Algılama | 30 / 0 / 60 | %67 | Gözlem **veya** Ekoloji analizi | donanım: Sonar donatım tezgâhı; araç parçası: Sonar; araç parçası: Yan çizgi organı |
| Atmosferik uçuş (`C_FLIGHT`) | Uçuş ve fırlatma | 0 / 250 / 420 | %63 | Optik algılama + Yerel taşıtlar + Malzeme fiziği **veya** Biyokütle prensibi | işlev: Uçak sınıfı; araç parçası: Uçak gövdesi; araç parçası: Pervane (hava); araç parçası: Geniş kanat ve pervane; araç parçası: Rotor; araç parçası: Ek kanat; araç parçası: Hava yük bölmesi + büyük depo; araç parçası: Süzülen gövde; araç parçası: Kanatlar; araç parçası: Böceksi çırpan kanat; araç parçası: Zar kanat (süzülen); araç parçası: Ek kanat zarı; araç parçası: Uçuş kesesi + yağ |
| Basit fırlatma araştırması (`C_LAUNCH`) | Uçuş ve fırlatma | 0 / 200 / 300 | %60 | Atmosferik uçuş + Yerel yakıt hazırlama | **PLAN — kapalı** (F7) |
| Yörünge prensibi (`C_ORBIT`) | Uçuş ve fırlatma | 0 / 100 / 400 | %80 | Basit fırlatma araştırması + Göksel ölçüm ve takip | **PLAN — kapalı** (F7) |

### GEZEGEN

| Teknoloji | Dal | B / T / U | Baskın | Önkoşul | Açtığı |
|---|---|---:|---:|---|---|
| Temel jeoloji (`B_GEOLOGY`) | Yerbilim ve maden | 0 / 40 / 0 | %100 | — | donanım: Numune tezgâhı; araç parçası: Numune sondası; araç parçası: Tat sondası |
| İleri jeoloji (ölçüm) (`B_GEO_SURVEY`) | Yerbilim ve maden | 0 / 110 / 30 | %79 | Temel jeoloji | işlev: Ölçülmüş yatak ve bileşen değerleri |
| Kaya kesme ve emiş (`B_EXTRACTION`) | Yerbilim ve maden | 0 / 100 / 0 | %100 | Temel jeoloji | donanım: Derin sondaj başlığı; donanım: Basınçlı emiş kolu |
| Yeraltı mühendisliği (`B_UNDERGROUND`) | Yerbilim ve maden | 0 / 200 / 0 | %100 | Temel jeoloji + Kara inşaatı **veya** Sualtı inşaatı | işlev: Yeraltı yuvası kazma |
| Katmanlı sondaj (`B_DEEP_SURVEY`) | Yerbilim ve maden | 0 / 280 / 70 | %80 | İleri jeoloji (ölçüm) + Yeraltı mühendisliği | işlev: Derin tarama emri |
| Nadir element çıkarımı (`B_RARE`) | Yerbilim ve maden | 0 / 400 / 120 | %77 | Fırın ve takım tezgâhı + İleri jeoloji (ölçüm) | bina: Reaktör; maden: İridyum; maden: Platin; maden: Tungsten; maden: Altın; maden: Lityum; maden: Uranyum; maden: Nadir toprak; sıvı kaynağı: Tuzdan lityum; üretim yöntemi: Uranyum yakıtı |
| Kara inşaatı (`B_LAND_BUILD`) | İnşaat ve yerleşim | 0 / 60 / 0 | %100 | — | donanım: Kara iş makineleri |
| Sualtı inşaatı (`B_SUBSEA_BUILD`) | İnşaat ve yerleşim | 0 / 60 / 0 | %100 | — | donanım: Dalgıç iş makineleri; işlev: Deniz tabanının altında galeri |
| Depo ve stok düzeni (`B_LOGISTICS`) | İnşaat ve yerleşim | 20 / 80 / 0 | %80 | — | donanım: Yüksek raf sistemi; gövde: Gelişmiş kompleks gövdesi (2 yuva) |
| Fırın ve takım tezgâhı (`B_REFINING`) | Sanayi | 25 / 95 / 0 | %79 | Temel jeoloji + Kaya kesme ve emiş **veya** Çözücü kimyası | donanım: Ark fırını; donanım: Takım tezgâhı hattı; üretim yöntemi: Silikat-karbür karo; üretim yöntemi: Alüminyum oksit tuğla; üretim yöntemi: Tungsten kaplı karo; üretim yöntemi: Silikat camı; üretim yöntemi: Borlu cam; üretim yöntemi: Nadir toprak optiği; araç parçası: Seramik karo kalkan |
| Hafif alaşımlar (`B_ALLOYS`) | Sanayi | 0 / 130 / 0 | %100 | Fırın ve takım tezgâhı | üretim yöntemi: Alüminyum alaşımı; üretim yöntemi: Titanyum alaşımı; üretim yöntemi: Magnezyum alaşımı; üretim yöntemi: Titanyumlu dayanımlı alaşım; üretim yöntemi: Nikelli dayanımlı alaşım; üretim yöntemi: Tungstenli dayanımlı alaşım; üretim yöntemi: Nadir toprak katkılı dayanımlı alaşım |
| Yan ürün ayrıştırma (`B_SEPARATION`) | Sanayi | 40 / 140 / 0 | %78 | Nadir element çıkarımı | donanım: Ayırma modülü |
| Yerel yakıt hazırlama (`B_PROPELLANT`) | Sanayi | 120 / 360 / 0 | %75 | Fırın ve takım tezgâhı + Çözücü kimyası | üretim yöntemi: Karbondan sentetik yakıt; üretim yöntemi: Metan ve oksitleyici; üretim yöntemi: Amonyak yakıtı; üretim yöntemi: Su elektrolizi; araç parçası: Jet ve ok kanat; araç parçası: Sentetik yakıt motoru |
| Güneş toplayıcıları (`B_SOLAR`) | Enerji | 0 / 50 / 0 | %100 | — | bina: Güneş toplayıcı |
| Jeotermal ve hidrotermal enerji (`B_GEOTHERMAL`) | Enerji | 0 / 60 / 0 | %100 | — | bina: Jeotermal |
| Enerji depolama (`B_STORAGE`) | Enerji | 20 / 70 / 0 | %78 | Güneş toplayıcıları **veya** Jeotermal ve hidrotermal enerji | donanım: Yoğun hücre rafları; üretim yöntemi: Bakır-karbon hücre; üretim yöntemi: Demir-nikel hücre; üretim yöntemi: Lityum hücre; araç parçası: Yoğun hücreli tahrik |
| Fotovoltaik panel (`B_PHOTOVOLTAIC`) | Enerji | 0 / 140 / 40 | %78 | Güneş toplayıcıları | donanım: Fotovoltaik panel |
| Kapalı yetiştirme (`A_HUSBANDRY`) | Tarım ve ulaşım | 30 / 50 / 0 | %63 | — | donanım: Kapalı yetiştirme serası |
| Yerel taşıtlar (`C_VEHICLES`) | Tarım ve ulaşım | 0 / 85 / 25 | %77 | Kara inşaatı **veya** Sualtı inşaatı | işlev: Araç tasarımı ve üretimi |

### YAŞAM VE İLERİ BİLİMLER

| Teknoloji | Dal | B / T / U | Baskın | Önkoşul | Açtığı |
|---|---|---:|---:|---|---|
| Ekoloji analizi (`A_ECOLOGY`) | Biyoloji ve çevre | 60 / 0 / 0 | %100 | — | donanım: Ekoloji istasyonu |
| Biyokütle prensibi (`A_BIOMASS`) | Biyoloji ve çevre | 160 / 40 / 0 | %80 | Kapalı yetiştirme | donanım: Biyokültür tankı; işlev: Yetiştirilen araçlar ve endüstriyel biyokütle |
| Deneysel biyoloji (`A_EXOBIO`) | Biyoloji ve çevre | 300 / 90 / 0 | %77 | Biyokütle prensibi **veya** Çözücü kimyası | donanım: Kültür odası |
| Kara yaşam desteği (`A_LAND_LIFE`) | Uyum ve yaşam desteği | 150 / 60 / 0 | %71 | Ekoloji analizi + Kara inşaatı | işlev: Karada kapalı yerleşim (sucul tür) |
| Sucul yaşam desteği (`A_AQUA_LIFE`) | Uyum ve yaşam desteği | 150 / 60 / 0 | %71 | Ekoloji analizi + Sualtı inşaatı | işlev: Deniz tabanında basınçlı yerleşim (kara türü) |
| Çözücü kimyası (`A_SOLVENT`) | İleri fizik ve kimya | 75 / 25 / 0 | %75 | Ekoloji analizi | donanım: Zar süzgeç kolonu; donanım: Soğurucu yatak; sıvı kaynağı: Tuzdan magnezyum |
| Malzeme fiziği (`B_MATERIALS`) | İleri fizik ve kimya | 105 / 230 / 0 | %31* | Fırın ve takım tezgâhı **veya** Fotovoltaik panel | donanım: Elektron mikroskobu; gövde: Mega kompleks gövdesi (3 yuva); üretim yöntemi: Elektronik bileşen; üretim yöntemi: Silisyum yonga; üretim yöntemi: Borlu silisyum yonga; üretim yöntemi: Karbon lif plaka; üretim yöntemi: Bor lif plaka; üretim yöntemi: Biyolif levha; araç parçası: Kompozit gövde; araç parçası: Hassas optik; araç parçası: Lifli kabuk; araç parçası: Kristal göz; araç parçası: Seramik kubbe |

\* Malzeme fiziği: İleri fizik doğası gereği teknik ağırlıklıdır

## 4. Yüzdelik teknolojilerin denetimi

| Teknoloji | Eskiden, araştırma biter bitmez | Şimdi |
|---|---|---|
| Ekoloji analizi | yabani besin +%15 | **Ekoloji istasyonu**: Yabani örtünün döngüsünü ölçer; toplayıcı ekipler aynı örtüden %15 fazla besin alır |
| Kapalı yetiştirme (eski: Sürdürülebilir besin) | tarım +%10 | **Kapalı yetiştirme serası**: Toprağa bağlı olmayan raflı yetiştirme (sıvıda kafes ve yosun rafı); takılı birim %10 fazla besin verir |
| Çözücü kimyası (eski: Çözücü kimyası ve tolerans) | toplama +%20, pompa +%20 | **Zar süzgeç kolonu**: Yaşam sıvısını kirden ayırır; takılı pompa %20 fazla verir; **Soğurucu yatak**: Seyrek maddeyi tutan yatak; takılı toplayıcı %20 fazla toplar |
| Biyokütle prensibi | tarım +%10 | **Biyokültür tankı**: Artığı besine çeviren kültür tankı; takılı birim %10 fazla besin verir |
| Deneysel biyoloji | biyolojik bilim +%25 | **Kültür odası**: Aynı anda çok sayıda deney; takılı biyoloji laboratuvarı %25 fazla veri üretir |
| Temel jeoloji | analiz hızı +%50 | **Numune tezgâhı**: Ekiplere saha numune seti verir: bir yatak analizi üçte bir kısalır |
| Kara inşaatı | kara inşaatı +%15 | **Kara iş makineleri**: Makine parkı: karadaki şantiyeler %15 hızlanır (bir park aynı anda altı şantiye) |
| Sualtı inşaatı | sualtı inşaatı +%15 | **Dalgıç iş makineleri**: Makine parkı: sıvı tabanındaki şantiyeler %15 hızlanır (bir park aynı anda altı şantiye) |
| Kaya kesme ve emiş (eski: Verimli çıkarım) | toplama +%30, maden +%25 | **Derin sondaj başlığı**: Sert kaya için kesici başlık; takılı maden %25 hızlı kazar; **Basınçlı emiş kolu**: Geniş alandan emiş; takılı toplayıcı %30 fazla toplar |
| Fırın ve takım tezgâhı (eski: Verimli rafinaj) | rafineri +%25 | **Ark fırını**: Elektrik arklı eritme; takılı rafineri partilerini %25 hızlı bitirir; **Takım tezgâhı hattı**: Seri işleme hattı; takılı atölye partilerini %25 hızlı bitirir |
| Yan ürün ayrıştırma | bütün rafinerilerde ayrıştırma | **Ayırma modülü**: Yeni işlev: takılı rafineri cevherin yan bileşenlerini ayırır ve artık yığınını işler |
| Enerji depolama | batarya +%50 | **Yoğun hücre rafları**: Aynı yerde daha çok hücre; takılı batarya %50 fazla enerji tutar |
| Fotovoltaik panel (eski: Fotovoltaik verim) | güneş +%20 | **Fotovoltaik panel**: Isı toplayıcı yerine yarı iletken yüzey; takılı güneş toplayıcı %20 fazla verir |
| Depo ve stok düzeni | depo +%25 | **Yüksek raf sistemi**: Yüksekliği kullanan raflar; takılı depo %25 fazla tutar |
| Malzeme fiziği | teknik bilim +%25 | **Elektron mikroskobu**: Malzemenin iç yapısını gösterir; takılı teknik laboratuvar %25 fazla veri üretir |
| Optik algılama | görüş +1 karo | **Optik donatım tezgâhı**: Karadaki ekiplere optik takım verir: bir karo daha uzağı görürler |
| Akustik algılama (sonar) | görüş +1 karo | **Sonar donatım tezgâhı**: Sıvıdaki ekiplere dinleme takımı verir: bir karo daha uzağı algılarlar |
| Göksel ölçüm ve takip | gök taraması +%100 | **Geniş alan kamerası**: Göğün geniş parçasını bir kerede çeker; takılı gözlemevi cisimleri iki kat hızlı bulur |
| Bilimsel aletler | biyolojik bilim +%10, teknik bilim +%10, uzaysal bilim +%10 | **Hassas ölçüm takımı**: Ayarlı terazi, sayaç ve kayıtçı; takılı laboratuvar veya gözlemevi %10 fazla veri üretir |
| Uzay bilimi | uzaysal bilim +%25 | **Tayfölçer**: Işığı bileşenlerine ayırır; takılı gözlemevi %25 fazla veri üretir |

- Bir donanımın kazancı yüzde olabilir (ör. ark fırını); yasak olan, parça olmadan verilen yüzdedir.
- Her araştırılabilir teknoloji için en az bir işlev denemesi var: teknoloji yokken iş yapılamaz, varken yapılır (`tests/bilim1.test.ts`).
- **Eski kayıtta** bu teknolojiler bitmişse donanım uygun tesislere takılı gelir. Saatlik üretim geçişten önce ve sonra aynı ölçüldü. Sonradan kurulan tesis donanımı kendisi ister.

## 5. Üç strateji, eşit başlangıç

Doğal başlangıç, hiçbir şey verilmedi. Oyuncular yalnız öncelik verdikleri ağaçta ayrılır; öneriyi izler, inşaatı otomasyon yapar. Süreler oyun saati; "G/U/Y" Gezegen, Uzay ve Yaşam ağacında bilinen teknoloji sayısıdır (başlangıç bilgisi dahil).

| Koloni (tohum) | Oyuncunun ağacı | 10. gün G/U/Y | 20. gün | 40. gün | Hafif alaşım | Araçlar | Göksel ölçüm | Uçuş | Deneysel biy. | Ağaç biter, gün |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|
| Kara 3.000 (s1) | Gezegen | 5/1/2 | 7/1/2 | 16/2/4 | 730 | 653 | 1.093 | 1.264 | 1.140 | 53 |
| Kara 3.000 (s1) | Uzay | 3/2/2 | 4/3/3 | 9/6/4 | 1.170 | 955 | 569 | 1.158 | 1.190 | 62 |
| Kara 3.000 (s1) | Yaşam | 4/1/3 | 5/2/4 | 10/5/7 | 1.033 | 1.102 | 812 | 1.378 | 621 | 57 |
| Kara 3.000 (s1) | Gezegen → Uzay (20. gün) | 5/1/2 | 7/1/2 | 12/6/5 | 1.081 | 857 | 546 | 994 | 1.026 | 56 |
| Kara 50.000 (s1) | Gezegen | 10/2/3 | 19/4/5 | 19/7/7 | 250 | 307 | 467 | 554 | 468 | 23 |
| Kara 50.000 (s1) | Uzay | 5/5/3 | 16/7/6 | 19/7/7 | 352 | 373 | 166 | 440 | 260 | 24 |
| Kara 50.000 (s1) | Yaşam | 6/4/5 | 16/6/7 | 19/7/7 | 381 | 394 | 261 | 531 | 183 | 22 |
| Kara 500.000 (s1) | Gezegen | 7/1/2 | 19/3/5 | 19/7/7 | 374 | 470 | 469 | 638 | 471 | 27 |
| Kara 500.000 (s1) | Uzay | 4/4/2 | 11/5/3 | 19/7/7 | 610 | 496 | 211 | 591 | 727 | 40 |
| Kara 500.000 (s1) | Yaşam | 5/2/4 | 8/3/5 | 19/7/7 | 561 | 658 | 494 | 924 | 233 | 39 |
| Sucul 3.000 (s2) | Gezegen | 5/2/3 | 8/2/3 | 19/6/7 | 590 | 486 | 818 | 985 | 868 | 41 |
| Sucul 3.000 (s2) | Uzay | 3/2/3 | 4/4/4 | 17/6/6 | 778 | 733 | 506 | 998 | 583 | 43 |
| Sucul 3.000 (s2) | Yaşam | 4/2/3 | 5/3/4 | 18/6/7 | 802 | 764 | 616 | 990 | 588 | 41 |
| Sucul 50.000 (s2) | Gezegen | 11/3/4 | 19/6/6 | 19/7/7 | 208 | 263 | 264 | 518 | 429 | 22 |
| Sucul 50.000 (s2) | Uzay | 7/5/4 | 16/6/6 | 19/7/7 | 350 | 324 | 207 | 509 | 246 | 23 |
| Sucul 50.000 (s2) | Yaşam | 7/4/5 | 18/6/7 | 19/7/7 | 328 | 351 | 239 | 509 | 199 | 21 |
| Sucul 500.000 (s2) | Gezegen | 8/2/3 | 19/7/7 | 19/7/7 | 260 | 314 | 330 | 381 | 318 | 16 |
| Sucul 500.000 (s2) | Uzay | 4/5/3 | 15/6/6 | 19/7/7 | 352 | 333 | 192 | 542 | 269 | 25 |
| Sucul 500.000 (s2) | Yaşam | 6/3/4 | 15/6/7 | 19/7/7 | 358 | 385 | 249 | 545 | 203 | 23 |
| Bor kimyası (amfibi) 50.000 (s1) | Gezegen | 11/2/4 | 18/6/6 | 19/7/7 | 259 | 272 | 427 | 533 | 428 | 22 |
| Bor kimyası (amfibi) 50.000 (s1) | Uzay | 6/6/4 | 15/7/6 | 19/7/7 | 306 | 321 | 182 | 386 | 286 | 24 |
| Bor kimyası (amfibi) 50.000 (s1) | Yaşam | 8/3/5 | 17/6/7 | 19/7/7 | 296 | 354 | 276 | 494 | 184 | 21 |

- **Seçim fark yaratıyor.** 50.000 kişide Gezegen öncelikli oyuncu hafif alaşımı 208 – 283 saatte alıyor, öbürleri 296 – 455. Uzay öncelikli oyuncu göksel ölçümü 166 – 207 saatte alıyor (öbürleri 239 – 521). Yaşam öncelikli oyuncu deneysel biyolojiyi 183 – 204 saatte alıyor (öbürleri 229 – 527).
- **Baskın strateji yok:** her yol bir hedefte önde, ikisinde geride. İlk teknoloji 30 – 65. saatte bitiyor.
- **Yol değiştirmek serbest ve cezasız.** 20. günde Gezegen'den Uzay'a geçen 3.000 kişilik koloni göksel ölçümü 546 ve 620 saatte alıyor; geçmeyen 1.093 ve 1.464. Karşılığında hafif alaşım gecikiyor (730 → 1.081, 814 → 1.488).
- **Uzun koşuda fark kapanıyor.** 50.000 kişide bütün ağaç 21 – 28 günde, 3.000 kişide 41 – 81 günde bitiyor. Bir yıl sonunda nüfus aynı, her havuzda 14 – 28 bin kullanılmayan puan duruyor. Bu, açık bir denge sorunu (§13).
- En az iki araştırmanın aynı anda ilerlediği saatler, araştırma yapılan saatlerin %84 – %100'ü.
- 50.000 kişide bir yıllık araştırma yaklaşık 0,5 – 0,6 milyon kişi-saat ve 1 GWh tutuyor.
- 46 koşu yapıldı (öbür tohumlar, biyoorganik ve %50 maden bolluğu `bench/bilim1/strategy/` içinde). Kıtlık ve biyoorganik yapı araştırma süresini değiştirmiyor; kıtlıkta yalnız hafif alaşım stoku %20 – %25 az. Hiçbirinde kriz, kıtlık uyarısı veya eksi stok yok.

## 6. Hafif alaşım: gereksiz bekleme nerede

50 ton emri verilip yalnız ekranın önerileri izlendi; teknoloji veya stok eklenmedi. Süreler oyun saati.

| Koloni (tohum) | Bileşen | Yapısal alaşım | Hafif alaşım |
|---|---|---|---|
| Kara 3.000 (saha) | 52 → 52 | 83 → 83 | 750 → 600 |
| Kara 3.000 (t1-a-b) | 98 → 100 | 91 → 91 | 755 → 816 |
| Kara 3.000 (l1-a) | 98 → 100 | 91 → 91 | 774 → 816 |
| Kara 50.000 (saha) | 28 → 28 | 74 → 74 | 733 → 335 |
| Kara 50.000 (t1-a-b) | 28 → 28 | 74 → 74 | 733 → 402 |
| Kara 50.000 (l1-a) | 28 → 28 | 74 → 74 | 721 → 345 |
| Kara 500.000 (saha) | ölçülmedi → 28 | ölçülmedi → 74 | ölçülmedi → 45 günde bitmedi (47/50) |
| Sucul 3.000 (saha) | 52 → 52 | 84 → 84 | 712 → 461 |
| Sucul 3.000 (t1-a-b) | 52 → 52 | 83 → 83 | 578 → 294 |
| Sucul 3.000 (l1-a) | 52 → 52 | 83 → 83 | 727 → 488 |
| Sucul 50.000 (saha) | 28 → 28 | 74 → 70 | 707 → 285 |
| Sucul 50.000 (t1-a-b) | 28 → 28 | 84 → 80 | 574 → 100 |
| Sucul 50.000 (l1-a) | 28 → 28 | 74 → 69 | 720 → 437 |
| Sucul 500.000 (saha) | 29 → 29 | 74 → 74 | 846 → 901 |

- Dört önkoşul duruyor: Temel jeoloji → Kaya kesme ve emiş → Fırın ve takım tezgâhı → Hafif alaşımlar. **Hiçbir kilit kaldırılmadı.**
- Bekleme üç yerden geliyordu ve düzeltildi. **(1)** Ekran laboratuvar gerektiğini söylemiyordu; artık eksik puanı ve kurulacak laboratuvarı yazar. **(2)** Laboratuvar kurulsa da rafineri bütün enerjiyi alınca karanlıkta kalıyordu; artık "laboratuvarı enerjisiz" deyip santral önerir (`t1-a-b` dünyasında hafif alaşım 693 → 402 saat). **(3)** Bilim işçisi azken kimsenin beklemediği puan üretiliyordu; artık önce eksik puanın laboratuvarı çalışır.
- **Kalan bekleme:** 50.000 kişide süre 574 – 733 saatten 100 – 437 saate indi. 500.000 kişide teknoloji hazır, alüminyum az. 3.000 kişide kazanç dünyaya bağlı: altı denemenin dördünde 150 – 285 saat kısa, ikisinde 40 – 60 saat uzun.
- **Kabulde bulunan gerileme düzeltildi:** ilk sürüm 3.000 kişilik kolonide laboratuvarı hemen öneriyordu. Az sayıdaki inşaatçı ona gidince ilk yapısal alaşım 83 – 91 saatten 116 – 159 saate uzuyordu. Artık önce rafineri, sonra sıradaki emir bekleniyor ve kısa yol için laboratuvar önerilmiyor; süre eski düzeyine döndü.
- **İki zor dünyada 60 gün** (`c/mk60/`): kara 3.000 `b` yapısal alaşımı aynı saatte (198) bitirdi, hafif alaşım 49 yerine 29 tonda kaldı. Bor 3.000 `saha` hafif alaşımı aynı sürede bitirdi (1.114 → 1.112), ama yapısal alaşım 325 → 517 saat: araştırma erken bitince inşaatçılar önce toplayıcıya gidiyor.

**Yalnız arayüzle** (Chromium, 50.000 kişi, üç emir ilk saatte):

| Dünya | Bileşen | Yapısal alaşım | Hafif alaşım | Dokunuş | Açılan panel |
|---|---|---|---|---|---|
| Kara (`t1-a-b`), mekanik | 33 → 33 | 73 → 73 | 753 → **377** | 127 → 81 | 40 → 24 |
| Sucul (`k1-ui`), mekanik | 33 → 33 | 73 → 73 | 713 → **401** | 121 → 84 | 38 → 25 |
| Kara (`t1-a-b`), biyoorganik | 33 → 33 | 73 → 73 | 753 → **377** | 127 → 81 | 40 → 24 |

Teknoloji veya stok eklenmedi. Betik yalnız ekrandaki düğmelere bastı; bu, gerçek bir yeni oyuncunun denemesi değildir.

## 7. YZ devletleri

120 gün, doğal; her dünyada üç YZ, oyuncunun devleti hiçbir şey yapmaz. Eğilim: G Gezegen, U Uzay, Y Yaşam.

| Dünya (tohum) | YZ eğilimleri | 10. gün G/U/Y (üç YZ) | 20. gün | 40. gün | İlk 5 araştırma, farklı sıra | Laboratuvar (120. gün, B/T/G) | Rafineri olan | Nüfus 10 → 120. gün |
|---|---|---|---|---|---:|---|---:|---|
| Sucul 3.000 (k21) | Y G Y | 2/1/1 · 4/1/0 · 3/1/0 | 4/2/1 · 5/2/1 · 5/1/0 | 9/5/4 · 5/4/2 · 9/3/3 | 3/3 | 1/1/1 · 1/1/1 · 1/1/1 | 3/3 | 9.329 → 14.772 |
| Sucul 50.000 (k21) | Y G Y | 2/1/1 · 8/2/2 · 2/2/1 | 3/2/2 · 13/6/3 · 13/6/4 | 17/7/5 · 17/7/4 · 17/7/4 | 3/3 | 1/1/1 · 1/1/1 · 2/1/1 | 3/3 | 157.918 → 278.015 |
| Sucul 50.000 (s2) | G Y U | 8/4/2 · 2/2/0 · 2/2/0 | 14/6/4 · 4/4/3 · 2/3/1 | 16/7/4 · 15/6/5 · 4/4/1 | 3/3 | 1/1/1 · 1/1/1 · 0/0/0 | 2/3 | 142.315 → 137.858 |
| Sucul 500.000 (l1-a) | G Y Y | 2/1/1 · 3/2/1 · 2/1/0 | 2/2/1 · 4/3/2 · 5/1/0 | 14/5/4 · 6/4/2 · 7/2/0 | 3/3 | 1/5/1 · 0/0/0 · 0/0/0 | 2/3 | 1.442.428 → 1.247.668 |
| Kara 3.000 (f40-s) | G Y G | 4/2/2 · 4/2/1 · 3/1/1 | 7/2/3 · 5/2/3 · 4/2/1 | 9/3/3 · 8/4/3 · 7/2/2 | 3/3 | 1/1/1 · 1/1/1 · 1/1/1 | 3/3 | 9.181 → 11.472 |
| Kara 3.000 (s3) | Y G G | 3/1/0 · 1/1/1 · 3/1/1 | 5/1/0 · 3/2/1 · 5/2/3 | 11/6/4 · 5/3/2 · 8/3/3 | 3/3 | 2/1/1 · 0/1/0 · 0/1/0 | 3/3 | 9.186 → 11.650 |
| Kara 50.000 (k1-flow) | Y Y G | 6/4/2 · 4/2/3 · 7/2/2 | 14/6/4 · 10/5/4 · 11/5/3 | 16/7/4 · 17/7/5 · 15/6/4 | 3/3 | 1/1/1 · 1/1/1 · 1/1/1 | 3/3 | 157.897 → 272.009 |
| Kara 50.000 (k21) | Y G Y | 2/1/1 · 7/2/2 · 2/2/0 | 3/2/2 · 14/6/3 · 9/5/3 | 17/7/5 · 17/7/4 · 17/7/4 | 3/3 | 1/1/1 · 1/1/1 · 1/1/1 | 3/3 | 157.918 → 278.015 |
| Kara 50.000 (s1) | U Y Y | 3/4/0 · 4/1/3 · 7/3/3 | 11/6/2 · 13/6/5 · 16/6/4 | 16/6/3 · 17/7/5 · 16/7/4 | 3/3 | 1/1/1 · 2/1/1 · 1/1/1 | 3/3 | 154.065 → 209.692 |
| Kara 500.000 (t1-b) | U Y G | 4/3/0 · 6/3/3 · 9/1/4 | 10/5/2 · 10/6/5 · 16/3/5 | 17/6/4 · 16/7/5 · 16/6/5 | 3/3 | 1/1/5 · 5/1/1 · 1/5/1 | 3/3 | 1.552.515 → 1.916.391 |

- 30 YZ'nin tamamı aynı dünyadaki öbür ikisinden farklı bir sırayla başladı. Kopya araştırma yok.
- Teknoloji, laboratuvar ve rafineri gerçek ekonomiyle geliyor: eksi stok, reddedilen veya geçersiz emir ve şiddet krizi yok. İki dünyada birer kıtlık uyarısı var; ikisi de aşağıda anlatılan çöken kolonilerin dünyası (ölçüm uyarıyı veren koloniyi kaydetmedi).
- **İki YZ kolonisi çöküyor** (sucul 50.000 `s2`: 50.000 → 141; sucul 500.000 `l1-a`: 500.000 → 1.462 kişi). Kendi türleri o dünyada besinin üçte birini üretebiliyor; ikisi de laboratuvar ve rafineri kuramıyor. LOJİSTİK-1.1'de aynı dünyalarda sonuç aynı (141 ve 1.472); bu paketten gelmiyor, ama düzeltilmedi (BIL1-08).
- Sucul 500.000 `l1-a` dünyasında bir YZ daha 120 gün laboratuvarsız kalıyor (eskide de öyle).
- 50.000 kişilik YZ'ler 40. günde 31 – 33 teknoloji biliyor (LOJİSTİK-1.1'de aynı üç dünyada 16 – 33); çöken koloni 15'te kalıyor.

## 8. Ekonomi, enerji, işgücü ve taşımaya etki

LOJİSTİK-1.1 (`8eaf7ff`) → şimdi.

**365 gün** (hepsinde kriz 0, eksi stok 0, kaydedip açınca aynı dünya):

| Koloni (tohum) | Son nüfus | Çıkan t | Üretilen t |
|---|---|---|---|
| Sucul 3.000 (k21) | 5.532 → 5.678 | 10.225 → 10.353 | 2.202 → 2.305 |
| Sucul 500.000 (t1-b) | 861.300 → 866.403 | 79.920 → 85.946 | 11.889 → 13.413 |
| Bor kimyası 50.000 (k1-flow) | 127.180 → 127.180 | 32.830 → 35.673 | 4.755 → 5.479 |
| Kara 3.000 (f40-s) | 8.621 → 8.782 | 9.312 → 9.753 | 2.374 → 2.667 |
| Kara 50.000 (k21) | 163.410 → 163.410 | 40.403 → 43.138 | 5.919 → 6.973 |
| Kara 500.000 (t1-b) | 861.300 → 874.800 | 97.680 → 97.007 | 15.066 → 19.343 |
| Sucul 500.000 (t1-b), **kıtlık** | 853.942 → 861.300 | 48.982 → 34.225 | 12.047 → 15.693 |
| Bor kimyası 50.000 (k1-flow), **kıtlık** | 127.167 → 127.180 | 25.283 → 25.535 | 6.598 → 5.687 |
| Kara 50.000 (k21), **kıtlık** | 163.410 → 163.426 | 11.239 → 11.226 | 6.722 → 7.665 |
| Kara 500.000 (t1-b), **kıtlık** | 872.430 → 888.300 | 35.489 → 35.512 | 15.898 → 20.361 |
| Sucul 50.000 (k21) biyoorganik | 102.647 → 102.647 | 17.603 → 17.675 | 3.346 → 3.739 |
| Kara 3.000 (f40-s) biyoorganik | 8.533 → 8.759 | 9.995 → 10.431 | 2.465 → 2.759 |
| Kara 50.000 (k21) biyoorganik | 163.410 → 163.426 | 41.208 → 43.611 | 5.743 → 6.707 |
| Kara 500.000 (t1-b) biyoorganik | 861.300 → 884.001 | 96.689 → 97.641 | 15.239 → 19.513 |
| Sucul 50.000 (k21) biyoorganik, **kıtlık** | 102.647 → 102.647 | 8.395 → 9.208 | 4.128 → 4.666 |
| Kara 50.000 (k21) biyoorganik, **kıtlık** | 163.410 → 163.410 | 11.263 → 11.232 | 6.114 → 7.091 |

**120 günlük muhasebe** (her saat denetlendi, fark 0 t):

| Koloni (tohum) | Çıkan t | Üretilen t | Bina emri p50/p95 saat | Araç emri p50/p95 saat |
|---|---|---|---|---|
| Sucul 3.000 (k21) | 7.794 → 8.111 | 1.737 → 1.896 | 46/66 → 49/68 | 30/87 → 32/92 |
| Sucul 3.000 (l1-b) | 8.460 → 9.004 | 1.739 → 1.978 | 66/112 → 72/120 | 60/286 → 76/288 |
| Bor kimyası 3.000 (e21) | 8.330 → 8.745 | 1.828 → 2.059 | 46/95 → 49/105 | 44/57 → 57/103 |
| Bor kimyası 3.000 (l1-a) | 8.417 → 8.573 | 1.718 → 2.071 | 53/71 → 50/74 | 30/51 → 23/60 |
| Bor kimyası 50.000 (k1-flow) | 17.820 → 19.365 | 2.774 → 3.147 | 70/83 → 64/78 | 16/41 → 13/35 |
| Kara 3.000 (f40-s) | 7.726 → 8.157 | 1.634 → 1.925 | 53/93 → 57/120 | 49/69 → 45/96 |
| Kara 3.000 (l1-a) | 7.387 → 7.738 | 1.387 → 1.666 | 45/62 → 45/63 | 23/50 → 33/75 |
| Kara 50.000 (k21) | 17.173 → 19.298 | 2.660 → 3.304 | 52/80 → 52/78 | 19/51 → 12/44 |
| Sucul 50.000 (t1-b) | 16.637 → 18.617 | 3.596 → 4.765 | 53/94 → 54/102 | 15/43 → 16/43 |
| Sucul 500.000 (l1-a) | 55.269 → 62.207 | 8.443 → 10.248 | 51/358 → 51/341 | 17/43 → 15/61 |
| Kara 100.000 (l1-c) | 29.075 → 30.180 | 5.014 → 5.585 | 37/355 → 38/354 | 18/39 → 21/40 |
| Kara 500.000 (t1-b) | 69.671 → 73.795 | 9.311 → 11.694 | 35/343 → 33/313 | 38/64 → 44/67 |

| Koloni (tohum), 40 gün | Üretilen t | Araçla t | Bekleme p95 saat | Taşıma, kişi-saat |
|---|---|---|---|---|
| Sucul 3.000 (l1-a) | 1.482 → 1.606 | 690 → 954 | 9 → 10 | 37.060 → 37.780 |
| Sucul 3.000 (l1-b) | 1.243 → 1.216 | 1.248 → 1.002 | 19 → 23,5 | 64.350 → 55.080 |
| Sucul 50.000 (l1-a) | 2.103 → 2.563 | 485 → 770 | 2 → 2 | 55.460 → 69.440 |
| Sucul 500.000 (l1-a) | 6.869 → 7.713 | 1.687 → 2.668 | 5 → 6 | 624.860 → 625.200 |
| Bor kimyası 3.000 (l1-a) | 1.540 → 1.845 | 1.855 → 1.970 | 19 → 21 | 47.660 → 50.200 |
| Bor kimyası 3.000 (l1-b) | 1.538 → 1.549 | 905 → 802 | 12 → 11 | 40.400 → 42.020 |
| Bor kimyası 50.000 (l1-a) | 2.050 → 2.389 | 0 → 0 | 3 → 9 | 125.320 → 142.640 |
| Bor kimyası 500.000 (l1-a) | 5.917 → 7.114 | 0 → 29 | 1 → 1 | 591.630 → 654.690 |
| Kara 3.000 (l1-a) | 1.181 → 1.402 | 635 → 1.287 | 10 → 9 | 29.080 → 25.100 |
| Kara 3.000 (l1-b) | 1.290 → 1.285 | 1.251 → 1.106 | 10 → 10 | 25.280 → 26.480 |
| Kara 50.000 (l1-a) | 2.039 → 2.604 | 455 → 791 | 2 → 9 | 58.020 → 114.360 |
| Kara 500.000 (l1-a) | 6.306 → 6.702 | 1.121 → 1.617 | 2 → 2 | 328.720 → 622.920 |
| Sucul 3.000 (l1-b) biyoorganik | 1.060 → 832 | 0 → 0 | 38 → 58 | 93.370 → 93.280 |
| Sucul 50.000 (l1-a) biyoorganik | 1.745 → 2.066 | 0 → 0 | 2 → 10 | 83.560 → 118.880 |
| Sucul 500.000 (l1-a) biyoorganik | 6.041 → 6.854 | 0 → 0 | 1 → 1 | 614.610 → 663.800 |
| Kara 3.000 (l1-a) biyoorganik | 1.029 → 1.173 | 0 → 0 | 19 → 17 | 50.810 → 52.780 |
| Kara 50.000 (k21) biyoorganik | 1.893 → 2.395 | 0 → 0 | 1 → 6 | 91.960 → 144.600 |
| Kara 500.000 (l1-a) biyoorganik | 5.873 → 6.038 | 0 → 0 | 1 → 1 | 601.940 → 745.700 |

- **Nüfus ve maden** eski düzeyde veya biraz üstünde. Üretilen ürün 16 yıllık koşunun 15'inde arttı (+%5 – +%30), birinde azaldı (bor, kıtlık: −%14). Artışın bir bölümü donanımın kendisine giden bileşendir.
- Sucul 500.000 kıtlık koşusunda çıkarılan maden %30 az, ürün %30 fazla: donanımlı rafineri artıktan daha çok kazanıyor.
- **Taşıma arttı.** Kara 50.000 kişide ekiplerin işi iki katına çıktı, kara 500.000'de de öyle; donanım ve laboratuvar malzemesi yürüyerek gidiyor. Bekleme p95 çoğu kolonide aynı, 50.000 kişide 2 → 9 saat.
- **Araç emirleri** 12 koloninin beşinde daha hızlı, yedisinde daha yavaş (ortanca +1 – +16 saat); en kötüsü sucul 3.000 `l1-b` (60 → 76).
- Biyoorganik sucul 3.000 (`l1-b`) 40 günde %22 az üretiyor; bu koloni zaten taşıyıcı yapamadığı için yavaştı (IND21-10).
- 24 doğal akış, 60 günlük 8 YZ koşusu ve M1/M7 senaryoları hatasız bitti.

## 9. Performans

**Simülasyon adımı** (6 dönüşümlü çift, eski ve yeni kod aynı anda ayrı süreçte; yüzdeler çift farkının ortancası):

| Dünya | Ortalama ms | % | Ortanca ms | p95 ms | % |
|---|---|---:|---|---|---:|
| oyuncu, 500.000 | 0,0234 → 0,0229 | -2 | 0,0210 → 0,0202 | 0,0408 → 0,0410 | +3 |
| 1 YZ, 500.000 | 0,0376 → 0,0403 | +4 | 0,0278 → 0,0300 | 0,1002 → 0,1084 | +7 |
| 1 YZ, 50.000 | 0,0278 → 0,0270 | +2 | 0,0219 → 0,0214 | 0,0666 → 0,0658 | +8 |
| 1 YZ, 3.000 | 0,0154 → 0,0171 | +7 | 0,0123 → 0,0139 | 0,0387 → 0,0405 | +7 |
| 4 YZ, 500.000 | 0,0728 → 0,0788 | +8 | 0,0548 → 0,0616 | 0,1969 → 0,1925 | +3 |
| 200 araç | 0,0863 → 0,0838 | -5 | 0,0835 → 0,0806 | 0,1162 → 0,1247 | +6 |
| 200 farklı tasarım | 0,0946 → 0,0894 | -5 | 0,0939 → 0,0922 | 0,1159 → 0,1189 | +9 |

- Kabulün ilk ölçümünde 4 YZ'li dünya %24 pahalıydı (`ab/tick-before-fix.tsv`): donanım aramaları her saat gereksiz yineleniyordu. Düzeltmeden sonra üç ayrı sette +%6, +%7 ve +%8 (yaklaşık 0,006 ms): küçük ama tutarlı bir artış.
- Tablo son koda ait üçüncü settir. İlk iki sette (7'şer çift, `ab/tick-set1.tsv`, `tick-set2.tsv`; aynı kod, yalnız son küçük hızlandırma eksik) oyuncu 500.000 +%17 ve +%6, 1 YZ 500.000 +%12 ve 0, 50.000 +%17 ve +%5, 3.000 +%19 ve +%5, 200 araç −%10 ve +%2, 200 tasarım −%15 ve +%10. Setler arası oynama büyük; tek YZ'li dünyalarda küçük bir artış olası.
- Kalan farkın ne kadarının YZ'nin daha çok tesis kurmasından geldiği ayrıca ölçülmedi.

**Oyun içi çizim** (5 dönüşümlü çift, Chromium, 200 araç):

| Sahne (200 araç) | Ortalama ms | % | p95 ms | % | FPS | Çizilen araç |
|---|---|---:|---|---:|---|---|
| uzak, 10x | 12,3 → 13,0 | +6 | 20,1 → 21,9 | +9 | 7,2 → 7,0 | 2 → 2 |
| orta, 10x | 13,6 → 15,2 | +12 | 25,1 → 26,2 | +4 | 6,6 → 6,1 | 2 → 2 |
| yakın, 10x | 19,9 → 19,6 | -1 | 42,4 → 42,2 | -0 | 4,8 → 4,8 | 0 → 0 |
| yakın, 1x | 12,0 → 13,1 | +9 | 16,6 → 19,7 | +19 | 5,9 → 5,3 | 0 → 0 |
| dağınık, uzak, 10x | 17,5 → 20,6 | +18 | 27,6 → 30,7 | +11 | 7,3 → 6,3 | 8 → 8 |
| dağınık, orta, 1x | 22,2 → 20,1 | -10 | 47,3 → 46,8 | -1 | 5,9 → 6,1 | 5 → 5 |
| orta, 10x — ters sıra | 15,2 → 15,5 | +2 | 26,4 → 26,7 | +1 | 6,1 → 6,0 | 2 → 2 |
| dağınık, uzak, 10x — ters sıra | 19,7 → 20,5 | +4 | 29,1 → 35,8 | +23 | 6,6 → 6,4 | 9 → 8 |

- İlk turda yeni kod bazı sahnelerde %6 – %18 yavaş çıktı. En çok ayrılan iki sahne ters sırayla yinelendi: +%12 → +%2 ve +%18 → +%4. Ölçüm sırası sonucu etkiliyor, ama iki sıranın ortalaması yine yaklaşık +%7 ve +%11. **Çizimde küçük bir yavaşlama olası sayılmalı**; nedeni bulunmadı (haritada görünen donanım parçaları aday, ayrıca ölçülmedi). "Dağınık, uzak" p95'i iki turda da yüksek (+%11, +%23).
- Ekrana 200 araç sığmıyor; en çok 9'u ayrıntılı çizildi.
- Bu ortamda ekran kartı yok; mutlak süreler telefonu temsil etmez. Gerçek cihaz KOŞULMADI.

## 10. Kabulde bulunan ve düzeltilen hatalar

1. Laboratuvarlar İnşa kataloğunda yoktu; yalnız otomasyon veya karo ekranı kurabiliyordu. "Bilim" bölümü eklendi.
2. Enerjisiz laboratuvar yüzünden araştırma dört kat yavaşlıyor, ekran nedeni söylemiyordu (§6).
3. Kilit yazıları teknoloji yerine kod gösteriyordu ("B_GEOLOGY"). Artık adı yazar ve ağaca götürür.
4. 500.000 kişilik YZ kolonisi yaşam desteğini 510 saatte alıyor, rafineri 26 günde kurulamıyordu. YZ acil teknolojiye ekip kilitler: 202 saat; rafineri 299. saatte.
5. İlk fiyatlarla 50.000 kişi bütün ağacı 19 günde bitiriyordu; ağacın derin tarafı pahalandırıldı.
6. Tam ekran panel, android ve HUD testlerinin eski yollarını kapatıyordu; testler paneli sabit çarpısıyla kapatacak biçimde düzeltildi.
7. İlk sürüm 3.000 kişilik kolonide yapısal alaşımı geciktiriyordu; düzeltildi (§6).
8. Donanım aramaları 4 YZ'li dünyanın adımını %24 pahalılaştırıyordu; ucuzlatıldı (§9).
9. Strateji ve YZ ölçümlerinin kriz sayacı yanlış olay adlarına bakıyordu, yani "0 kriz" kanıtsızdı. Düzeltildi, iki ölçüm baştan koşuldu; teknoloji ve YZ satırları aynı çıktı.

## 11. Testler ve değişen eski beklentiler

- `npx vitest run`: **1134/1134** (LOJİSTİK-1.1: 1008). Yeni: `bilim1`, `bilim1b`, `bilim1c`.
- Arayüz e2e, 20 bağımsız bölüm: **972 geçti, 0 hata** (LOJİSTİK-1.1: 932). Yeni bölüm: `b1`.
- Aynı tohum ve emirler 1, 5 ve 60 adımlı ilerletmede, dört ara kayıtla ve kayıttan tekrar oynatmada **aynı dünyayı** verir.
- Ağ: aynı emir iki kez gelse bir kez uygulanır; yanlış ve başkasına ait emir reddedilir; rakip araştırmayı ve ilerlemeyi görmez; eski protokol "desteklenmiyor" yanıtı alır. Bu denemeler süreç içi ağ benzetimidir.

**Değişen beklentiler:**

| Test | Eski → yeni | Neden |
|---|---|---|
| `f63explore` (`t1-a-b`) | 38 → 36 bilinen karo | Uzun görüş artık takılan donanım; birkaç gün geç gelir. **Gevşetildi.** Analiz sayısı aynı |
| `k3auto` (`t1-b`) | en çok 4 → 6 yeni kompleks | Verim donanımla modül modül gelir; büyük koloni o arada iki kompleks daha kurar. **Gevşetildi.** Ölçülen öbür üç dünya eski sınırın yakınında (2, 4, 5) |
| `f50sim`, `e2env`, `e2heap`, `e1ore` | teknoloji → takılı donanım | Kazanç artık teknolojiden değil donanımdan gelir; test "teknoloji tek başına bir şey değiştirmez" koşulunu da arar |
| `k31perf` | bir deneme kaldırıldı | Denediği işlev (yüzdelik teknoloji çarpanı) artık yok |
| `f60vehicles`, `v2design`, `l11make`, `l11` | kod → ad, yeni teknoloji adları | Ekrandaki yazı değişti; koşul aynı |
| `android`, `hud` | yeni ekranın kaydırma alanı | Android denemesi sıkılaştı: kaydırılacak alan bulunması artık şart |
| Sürüm sayıları | 24/21 → 25/22 | Kayıt ve protokol |

## 12. Görüntüler

`docs/screenshots/BILIM-1/` (emülasyon).

| Konu | Görüntü |
|---|---|
| Üç dal | [Gezegen](../screenshots/BILIM-1/b1-planet-863x360.png) · [Uzay](../screenshots/BILIM-1/b1-space-863x360.png) · [Yaşam](../screenshots/BILIM-1/b1-life-863x360.png) · [bütün ağaç](../screenshots/BILIM-1/b4-zoomed-out-863x360.png) |
| Kilitli teknoloji ve önkoşul | [640](../screenshots/BILIM-1/b2-locked-640x360.png) · [863](../screenshots/BILIM-1/b2-locked-863x360.png) |
| Paralel ilerleme | [640](../screenshots/BILIM-1/b3-parallel-640x360.png) · [863](../screenshots/BILIM-1/b3-parallel-863x360.png) |
| Liste ve öncelikler | [liste](../screenshots/BILIM-1/b5-list-640x360.png) · [plan](../screenshots/BILIM-1/b6-plan-640x360.png) |
| Araştırma merkezi | [doğal başlangıç](../screenshots/BILIM-1/b7-centre-start-863x360.png) · [kara](../screenshots/BILIM-1/d4-centre-land.png) · [sucul, biyoorganik](../screenshots/BILIM-1/d4-centre-sea-bio.png) |
| Kaynak ekranından bağlantı | [kilit](../screenshots/BILIM-1/c1-resource-lock-640x360.png) · [açılan teknoloji](../screenshots/BILIM-1/c2-from-resource-640x360.png) |
| Donanım takma | [seçim](../screenshots/BILIM-1/d1-equipment-land.png) · [takılı](../screenshots/BILIM-1/d2-fitted-land.png) · [laboratuvar türü](../screenshots/BILIM-1/d3-role-land.png) · [parçalar](../screenshots/BILIM-1/donanim-parcalari.png) |
| Mobil HUD | [%70](../screenshots/BILIM-1/b8-hud70-640x360.png) · [%100](../screenshots/BILIM-1/b8-hud100-640x360.png) · [%120](../screenshots/BILIM-1/b8-hud120-640x360.png) |

YZ'nin ayrı ekranı yoktur: rakibin araştırması gizlidir. YZ kanıtı §7'deki ölçümdür.

## 13. Açık sorunlar (KI-0080)

1. **Ağaç erken bitiyor, puan birikiyor** (§5). BİLİM-2'nin yeni teknolojileri bu puanı kullanmalı (BIL2-02).
2. **Büyük ve küçük kolonide hafif alaşım** hâlâ uzun: 500.000 kişide alüminyum, 3.000 kişide işçi sınırlıyor (§6).
3. **Taşıma işi arttı** (§8); taşıyıcı yatırımının tahmini de hâlâ iyimser (IND21-09).
4. Biyoorganik koloni taşıyıcı yapmıyor (IND21-10); denge kararı kullanıcıda.
5. YZ türü kendini besleyemeyeceği dünyada başlayabiliyor (§7, BIL1-08).
6. **Uzak ve orta görünümde çizim olasılıkla %7 – %11 yavaşladı** (§9); neden araştırılmadı (KI-0080).
7. YZ hava taşıyıcısı seçmiyor; 200 aracın yakın çizimi ağır (KI-0079).
8. Gerçek Android, gerçek ağ ve gerçek yeni oyuncu denemesi KOŞULMADI (BIL1-07).

Sonraki paketler: **BİLİM-2** (uzak keşif ve teleskoplar) → YÖRÜNGE-1 → UZAY-ARAÇ-1 → ASTEROİT → KOLONİ. Bu pakette hiçbiri başlatılmadı.

## 14. Saha kabul listesi (gerçek Android, yatay)

1. Araştırma ekranı açılıyor; tek parmakla kayıyor, iki parmakla yakınlaşıyor, sabit çarpıyla kapanıyor.
2. Oyun hızı 10x iken ağacın yeri ve yakınlığı kendiliğinden değişmiyor.
3. İlk araştırma yardım almadan başlatılabiliyor; hangi puanın eksik olduğu anlaşılıyor.
4. "Önkoşulları sırala" hafif alaşımın yolunu sıraya koyuyor.
5. Hafif alaşımın kilidinden ağaca gidip geri dönünce aynı kaynak ekranı duruyor.
6. İki ağaçta iki araştırma aynı anda ilerliyor; laboratuvar yoksa veya enerjisizse neden yazıyor.
7. Öğrenilen donanım takılıyor, haritada görünüyor, yalnız o tesiste işe yarıyor.
8. HUD %70, %100 ve %120'de hiçbir düğme kesilmiyor.
9. Eski kayıt "Devam Et" ile açılıyor; araştırmalar, puanlar ve üretim aynı.
10. İki cihazla ağ oyununda rakibin araştırması görünmüyor.

## 15. Ham veriler

`bench/bilim1/`: `strategy/` (üç strateji, 365 gün), `make/` (hafif alaşım, eski ve yeni), `ai/` (YZ dağılımı), `c/` (365 gün, 120 gün YZ, 24 doğal akış, M1/M7, muhasebe, taşıma, `bio/` biyoorganik), `ab/` (adım ve çizim). Arayüz sonuçları: `e2e/results/`.
