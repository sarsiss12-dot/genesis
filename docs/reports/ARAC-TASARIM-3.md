# ARAÇ-TASARIM-3 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ARAÇ-TASARIM-2 (oyun kodu `34e4113`).
**Test edilen oyun kodu: `a4fa8be`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `5096e59`, B `f371976`, C `520e003`, C düzeltmesi `a4fa8be`. Her aşama kendi kabulünden sonra gönderildi.
İstem: [prompts/ARAC-TASARIM-3.md](../prompts/ARAC-TASARIM-3.md) · Kararlar: DEC-0103 – DEC-0107
Main merge, rebase, PR, deploy, Render değişikliği ve ücretli işlem **yok**. **Gerçek Android ve gerçek ağ KOŞULMADI**; arayüz yalnız Chromium emülasyonunda denendi.

## 1. Görev tablosu

| Görev | Durum | Commit | Kısa sonuç |
|---|---|---|---|
| A araç dengesi | TAMAMLANDI | `5096e59` | üç ek depo artık bedava menzil değil |
| A editör dokunma düzeltmeleri | TAMAMLANDI (emülasyon) | `5096e59` | fırlatma sonrası dokunuş, iptal, üçüncü parmak, küçük ekran |
| B yerçekimi ve hava | TAMAMLANDI | `f371976` | g = GM/R², yoğunluk, yükseklik |
| B hava araçları | TAMAMLANDI (emülasyon) | `f371976` | kalkış, seyir, iniş; mekanik ve biyoorganik |
| B kargo | KISMEN | `f371976` | yalnız kendi aracına ikmal; genel taşıma kompleks bazlı stoku bekler |
| C YZ tasarımı | TAMAMLANDI | `a4fa8be` | doğal koşularda ölçüldü; belirgin üstünlük sağlamıyor (§6) |
| C hafif animasyon, katmanlı çizim | TAMAMLANDI (emülasyon) | `a4fa8be` | uzak görünüm gerilemesi kapandı |
| Gerçek Android ve ağ kabulü | **KOŞULMADI** | — | §13'teki liste |

## 2. Ne değişti

**Araç dengesi.** Yakıt artık ağırlık taşıyor, ek batarya hücre malzemesi istiyor, motorunun çekebileceğinden ağır araç yavaşlıyor. İkinci algılayıcı görüşü ve taramayı artırıyor ama enerji çekiyor. Süsler hafif ve ucuz.

**Uçuş.** Tasarım ekranında "Hava" sınıfı var. Ekran, aracın bulunduğunuz gezegende uçup uçmadığını, uçamıyorsa nedenini yazar. Araç yerden kalkar, tırmanır, gider, iner. Aynı araç vakumda uçmaz; ince havada geniş kanat veya hafif yük ister.

**İkmal seferi.** Sahada yakıtı biten kendi aracınıza taşıyıcı gönderebilirsiniz. Yük stoktan düşer, yolda ağırlık yapar, artanı geri gelir.

**YZ.** Hazır şablonla başlıyor; görev uzarsa ek depo, algılayıcı, kalkan veya kanat ekliyor. Oyuncunun ödediğini ödüyor.

**Hareket.** Gövde sabit bir resim; teker, palet, bacak, kanat, rotor ve algılayıcı ayrı hareket ediyor. Tekerin dönüşü aracın hızını izliyor, duran araç duruyor.

**Kayıt ve ağ.** Kayıt ve şema 22, protokol 19. Eski araçlar ve ödenmiş emirler eski değerleriyle çalışır. Eski istemci yeni sunucuya bağlanamaz.

## 3. A: bedel ve getiri

Ham tablo: [bench/at3/pieces.md](../../bench/at3/pieces.md). Yüzdeler ek parçasız araca göredir.

