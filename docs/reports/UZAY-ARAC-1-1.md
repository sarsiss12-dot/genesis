# UZAY-ARAÇ-1.1 + YER-SEÇİM-1 · Sonuç raporu

Biyoorganik sondalar artık uyduya iniyor ve en zayıf koloni (3.000 kişilik sucul) da yörüngeye çıkıyor. Maden ve gözlemevi kurulmadan önce neye ulaşacağını gösteriyor. Uzaktaki gövdelerin yalnız gerçekten görülen yüzü açılıyor, görüşten çıkan yabancı yapılar soluk "?" olarak kalıyor. Gerçek Android, gerçek ağ ve yeni oyuncu denemesi KOŞULMADI.

- **Dal:** `codex/uzay-arac-1-1`. **Taban:** `codex/uzay-arac-1`, `87fb7cd0f0dab36c3ea677b3efbd8421a1845f8f`.
- **Test edilen oyun kodu:** `d2b2ab30884cd39702d15b116e03652c88803bd7`
- **Tasarım ve istem:** [istem](../prompts/UZAY-ARAC-1-1.md), [araç tasarımı](../DESIGN_SPACE_VEHICLES_V2.md), YERSEC metinleri [öncelik belgesinde](../ROADMAP_PRIORITY_V2.md); `design/uzay-arac-plan-v2` dalından dosya olarak alındı.
- **Sürümler:** tabanın gerçek kayıt/şema sürümü 28, protokolü 25 olarak koddan doğrulandı. Yeni sürümler kayıt/şema **29**, protokol **26**.
- `main`, Claude ve AG dalları değişmedi. `baseArt.ts`, `moduleArt.ts`, `complexArt.ts` ve `flora.ts` dosyalarına dokunulmadı. Merge, PR, deploy, Render değişikliği ve ücretli işlem yapılmadı.

## 1. Görev durumu

| Görev | Durum | Commit | Kalan |
|---|---|---|---|
| UZA1-05 · Kabul | KISMEN | `d2b2ab3` | Gerçek Android, ağ, yeni oyuncu |
| UZA1-08 · Erken biyoorganik denge | KISMEN | `d6d94cc` | 3.000 kişilik sucul koloni çözüldü. İleri alaşım bilerek nadir bırakıldı; ASTEROİT'ten sonra yeniden ölçülecek |
| YERSEC-01 · Maden yeri ve faaliyeti | TAMAMLANDI, emülasyon | `fae0d8b` | Gerçek cihaz denemesi |
| YERSEC-02 · Gözlemevi yeri ve görüş alanı | TAMAMLANDI, emülasyon | `b4e4cab`, `d2b2ab3` | Gerçek cihaz denemesi |
| YERSEC-03 · Yönlü yüzey keşfi | TAMAMLANDI, emülasyon | `b4e4cab` | Gerçek cihaz denemesi |
| YERSEC-04 · Son bilinen yapı ve "?" | KISMEN | `b1ac359` | Uzak gövdede yabancı yapı yalnız hazır sahneyle sınandı; doğal oyunda henüz böyle bir koloni yok. Gerçek ağ yok |

| İlgili başlık | Durum | Bu pakette olan |
|---|---|---|
| GEN-EXP-02 | KISMEN | Yer seçimi önizlemesi ve kurulu gözlemevinin görünen alanı |
| GEN-EXP-03 | KISMEN | Karo karo görüş, ufuk, örtülme, ışık ve alet sınırı; kenar yön göstergeleri GEN-UI-01'de |
| GEN-SPACE-01..06, GEN-SPACE-09 | KISMEN (değişmedi) | Yörünge ve iniş sondası, tek yön onayı |
| GEN-SPACE-07/08/10, GEN-FLEET-02 | BEKLİYOR (değişmedi) | – |
| GEN-FLEET-01 | KISMEN (değişmedi) | – |
| KI-0083 | AÇIK | İki maddesi çözüldü (§9) |

