# ARAÇ-TASARIM-2 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 teslimi `0e71b3e` (oyun kodu `8e238fb`).
**Test edilen oyun kodu: `34e4113`.** Sonraki commit'ler `src/` altını değiştirmez. Checkpoint'ler: A/B `513d7a7`, C/D/E `34e4113`.
Ölçümler daha önceki kodlarla alındı ve her tabloda yazıyor; `3484ee8` ile `34e4113` arasında yalnız "Üretim akışı" bölümünün açılışı değişti.
İstem: [prompts/ARAC-TASARIM-2.md](../prompts/ARAC-TASARIM-2.md) · Kararlar: DEC-0099 – DEC-0102
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A ortak veri, göç, geri al / ileri al, taslak | TAMAMLANDI | `513d7a7` | tek şema; eski araçlar aynı |
| B dokunmatik 2.5D editör | TAMAMLANDI (emülasyon) | `513d7a7` | sürükle, döndür, ölçekle, simetri, yakınlaştır |
| C parça biçimleri, süsler, ırk görünüşü | TAMAMLANDI | `513d7a7`, `cf47e63` | 22 parçada ek biçim, 25 süs |
| C hareket | KISMEN, istem gereği | `513d7a7` | teker, palet, bacak, yüzgeç, algılayıcı; kapsamlısı V3'te |
| D ham madde eşdeğeri, sunucu denetimi, gizlilik, YZ | TAMAMLANDI | `513d7a7`, `7f6ebbf` | değer katmayan ek parça da söyleniyor |
| E önbellek, stres sahnesi, A/B, uzun koşular | TAMAMLANDI (emülasyon) | `3484ee8` | 200 araç sahnesi eskisinden hızlı |
| F küçük ekran önizlemesi (KI-0074) | TAMAMLANDI (emülasyon) | `513d7a7` | araç ilk ekranda bütün görünüyor |
| Gerçek Android ve ağ kabulü | **KOŞULMADI** | — | §12'deki liste |

## 2. Ne değişti

**Basit ekran aynı kaldı.** Şablonlar ve listeler yerinde. Önizleme artık küçük ekranda da bütün görünüyor. Yeni düğmeler: "Gelişmiş Tasarım", geri al, ileri al, kopyala, "Yeniden yerleştir".

**Gelişmiş Tasarım.** Ortada büyük araç, solda parça türleri, altta seçili parçanın araçları, istenince açılan değerler ve maliyet paneli.
- Parçaya dokunup seçin; sürükleyin, döndürün, büyütün, çoğaltın, silin. Süsü listeden çekip aracın üstüne bırakabilirsiniz.
- Simetri iki türlü: karşı yan veya ön–arka. Eş, asıl parçayla birlikte hareket eder. İki parçadır ve iki kez ödenir.
- İki parmak yalnız görüşü yakınlaştırır ve kaydırır, parça oynatmaz. Farede tekerlek ve sürükleme, klavyede oklar ve Ctrl+Z / Ctrl+Y çalışır.
- Bağlanma yeri, boşta kalan parça ve çakışma ekranda işaretlenir ve nedeni yazılır. Eksikli tasarım taslak olarak saklanır, üretilemez.
- Bir tasarım en çok 24 ek parça taşır; sayaç hep görünür.

**İki ekran arasında kayıp yok.** Basit ekranda bir parçayı değiştirmek yalnız onu değiştirir. Elle yerleşimi yalnız "Yeniden yerleştir" siler. Yapılmış araç ve kuyruktaki emir, tasarım sonradan değişse de aynı kalır.

**Görünüş.** Her ırk parçaları kendi alışkanlığına göre biçimlendirir: kafes iskelet, küre depo, böcek ya da memeli bacağı, vatoz gövde gibi. Oyuncu bütün biçimleri seçebilir. Eski araçlar eskisi gibi çizilir: 1.696 birleşim piksel piksel karşılaştırıldı, fark 0.

**Kayıt ve ağ.** Kayıt ve şema 21, protokol 18. Eski istemci yeni sunucuya bağlanamaz. Rakip yalnız görünen biçimi alır; ek parçanın malzeme sınıfı gönderilmez.