| Mekanik kara keşif | Menzil km, önce → sonra | Hız | Rol, önce → sonra | Maliyet, önce → sonra |
|---|---|---:|---|---|
| ek parça yok | 3.333 → 3.333 | 57 | %100 → %100 | %100 → %100 |
| +1 depo | 6.666 → 5.882 | 55 | %136 → %123 | %104 → %115 |
| +3 depo | 13.333 → 9.523 | 41 | %179 → %121 | %112 → %145 |
| +2 kamera | 3.333 → 3.333 | 57 | %100 → %124 | %116 → %116 |
| +24 süs | 3.333 → 3.030 | 54 | %68 → %89 | %148 → %106 |

İstenen vaka kapandı: üç depo artık %12 değil %45 maliyetle geliyor ve menzili dört değil, yaklaşık üç katına çıkarıyor. Araç da %28 yavaşlıyor. Tek depo ve iki kamera birbirine yakın değerde; üç depo yalnız gerçekten uzak iş için anlamlı. Mekanik sucul araçta üç depo hâlâ en yüksek menzil rolünü verir (%131), ama maliyetine oranla şablonla başa baştır.

## 4. B: fizik ve uçuş

- **Yerçekimi:** kütle, yörüngelerin zaten kullandığı yoğunluk modelinden gelir. Eski kayıt aynı sayıyı verir.
- **Hava:** ideal gaz; yükseklikle üstel azalır.
- **Uçuş:** kaldırma, sürükleme, güç ve enerji bir kez hesaplanır, anlık akış benzetimi yoktur. Çizim ölçeği kaldırma vermez.
- **Bilgi kuralları aynı:** uçak da yalnız altındaki ve görüşündeki bölgeyi açar.
- **Sucul ırk** hava aracını kendiliğinden almaz; `C_FLIGHT` araştırması ve kara iskelesi gerekir.

Dokuz dünyada bütün hazır araçlar: [bench/at3/worlds.md](../../bench/at3/worlds.md). Oyunun kurallarıyla hesaplandı, oynanmadı. 4.000 km'lik keşif gidiş dönüşü:

| Dünya (g, hava) | Mekanik kara | Mekanik sabit kanat | Rotor, yoğun hücre | Jet | Biyoorganik kara | Biyoorganik kanat |
|---|---|---|---|---|---|---|
| ana gezegen boyu (9,8; 1.000 mbar) | 70 sa, 1.200 kWh, 1 | 18 sa, 1.756 kWh, 0 | 25 sa, 1.884 kWh, 0 | 10 sa, 3.046 kg, 0 | 114 sa, 960 kg, 0 | 27 sa, 1.078 kg, 1 |
| düşük g (3,8; 1.000 mbar) | 70 sa, 880 kWh, 0 | 18 sa, 1.106 kWh, 0 | 25 sa, 820 kWh, 0 | 10 sa, 2.970 kg, 0 | 114 sa, 720 kg, 0 | 27 sa, 698 kg, 0 |
| yüksek g (14,6; 1.000 mbar) | 82 sa, 1.600 kWh, 1 | uçmaz | uçmaz | uçmaz | 154 sa, 1.260 kg, 1 | 27 sa, 1.586 kg, 1 |
| ince hava (9,8; 300 mbar) | 70 sa, 1.200 kWh, 1 | uçmaz | uçmaz | uçmaz | 114 sa, 960 kg, 0 | uçmaz |
| çok ince hava (9,8; 100 mbar) | 70 sa, 1.200 kWh, 1 | uçmaz | uçmaz | uçmaz | 114 sa, 960 kg, 0 | uçmaz |
| yoğun hava (9,8; 5.000 mbar) | 70 sa, 1.200 kWh, 1 | 21 sa, 2.782 kWh, 0 | 25 sa, 2.368 kWh, 0 | 16 sa, 4.924 kg, 1 | 114 sa, 960 kg, 0 | 27 sa, 2.222 kg, 2 |
| düşük g, ince hava (3,8; 100 mbar) | 70 sa, 880 kWh, 0 | uçmaz | 25 sa, 1.082 kWh, 0 | uçmaz | 114 sa, 720 kg, 0 | uçmaz |
| yüksek g, yoğun hava (14,6; 5.000 mbar) | 82 sa, 1.600 kWh, 1 | 20 sa, 2.812 kWh, 0 | 25 sa, 2.872 kWh, 0 | 15 sa, 4.966 kg, 1 | 154 sa, 1.260 kg, 1 | 27 sa, 1.962 kg, 1 |
| vakum (2,7; 0 mbar) | 70 sa, 880 kWh, 0 | uçmaz | uçmaz | uçmaz | 114 sa, 720 kg, 0 | uçmaz |