Kararlar DEC-0137, DEC-0138, DEC-0139. Kalanlar KI-0083 ve KI-0084.

## 2. A · Erken uzay araçları

Tek ilk sondanın yerini iki işe ayrılmış iki sonda aldı. Eski sondanın tasarımları, siparişleri ve uçan araçları aynen sürer; yalnız yeni oyunda önerilmez.

| Şablon | Üretim | Boş kütle | Depo | Montaj işi | Malzeme | İşi |
|---|---|---:|---:|---:|---:|---|
| Eski ilk sonda | mekanik | 3.690 kg | 100 t | 1.130 | 14 t | yörünge ve iniş |
| **Yörünge sondası** | mekanik | 2.530 kg | 40 t | 950 | 11 t | yalnız yörünge |
| **İniş sondası** | mekanik | 3.690 kg | 100 t | 1.130 | 14 t | uyduya iniş, tek yön |
| Eski ilk sonda | biyoorganik | 4.490 kg | 100 t | 1.450 | 25 t | yalnız yörünge |
| **Yörünge sondası** | biyoorganik | 3.220 kg | 40 t | 1.240 | 19 t | yalnız yörünge |
| **İniş sondası** | biyoorganik | 5.020 kg | 112 t | 1.720 | 28 t | uyduya iniş, tek yön |
| Gidiş dönüş gemisi | iki tarz | 6.340 / 7.480 kg | 240 t | 2.050 / 2.550 | 24 / 34 t | uydu yörüngesinden dönüş |

- Biyoorganik iniş sondası kalkışta ek bir karın taşır; karın boşalınca kopar. Bedava yakıt yoktur, bedeli tabloda.
- Tasarım ekranı yörünge, iniş ve dönüşü ayrı ayrı söyler. Eksik modül, yakıt veya ölçüm varsa adını verir. Aynı hesap uçuş emrini de denetler.
- Sıvıya inen araç yeniden kalkamıyorsa bu önceden yazar. Dönüşü olmayan mürettebatlı görev ayrı onay ister, host da denetler.
- 3.000 kişilik sucul kolonide asıl engeller üçtü: laboratuvar kadrosu, depo dolumunu bekleten taşıma ve gereğinden büyük depo. Üçü de ekonominin kendi kurallarıyla düzeltildi.

**Doğal koşular (36, hediyesiz).** Kara `c`, sucul ve amfibi `s2` dünyası; saatler oyun saati. Taban aynı dünyalarda UZAY-ARAÇ-1 ölçümü. Kriz ve eksi stok 0.

| Koloni | Nüfus | Mekanik, ilk yörünge | Biyoorganik, ilk yörünge | Mekanik, uyduya iniş | Biyoorganik, uyduya iniş |
|---|---:|---:|---:|---:|---:|
| Kara | 3.000 | 1.502 → 1.436 | 1.355 → 1.344 | 1.630 → 1.630 | yok → 1.555 |
| Kara | 50.000 | 508 → 474 | 501 → 501 | 531 → 531 | yok → 522 |
| Kara | 500.000 | 709 → 663 | 637 → 616 | 1.354 → 1.354 | yok → 1.871 |
| Sucul | 3.000 | 1.566 → 1.465 | **yok → 1.432** | 1.810 → 1.810 | yok → 1.493 |
| Sucul | 50.000 | 488 → 434 | 415 → 415 | 506 → 506 | yok → 432 |
| Sucul | 500.000 | 436 → 436 | 440 → 460 | 455 → 455 | yok → 454 |
| Amfibi | 3.000 | 1.378 → 1.355 | 1.426 → 1.153 | 1.484 → 1.484 | yok → 1.227 |
| Amfibi | 50.000 | 473 → 419 | 411 → 411 | 490 → 490 | yok → 428 |
| Amfibi | 500.000 | 546 → 518 | 554 → 528 | 563 → 563 | yok → 580 |

