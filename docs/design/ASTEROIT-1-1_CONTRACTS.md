# Asteroit ekonomisinin devamı: üç paketin sözleşmesi

**Durum: PLAN. Bu belgedeki hiçbir madde kodlanmadı, denenmedi ve oyunda yok.** ASTEROİT-1.1 yalnız sınırları yazar ki sonraki paketler
bugünkü defterleri (yatak, araç bölmesi, karo deposu, tersane) ikinci kez kurmasın. Uygulama sırası değişmedi: KOLONİ-1 → UZAY-LOJİSTİK-1 →
YÖRÜNGE-ALTYAPI-1. Her biri ayrı kullanıcı onayı ister.

## 0. Üç paket için ortak kurallar

| Kural | Bugünkü karşılığı |
|---|---|
| Bir ton yalnız bir yerdedir | Yatak (`Body.sectors[].surface/underground`), araç bölmesi (`Unit.craft.cargo`), karo deposu; geçiş anı tek emirdedir |
| Rezerv tek defterdir | Üs, araç ve başka bir devlet aynı damardan çeker; ayrı "asteroit stoku" açılmaz |
| Bilinmeyen gösterilmez | Tenör ve miktar yalnız okuyan devlete gider; ticaret veya izin bilgi açacaksa bunu ayrı bir emir yapar |
| Bedel fiziksel | İtici, malzeme, iş ve elektrik. Para birimi ve puan yok |
| Oyuncu ve YZ aynı emri verir | Yeni emirler `validateCommand` içinden geçer, konak son sözü söyler |
| Gezegen madeni değerini korur | Bol cevherde ev madeni ucuz kalır; asteroit yerel kıtlık, zengin damar ve stratejik cevher içindir |

## 1. KOLONİ-1: asteroitte kalıcı maden karakolu

**Bağımlılık:** AST-03, AST-04, GEN-SPACE-09/10.

- **Yer:** karakol bir asteroit *karosuna* kurulur. Karonun sahipliği gezegendeki kuralla aynıdır; gövdenin tamamı alınmış sayılmaz.
- **Rezerv:** karakolun matkabı aynı `Vein` kaydından düşer. Aynı gövdedeki yabancı araç veya karakol da aynı kayıttan düşer; ortak damarda
  saatlik tavan karo sahiplerine göre bölünür (`veinCap`).
- **Yaşam:** mürettebatlı karakol besin, sıvı, elektrik ve ısı ister. Mürettebatsız karakol yalnız elektrik ve bakım ister, ama yerinde karar
  veremez.
- **Yerinde işleme:** girdi cevherdir, çıktı işlenmiş malzeme ve artıktır. Kütle korunur, artık karoda kalır. Reçeteler mevcut `processes`
  kayıtlarıdır; asteroide özel ucuz reçete açılmaz.
- **Veri taslağı (yalnız öneri):** `Colony` kaydı asteroit gövdesini de gösterebilir; `kind: 'outpost'`, `crew` (0 olabilir). Kayıt şeması
  gerektiğinde artar ve göç testi ister.
- **Karar bekler:** en küçük nüfus, terk edilen karakolun mülkiyeti.

## 2. UZAY-LOJİSTİK-1: buz, itici, aktarma ve ortak hak

**Bağımlılık:** KOLONİ-1'in karakolu, UZA1-06, GEN-FLEET-01/02, GEN-SPACE-04/08.

- **Buz:** bugün yalnız okunur ve kilitlidir (`lodesAt` → `lock`). Kazmak ısıtıcı ve kapalı toplama ister; matkap tek başına yetmez.
- **Buzdan itici:** su, elektrikle ayrıştırılır. Teknolojisi ve tesisi olmayan devlet itici alamaz. Elektrik bedeli ton başına yazılır.
- **Aktarma:** tanker ve çekici, yanaşmış iki araç arasında ton aktarır. İki tarafın toplamı değişmez; uzaktan yakıt eşitleme yoktur.
- **Kuyuya inmeyen hat:** asteroit → yörünge deposu → başka yörünge. Bugün seferin en ağır bedeli evden kalkışın iticisidir; bu hat o bedeli
  ancak fiziksel bir depo ve araç varsa düşürür.
- **Üretim yeri:** cevheri taşımak veya yerinde işleyip taşımak, iki yolun kütlesi ve süresiyle karşılaştırılır. Oyun birini zorlamaz.
- **Ticaret ve izin sınırı:** `right { owner, guest, bodyId, sector?, res?, tonnes, until }` kadar bir kayıt yeterlidir. İzin rezervi
  göstermez, yalnız kazma hakkı verir. Bilgi satmak ayrı bir işlemdir.
- **Karar bekler:** izin ihlali ne olur (savaş paketiyle birlikte).

## 3. YÖRÜNGE-ALTYAPI-1: cevherden yörünge sanayisine

**Bağımlılık:** UZAY-LOJİSTİK-1, UZA1-06, UZA1-07.

- **Yörünge deposu:** istasyon, karo deposuyla aynı stok defterini kullanan bir yerdir. Kapasitesi ve kütlesi vardır.
- **Tersane:** asteroit cevheri veya işlenmiş malzeme gezegene inmeden yörüngede harcanır. Büyük modüler gemi ancak burada anlamlıdır; yerden
  tek parça kalkmaz.
- **Yeniden kullanım:** kalkış kademesi bugün her seferde yenilenir. Geri alınan kademe bir araçtır; dönüş iticisi ve bakımı ödenir.
- **İleride:** damar tükenmesi ve rekabet, ortak damar anlaşması, asteroit yörüngesini değiştirme. Yörünge değiştirme itki × süre ile
  hesaplanır; anlık ışınlama ve ücretsiz yaklaştırma yoktur.
- **Korunacak denge:** yalnız gezegende kalan bir ırk da ilerleyebilmelidir. Uzay sanayisi bir yoldur, tek yol değildir.

## 4. Bu pakette bilinçle yapılmayanlar

Büyük madenci, tanker, çekici, kalıcı üs, yörünge tersanesi, ticaret, buzdan su ve yakıt, yörünge değiştirme ve bunlara ait çok oyunculu
kurallar. Mevcut ekranlarda "yakında" düğmesi de yoktur; yalnız buz yatağı neden kazılamadığını söyler.