Sayılar: süre, enerji, yolda en az ikmal sayısı. Mekanik ve biyoorganik enerji birimleri farklıdır (kWh, kg yakıt, kg biyokütle).

Uçak kara aracından yaklaşık dört kat hızlı, ama 1,6 kat pahalı, daha çok enerji ister ve her görevde %5 – 6 yıpranır. Ağır yükte de ucuz değildir: hava taşıyıcısı 4 t, kara taşıyıcısı 20 t taşır.

## 5. YZ'nin tasarım kuralı

En çok 12 aday üretir; her aday oyuncunun denetiminden geçer. Ölçüt, kalan işe yetecek başarımın ömür bedeline oranıdır. Bedelde yerel olarak kıt malzeme pahalı sayılır, 20.000 km'lik enerji ve onarım eklenir. Şablondan ayrılmak için en az %10 kazanç gerekir. Cevap girdileriyle saklanır; değişen bir şey yoksa yeniden hesaplanmaz.

## 6. YZ, doğal koşular

Hiçbir şey hazır verilmedi: 8 dünya, 24 YZ, 60 gün. Karşılaştırma, aynı tohumların B sürümüyle koşusudur. Ham: `bench/at3/ai/`.

| Ölçü | B, hazır tasarım | C, kendi tasarımı |
|---|---:|---:|
| Tasarım ve sürüm sayısı | 53 | 65 |
| Ek parçalı tasarım | 0 | 22 |
| Ek parçalı araç / bütün araçlar | 0 / 44 | **30 / 44** |
| Bilinen bölge, 60. gün | 922 | 922 |
| Bilinen bölge, 5. / 10. / 15. / 20. gün | 716 / 880 / 916 / 922 | 716 / 879 / 918 / 922 |
| YZ'nin ürettiği hava aracı | 0 | 0 |

24 YZ'nin 16'sı kendi tasarımını yaptı, 8'i hazır tasarımda kaldı. **Seçilen ek parçaların hepsi depo:** 17 tasarımda bir, 5 tasarımda üç. Algılayıcı, kalkan ve kanat adayları değerlendirildi, ama doğal koşularda hiç seçilmedi; bunlar yalnız kural testlerinde denendi. Soru koşu başına 236 – 450 kez soruldu, 7 – 43 kez yeniden hesaplandı. Koşularda oyuna müdahale edilmedi, zorlanmış senaryo yok. Üretilen tasarımların resimleri: [c3-ai-designs](../screenshots/ARAC-TASARIM-3/c3-ai-designs.png).

**Dürüst sonuç:** YZ kendi tasarımını gerçekten kullanıyor, fakat bu ona ölçülebilir bir üstünlük vermiyor. Haritalanan toplam alan ve hızı aynı kaldı. YZ keşif aracından başka araç üretmiyor; taşıyıcı ve ikmal seferi yalnız oyuncuda var. Bu koşularda hiçbir YZ hava aracı üretmedi.

## 7. Ekonomik denge, doğal koşular
Taban `34e4113` (`bench/at2/`), yeni `a4fa8be` (`bench/at3/`).