- İlk yörünge 17/18 yerine **18/18**; biyoorganik iniş 0/9 yerine **9/9**. Mekanik inişler tabanla aynı saatte.
- Temas hızı 5,2 – 6,7 m/s. Bir durum geriledi: 500.000 kişilik sucul biyoorganik koloni 20 saat daha geç yörüngede.
- Kara 500.000'de iniş hâlâ uydunun ölçülmesini bekliyor (1.200. saatten sonra), aracı değil.
- **Dönüş, KISMEN:** 500.000 kişilik üç biyoorganik koloninin gidiş dönüş gemisi uydu yörüngesine gidip ana gezegenin yörüngesine döndü (1.404., 561. ve 536. saat). Yumuşak iniş için yakıt kalmıyor. Uydu yüzeyinden dönüş de yetmiyor. Mekanik dönüş gemisi ileri alaşımı bekliyor ve doğal koşuda yapılamadı.

Ham sonuç: [yörünge](../../bench/uzay11/natural-sp_orbit.jsonl) · [iniş](../../bench/uzay11/natural-sp_land.jsonl) · [dönüş](../../bench/uzay11/natural-sp_return.jsonl) · [taban](../../bench/uzay1/natural.jsonl).

| Doğal arayüz akışı | 863×360 kara | 640×360 sucul |
|---|---|---|
| Yörünge sondası | ![](../screenshots/UZAY-ARAC-1-1/n-orbit-863x360.png) | ![](../screenshots/UZAY-ARAC-1-1/n-orbit-640x360.png) |
| Uyduya iniş | ![](../screenshots/UZAY-ARAC-1-1/n-landed-863x360.png) | ![](../screenshots/UZAY-ARAC-1-1/n-landed-640x360.png) |

## 3. B · Maden yeri (YERSEC-01)

- Yerleşim hayaleti madenin ulaştığı karoları ve bilinen yatakları gösterir: element kare, bileşik yuvarlak, adı bilinmeyen belirti kesikli daire. Alınamayanın üstü çizilidir ve kart nedenini yazar.
- Adaylar ile etkin hedef ayrıdır; kompleks yine aynı anda tek maden çıkarır.
- Karolar, verim ve sınırlar maden kurallarının kendisinden okunur; ikinci bir hesap yoktur.
- Kurulu madende **Faaliyet** düğmesi alanı, etkin hedefi ve durumu gösterir. Kapatmak madeni durdurmaz.

| Önizleme | Kurulu maden |
|---|---|
| ![](../screenshots/UZAY-ARAC-1-1/y2-mine-ghost-863x360.png) | ![](../screenshots/UZAY-ARAC-1-1/y4-mine-standing-863x360.png) |

## 4. C · Gözlemevi ve yönlü keşif (YERSEC-02, YERSEC-03)

- Hayalet, göğün açık bölümünü, izleme ve haritalama menzilini, bilinen cisimlerin yönünü gösterir. Araştırılmamış aletler kilitlidir. Plan kesikli, çalışan gözlemevi yeşil çizilir.
- Bir gövdenin yalnız gözlemevine dönük, ufkun üstünde, önü açık, ışıklı ve aletin çözebildiği karoları görülür. Açık gözlem saatleri birikince karo haritaya geçer.
- Dönen gövde zamanla yeni karolar açar. Hep aynı yüzünü gösteren uydunun arkası gözlemevinden hiç açılmaz; oraya sonda gerekir.
- Harita kalıcı ve oyuncuya özeldir. Eski kayıttaki haritalar olduğu gibi kalır.
- Bilinmeyen cisim önizlemede ne adıyla ne etkisiyle görünür. Bu yüzden nadiren kart "görülebilir" derken harita ilerlemeyebilir (DEC-0138).

| Önizleme | Kısmen açılan uydu |
|---|---|
| ![](../screenshots/UZAY-ARAC-1-1/y5-sky-ghost-863x360.png) | ![](../screenshots/UZAY-ARAC-1-1/y7-moon-part-863x360.png) |

