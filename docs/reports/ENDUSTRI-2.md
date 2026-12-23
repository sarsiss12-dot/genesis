# ENDÜSTRİ-2 — Çevresel kaynaklar ve işlenmiş malzemeler

**Durum: 2A ve 2B checkpoint'leri tamam; son kabul ölçümleri sürüyor.** İstem: [prompts/ENDUSTRI-2](../prompts/ENDUSTRI-2.md) (main). Taban: ENDÜSTRİ-1 `7b2b00a` (oyun kodu `eedd20d`). Kararlar: DEC-0088 – DEC-0091.

## 2A — yapılan
- 2A-1: tarifler `Process` verisine taşındı; aynı tohumda aynı durum özeti (`bench/e2/golden-*.json`).
- 2A-2: üç kaynak rejimi, çevre toplayıcı, haritada ve kartta ∞ ↻ ◆ işaretleri.
- 2A-3: 12 sınıf, 40 tarif, kalite ortalaması, günlük donatım, isteğe bağlı reaktör, tarif karşılaştırma ve tercih.
- Tablolar koddan: [tarif, kütle, enerji](../../bench/e2/processes.md) · [dünyalara göre çevresel verim](../../bench/e2/surroundings.md).

## 2A — kanıt
- `tests/e2env.test.ts` 29 durum; arayüz `e2e/e2.e2e.mjs` 47/0 (emülasyon).
- **Kontrollü** 365 günlük kıtlık (bütün yataklar beşte bire indirildi; doğal koşu değildir), 4 koloni: kriz 0, negatif veya geçersiz sayı 0, çelik üretimi sürdü. Sucul 500k koloni 5.978 t karbon çeliği ve 156 t alüminyum taşıyıcı üretti; ENDÜSTRİ-1'de çelik üretemiyordu (KI-0071). Ham sonuç: `bench/e2/scarce-*.json`.
- Gerçek Android ve gerçek ağ: **KOŞULMADI**.

## 2B — yapılan
- Karo başına artık yığını, geri kazanım, geri doldurma, üç atık yolu (otomatik / beklet / hep geri doldur).
- Deniz tuzundan magnezyum ve çok az lityum; yabani biyokütle artık gerçek bir çıkarma yöntemi.
- Ekonomi panelinde son saatin üretim akışı ve artık özeti; maden kartında karonun yığını.

## 2B — kanıt
- `tests/e2heap.test.ts` 13 durum: kütle defteri, çift kazanım yok, bilgi sızıntısı yok, yap-yık döngüsü kâr bırakmıyor, tarif zincirleri başa dönmüyor, kayıt ve determinizm.
- Arayüz `e2e/e2.e2e.mjs` 62/0 (emülasyon). Kurulum beyanı: başlangıç kompleksine toplayıcı ve rafineri eklendi; yığına 90.400 t (400 t'si titanyum) konarak yıllar süren kazı temsil edildi; teknolojiler elle açıldı.