| Koşu | Nüfus sonu | Kazılan t | Yapılan t |
|---|---|---|---|
| 120 gün k1-flow-100, 4 YZ | 337.670 → 337.828 | 75.939 → 76.627 | 11.503 → 11.818 |
| 120 gün k1-flow-50, 4 YZ | 337.723 → 337.881 | 63.400 → 63.608 | 11.308 → 11.361 |
| 120 gün k21-100, 4 YZ | 336.202 → 336.202 | 69.325 → 69.348 | 9.085 → 9.125 |
| 120 gün k21-50, 4 YZ | 336.202 → 336.202 | 69.325 → 69.348 | 9.085 → 9.125 |
| 120 gün t1-b-100, 4 YZ | 288.132 → 288.132 | 61.069 → 61.055 | 8.292 → 8.672 |
| 120 gün t1-b-50, 4 YZ | 288.132 → 288.132 | 55.961 → 55.729 | 8.414 → 8.802 |
| 365 gün, sucul 3k | 5.331 → 5.331 | 9.759 → 9.835 | 1.884 → 1.948 |
| 365 gün, sucul 500k | 854.451 → 856.332 | 73.087 → 79.189 | 11.068 → 11.094 |
| 365 gün, bor 50k | 127.167 → 127.167 | 29.865 → 30.007 | 4.083 → 4.105 |
| 365 gün, kara 3k | 8.064 → 8.064 | 8.763 → 8.757 | 2.045 → 2.041 |
| 365 gün, kara 50k | 163.442 → 163.442 | 40.415 → 40.421 | 5.832 → 5.856 |
| 365 gün, kara 500k | 861.300 → 861.300 | 98.487 → 97.395 | 14.316 → 13.811 |
| 365 gün, kıtlık, sucul 500k | 854.798 → 854.709 | 31.838 → 32.180 | 9.899 → 14.466 |
| 365 gün, kıtlık, bor 50k | 127.167 → 127.167 | 24.016 → 24.161 | 3.798 → 3.825 |
| 365 gün, kıtlık, kara 50k | 163.442 → 163.442 | 11.249 → 11.240 | 5.472 → 5.586 |
| 365 gün, kıtlık, kara 500k | 861.300 → 861.300 | 35.458 → 38.325 | 14.663 → 15.090 |

- **24 doğal akış × 40 gün:** hepsi tabanla birebir aynı. 365 ve 120 günlük koşularda kriz, bozuk kayıt veya eksi stok yok; kaydedip açınca oyun aynı sürüyor.
- **365 günlük koşularda fark nereden geliyor:** araçlar farklı ağırlıkta ve maliyette olduğu için keşif sırası ve bulunan yataklar değişiyor. En büyük fark 500k'lık dünyalarda: sucul normal koşuda kazılan +%8, sucul kıtlıkta yapılan +%46, kara normal koşuda yapılan −%4. Bu tek tohumlu koşulardan denge iyileşti veya bozuldu sonucu çıkmaz.
- **M1 ve M7** (16 koşu, 30 gün): analiz edilen bölge 710 → 742, ikmal 359 → 293, toplam yol 823 → 805 bin km; yolda kalan araç 0.

**Kabulde bulunan ve düzeltilen eski hata (DEC-0108, KI-0077).** Bazı keşif araçları bir karoya varıp orayı analiz etmeden yakıta dönüyor, sonra aynı karoya yeniden gidiyordu. ARAÇ-TASARIM-2'de bir araç 59 sefer yapıp 124.000 km yol almış ve hiçbir şey analiz etmemişti. Yeni kodda bu başka bir koşuya kaymıştı (3k sucul, 170.000 km). Artık araç eldeki yakıt ilerisi için yetmiyorsa önce durduğu yeri bitiriyor: aynı koşu 69.000 km ve 45 analiz. Kural oyuncunun araçlarında da geçerlidir.