## 5. D · Son bilinen yapılar (YERSEC-04)

- Gerçekten görülen yabancı yapı görüşten çıkınca son yerinde soluk "?" kalır. Dokununca o sıradaki tür, sahip ve gözlem saati okunur.
- Görüş dışındaki yıkım, büyüme, hasar ve el değiştirme kaydı değiştirmez. Yeni bir bakış düzeltir ya da siler.
- İşaret canlı hedef değildir; emir verilirse araç yalnız o yere gider.
- Kayıt oyuncuya özeldir, devlet başına en çok 256 tanedir ve başkasına gönderilmez.

![](../screenshots/UZAY-ARAC-1-1/y9-last-seen-863x360.png)

Diğer görüntüler [klasörde](../screenshots/UZAY-ARAC-1-1/); HUD %70 ve %120 için `y10-`.

## 6. Performans

Taban `87fb7cd`, son `d2b2ab3`; aynı tohum, aynı iş yükü, iki sıra. Android ölçümleri emülasyondur.

**Simülasyon adımı (ms, 200 yerel araç):** fark yok.

| Uzay aracı | p50 | p95 | 10x, on adım p95 |
|---|---:|---:|---:|
| 0 | 0,009 → 0,009 | 0,019 → 0,017 | 4,5 → 4,3 |
| 50 | 0,057 → 0,059 | 0,094 → 0,094 | 4,9 → 4,9 |
| 200 | 0,204 → 0,208 | 0,297 → 0,285 | 6,7 → 6,6 |

**Çok gözlemevi, saat başı (ms):** karo karo görüş pahalı çıktı. Gövdenin karo yönleri paylaştırılarak ek yük azaltıldı.

| Dünya | Taban p50 | İlk hali | Son | Taban p95 | Son p95 |
|---|---:|---:|---:|---:|---:|
| 1 devlet, gözlemevi yok | 0,77 | 0,73 | 0,72 | 1,8 | 1,9 |
| 1 devlet, 92 gözlemevi | 1,25 | 2,46 | 1,91 | 2,4 | 3,0 |
| 4 devlet, 176 gözlemevi | 4,21 | 6,00 | 5,14 | 7,7 | 7,4 |

Kalan 0,7 – 0,9 ms oyun saatinde bir kez harcanır. Ara adımlar değişmedi.

**Çizim (aynı 600 kare, ortalama ve p95, ms).** Son sürümle ölçüldü; ilk altı görünümün ve şehirle 7 işaretli görünümün Faaliyet kapalı değerleri, yalnız Faaliyet açıkken çalışan son hızlandırmadan önce alındı.

| Görünüm | Uzay aracı | Faaliyet kapalı | p95 | Faaliyet açık | p95 |
|---|---:|---:|---:|---:|---:|
| Uzak | 50 | 18,4 → 18,5 | 21,2 → 22,4 | 19,5 → 19,9 | 22,9 → 24,7 |
| Uzak | 200 | 18,5 → 18,3 | 21,0 → 20,1 | 20,2 → 20,2 | 25,7 → 23,3 |
| Orta | 50 | 22,0 → 21,9 | 25,2 → 24,8 | 23,1 → 22,6 | 28,2 → 25,9 |
| Orta | 200 | 21,7 → 21,8 | 24,2 → 24,4 | 22,7 → 22,8 | 25,9 → 25,4 |
| Yakın | 50 | 29,3 → 29,7 | 35,7 → 38,8 | 29,9 → 29,5 | 37,5 → 34,3 |
| Yakın | 200 | 28,0 → 28,1 | 31,7 → 31,9 | 31,3 → 31,5 | 43,1 → 45,7 |
| Dolu şehir, 3 ? | 50 | 20,5 → 20,4 | 23,0 → 22,3 | 20,8 → 20,9 | 22,7 → 23,2 |
| Uzak, 7 ? | 50 | 18,2 → 18,0 | 24,0 → 19,9 | 18,5 → 19,5 | 24,2 → 26,5 |
| Bütün gezegen, 10 gözlemevi yelpazesi | 50 | 10,6 → 10,9 | 12,7 → 14,0 | 11,1 → 13,7 | 16,3 → 19,1 |