## 3. Veri

`VehicleDesign` tek şema olarak kaldı (`schema: 3`).

| Alan | İçerik |
|---|---|
| yuvalar (`parts`, `mats`, `place`) | önceki paketteki gibi; işlevi ve değerleri belirler |
| `pieces` | ek parça: kimlik, malzeme, bağlandığı taraf, konum, dönüş, ölçek, ayna, karşı yan, simetri grubu |
| `forms` | yuvadaki parçanın çizim biçimi; değere girmez |

Hız, menzil, maliyet kayda yazılmaz ve istemciden kabul edilmez. Sunucu şunları reddeder: bilinmeyen parça, NaN, sonsuz, kesirli veya sınır dışı sayı, kilitli araştırma, başka ailenin ya da kimyanın parçası, 24'ten fazla parça.

## 4. Kurallar

- **Ek işlevsel parça:** en çok 3 depo, 2 algılayıcı, 2 koruma. Bedeli, kütlesi ve işi yuvadakiyle aynıdır.
- **Süs:** bedeli ve kütlesi vardır, değer katmaz. Üst üste gelebilir; işlevsel parçalar gelemez.
- **Ölçek, konum, dönüş, biçim:** yalnız görünüştür.
- **Gövde ve güç:** yerleri aracın yapısına bağlıdır; hareket ve güç takımı sınırlı kaydırılır.

## 5. Bedel ve getiri

290 K, temel kalite. Tam tablo koddan üretilir: [bench/at2/pieces.md](../../bench/at2/pieces.md). Yüzdeler ek parçasız araca göredir.

| Mekanik kara keşif | Hız | Menzil km | Kütle t | Rol | Maliyet |
|---|---:|---:|---:|---:|---:|
| ek parça yok | 57 | 3.333 | 9 | %100 | %100 |
| +1 depo | 55 | 6.666 | 10 | %136 | %104 |
| +3 depo | 51 | 13.333 | 12 | %179 | %112 |
| +2 kamera (değer katmıyor, ekran söylüyor) | 57 | 3.333 | 9 | %100 | %116 |
| +24 süs | 39 | 3.333 | 21 | %68 | %148 |
| 3 depo, 2 kamera, 2 kalkan, 17 süs | 43 | 13.333 | 17,4 | %151 | %190 |

Ek depo en kârlı ektir. Hazır "Uzun menzil" şablonu %114 maliyetle %167 rol verir; üç ek depo %112 maliyetle %179. Elle tasarım, en iyi şablondan yaklaşık 12 puan önde olabilir. Üç depo sınırı bunu bağlar.

**Beş araç üretimi — hazırlanmış sahne** (araştırma, atölye ve rafineri hazır verildi), 40 gün, doğrudan emir:

| Başlangıç | Standart: ilk / 5. araç | 24 ek parça: ilk / 5. araç | Nüfus (üç durumda) | Eksi stok |
|---|---|---|---|---:|
| 3k | 40 / 173 saat | 63 / 342 saat | 3.326 | 0 |
| 50k | 18 / 66 | 29 / 136 | 56.700 | 0 |
| 500k | 18 / 312 | 29 / 369 | 550.800 | 0 |

"Üç durum": araçsız, standart, 24 ek parça. Ağır tasarım daha geç çıkar; nüfusu değiştirmez.

**Ham madde eşdeğeri** yalnız bilgidir ve öyle yazılır. Örnek, [13 numaralı görüntüdeki](../screenshots/ARAC-TASARIM-2/13-budget-1280x720.png) 24 parçalı araç: 56 demir, 28 karbon, 24 bakır. Gerçek gereksinim işlenmiş maddedir ve bir kez düşülür.

## 6. Ekonomik denge, doğal koşular
Hiçbir şey hazır verilmedi. Taban `8e238fb`, yeni `cf47e63`. Sonraki değişiklikler yalnız ekrandadır: editör metni, resim önbelleği ve "Üretim akışı" bölümünün açılışı. Ham: `bench/at2/`.

