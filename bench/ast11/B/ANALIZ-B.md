# B · Ekonomi analizi: gezegen madeni ile asteroit seferi

Son kod `f6c90f3`. Doğal koşularda hediye, teknoloji ya da stok verilmedi; emirler oyuncunun ekranda verebildiği emirlerdir. Para birimi yoktur: her satır malzeme, iş, süre ve elektriktir.

## 1. Bir seferin bedeli

Kaynak: `cost.json`. "Ham" sütunu, malzemenin tarifle geri açılmış ham karşılığıdır.

| | Mekanik madenci (orta) | Biyoorganik madenci (kompozit, orta) | Ev maden modülü |
|---|---|---|---|
| Bir kez | 16 çelik, 14 parça, 1 tel, 1 refrakter (90 t ham); 2.630 iş | 23 biyokütle, 14 kompozit, 5 silikat, 3 karbon, 2 parça (75 t ham); 3.160 iş | 20 silikat, 30 çelik; 8.000 iş |
| Her sefer: itici | 184 t yakıt = 552 t karbon | 260 t biyokütle | – |
| Her sefer: kademe | 5 çelik, 2 parça (17 t ham); 390 iş | 7 kompozit, 2 silikat, 1 karbon; 450 iş | – |
| Elektrik | rampa 100 kW; kazının elektriği araçtan | aynı | 50 kW |
| Getiri | sefer başına 3 – 6 t | sefer başına 2 – 5 t | **saatte 20 t** |
| Ton başına itici | 31 – 61 t yakıt | 52 – 130 t biyokütle | 0 |

- Yalnız mekanik iticinin karbonunu kazmak bir maden modülünün **27,6 saatini** alır. Aynı sürede modül evde 552 t cevher çıkarır; sefer 6 t getirir.
- 5 seferlik bir görevde araç bedeli ton başına yaklaşık 3 t ham malzemedir (90 t / 29 t). Belirleyici olan itici, gövde değil.
- Bu yüzden **hiçbir cevher için ev madeninden ucuz bir asteroit seferi yoktur**. Sefer ancak cevher evde yoksa anlamlıdır. Motor ve yakıt miktarına bu nedenle dokunulmadı.

## 2. Senaryolar

| # | Senaryo | Koloni | Ev | Asteroit | Sonuç | Karar |
|---|---|---|---|---|---|---|
| 1 | Evde bol | `s11` kara mek. 500k | 100 günde 5.000 t demir; elde okunmuş 187.000 t | 24 t demir, 4 sefer, 736 t yakıt | ev 200 kat fazla | gezegen önde |
| 2 | Evde bol | `k7` sucul biyo 500k | kendi karolarında 146.000 t demir | 34 t demir, 8 sefer | çelik zaten evden | gezegen önde |
| 3 | Evde derinde | `k7` kara mek. 500k | kendi karolarında derinde 12.857 t titanyum, 7.393 t nikel; yüzeyde 1.638 t nikel | 22 t titanyum, 4 sefer | asteroit titanyumu kullanılmadı, alaşım ev cevherinden yapıldı | gezegen önde |
| 4 | **Evde yok, asteroitte var** | `q38` sucul mek. 500k | gezegenin **hiçbir karosunda** titanyum, nikel, volfram, nadir toprak yok | 29 t titanyum, 5 sefer; ilk teslim 996. saat | 1.018. saatte **ileri alaşım**; 1 t titanyum 2 t alaşım | asteroit tek yol |
| 5 | **Evde yok, asteroitte var** | `q38` sucul **biyo** 500k | aynı | 17 t titanyum, 4 sefer; ilk teslim 1.249. saat | 1.284. saatte **ileri alaşım** | asteroit tek yol |
| 6 | Evde yok, asteroitte var | `q38` amfibi mek. / biyo 500k | aynı | 18 t / 7 t nikel | 1.164. / 1.548. saatte ileri alaşım | asteroit tek yol |
| 7 | Evde derinde ve az | `k6` amfibi mek. / biyo 500k | titanyum ve nikel yok; iki karoda derinde 1.843 t volfram, koşuda kazılmadı | 18 t / 16 t titanyum | fırlatıcı 179. / 221. günde | asteroit çalışıyor ama tek yol değil |
| 8 | 50.000 kişi | `q38` sucul mek. / biyo | demir evde var | 33 t / 23 t demir, 6 / 5 sefer | erişebiliyor; bu cevherde anlamsız | gezegen önde |
| 9 | 3.000 kişi | `q38` sucul mek. | – | – | 120 günde fırlatma araştırması bitti, asteroit madenciliği bitmedi | beklenen |
| 10 | İkisinde de yok | `w58` mek. | alaşım cevheri yok | buzlu; kazılabilir yatak yok | 28,8. günde boş ve sağlam döndü, bitti | dürüst engel |
| 11 | İkisinde de yok | `w143` biyo, `w125` mek. | alaşım cevheri yok | karbonlu; aranan cevher yok | iki deneme, boş dönüş, bitti | dürüst engel |
| 12 | Hedef yok | `w88` mek. | alaşım cevheri yok | 100 günde ölçülmüş asteroit yok | araç yapılmadı | dürüst engel |
| 13 | Dönülemez | `s28` mek. ve biyo | – | varılıyor, dönüş yolu bozuk | yük getirilmedi (KI-0086) | dürüst engel |