## 8. Testler
- `npx vitest run`: **88 dosya, 893/893** (önceki: 820). Yeni: `v3balance`, `v3physics`, `v3flight`, `v3suit`, `v3ai`; gerçek v21 kayıt fikstürü (`34e4113` yazdı).
- Arayüz e2e, 17 bağımsız bölüm: **856 geçti, 0 hata** (önceki: 822). Ham: `e2e/results/ui-results.json`.
- Yeni `v3` bölümü: editör değerleri, fırlatma sonrası dokunuş, uçuş kararı, kalkıştan inişe uçuş, ikmal seferi, 48 farklı araç yakın, orta ve uzakta; 640×360 ve 863×360, HUD %70, %100, %120.
- Eski kayıtlar: v1, v8, v11, v14 – v21. v21 araçları ve ödenmiş emirler eski değerlerini korur.
- Ağ: sunucu denetimi ve gizlilik bellek içi taşımayla denendi. Rakip, uçağın yükünü, yakıtını ve görevini görmez.

**Beklentisi değişen eski testler:**
- Sürüm numaraları (kayıt 21 → 22) ve katmanlı çizimin resim sayıları (`v2art`).
- `v2design`: ek deponun menzili artık ağırlık yüzünden tam iki kat değil; süs artık ağırlık ve maliyet taşır; ikinci algılayıcı artık "etkisiz" sayılmaz. Hepsi A aşamasının istenen sonucudur.
- **`f63explore`, dikkat:** "YZ ileri depo açar" beklentisi `f40-s` dünyasında artık tutmuyor. YZ aracı uzun menzilli tasarladığı için üçüncü depoya gerek kalmadan aynı alanı bitiriyor (64 bölge, 42 analiz). O dünyada depo şartı kaldırıldı, yerine bu iki sayı şart koşuldu; depo şartı, depoya hâlâ gerek duyulan ikinci bir dünyaya (`t1-a-b`) taşındı.

**Kabul sırasında bulunan hatalar:** gidip gelen keşif aracı (§7), kalabalık görünümde yavaş çizim (§10), YZ'nin aracını sürekli yeniden tasarlaması, büyük depoya geçerken ek parçaların düşmesi. Hepsi düzeltildi.

**Hazırlanmış sahneler:** arayüz testleri araştırma, atölye, stok ve araç ekler. 200 ve 48 araçlı sahneler araçları doğrudan yerleştirir. Doğal koşular (§6, §7) hiçbir şey eklemez.

## 9. Simülasyon adımı
`34e4113` ↔ `a4fa8be`, Node, çizim hariç, 9 dönüşümlü çift, ms. Ham: `bench/at3/tick-final.tsv`.

| Dünya | Ortalama | Ortanca | p95 | Çift farkı %: ortalama / ortanca / p95 |
|---|---|---|---|---|
| oyuncu 500k | 0,0119 → 0,0118 | 0,0096 → 0,0096 | 0,0207 → 0,0198 | 0 / +1 / −5 |
| YZ 500k | 0,0186 → 0,0192 | 0,0134 → 0,0133 | 0,0458 → 0,0535 | +2 / −1 / +15 |
| YZ 50k | 0,0111 → 0,0119 | 0,0088 → 0,0089 | 0,0248 → 0,0281 | +7 / +1 / +13 |
| YZ 3k | 0,0066 → 0,0066 | 0,0051 → 0,0051 | 0,0135 → 0,0136 | 0 / +2 / −1 |
| 4 YZ 500k | 0,0326 → 0,0330 | 0,0216 → 0,0222 | 0,0926 → 0,0946 | +2 / +3 / +3 |
| **200 araç** | 0,0469 → 0,0484 | 0,0449 → 0,0462 | 0,0595 → 0,0617 | +2 / +2 / +4 |
| **200 ayrı tasarım, 24 parça** | 0,0483 → 0,0503 | 0,0463 → 0,0482 | 0,0579 → 0,0592 | +4 / +4 / +3 |

