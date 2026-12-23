# Maden kataloğu — ENDÜSTRİ-1

Kaynak: `src/sim/ores.ts`, `src/sim/geology.ts`, `src/sim/mining.ts`. Testler: `tests/e1ore.test.ts`. Karar: DEC-0081 – DEC-0084.
Sayılar oyun dengesidir; bilimsel bolluk iddiası taşımaz.

## 1. Önceki durumun envanteri (KOMPLEKS-3, `e1b147a`)

| Alan | Durum |
|---|---|
| Kaynak kimlikleri | 14: water, silicate, carbon, iron, nickel, iridium, platinum, copper, aluminum, titanium, tungsten, gold, lithium, uranium |
| Ürünler | 6: steel, wire, alloy, components, fuel, biomass |
| Tarifler | çelik, tel, hafif alaşım, sentetik yakıt (rafineri); bileşen (atölye) |
| Başlangıç yatakları | silikat, demir, karbon, bakır; %50 bollukta da alt sınırın altına inmez |
| Kayıt / şema | 16; damar = kaynak + katman + karolar + biçim, tek element |
| Ağ | protokol 13; damar yalnız devletin bilgisi kadar gönderilir |
| Arayüz | maden hedef kartı, karo kartı, maden katmanı, element filtresi, stok listesi |

## 2. On beş aile

Aile bir **cevherdir**, kimyasal element değildir. Stokta tutulan ton, cevherden kazanılan ana bileşenin tonudur.

| Kimlik | Cevher | Kazanılan | Ağırlık | Olağan tenör | Olası yan bileşen | Uygun jeoloji |
|---|---|---|---|---|---|---|
| `silicate` | Taş (silikat) | yapı taşı | 100 | %90 | Mg | kayaç, volkanik |
| `iron` | Demir cevheri | Fe | 85 | %50 | Ti, Cu, nadir toprak | metal, kayaç |
| `silicon` | Yüksek saflıkta kuvars | Si | 80 | %70 | Al, Li | kayaç, okyanus |
| `aluminum` | Boksit | Al | 60 | %26 | Ti, Fe, nadir toprak | kayaç, okyanus |
| `carbon` | Karbon yatağı | C | 45 | %70 | nadir toprak, U | okyanus, buz, kayaç |
| `magnesium` | Manyezit | Mg | 35 | %24 | B, Li | okyanus, volkanik |
| `phosphate` | Fosfat kayası | P | 30 | %25 | nadir toprak, U | okyanus, kayaç |
| `copper` | Bakır cevheri | Cu | 25 | %1,2 | Au, Ni, Pt | volkanik, metal |
| `nickel` | Nikel cevheri | Ni | 18 | %1,6 | Cu, Pt, Ir | metal, volkanik |
| `titanium` | İlmenit | Ti | 15 | %6 | Fe | metal, volkanik, kayaç |
| `boron` | Borat | B | 12 | %15 | Li, Mg | volkanik, okyanus |
| `lithium` | Lityum cevheri | Li | 8 | %1,3 | B, W | kayaç, volkanik |
| `rareEarth` | Nadir toprak (tek aile) | nadir toprak elementleri | 6 | %3 | P, Fe, U | volkanik, kayaç |
| `tungsten` | Volfram cevheri | W | 4 | %0,6 | Cu, Au | volkanik, kayaç |
| `uranium` | Uranyum cevheri | U | 2 | %0,3 | Cu, Au | kayaç, okyanus |

**Taş ile silisyum ayrımı:** `silicate` sıradan yapı taşıdır. `silicon` sanayiye uygun saf kuvarstır. İkisi ayrı yataktır ve biri diğerinin bileşeni olamaz; aynı ton iki kez sayılmaz (test var).

**Biyoloji ayrı:** bor veya silisyum tabanlı yaşam, elementini ortamdaki çözelti, toz ve besin ağından alır. Bu, haritadaki yatak değildir ve yatak yokluğu türü öldürmez. Kurgu biyokimyasıdır.

## 3. Eski kimliklerin eşlemesi