Kaynaklar: 1 `home-mines.jsonl` ve `../E/natural-mining.jsonl`; 2, 3 aynı; 4 – 6, 8, 9 `../E/scarce.jsonl`; 7 `../E/natural-driver.jsonl`; 10 – 12 `../E/no-target.jsonl`; 13 `scarce-first.jsonl`, `scarce-bio.jsonl`.

- Ev madeni sütunları aynı dünyayı YZ yönetimiyle oynatır; oyuncu koşusunun ev ekonomisi biraz farklıdır.
- 3 – 7. satırların ev zemini başlangıçta doğrudan sayıldı: `home-ground.txt`. Oyuncu bu sayıyı görmez; yalnız okuduğu karoyu bilir.
- 6. satır aynı gezegende başlar, ama tek devletli ve göktaşsız ayardadır; madenci başka bir karoya inip nikel damarı bulmuştur.

## 3. Kıtlığın kapanma süresi (4. satır, mekanik)

| Saat | Olay |
|---:|---|
| 306 – 571 | asteroit bulundu ve ölçüldü |
| 603 | madenci hazır |
| 636 → 733 | kalkış → tutunma (4 gün) |
| 740 → 918 | kazı (7,4 gün; 97 kg/saat, ışık payı düşük) |
| 996 | 5 t titanyum depoda |
| 1.018 | ilk ileri alaşım |
| sonra | her 18 – 19 günde 6 t |

Alternatif yerel üretim yok: ileri alaşımın dört tarifi titanyum, nikel, volfram ya da nadir toprak ister ve gezegende dördü de yoktur (`home-ground.txt`).

## 4. Dağılım: 200 tohum

| | ASTEROİT-1 | ASTEROİT-1.1 |
|---|---:|---:|
| Evin yanında asteroidi olan dünya | 60 | 60 |
| Stratejik cevheri saatte en az 8 kg kazılabilen asteroit | 6 | **35** |
| – titanyum / nikel / volfram | 5 / 1 / 0 | 14 / 10 / 2 |
| – bor / lityum / uranyum / nadir toprak | 1 / 0 / 0 / 1 | 4 / 4 / 2 / 2 |
| Başlangıç çevresinde alaşım cevheri olmayan dünya | 45 | 45 |
| – bunlardan asteroidi olan | 11 | 11 |
| – asteroidi açığı kapatan | 2 | 3 |
| Ev gezegeninin zemini | – | 200/200 aynı |

Nadirlik kalkmadı: alaşım cevheri olmayan 45 dünyanın 42'sinde yakın asteroit çözüm değildir. Bir gövdede hepsi bulunmaz; her zengin gövdede tek ek damar vardır.

## 5. Neden bu değişiklikler seçildi

1. **Tenör, itici değil.** Bedel zaten fiziksel ve doğru; eksik olan, olağan tenörde stratejik cevherin saatte 2 – 7 kg çıkmasıydı. Bazı gövdelere tek zengin damar eklendi (DEC-0146).
2. **YZ evdekini taşımasın.** Eski YZ evde bol olan cevheri tekrar taşıyordu (DEC-0147).
3. **Biyoorganik şablon yükü.** İki paraşütün biri ve ağır kabuk gövde yükü yiyordu; tek paraşüt ve kompozit seçenek aynı fizikle 1 t yerine 2 – 5 t bırakıyor.
4. **Oyuncu bunu ekranda görsün.** Karşılaştırma kutusu aynı hesabı söyler; bilinmeyeni söylemez.
