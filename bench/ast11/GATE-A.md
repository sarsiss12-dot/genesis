# A geçidi: AG-02 + ASTEROİT-1 birleşik adayı

Taban `a939aba` (ASTEROİT-1 oyun kodu), aday `5bde12e` (yalnız dört AG-02 dosyası, `09e8c72` ile bayt bayt aynı). `src/sim`, `src/persist`, `src/net` değişmedi.

| Kontrol | Sonuç | Ham veri |
|---|---|---|
| `npm ci`, lint, tip, Vitest, derleme | 0 açık, 1377/1377, derleme geçti | – |
| Arayüz | 1401/1401, 33 parça | `ui-results-A.json` |
| Doğal koşular (yörünge 18, iniş 18, eve iniş 7, maden 16, dönüş 3, sürücü 2, YZ 24) | 88/88 satır taban ile aynı (süre alanları hariç) | `gateA/` |
| M1/M7 40 ve 120 gün | 4/4 aynı | `../ast1/ast1-*-scenarios-*.json` |
| Çizim ve tick, 22 sahne × iki sıra | p50 oranı 0,998 · p95 1,006 · p99 1,026 | `draw-A/`, özet `draw-A/summary.txt` |
| Sapan iki sahnenin tekrarı (10 çift) | fark yok | `draw-A/repeat/` |

- Arayüzün ilk tam koşusunda `core` parçasında iki kontrol kaldı ("üretim kuyruğu boşalır"). Aynı kontrol tabanda da kalabiliyordu (yük altında 1/2, adayda 1/2):
  AG-02 gerilemesi değil. Test artık kuyruğu en çok 30 sn bekler; ölçüt değişmedi. Parça yeniden koşuldu.
- `draw-A` ölçümünün ilk dakikalarında aynı makinede tip denetimi de çalıştı; yakın/50 sahnesinin ilk ölçümü bu yüzden tekrarlandı. Bir yapının iki sırası arasındaki
  p95 farkı ortalama %3,9, en çok %23.
- KI-0079 (yakın görünüm kare süresi) ve KI-0085 (yol araması duraklaması) **iyileşmedi, açık kalır**. Yazılım çizicisiyle FPS 2,8 – 15,9; gerçek aygıt değildir.

**Karar: geçit açık.** İşlev gerilemesi ve anlamlı yeni yavaşlama yok; ekonomi adımına geçildi.