| Koşu | Sonuç |
|---|---|
| 24 akış × 40 gün: nüfus, maden, rafine | 24'ü de taban ile aynı |
| 120 gün YZ, 3 tohum × 2 bolluk | 6 dosyanın bütün alanları aynı |
| 365 gün, 6 koloni: 861.300 / 854.451 / 163.442 / 127.167 / 5.331 / 8.064 | aynı |
| M1 212.502 / 35.461 t, M7 37.019 / 4.717 t | aynı |
| Şablon tablosu | aynı |

**Kontrollü kıtlık (doğal oyun değildir)**, 365 gün, yatakların beşte biri: dört koloni de taban ile aynı.

YZ eskisi gibi hazır şablon kullanır ve ek parça koymaz. Bu yüzden doğal koşuların aynı çıkması beklenen sonuçtur; oyuncunun ağır tasarımının etkisi §5'te ayrıca ölçüldü.

## 7. Testler

- `npx vitest run`: **83 dosya, 820/820** (önceki: 792). Yeni: `v2design` (22) ve `v2art` (6).
- Arayüz e2e, 16 bağımsız bölüm: **822 geçti, 0 hata** (önceki: 760). Ham: `e2e/results/ui-results.json`.
- Yeni `v2` bölümü uçtan uca: ekle, sürükle, döndür, ölçekle, simetri, geri al, iki parmak, taslak, kaydet, üret, haritada gör. Dokunmayla kara 640×360, biyoorganik 863×360, deniz dibi 640×360; fareyle 1280×720; HUD %70, %100, %120.
- Eski kayıtlar: v1, v8, v11, v14 – v20. v20 fikstürünü `8e238fb` kodu yazdı; araçlar, emirler ve sonraki iki gün aynı çıktı.
- Ağ gizliliği, sunucu denetimi ve determinizm bellek içi taşımayla denendi.

**Değişen eski testler:** yalnız sürüm numaraları (kayıt 20 → 21, tasarım 2 → 3) ve dışa aktarılan tasarımdaki yeni `forms` alanı. Hiçbir eşik gevşetilmedi.

İlk tam arayüz koşusunda 4 hata çıktı; dördü de `v1` testinin eski tasarım sürümünü (2) beklemesiydi. `3484ee8` koşusunda 1 hata çıktı: "Üretim akışı" bölümü, panel aynı anda yenilenince bazen açılmıyordu (4 tekrarda 1). Bu eski hata oyunda düzeltildi (`34e4113`), 4 tekrarın 4'ü geçti ve bütün bölümler yeniden koşuldu.

**Hazırlanmış sahneler:** `v2` arayüz testi araştırma, atölye ve stok ekler; doğal başlangıçta editörün açıldığı ve taslak saklandığı ayrıca denenir. 200 araçlı sahneler araçları doğrudan ekler.

## 8. Simülasyon adımı
`8e238fb` ↔ `7f6ebbf`, Node, çizim hariç, 9 dönüşümlü çift, ms. Ham: `bench/at2/tick-*.tsv`.

| Dünya | Ortalama | Ortanca | p95 | Çift farkı %: ortalama / ortanca / p95 |
|---|---|---|---|---|
| oyuncu 500k | 0,0120 → 0,0119 | 0,0097 → 0,0097 | 0,0207 → 0,0200 | −1 / −1 / −6 |
| YZ 500k | 0,0190 → 0,0187 | 0,0137 → 0,0135 | 0,0510 → 0,0468 | −2 / −1 / −6 |
| YZ 50k | 0,0116 → 0,0117 | 0,0095 → 0,0094 | 0,0251 → 0,0254 | 0 / 0 / −1 |
| YZ 3k | 0,0067 → 0,0067 | 0,0051 → 0,0051 | 0,0139 → 0,0137 | −1 / 0 / −4 |
| 4 YZ 500k | 0,0325 → 0,0325 | 0,0216 → 0,0218 | 0,0898 → 0,0922 | +2 / +1 / +3 |
| **200 araç** | 0,0478 → 0,0469 | 0,0453 → 0,0452 | 0,0613 → 0,0582 | −1 / 0 / −6 |
| **200 ayrı tasarım, 24'er parça** | 0,0544 → 0,0576 | 0,0498 → 0,0515 | 0,0753 → 0,0835 | +4 / +2 / +8 |

