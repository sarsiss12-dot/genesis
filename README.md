# GENESIS

Tek yıldız sisteminde geçen, Android öncelikli ve yatay ekranda çalışan bir uygarlık simülasyonu (PWA).
Şu anki paket: **FOUNDATION.0**, yani teknik temel ve küçük bir teknik demo. Durum için [docs/STATUS.md](docs/STATUS.md), tasarım için [docs/MASTER_DESIGN.md](docs/MASTER_DESIGN.md) dosyasına bakın.

## Gereksinimler
- Node.js ≥ 22.12 (geliştirme ortamında v22.23.5 ile test edildi), npm 10
- E2E/ölçüm betikleri için Playwright Chromium. `playwright` paketi devDependency olarak bulunur. Tarayıcı yoksa `npx playwright install chromium` komutunu çalıştırın.

## Komutlar
| Komut | Açıklama |
|---|---|
| `npm ci` | Kilitli bağımlılıklarla temiz kurulum |
| `npm run dev` | Geliştirme sunucusu (http://localhost:5173) |
| `npm run lint` | ESLint (simülasyonda deterministik olmayan API'ler yasaktır) |
| `npm run typecheck` | TypeScript tip kontrolü |
| `npm test` | Vitest birim/entegrasyon testleri |
| `npm run build` | Üretim build'i (`dist/`) ve service worker önbellek damgası |
| `npm run preview` | Build çıktısını http://localhost:4173 adresinde sunar |
| `npm run verify` | lint + typecheck + test + build |
| `npm run bench` | Node simülasyon benchmark'ı; sonuçları `bench/results.json` dosyasına yazar |
| `npm run e2e` | Önce `npm run build` gerekir. Build'i sunar; dokunmatik/yatay arayüz emülasyonunu ve performans ölçümünü Playwright ile koşar; sonuçları `e2e/results/` altına yazar. Yalnızca biri için: `node e2e/run.mjs ui` veya `node e2e/run.mjs perf` |

## Dizinler
- `src/sim` deterministik simülasyon çekirdeği (DOM'a, ağa ve saate erişmez)
- `src/persist` sürümlü kayıtlar ve migrasyonlar
- `src/net` yetkili host, istemci ve bellek içi taşıma (komut/snapshot sınırı)
- `src/app` renderer, kamera, girdi, HUD, oyun döngüsü, performans ölçümü
- `tests` Vitest testleri, `e2e` Playwright betikleri, `docs` takip belgeleri

## Kontroller (teknik demo)
- Fare: sürükleyerek kaydırma, tekerlekle yakınlaştırma, sağ tık veya uzun basma ile ayrıntı paneli, çift tık ile gövdeye odaklanma
- Dokunmatik: tek parmakla kaydırma, iki parmakla yakınlaştırma, uzun basma (≥0,5 sn) ile ayrıntı paneli, çift dokunma ile odaklanma
- Klavye: `Boşluk` duraklat/devam, `1`–`4` hız, `M` meteor gönder (demo), `S`/`L` kaydet/yükle, `Esc` paneli kapat
- Ayrıntı panelinde (kendi kara sektörünüzde) şunlar yapılabilir:
  - çiftlik veya konut inşa etmek;
  - silikat çıkarmak;
  - kazı yapmak (30 t demir + 60 t silikat) ve boş yuvaya yeraltı konutu/atölyesi kurmak;
  - seçili birimi göndermek;
  - buraya meteor göndermek (demo).

  Birim seçmek için birime dokunun.
- HUD düğmeleri:
  - ⌂ ana gezegen ve ☉ sistem (yumuşak geçiş);
  - ☄ demo meteoru;
  - 💾/📂 kaydet ve yükle;
  - ⚙ görünüm ayarları: grafik kalitesi Otomatik/Yüksek/Düşük, çözünürlük sınırı, sektör ızgarası, performans paneli;
  - ⛶ tam ekran.
- Sağ alttaki katman düğmeleri: Yüzey, Yeraltı, Yörünge, ✂ Kesit.
- URL parametreleri: `?seed=…&stars=1..3&planets=…&moons=…&asteroids=…&pop=3000..500000&meteors=<gün başına>&speed=0|1|2|5|10`

## Bilinen sınırlar
Gerçek Android cihazda ve gerçek ağda test yapılmadı; F1.0 için kabul listesi [docs/STATUS.md](docs/STATUS.md) içindedir. Fiziksel modeller yaklaşıktır. Ayrıntılar: [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