**Canlı 10x, 200 uzay aracı ve gözlemeviyle dolu koloni (işlemci 4 kat yavaş):**

| Görünüm | Faaliyet | Kare/saniye | Çizim ortalama (ms) | Çizim p95 (ms) |
|---|---|---:|---:|---:|
| Orta | kapalı | 6,7 → 6,7 | 24,5 → 24,0 | 47,0 → 41,2 |
| Orta | açık | 5,5 → 6,0 | 32,3 → 32,9 | 59,8 → 55,3 |
| Uzak | açık | 7,5 → 7,4 | 17,6 → 21,2 | 28,1 → 36,9 |

İki ölçüm sırasının ortalamasıdır; düşen adım 0.

Faaliyet açıkken ilk ölçümde ortalama çizim 6 ms uzamıştı. Nedeni, görüş alanının 10x hızda saniyede on kez yeniden hesaplanmasıydı. Hesap seyreltildi ve ekranda görünmüyorsa atlanıyor; orta görünümde fark kapandı. Uzak görünümde yaklaşık 4 ms kalıyor. Bütün gezegen ekrandayken on yelpazeyi çizmek kareyi 2,6 ms uzatıyor (yavaşlatmasız ölçüm). Mutlak hız hâlâ düşüktür (KI-0079) ve gerçek telefonu temsil etmez.

Ham sonuçlar: [adım, gözlem, katman](../../bench/uzay11/) (`tick-*`, `watch-*`, `overlay.json`), [çizim](../../bench/uzay11/draw/).

## 7. Uzun koşular ve YZ

YZ oyuncunun yerinde; taban sonuçları UZAY-ARAÇ-1 paketinden. Kriz, kıtlık, eksi stok ve reddedilen araştırma emri bütün koşularda 0.

| Senaryo | Son nüfus | Biten araştırma |
|---|---:|---:|
| M1 · 12 başlangıç, 40 gün | 2.461.871 → 2.461.871 | 345 → 345 |
| M1 · 120 gün | 2.903.960 → 2.901.948 | 412 → 412 |
| M7 · 4 sucul/amfibi başlangıç, 40 gün | 116.076 → 116.076 | 108 → 108 |
| M7 · 120 gün | 139.381 → 139.381 | 136 → 136 |

Dört dünyada 12 YZ devleti, 120 gün: yine **8'i** yörüngeye ulaştı. Küçük yörünge sondası beş devleti 5 – 44 saat öne aldı, üçü aynı saatte kaldı.

| Dünya | İlk yörünge saatleri, taban → son |
|---|---|
| `s2` | 1.255 → 1.255 · 1.666 → 1.622 |
| `l1-a` | 854 → 854 |
| `k21` | 787 → 782 · 1.158 → 1.142 · 1.190 → 1.190 |
| `c` | 1.561 → 1.550 · 1.973 → 1.958 |

Ham sonuç: [bench/uzay11](../../bench/uzay11/) (`uzay11-*-scenarios-*.json`, `ai-*.json`).

## 8. Testler

Ortam: Linux bulut, 4 işlemci, Node 22.23.5, npm 10.9.9, Playwright 1.63.0, Chromium. `npm ci` temiz.

| Koşu | Taban `87fb7cd` | Son `d2b2ab3` |
|---|---|---|
| Vitest | 1273 / 1273 | 1329 / 1329 |
| ESLint, TypeScript, üretim yapısı | temiz | temiz |
| Arayüz, dokunmatik emülasyon | 27 bölüm, 1184 / 0 hata | 31 bölüm, 1311 / 0 hata |