Son satırda eski sürüm parçaları bilmez ve aynı araçları parçasız yürütür. Fark tick başına 0,003 ms.

## 9. Çizim
`node e2e/ab.mjs`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, sahne başına 5 dönüşümlü tekrar, tekrarların ortancası. **Gerçek cihaz değildir.** Ham: `bench/at2/ab/`. Eski sürüm parçaları çizmez; "24 parça" satırlarında yeni sürüm daha çok şey çizer.

| Sahne | Yeni kod | Çizim ms, ortalama | Çizim ms, p95 | FPS | Ortalama fark % |
|---|---|---|---|---|---:|
| **200 araç, orta, 10x** | `7f6ebbf` | 9,6 → 8,6 | 15,1 → 14,9 | 9,2 → 9,4 | −10 |
| 200 araç, 24 parça, orta, 10x | `3484ee8` | 9,3 → 8,3 | 15,0 → 15,3 | 9,5 → 9,8 | −11 |
| 200 araç, yakın, 10x | `7f6ebbf` | 12,5 → 11,6 | 24,4 → 23,3 | 7,2 → 7,3 | −7 |
| 200 araç, 24 parça, yakın, 10x | `7f6ebbf` | 11,6 → 11,1 | 22,9 → 22,3 | 7,3 → 7,5 | −4 |
| 200 araç, 24 parça, uzak, 10x | `3484ee8` | 8,2 → 7,5 | 11,1 → 11,9 | 10,9 → 11,1 | −8 |
| 200 araç, 24 parça, yakın, 1x | `7f6ebbf` | 10,7 → 8,0 | 14,7 → 11,3 | 7,3 → 8,2 | −26 |
| yoğun şehir, orta, 10x | `7f6ebbf` | 6,7 → 6,7 | 11,0 → 11,4 | 10,7 → 10,4 | 0 |
| yakın, araçsız, 10x | `7f6ebbf` | 8,4 → 8,2 | 17,4 → 16,8 | 8,5 → 8,7 | −2 |
| uzak, araçsız, 1x | `7f6ebbf` | 2,8 → 3,0 | 4,0 → 4,3 | 28,3 → 27,2 | +6 |

Tabloda her tekrarın ortalama ve p95 değerlerinin 5 tekrar üzerindeki ortancası var. Düşen tick her sahnede 0. Araçlı sahnelerin hepsinde ortalama çizim ucuzladı. Araçsız sahnelerde ve şehirde tekrar aralıkları örtüşüyor; güvenilir fark yok.

**Bulunan ve düzeltilen gerileme.** İlk ölçümde (`7f6ebbf`) uzak görünümde p95 10,7 → 13,2 ms çıktı: çok sayıda resim aynı karede yapılıyordu. Artık karede en çok 8 resim yapılır, küçük araçlarda 12 yerine 6 hareket adımı saklanır. Yeniden ölçümde (`3484ee8`) fark 11,1 → 11,9 ms'ye indi; ortalama 8,2 → 7,5 ms. Uzak görünümde p95 hâlâ yaklaşık %7 pahalı, tekrar aralıkları kısmen örtüşüyor.

**Parça sınırı neden 24?** 200 farklı araç aynı anda görünürken (oyundan ağır, yapay sahne) ve editörde 400 piksellik tek araçla, 5 tekrar, ×4 yavaşlatma. Ham: `bench/at2/piece-budget.json`.

| Ek parça | Editör, bir araç ms | Harita, saklanan resimlerle ms | Harita, doğrudan çizim ms | Kalabalığın ilk karesi ms |
|---:|---:|---:|---:|---:|
| 0 | 7,3 | 12,1 | 109 | 113 |
| 12 | 11,7 | 12,5 | 232 | 125 |
| **24** | **16,0** | 12,2 | 355 | 129 |
| 48 | 24,3 | 14,7 | 566 | 140 |

Haritada maliyeti parça sayısı belirlemiyor. Sınırı editör koyuyor: 24 parça bir ekran karesine (16,7 ms) sığıyor, 48 sığmıyor.

