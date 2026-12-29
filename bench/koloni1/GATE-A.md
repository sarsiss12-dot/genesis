# KOLONİ-1 A geçidi: taban doğrulaması

Taban: `claude/asteroit-1-1-ekonomi` @ `1740488` (oyun kodu `f6c90f3` ile aynı). Yeni mekanik yazılmadan önce koşuldu.

| Kontrol | Sonuç |
|---|---|
| `npm ci`, `npm run verify` (lint, typecheck, vitest, build) | çıkış 0; 117 dosya, **1389/1389**; build OK |
| Doğal koşular, ASTEROİT-1.1 son koduyla satır satır (duvar saati alanları hariç) | **88/88 aynı** |
| – yörünge / uydu inişi / eve iniş / gidiş dönüş | 18 / 18 / 7 / 3 satır, hepsi aynı |
| – doğal maden senaryosu | 16 satır, hepsi aynı (11 teslim, 236 t) |
| – YZ 120 gün ve sürücü koşuları | aynı |
| UI (34 bölüm, 1424) | Bu adımda yeniden koşulmadı: kod, 1424/0 ölçülen `f6c90f3` ile aynı. Paketin sonunda yeni kodla koşulur. |

Açık kalan taban sorunları: gerçek Android, gerçek ağ, yeni oyuncu, Safari/Firefox KOŞULMADI; KI-0079, KI-0085, KI-0086 açık.

## Tasarımı belirleyen ölçümler
- `worlds.tsv`: 4 tohumda her gövdenin türlere uygunluğu. Bütün uydular havasız; türün açıkta yaşayabildiği gezegen her tohumda en çok bir tane.
- `load-old-parts.tsv`: eski parçalarla ana uyduya 4–6 t (mekanik), 1–3 t (canlı); hiçbir gezegene yerleşim yükü yok. Bu yüzden ağır kademe ve yerleşimci gövdesi eklendi.
- `ark2-*.tsv`: yeni parçalarla ana uyduya 10–15 t / 8–13 t, başka gezegene 6–8 t / 2–7 t; hepsi tek yön.
- `night.txt`: uydu gecesi 20–35 saat; kit bataryaları buna göre boyutlandı.
