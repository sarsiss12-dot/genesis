# KOLONİ-1: defter kuralları ve sonraki paketlere bırakılanlar

İlk bölüm oyunda çalışan kuralları anlatır. İkinci bölüm **plandır**: oradaki hiçbir madde kodlanmadı, denenmedi ve oyunda yok.

## 1. Çalışan kurallar (kayıt/şema 31, protokol 28)

| Kural | Karşılığı |
|---|---|
| Devlet başına, gövde başına tek koloni defteri | `PoliticalState.life.colonies[]`, `bodyId` ile; ikinci kit aynı deftere katılır |
| Bir ton ve bir kişi yalnız bir yerdedir | Ev deposu → araç bölmesi (`Unit.craft.cargo`, `larder`, `kit.folk`) → karo deposu. Araç kalkınca evin defterinden düşer, boşalınca hedefe yazılır |
| Karo ancak kit kurulunca sahiplenilir | `settle` emri, `op: 'found'`; gerçek iş-saat ve gerçek elektrik ister. Uzaktan claim yoktur |
| Kit karoda durur | `Sector.camp { part, n, wh, wear, up, … }`; aynı türden en çok 6 kit |
| Yaşam önce gelir | Batarya önce yaşam desteğine, sonra matkaba, en son tezgâha gider. Gece payı ayrılır |
| Sefer tek emirdir | `voyage` emri: yapım → yükleme → pencere → kalkış → iniş → kurulum ya da boşaltma. En çok 4 sefer |
| İkmal yerleşimciyi izleyebilir | Yerleşim daha yoldayken ikmal emredilebilir; yerleşimcilerden sonra kalkar, erken varırsa yörüngede bekler |
| Bilinmeyen gösterilmez | Hedef uygunluğu yalnız ölçülen yörünge, okunan ışık ve haritalanan zeminden hesaplanır. Yabancı seferler görünmez |

**Terk kararı (geçici, açık karar):** oyuncu karoyu bırakırsa karo sahipsiz kalır, orada kalan mal silinir ve defterde kayıp yazılır. Hiçbir
şey başka devlete geçmez. Hasar, enerji kaybı ya da nüfus ölümü sahipliği kendiliğinden değiştirmez; tesis yalnız durur. El koyma ve
yağma kuralı savaş paketine bırakıldı.

## 2. Plan: bu pakette bilinçle yapılmayanlar

| Konu | Paket | Bugünkü sınırla bağı |
|---|---|---|
| Buzdan itici, tanker, çekici, yörünge deposu | UZAY-LOJİSTİK-1 | Buz okunur ama kilitlidir. Yerleşim gemisi tek yöndür, çünkü orada itici doldurulamaz |
| Karakoldan sürekli ve kendiliğinden taşıma | UZAY-LOJİSTİK-1 | Bugün oyuncu maden seferi (`run`) ya da ikmal seferi emreder; YZ yerleşimini kendi yeniler |
| Büyük modüler gemi, istasyon, tersane | YÖRÜNGE-ALTYAPI-1 | Yerden tek parça kalkan en ağır kademe 560–580 t itici taşır |
| Toplu göç, sivil ulaşım | ayrı karar | Bir gemi 8 kişi taşır |
| Uzay göçebeliği (yörünge yaşamı) | YÖRÜNGE-ALTYAPI-1 sonrası | `Colony` bugün bir gövde ve karo ister |
| Bağımsız devlet, koloni diplomasisi, savaş ve el koyma | F8 ve sonrası | Koloni her zaman kurucu devletindir |
| Dünyalaştırma, gaz devi kolonisi | ayrı karar | Kapalı kit dış ortamı değiştirmez; gaz gövdeye inilmez |