## 10. Görüntüler
`docs/screenshots/ARAC-TASARIM-2/` (emülasyon; araştırma ve stok hazır verilmiş sahneler).

| Konu | Kara 640×360 | Biyoorganik 863×360 | Deniz dibi 640×360 |
|---|---|---|---|
| Basit ekran | [01](../screenshots/ARAC-TASARIM-2/01-simple-land-640x360.png) | [01](../screenshots/ARAC-TASARIM-2/01-simple-bio-863x360.png) | [01](../screenshots/ARAC-TASARIM-2/01-simple-subsea-640x360.png) |
| Editör, HUD %70 | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud70-land-640x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud70-bio-863x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud70-subsea-640x360.png) |
| Editör, HUD %100 | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud100-land-640x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud100-bio-863x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud100-subsea-640x360.png) |
| Editör, HUD %120 | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud120-land-640x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud120-bio-863x360.png) | [02](../screenshots/ARAC-TASARIM-2/02-editor-hud120-subsea-640x360.png) |
| Ek parça | [03](../screenshots/ARAC-TASARIM-2/03-added-land-640x360.png) | [03](../screenshots/ARAC-TASARIM-2/03-added-bio-863x360.png) | [03](../screenshots/ARAC-TASARIM-2/03-added-subsea-640x360.png) |
| Sürüklerken | [04](../screenshots/ARAC-TASARIM-2/04-dragging-land-640x360.png) | [04](../screenshots/ARAC-TASARIM-2/04-dragging-bio-863x360.png) | [04](../screenshots/ARAC-TASARIM-2/04-dragging-subsea-640x360.png) |
| Simetrik, döndürülmüş çift | [05](../screenshots/ARAC-TASARIM-2/05-pair-turned-land-640x360.png) | [05](../screenshots/ARAC-TASARIM-2/05-pair-turned-bio-863x360.png) | [05](../screenshots/ARAC-TASARIM-2/05-pair-turned-subsea-640x360.png) |
| Süs | [06](../screenshots/ARAC-TASARIM-2/06-ornament-land-640x360.png) | [06](../screenshots/ARAC-TASARIM-2/06-ornament-bio-863x360.png) | [06](../screenshots/ARAC-TASARIM-2/06-ornament-subsea-640x360.png) |
| Maliyet ve değerler | [06b](../screenshots/ARAC-TASARIM-2/06b-cost-land-640x360.png) | [06b](../screenshots/ARAC-TASARIM-2/06b-cost-bio-863x360.png) | [06b](../screenshots/ARAC-TASARIM-2/06b-cost-subsea-640x360.png) |
| İki parmakla yakınlaştırma | [07](../screenshots/ARAC-TASARIM-2/07-pinched-land-640x360.png) | [07](../screenshots/ARAC-TASARIM-2/07-pinched-bio-863x360.png) | [07](../screenshots/ARAC-TASARIM-2/07-pinched-subsea-640x360.png) |
| Boşta parça uyarısı | [08](../screenshots/ARAC-TASARIM-2/08-loose-land-640x360.png) | [08](../screenshots/ARAC-TASARIM-2/08-loose-bio-863x360.png) | [08](../screenshots/ARAC-TASARIM-2/08-loose-subsea-640x360.png) |
| Başka biçim | [09](../screenshots/ARAC-TASARIM-2/09-form-land-640x360.png) | [09](../screenshots/ARAC-TASARIM-2/09-form-bio-863x360.png) | [09](../screenshots/ARAC-TASARIM-2/09-form-subsea-640x360.png) |
| Basit ekrana dönüş | [10](../screenshots/ARAC-TASARIM-2/10-simple-again-land-640x360.png) | [10](../screenshots/ARAC-TASARIM-2/10-simple-again-bio-863x360.png) | [10](../screenshots/ARAC-TASARIM-2/10-simple-again-subsea-640x360.png) |
| Üretim | [10b](../screenshots/ARAC-TASARIM-2/10b-production-land-640x360.png) | [10b](../screenshots/ARAC-TASARIM-2/10b-production-bio-863x360.png) | [10b](../screenshots/ARAC-TASARIM-2/10b-production-subsea-640x360.png) |
| Dünya | [11](../screenshots/ARAC-TASARIM-2/11-world-land-640x360.png) | [11](../screenshots/ARAC-TASARIM-2/11-world-bio-863x360.png) | [11](../screenshots/ARAC-TASARIM-2/11-world-subsea-640x360.png) |
| Dünya, yakın | [11b](../screenshots/ARAC-TASARIM-2/11b-world-near-land-640x360.png) | [11b](../screenshots/ARAC-TASARIM-2/11b-world-near-bio-863x360.png) | [11b](../screenshots/ARAC-TASARIM-2/11b-world-near-subsea-640x360.png) |