İlk tam koşuda 26 bölüm hatasız geçti; `e1`, `e2`, `k21`, `k3` ve `v1` toplam 9 hata verdi. Dokuzu da eski kayıt açılırken sürüm numarasını 28 bekleyen denetimdi. Beklenti 29 yapıldı ve beş bölüm yeniden koşuldu: hepsi hatasız. Oyun kodu bu nedenle değişmedi.

**Yeni arayüz bölümleri**

| Bölüm | Kapsam | Sahne |
|---|---|---|
| `uzanat` | araştırmadan yörüngeye ve inişe, iki sonda ayrı | doğal |
| `yersecb` 30/30 | maden hayaleti, taşıma, iptal, kurulum, Faaliyet | doğal |
| `yersecc` 30/30 | gözlemevi hayaleti, kurulum, görüş, uydunun kısmen açılması | doğal |
| `yersecd` 24/24 | "?", dokunma, uzaktan ve yakından bakış | rakip yapı hazır konuldu; keşif aracı normal emirle gitti |
| `yersece` 30/30 | HUD %70/100/120, kaydırma, kıstırma, uzun basma, üç katman, üç uzaklık | iki teknoloji ve bir "?" kaydı hazır verildi |

**Kayıt ve gizlilik.** Sürüm 1 – 28'in her birinden gerçek kayıt örneği açılıyor. v28 örneği taban koduyla 27 doğal gün oynatılarak üretildi; açıldıktan sonra iki yükleme aynı sonucu veriyor. İki oyuncunun gözlem, harita ve "?" kayıtları ayrı; host başkasınınkini göndermiyor. Bu, süreç içi ağda sınandı.

**Değişen eski beklentiler.** Test atlanmadı veya silinmedi; tek eşik değişikliği aşağıdaki yakıt miktarıdır.

- Kayıt sürümü 28 → 29: 13 test dosyası ve `e1`, `e2`, `k21`, `k3`, `v1` arayüz bölümleri.
- Her sürümden örnek: 1 – 27 yerine 1 – 28.
- `uzay1b` ve `uzay1d` testleri şablonları adıyla seçiyor ve dönüşsüz mürettebatlı görevde yeni onayı veriyor.
- `uzay1e`: YZ artık küçük yörünge sondasını yaptığı için beklenen yakıt en az 50 ton yerine en az 40 ton (deponun tamamı). Hangi şablonu yaptığı ayrıca sınanıyor.
- C aşamasının tam koşusunda `f61labor` testindeki bir süre ölçümü makine yükü altında bir kez düştü; tek başına 8/8, sonraki iki tam koşuda da geçti.

**KOŞULMADI:** gerçek Android, gerçek ağ, yeni oyuncu, Safari, Firefox.

Ham sonuç: [ui-results.json](../../bench/uzay11/ui-results.json).

## 9. Açık kalanlar

- **Elektromanyetik fırlatıcı:** ileri alaşım nadir kaldı. ASTEROİT'ten sonra yeniden ölçülecek; bu pakette yeniden ölçülmedi.
- **Güvenli dönüş:** ana gezegene yumuşak iniş ve uydu yüzeyinden kalkıp dönme, ikmal ya da daha büyük araç ister.
- **Yabancı koloniler uzakta yok:** başka gövdedeki yabancı yapıların uzaktan görülmesi çalışır, ama doğal oyunda ancak KOLONİ'den sonra karşılaşılır.
- **Görüş alanı gecikmesi:** 10x hızda yelpazedeki hedefler en çok yarım oyun saati eski olabilir. Keşif hesabı bundan etkilenmez.
- **Gözlem maliyeti:** çok gözlemevli dünyada saat başı adımı 0,7 – 0,9 ms ağır.
- **HUD %70:** alet düğmeleri 22 piksele iner. Bu, seçilen ölçeğin sonucudur; %100'de 32 pikseldir.

Sonraki paket **ASTEROİT**. Kullanıcı onayı bekliyor, başlatılmadı.