**Araçlı dünyalar %2 – %4 pahalandı** (tick başına 0,002 ms). Bu, yakıt ağırlığı ve yerçekimi hesabının bedelidir. İlk ölçümde fark %5 – %8 idi; araçların uçak olup olmadığını her adımda pahalı sorması düzeltildi.

**YZ'li 50k ve 500k dünyalarında p95 %13 – %15 pahalı** (0,003 – 0,008 ms). Profilde tek bir ağır yer yok: YZ planlaması 20 günlük oyunda toplam 113'ten 127 ms'ye çıktı. Kalan fark, bu dünyaların artık farklı ilerlemesinden (daha derin maden, başka araçlar) ayrılamıyor. Oyunda 10x hızda bile adım bütçesinin çok altındadır.

## 10. Çizim
`34e4113` ↔ `a4fa8be`, `node e2e/ab.mjs`, SwiftShader emülasyonu, ×4 yavaşlatılmış işlemci, sahne başına 5 dönüşümlü tekrar, tekrarların ortancası, ms. **Gerçek cihaz değildir.** Ham: `bench/at3/ab/`.

| Sahne | Ortalama | % | p95 | % | FPS |
|---|---|---:|---|---:|---|
| 200 araç, uzak, 10x | 7,3 → 7,0 | −4 | 11,6 → 9,8 | −16 | 11,4 → 11,5 |
| 200 araç, orta, 10x | 8,0 → 8,2 | +2 | 13,9 → 13,6 | −2 | 9,7 → 9,7 |
| 200 araç, 24 parça, orta, 10x | 8,6 → 8,5 | −1 | 14,7 → 14,6 | −1 | 9,0 → 9,3 |
| 200 araç, yakın, 10x | 9,9 → 10,4 | +5 | 19,6 → 19,0 | −3 | 7,9 → 7,6 |
| 200 araç, 24 parça, yakın, 10x | 11,1 → 10,6 | −5 | 23,4 → 21,5 | −8 | 7,4 → 7,6 |
| 200 araç, yakın, 1x | 7,9 → 7,9 | −1 | 10,7 → 10,8 | +1 | 8,0 → 8,0 |
| **dağınık 200 araç, uzak, 10x** | 15,8 → 12,0 | −24 | 29,8 → 17,7 | −41 | 9,1 → 9,2 |
| **dağınık 200 araç, orta, 10x** | 19,5 → 17,8 | −9 | 31,7 → 28,5 | −10 | 7,6 → 7,7 |
| **dağınık 200 araç, yakın, 10x** | 21,1 → 21,3 | +1 | 38,4 → 42,8 | +11 | 6,3 → 6,2 |
| **dağınık 200 araç, orta, 1x** | 10,7 → 11,2 | +4 | 24,6 → 23,5 | −4 | 9,1 → 8,7 |

**Uzak görünümdeki p95 gerilemesi kapandı** (−%16; dağınık sahnede −%41). Orta ve yakın eski sahnelerde güvenilir fark yok. **Dağınık yakın sahnede p95 %11 yüksek çıktı** (38,4 → 42,8 ms); tekrar aralıkları örtüşüyor (35 – 40 ve 33 – 52), yani kesin bir gerileme değil, ama dışlanamıyor da. Hiçbir sahnede adım atlanmadı.

**Eski sahnelerin bir kusuru bulundu.** Haritada aynı yerdeki araçlar tek işaret olarak çizilir. Önceki paketlerin "200 araç" sahneleri araçları dar bir alana koyduğu için ekranda aslında 2 – 4 araç çiziliyordu. Bu yüzden iki ölçüm eklendi:

1. **Dağınık sahneler** (yukarıda kalın): 200 ayrı tasarım bütün gezegene ve havaya yayılır. Ekranda yine de yalnız görüş alanına düşenler çizilir: ölçüm sonunda uzakta 8 – 9, ortada 3 – 4, yakında 1 araç.
2. **200 farklı tasarımın hepsi aynı anda ekranda** (oyunsuz yapay sahne, `e2e/crowd.bench.mjs`, 8 ek parça, 5 tekrar, işlemci yavaşlatılmadan, ms). İlk 90 kare, boş önbellekle:

| Boy | Ortanca | p95 | En yavaş kare |
|---|---|---|---|
| uzak, 11 px | 23,5 → 3,4 | 30,0 → 30,7 | 45,1 → 49,2 |
| orta, 18 px | 36,0 → 23,8 | 44,1 → 46,8 | 69,9 → 56,5 |
| yakın, 32 px | 94,9 → 41,8 | 106,9 → 96,8 | 132,9 → 121,5 |
| yakın, duran | 17,4 → 16,3 | 91,3 → 87,1 | 102,7 → 105,2 |

İkinci ölçüm gerçek bir gerileme gösterdi: katmanlı çizimin ilk hâli orta boyda %15 yavaştı, çünkü katman resimleri gövde resimlerinin yerini kapıyordu. Artık yer önce gövdelere verilir. En yavaş ilk kareler hâlâ yavaştır: 200 farklı aracın resmi aynı saniyede yapılamaz.

## 11. Görüntüler
`docs/screenshots/ARAC-TASARIM-3/` (emülasyon; araştırma, stok ve araçlar hazır verilmiş sahneler).

| Konu | Biyoorganik, 640×360 | Mekanik, 863×360 |
|---|---|---|
| Tasarım, ana gezegen | [b1](../screenshots/ARAC-TASARIM-3/b1-design-home-biyo-640x360.png) | [b1](../screenshots/ARAC-TASARIM-3/b1-design-home-mek-863x360.png) |
| Tasarım, ince hava | [b2](../screenshots/ARAC-TASARIM-3/b2-design-thin-air-biyo-640x360.png) | [b2](../screenshots/ARAC-TASARIM-3/b2-design-thin-air-mek-863x360.png) |
| Tasarım, vakum | [b3](../screenshots/ARAC-TASARIM-3/b3-design-vacuum-biyo-640x360.png) | [b3](../screenshots/ARAC-TASARIM-3/b3-design-vacuum-mek-863x360.png) |
| Editörde rotor | [b4](../screenshots/ARAC-TASARIM-3/b4-editor-rotor-biyo-640x360.png) | [b4](../screenshots/ARAC-TASARIM-3/b4-editor-rotor-mek-863x360.png) |
| Kalkış | [b5](../screenshots/ARAC-TASARIM-3/b5-take-off-biyo-640x360.png) | [b5](../screenshots/ARAC-TASARIM-3/b5-take-off-mek-863x360.png) |
| Seyir | [b6](../screenshots/ARAC-TASARIM-3/b6-cruise-biyo-640x360.png) | [b6](../screenshots/ARAC-TASARIM-3/b6-cruise-mek-863x360.png) |
| İniş | [b7](../screenshots/ARAC-TASARIM-3/b7-landing-biyo-640x360.png) | [b7](../screenshots/ARAC-TASARIM-3/b7-landing-mek-863x360.png) |
| Yerde | [b8](../screenshots/ARAC-TASARIM-3/b8-landed-biyo-640x360.png) | [b8](../screenshots/ARAC-TASARIM-3/b8-landed-mek-863x360.png) |
| İkmal emri | [b9](../screenshots/ARAC-TASARIM-3/b9-supply-order-biyo-640x360.png) | [b9](../screenshots/ARAC-TASARIM-3/b9-supply-order-mek-863x360.png) |
| İkmal sonrası | [b10](../screenshots/ARAC-TASARIM-3/b10-supply-done-biyo-640x360.png) | [b10](../screenshots/ARAC-TASARIM-3/b10-supply-done-mek-863x360.png) |