- **Önce / sonra, basit ekran 640×360:** [önce](../screenshots/ENDUSTRI-2.1-ARAC-TASARIM-1/b2-template-subsea-640x360.png), [sonra](../screenshots/ARAC-TASARIM-2/01-simple-subsea-640x360.png)
- **Aynı kimyalı farklı ırklar, mekanik ve biyoorganik:** [14-race-looks](../screenshots/ARAC-TASARIM-2/14-race-looks.png). Her satırda parçalar ve kimya aynı, her sütun ayrı ırk. Çizim koduyla üretilmiş tablodur, oyun ekranı değildir.
- [Fareyle editör](../screenshots/ARAC-TASARIM-2/12-mouse-1280x720.png), [dolu parça bütçesi ve maliyet paneli](../screenshots/ARAC-TASARIM-2/13-budget-1280x720.png)

## 11. Açık sorunlar (KI-0073, KI-0074, KI-0075)
- Gerçek Android ve gerçek ağ KOŞULMADI (KI-0001, KI-0002, KI-0063). Editörün parmakla kullanımı ve ısınma gerçek telefonda görülmedi.
- Listeden süs fırlatır gibi bırakılırsa Chromium bir sonraki dokunuşu "kaydırmayı durdur" sayıp yutuyor (ölçülen: 0,1 – 0,5 saniye içinde). Bir an durup bırakınca olmuyor.
- Uzak görünümde 200 ayrı 24 parçalı araçta çizim p95'i yaklaşık %7 pahalı (§9).
- Ek depo öteki eklerden belirgin kârlı (§5).
- YZ ek parça kullanmıyor; hazır şablonları ırk biçimleriyle üretiyor.
- 640×360'ta değerler paneli açıkken araç küçülür; panel kapanınca eski boyuna döner.
- Yol haritasında kalanlar: gövdeye özgü yerçekimi (VDES-06), YZ'nin ileri malzemeye geçişi (VDES-07), kompleks bazlı stok (IND21-04), işgücü gecikmesi (IND21-05), biyoorganik stok adları (IND2-08).
- Sonraki paket ARAÇ-TASARIM-3: hava araçları ve kapsamlı hafif animasyon. Bilim ağacı, yörünge ve asteroit ayrı paketlerdir.

## 12. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; araçlar, tasarımlar ve kuyruk yerinde ve eskisi gibi görünüyor.
2. Tasarım ekranında araç kaydırmadan bütün görünüyor (HUD %70, %100, %120).
3. "Gelişmiş Tasarım" açılıyor; parça parmakla seçiliyor, sürükleniyor, döndürülüyor, büyütülüyor.
4. İki parmakla yakınlaştırırken hiçbir parça yerinden oynamıyor.
5. Simetri açılınca eş parça çıkıyor ve maliyet iki parça artıyor.
6. Geri al ve ileri al her hareketi tek adımda geri getiriyor.
7. Boşta bırakılan parçanın nedeni okunuyor; tasarım taslak olarak saklanıyor.
8. Basit ekrana dönünce elle yerleşim duruyor.
9. Kaydedilen tasarım üretiliyor ve haritada aynı görünüyor.
10. Süs listeden çekilip araca bırakıldıktan sonra ilk dokunuş çalışıyor.
11. 20 dakika oyunda ve 5 dakika editörde ısınma, takılma ve pil not ediliyor.
12. İki cihazla ağ oyununda rakip, aracın biçimini görüyor; malzemesini ve kalitesini görmüyor.