| Eski kimlik | Yeni durum | Eski kayıtta |
|---|---|---|
| silicate, iron, carbon, copper, aluminum, nickel, titanium, lithium, tungsten, uranium | aynı kimlikle aile | stok, hedef, tarif ve yatak aynı |
| gold, iridium, platinum | korunur; yeni zeminde yalnız başka cevherin bileşeni | eski yataklar ve göktaşı kaynakları aynı |
| water | korunur, cevher değil | aynı |
| — | eklendi: silicon, magnesium, phosphate, boron, rareEarth (listenin sonuna) | eski dünyada yatakları yok |

Hiçbir kimlik silinmedi veya yeniden adlandırılmadı.

## 4. Kayıt geçişi (16 → 17)

- Her damara tek bileşenli, olağan tenörlü cevher eklenir (`plainOre`). Bu tenörde verim çarpanı tam 1'dir: eski maden eskisi gibi çalışır.
- Rezerv, stok, araç, bina, kompleks ve üretim kuyruğuna dokunulmaz.
- Zaten cevheri olan damar değişmez; geçişi iki kez uygulamak aynı sonucu verir.
- Eski dünyanın jeolojisi sürüm 2'de (veya daha eskisinde) kalır. Yeni aileler yalnız yeni dünyalarda (sürüm 3) bulunur.

## 5. Cevherin kütlesi

- Bir damar `{ g, with }` taşır: ana bileşenin ve diğerlerinin milyonda payı. Toplam en çok 1.000.000'dur; kalan gang (işe yaramaz kayaç).
- Karolar yalnız ana bileşenin tonunu tutar. Cevher kütlesi ve yan bileşenler bundan hesaplanır; ikinci bir rezerv yoktur.
- Çıkarılan her ton, bütün bileşenlerin payını yerden kalıcı olarak alır. Damar o ana kadar verdiği tonu (`dug`) hatırlar; yan ürünün aynı tonu iki kez sayılamaz.
- Tenör saatlik verimi %70 – %130 arasında değiştirir. Toplam rezerv değişmez.

## 6. Yan ürün

- "Yan ürün ayrıştırma" araştırması ve **çalışan rafineri** gerekir. Rafineri saatinin en çok yarısını kullanır; bir ton, çeyrek parti iş tutar. İşçi ve enerji aynı rafinerinindir.
- Teknoloji yoksa bileşen karonun artık yığınında kalır; teknoloji gelince boş rafineri işiyle geri kazanılır (DEC-0090).
- Depoyu doldurmamak için her yan ürünün bir üst sınırı var; sınırdaki ürün ayrılmaz.

## 7. Bilgi

| Bilgi | Ne zaman |
|---|---|
| Belirti ("?") | yüzey keşfi |
| Cevher adı, yaklaşık tenör ve ton | örnek analizi |
| Kesin tenör, yan bileşenler, pay ve kütle | İleri jeoloji (ölçüm) |

Bilinmeyen bileşen oyuncuya "ayırt edilmedi" diye yazılır. YZ aynı bilgiyle karar verir. Ağ görünümünde bilinmeyen bileşen ve damarın geçmişi gönderilmez.

## 8. Çıkarım yöntemleri

`METHODS` tek tablodur: ortam, derinlik, modül, teknoloji. Bugün açık olanlar: açık ocak, deniz tabanı, yeraltı (150 – 1.200 m), derin sondaj (1.200 – 3.000 m). ENDÜSTRİ-2 ile sıvıdan ayrıştırma ve biyolojik toplama da açıldı (çevre toplayıcı). Tanımlı ama **kapalı** olan: asteroit madeni (uzay paketleri).

## 9. Temel ilerleme

Bütün binaların ve temel ürünlerin girdileri başlangıç yataklarından üretilebilir (test var). Hafif alaşımın üç seçeneği var: alüminyum, titanyum veya magnezyum. Yeni ailelerin varsayılan stok hedefi 0'dır; dünyada olmayan bir şey için uyarı çıkmaz.
