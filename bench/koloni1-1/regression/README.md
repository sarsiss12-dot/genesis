# 88 doğal satır, son oyun kodu `3eecc59` ile

Taban: `bench/koloni1/regression/` (KOLONİ-1, `74980d5`). Aynı tohum, aynı ayar, aynı sürücü (`bench/ast1nat.bench.ts`, `bench/ast1.bench.ts`). `TABLO.md` satır satır önce / sonra verir (`python3 tablo.py`). `karsilastir.py <önce> <sonra>` süre alanları dışında ham satırları karşılaştırır: 36 satır birebir aynı, 52'si değişti.

Değişmeyenler: M1 ve M7 (40 ve 120 gün) alan alan aynı; YZ `c`, `l1-a`, `s2` aynı; YZ madenciliğinin 20 satırından 15'i aynı; mekanik yörünge koşularının 9'u da aynı.

Neden değişti:

- **Mekanik inişler:** saat, sonuç ve bedel aynı. Serbest uçuş hesabı düzeldiği için (DEC-0158) harcanan itici 1.600 kg'da en çok 0,34 kg, iniş açısı milyonda bir oynadı; satırlar yalnız bu yüzden "değişti" sayılıyor.
- **Biyoorganik araçlar:** canlı gemi kendi yaşam stokunu artık gerçekten taşır (1,4 t; madencide ve kapsülde 576 kg). İniş, eve iniş ve dönüş araçları daha büyük kademe kullanır. Maden seferi daha az yük getirir.
- **`c5` biyoorganik:** kapsül kütlesiyle hiçbir hazır madenci en az 1 t yükle dönemiyor; eski 8 t, taşınmayan kumanya sayesindeydi.
- **`q1`, `k11` mekanik:** serbest uçuş hesabı düzeldi (DEC-0158), dönüş saatleri kaydı. `k11` 100 günde bir sefer fazla bitirdi (36 → 42 t); `q1`'de dördüncü yük kesit anında yoldaydı, varışına 33 saat vardı (24 → 18 t).
- **`k6` fırlatıcısı:** iki yapıda da yine kuruldu.
