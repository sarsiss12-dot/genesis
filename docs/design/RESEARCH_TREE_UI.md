# GENESIS — Araştırma ağacı görsel referansı

**Durum:** Kullanıcı 2026-12-21 tarihinde bu görsel yönü makul buldu. Kodlanmış ekran değil, ileride ilgili yol haritası görevinde kullanılacak onaylı konsepttir. Mevcut F5.1–F6.0 paketi bu belge nedeniyle genişletilmez.

![Onaylı araştırma ağacı konsepti](research-tree.webp)

## Tasarımın özü

- Oyun içindeki küçük, uzun araştırma listesi yerine yatay ekranda geniş, gerçek bağlantılı bir teknoloji grafiği. Koyu kömür zemin, ince bronz kenarlar, kırık beyaz yazılar; ciddi ve karakteristik GENESIS bilimkurgu estetiği. Arka plan çok hafif, metin ve oklar daima okunur. Mevcut HUD ile aynı görsel dil.
- En üstte üç dinamik bilim havuzu (Biyolojik, Teknik, Uzaysal; stok ve saatlik üretim). Üç ana ağaç/sekme: Yaşam ve Çevre, Madde ve Mühendislik, Uzay ve Algılama. Bunlar araştırma kategorileridir, üç farklı puan havuzuyla bire bir eşleştirilmek zorunda değildir. Teknoloji birden çok havuzdan maliyet isteyebilir.
- Ortak çekirdekten çıkan bağımsız Karasal (yeşil/kehribar), Sucul (turkuaz) ve Yeraltı (mor) yolları örnekteki gibi ayrı şeritler hâlinde. Sucul enerji, inşa, taşıt ve benzeri teknolojiler için önce karasal eşdeğerini almak zorunlu olmasın. Amfibik ırk iki doğal habitatın avantajlarından yararlanır; yeraltı yapıları ileride tüm uygun ırklara açılabilir; yeraltı başlangıç ırkı ayrı kapsam değildir. Biyoloji/solvent/baz element ve organik-mekanik tercihleri gerçek işlev ve başlangıç bilgisine yansısın. Oyuncu farklı yönlere gidebilir, tüm dalları tamamlamak zorunda değil.
- Bağlantılar **gerçek** önkoşulları göstermeli; yönler açık olmalı, AND/OR alternatifleri görsel olarak ayırt edilmeli. Ortak teknoloji tek ID/tek araştırma, kopya kartı veya farklı yollardan iki defa ödeme yok. Başlangıç bilgisi ırka uygun şekilde zaten tamamlanabilir; teknoloji edinimi çağ atlama zorunluluğuna dönüşmez.
- Kartlarda işlevi tanınan küçük ikon/görsel, kısa ad, erişilebilirlik ve ilerleme. Tamamlanan, açık, kilitli, aktif veya kuyruğa alınmış düğümler renk yanında ikon ve etiketlerle ayrılır. Kilitli karta dokununca eksik gerçek koşullar açıklanır.
- Sağdaki seçili düğüm ayrıntısı: ad, önkoşul, çoklu bilim maliyeti, gerçek etkileri/açtığı yapılar ve araçlar, ilerleme, tahmini kalan süre, başlat/duraklat/kuyruk işlemleri. Alt şeritte aktif proje sayısı, ilerleme, kuyruk ve yakınlaştırma; üç proje sınırı örneği mevcut sistemle karşılaştırılır ve doğrulanır. Mobilde panel açılır/kapanır, ağacı sürekli kaplamaz.
- Android yatay dokunmatik: geniş dokunma alanı, tek dokunma seçim, bir parmak kaydırma, iki parmak pinç/zoom; kaydırma ile seçim ayrımı, erişilebilir kapat ve görünümü sıfırla. Masaüstü wheel/drag. Ağaç genişledikçe kaydırılabilir, çakışan düğüm/ok veya ekran dışı kontroller yok. Tek uzun listeye dönüşülmez.
- Maliyet/verim açısından tek ortak kart bileşeni, tek veri kaynaklı grafik yerleşimi ve bağlantı katmanı; görsel efekt/ikonlar performansa göre sade ve önbellekli. Bilgi, ekonomi ve araştırma simülasyonu mevcut kurallara bağlı kalmalı. Yeni motor, harici ücretli araç veya elle her ırk için ayrı UI gerekmez.

## Claude için kabul sınırları

1. Bu görsel estetik ve yerleşim referansıdır; içindeki isimler, puan sayıları, %62 ilerleme, süre ve bağlantılar temsili. Gerçek teknoloji kataloğu, proje sınırı, prerequisite, araştırma durumu ve rakamlar mevcut koddan okunmalı. Görseldeki düğümleri mekanik olarak ekleme ya da sahte verilerle ekranı doldurma.
2. Ağaçta gezegen habitatı, üretim yaklaşımı ve ırka uygun başlangıç teknolojileri gerçek kurallarla uyumlu; sucul yol karasal karşılığını açmadan ilerleyebilir. Ortak önkoşul/alternatif yol anlamı korunur.
3. Mobil yatay ekran ve masaüstü için temel gezinme, düğüm durumu, çoklu bilim maliyeti ve kuyruk eylemlerinin çalışmasını verimli test et; kaydet/yükle sonucu ve araştırma ekonomisi regresyonunu kontrol et. Uygulama yapıldığında raporda gerçek ekran görüntüsü ve tamamlanan/kısmi kalan noktalar belirtilsin.
4. Görseldeki yumuşak renk ve görünüm örnek alınır; renk tek durum göstergesi değildir. Aynı çözünürlükte yüksek kaliteli WebP olarak saklanan görsel bir UI prototipidir, oyun kodu veya doğrudan kullanılacak sprite atlası değildir.

İlişkili plan: [ROADMAP_PRIORITY_V2.md](../ROADMAP_PRIORITY_V2.md), “Araştırma UI — gerçek dallanan görsel ağaç önerisi ve saha notu”. Bu tasarım referansı mevcut paket sıralamasını değiştirmez.
