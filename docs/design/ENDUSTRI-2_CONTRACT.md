# ENDÜSTRİ-2 sözleşmesi — işlenmiş malzemeler

**Durum: 1–5. adımlar kodlandı (2A: DEC-0088, DEC-0089; 2B: DEC-0090, DEC-0091); 6. adım sonraki paket.** Gerçek tarifler ve sayılar koddan üretilir: [bench/e2/processes.md](../../bench/e2/processes.md); çevresel kaynaklar: [bench/e2/surroundings.md](../../bench/e2/surroundings.md). Aşağıdaki sınıf tablosu ilk öneridir; koddan ayrıldığı yerde kod geçerlidir. Dayanak: [ORE_CATALOGUE](ORE_CATALOGUE.md), DEC-0085. İş kimlikleri: IND2-01 – IND2-10 ([ROADMAP_PRIORITY_V2](../ROADMAP_PRIORITY_V2.md)).

## Kurallar

1. Rafinasyon kompleks içindeki bir işlemdir. Her saf metal için ayrı zorunlu stok yoktur.
2. Stokta işlenmiş **sınıflar** tutulur. Bir sınıfın birden çok tarifi olur.
3. Seçilen tarif gerçek fark yaratır: maliyet, kütle, dayanım, enerji, işçilik. Yalnız adı değişen tarif olmaz.
4. Nadir girdiler az miktarda kullanılır ve sınıfı iyileştirir; temel sınıfların nadir girdisiz bir tarifi her zaman vardır.
5. Vida, çivi gibi mikro stok yoktur.
6. Çıkan kütle giren kütleyi aşmaz; fark artık olarak yazılır.

## On iki sınıf

| Sınıf | Bugünkü karşılığı | Temel tarif girdisi | Seçenekler (öneri) | Mekanik / biyoorganik karşılık |
|---|---|---|---|---|
| İnşaat malzemesi | ham silikat | taş | taş + karbon (hafif), taş + magnezyum (su altı) | döküm blok / kireçli kabuk |
| Yapısal alaşım | `steel` | demir + karbon | demir + nikel (soğuk, düşük karbon) | çelik iskelet / mineral kemik |
| Hafif alaşım | `alloy` | alüminyum | titanyum (güçlü, pahalı), magnezyum (en hafif, enerji çok) | panel / gözenekli kabuk |
| Yüksek dayanımlı alaşım | — | yapısal alaşım + titanyum | + nadir toprak veya volfram (az miktar) | dövme / lifli katman |
| Isıya dayanıklı malzeme | — | taş + karbon | volfram, iridyum (az miktar) | karo / silikat kabuk |
| İletken | `wire` | bakır | alüminyum (hafif, daha çok ton), altın kaplama (kayıpsız) | kablo / sinir demeti |
| Yarı iletken | — | silisyum + enerji | bor ve fosfat katkısı (yüksek verim) | yonga / kristal organ |
| Seramik/optik | — | silisyum veya taş | bor camı, nadir toprak camı | mercek / saydam zar |
| Kompozit | — | karbon + hafif alaşım | bor lifi | lif plaka / kitinimsi kat |
| Enerji depolama | batarya maliyeti | bakır + karbon | lityum (hafif), nikel | hücre / elektrik organı |
| Biyomalzeme | `biomass` | biyokütle | fosfat (daha hızlı büyüme) | polimer / doku |
| Nükleer yakıt | — | uranyum | — (kurgu temelli karşılık yok) | çubuk / korumalı kapsül |

**İleri sınıflar (sonra):** nano malzeme, süperiletken, meta malzeme, akıllı malzeme. Her biri kendi araştırmasına ve en az bir strateji girdisine bağlıdır.

## Veri sözleşmesi

```ts
interface Process {            // tarifin yerine geçer
  id: string;
  out: ProcessedClass;
  amount: number;              // t
  inputs: MaterialMap;         // t; ham aile, işlenmiş sınıf veya yan ürün
  waste: number;               // t; girdi = amount + waste
  energyKwh: number;
  work: number;                // işçi-saat
  tech: string | null;
  family: 'mechanical' | 'organic' | 'both';
  quality: { mass: number; strength: number; heat: number; loss: number }; // binde, 1000 = temel tarif
}
```

- Stok anahtarı sınıftır. `quality`, stok partilerinin ağırlıklı ortalaması olarak sınıf başına tek kayıtta tutulur; parti listesi tutulmaz.
- Bir ürün veya bina "sınıf X, en az dayanım Y" ister; tarif adı istemez.
- Otomasyon önce yereldeki girdiyle çalışan en ucuz tarifi seçer. Oyuncu sınıf başına "ucuz / hafif / dayanıklı" önceliği verebilir.

**Koddaki fark:** `energyKwh` ve `work` saklanmaz; tek `time` alanından hesaplanır (DEC-0089). `fluid` (kolonin çözücüsünden çekilen ton), `carbonLife` ve `stopgap` (yalnız darlıkta) alanları eklendi. Araç tasarımı için okuma arayüzü `specOf(koloni, sınıf)`: yoğunluk, dayanım, ısı sınırı, kayıp.

## Geri dönüşüm, lojistik

- Yıkım bugünkü gibi malzemenin yarısını geri verir; IND2 ile sınıf olarak döner.
- Artık yığını (`waste` ve ayrılmamış yan bileşen) yerinde birikir; sonradan ayrıştırılabilir.
- Taşıma bugünkü depo menzili, araç ve ton kuralını kullanır. Yeni taşıma sistemi yoktur.

## Geçiş planı

| Adım | İş | Bağımlılık | Kayıt |
|---|---|---|---|
| 1 | Sınıf kimlikleri; `steel`, `wire`, `alloy`, `fuel`, `biomass`, `components` aynı kimlikle kalır | ENDÜSTRİ-1 | sürüm artışı, içerik aynı |
| 2 | Tarif verisi `Process` biçimine taşınır, sayılar aynı | 1 | yok |
| 3 | Yarı iletken, seramik, kompozit, ısıya dayanıklı sınıflar; yeni bina maliyetlerinde kullanılmaz | 2 | yeni anahtarlar 0 |
| 4 | Kalite ortalaması; araç ve yeni binalar sınıf ister | 3, araç kütle modeli | eski stok kalite 1000 |
| 5 | Artık yığını, sıvıdan ayrıştırma, biyolojik toplama | 2 | yığın 0 |
| 6 | Strateji girdileri ve ileri sınıflar | 4, araştırma ağacı | — |

Her adımda eski kayıt açılır ve üretim kuyruğu korunur. 1 ve 2. adımlar aynı tohumda aynı durum özetini vermelidir.

## Kabul ölçütü (öneri)

- Hiçbir temel sınıf, nadir girdi yok diye üretilemez kalmaz.
- Her sınıfta en az iki tarif aynı 40 günlük akışta ölçülebilir fark üretir.
- Stok listesi 640x360'ta iki sütunu aşmaz.
