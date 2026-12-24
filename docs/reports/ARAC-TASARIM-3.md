# ARAÇ-TASARIM-3 — Sonuç raporu

Tarih: 2026-12-24 · Dal `claude/inspiring-archimedes-ote1wf` · Taban: ARAÇ-TASARIM-2 (oyun kodu `34e4113`).
**Test edilen oyun kodu: `@@SHA@@`.** Sonraki commit'ler `src/` altını değiştirmez.
Checkpoint'ler: A `5096e59`, B `f371976`, C `@@SHA@@`. Her aşama kendi kabulünden sonra gönderildi.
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
| C YZ tasarımı | TAMAMLANDI | `@@SHA@@` | doğal koşularda ölçüldü; belirgin üstünlük sağlamıyor (§6) |
| C hafif animasyon, katmanlı çizim | TAMAMLANDI (emülasyon) | `@@SHA@@` | uzak görünüm gerilemesi kapandı |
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
@@WORLDS@@

Sayılar: süre, enerji, yolda en az ikmal sayısı. Mekanik ve biyoorganik enerji birimleri farklıdır (kWh, kg yakıt, kg biyokütle).

Uçak kara aracından yaklaşık dört kat hızlı, ama 1,6 kat pahalı, daha çok enerji ister ve her görevde %5 – 6 yıpranır. Ağır yükte de ucuz değildir: hava taşıyıcısı 4 t, kara taşıyıcısı 20 t taşır.

## 5. YZ'nin tasarım kuralı

En çok 12 aday üretir; her aday oyuncunun denetiminden geçer. Ölçüt, kalan işe yetecek başarımın ömür bedeline oranıdır. Bedelde yerel olarak kıt malzeme pahalı sayılır, 20.000 km'lik enerji ve onarım eklenir. Şablondan ayrılmak için en az %10 kazanç gerekir. Cevap girdileriyle saklanır; değişen bir şey yoksa yeniden hesaplanmaz.

## 6. YZ, doğal koşular

Hiçbir şey hazır verilmedi: 8 dünya, 24 YZ, 60 gün. Karşılaştırma, aynı tohumların B sürümüyle koşusudur. Ham: `bench/at3/ai/`.

@@AI@@

**Dürüst sonuç:** YZ kendi tasarımını gerçekten kullanıyor, fakat bu ona ölçülebilir bir üstünlük vermiyor. Haritalanan toplam alan ve hızı aynı kaldı. YZ keşif aracından başka araç üretmiyor; taşıyıcı ve ikmal seferi yalnız oyuncuda var. Bu koşularda hiçbir YZ hava aracı üretmedi.

## 7. Ekonomik denge, doğal koşular
Taban `34e4113` (`bench/at2/`), yeni `@@SHA@@` (`bench/at3/`).

@@ECON@@

## 8. Testler
@@TESTS@@

## 9. Simülasyon adımı
@@TICK@@

## 10. Çizim
@@DRAW@@

## 11. Görüntüler
@@SHOTS@@

## 12. Açık sorunlar (KI-0076)
@@OPEN@@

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
