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
| `npm run e2e` | (F0-06/F0-09'da eklenecek) Build'i sunar; dokunmatik/yatay arayüz emülasyonunu ve performans ölçümünü Playwright ile koşar; sonuçları `e2e/results/` altına yazar |

## Dizinler
- `src/sim` deterministik simülasyon çekirdeği (DOM'a, ağa ve saate erişmez)
- `src/persist` sürümlü kayıtlar ve migrasyonlar
- `src/net` yetkili host, istemci ve bellek içi taşıma (komut/snapshot sınırı)
- `src/app` renderer, kamera, girdi, HUD, oyun döngüsü, performans ölçümü
- `tests` Vitest testleri, `e2e` Playwright betikleri, `docs` takip belgeleri

## Kontroller (teknik demo — F0-06'da uygulanacak, henüz yok)
- Fare: sürükleyerek kaydırma, tekerlekle yakınlaştırma, sağ tık veya uzun basma ile ayrıntı paneli, çift tık ile gövdeye odaklanma
- Dokunmatik: tek parmakla kaydırma, iki parmakla yakınlaştırma, uzun basma (≥0,5 sn) ile ayrıntı paneli, çift dokunma ile odaklanma
- Klavye: `Boşluk` duraklat/devam, `1`–`4` hız, `M` meteor gönder (demo), `S`/`L` kaydet/yükle

## Bilinen sınırlar
Gerçek Android cihazda ve gerçek ağda test yapılmadı. Fiziksel modeller yaklaşıktır. Ayrıntılar: [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