| Konu | 640×360 | 863×360 |
|---|---|---|
| Editör değerleri, HUD %70 | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud70-640x360.png) | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud70-863x360.png) |
| Editör değerleri, HUD %100 | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud100-640x360.png) | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud100-863x360.png) |
| Editör değerleri, HUD %120 | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud120-640x360.png) | [a1](../screenshots/ARAC-TASARIM-3/a1-editor-figures-hud120-863x360.png) |
| 48 farklı araç, uzak | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-far-640x360.png) | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-far-863x360.png) |
| 48 farklı araç, orta | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-mid-640x360.png) | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-mid-863x360.png) |
| 48 farklı araç, yakın | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-near-640x360.png) | [c1](../screenshots/ARAC-TASARIM-3/c1-herd-near-863x360.png) |
| Yakın, HUD %70 | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud70-640x360.png) | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud70-863x360.png) |
| Yakın, HUD %100 | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud100-640x360.png) | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud100-863x360.png) |
| Yakın, HUD %120 | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud120-640x360.png) | [c2](../screenshots/ARAC-TASARIM-3/c2-herd-hud120-863x360.png) |

- **[YZ'nin doğal koşularda yaptığı tasarımlar](../screenshots/ARAC-TASARIM-3/c3-ai-designs.png):** gün, ek parça, maliyet ve menzille. Oyunun çizim koduyla üretilmiş tablodur, oyun ekranı değildir.

## 12. Açık sorunlar (KI-0076)
- Gerçek Android ve gerçek ağ **KOŞULMADI** (KI-0001, KI-0002).
- **Kargo KISMEN:** yalnız kendi araçlarınıza ikmal. Üsler arası taşıma, kompleks bazlı fiziksel stoku (IND21-04) bekler.
- YZ yalnız keşif aracı tasarlar; doğal koşularda uçak yapmaz ve yalnız depo ekler. Kendi tasarımı haritalamayı hızlandırmaz.
- YZ'li büyük dünyalarda adım p95'i %13 – %15 pahalı (§9).
- Yeni görünen kalabalıkta ilk kareler yavaş; dağınık yakın sahnede p95 belirsiz (§10).
- Bataryalı araca ikmal, şebekede boşta güç yoksa bekler.
- Hava durumu ve rüzgâr uçuşu etkilemez; kaldırma hesabı basitleştirilmiştir.
- Biyoorganik iç organların nabzı haritada durur; bacak, kanat, yüzgeç ve göz hareket eder.

Açık tutulan bağımlılıklar: kompleks bazlı stok (IND21-04), ileri malzemeler (VDES-07, IND2-08), metan, fosfat ve cüruf (IND21-06), en ileri sınıflar (IND2-10), bilim, yörünge (VDES-05), asteroit (AST-01 – AST-04).

## 13. Saha kabul listesi (gerçek Android, yatay)
1. Eski kayıt "Devam Et" ile açılıyor; eski araçların menzili ve görünüşü aynı.
2. Tasarım ekranında "Hava" sınıfı seçiliyor; uçuş kararı ve nedeni kaydırmadan okunuyor (HUD %70, %100, %120).
3. Gelişmiş editörde süs listeden fırlatılıp bırakılınca ilk dokunuş çalışıyor.
4. Sürüklerken gelen bildirim veya uygulamadan çıkış parçayı eski yerine döndürüyor.
5. Araştırması biten uçak üretiliyor, yerden kalkıyor, gidiyor ve hedefte iniyor.
6. Yakıtı biten araca "İkmal gönder" ile taşıyıcı gidiyor, araç yeniden hareket ediyor.
7. Teker dönüşü hızla değişiyor, araç durunca duruyor.
8. Çok araçlı görünümde yakın, orta ve uzakta takılma ve ısınma not ediliyor (20 dakika).
9. İki cihazla ağ oyununda rakip, uçağın yalnız görünen biçimini görüyor; yükünü ve kalitesini görmüyor.
