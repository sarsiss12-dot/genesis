# KOLONİ-1.1: birim sözleşmesi (kayıt/şema 32, protokol 29)

Tek fiziksel birim **kilogramdır**. Ton ve kişi-gün yalnız gösterim ve kapasite birimidir; aralarındaki çevirme tek yerdedir: `src/sim/hold.ts`.

## 1. Harita

| Nicelik | Nerede tutulur | Tutulan birim | kg karşılığı |
|---|---|---|---|
| Yaşam sıvısı, koloni deposu | `Colony.liquid` + `Colony.liquidKg` | tam ton + tona tamamlanmamış tam kg (1–999; 0 ise alan yok) | `solventKg = 1000·liquid + liquidKg` |
| Yaşam sıvısı, gemi ambarı ve emirler | `Larder.liquid` | porsiyon = bir kişinin bir günlük sıvısı | `LIQUID_KG = 3` |
| Besin, koloni ve ambar | `Colony.food`, `Larder.food` | tayın = bir kişinin bir günü | `RATION_KG = 1` |
| Kabin yaşam desteği | `craft.life.days` | kişi-gün | besin 1 kg + sıvı 3/5 kg = 1,6 kg (`MOUTH_KG`) |
| Yolcu | `kit.folk` | kişi | `FOLK_KG = 80` (giysi ve eşya ile) |
| Uçuş ekibi | kabin parçasının içinde | – | kabin ağırlığına dahildir, ayrıca sayılmaz |
| Mal | `MaterialMap` | tam ton | 1.000 |
| İtici, evde | `stock.fuel` | tam ton | 1.000. Yaşam sıvısından **ayrı** stoktur; tarifle üretilir, bir ton iki yerde sayılmaz |
| İtici, araçta | `spaceflight.fuelKg` | kg | 1 |
| Uçuş kütlesi | `spaceflight.dryKg + fuelKg` | kg | gövde + yolcu + kabin kumanyası + ambar |

Türün çözücüsü (su, amonyak, metan …) koloninin tek sıvısıdır. Gemi yalnız kendi devletinin kolonileri arasında taşır, bir çözücü başkasına dönüşmez.

## 2. Akış

1. **Tersane:** ayrılan yük kalkışa kadar evin defterindedir.
2. **Kalkış:** besin `n` kg, sıvı `3n` kg, kabin için kişi-gün başına 1 + 0,6 kg evden düşer. Aynı kilogram gemi ağırlığına eklenir.
3. **Yolda:** kişi başına günde 1,6 kg azalır ve gemi o kadar hafifler. Kabin döngüsü sıvının beşte dördünü geri kazanır; bu kazanç yalnız bir kez, "0,6 kg" sayısının içinde sayılır.
4. **Varış:** ambardaki kilogram hedefin defterine yazılır. Depo doluysa kalan gemide durur.
5. **Kitte yaşam:** kişi günde 1 kg besin ve 3 kg sıvı ister. Kitin geri kazandığı pay bu ihtiyaçtan bir kez düşer.
6. **Kayıp:** kaybolan araçla birlikte içindeki kilogram "kayıp" yazılır.

`watchLife` (yalnız test ve ölçüm için) her hareketi kilogramla verir. `tests/koloni11a.test.ts` bütün seferi bu defterle toplar: başlangıç = tüketilen + kaybolan + kalan.

## 3. Yuvarlama

Bütün hareketler tam kilogramdır. Kabin sıvısı yukarı, geri dönen artık aşağı yuvarlanır; ikisi de oyuncu lehine sıvı üretmez. Ev kolonisinin saatlik üretim ve tüketimi eskisi gibi tam tondur.

## 4. Ev kolonisi ile kit arasındaki ölçek

Tarım, sanayi ve hayvancılık yapan kolonide kişi başına sıvı devri günde yaklaşık bir tondur (`liquidNeed`); bu, dünya ekonomisinin eski ve dengelenmiş sayısıdır. Kitte yaşayan koloni yalnız içtiği ve yıkandığı porsiyonla ölçülür. İki ölçek de aynı stoktan kilogramla düşer; fark tüketim hızındadır, birimde değil.

## 5. Eski kayıtlar (v31 → v32)

| Durum | Dönüşüm | Neden |
|---|---|---|
| Kitte yaşayan koloni (pompa ve tank yok) | `liquid` sayısı porsiyondu; aynı sayının 3 katı kg olur | Kayıttaki stok önceden kaç gün yetiyorsa yine o kadar yeter |
| Pompası ya da tankı olan koloni ve ev | sayı ton olarak kalır | Oraya giren sıvı baştan beri tondu |
| Gemi ve tersane ambarı | porsiyon olarak kalır | Anlamı değişmedi |
| Yolda olan araç | eski ağırlığıyla yolunu bitirir (`life.mass` yok); sonraki kalkışta tartılır | Yolu o ağırlıkla hesaplanmıştı |
| v31'de evin porsiyon başına fazladan ödediği ton | geri verilmez | Hangi ödemenin hangi yüke ait olduğu kayıtta yok; geri vermek kaynak hediyesi olurdu |

## 6. Örnekler (`tests/koloni11a.test.ts`)

- 100 t stoktan 100 kişi-gün sıvı: evden 300 kg çıkar (100 t → 99,7 t), gemi 300 kg ağırlaşır, boşaltınca hedefe 300 kg girer.
- 100 t mal 100 t kalır.
- Ambarı aşan yük reddedilir. Dolu sarnıç kalanı gemide bırakır, artık silinmez.

## 7. UZAY-LOJİSTİK-1 için bağımlılık

Tanker ve depo aynı `solventKg` / `fuelKg` defterini kullanmalı; itici için yeni bir "porsiyon" birimi açılmamalı. Bu pakette kodlanmadı.
