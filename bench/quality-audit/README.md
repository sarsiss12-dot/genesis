# Kalite denetimi koşu kaydı

## Yeniden üretim

Oyun tabanı `db0bdf679bb347b396bf1782539a0666331c577f`. Playwright repo kilitli sürümü, sistem Chromium 156.0.8078.79, Node 22+, üretim build'i. Çıktıları bu denetim dalı veya yeni bir yerel çalışma ağacında üretin. Dış hizmet, hesap, ek paket veya oyun kaynak değişikliği gerekmiyor.

```sh
npm ci
npm run build
npm exec -- vite preview --host 127.0.0.1 --port 4193 --strictPort
```

Ayrı kabukta:

```sh
export AUDIT_URL=http://127.0.0.1:4193/
export AUDIT_CHROMIUM=/usr/bin/chromium
export AUDIT_REV=db0bdf679bb347b396bf1782539a0666331c577f

node bench/quality-audit/play.mjs
AUDIT_CASE=sea node bench/quality-audit/play.mjs
AUDIT_CASE=land AUDIT_PACED=1 node bench/quality-audit/play.mjs
node bench/quality-audit/targeted.mjs gornat kolnat astnat vehicle
node bench/quality-audit/targeted.mjs yersecb yersecc yersecd yersece science gorfixed kolfixed yasfixed
node bench/quality-audit/scenes.mjs

npm exec -- vitest run --maxWorkers=1 tests/koloni11a.test.ts tests/koloni11b.test.ts tests/koloni11c.test.ts tests/koloni11m.test.ts tests/k3arch.test.ts tests/f63visual.test.ts tests/f63art.test.ts tests/f63explore.test.ts tests/terrainQuery.test.ts
node bench/quality-audit/perf.mjs
```

Paftaları yeniden üretmek için Pillow ve DejaVu Sans, ayrıca yerel Git'te AG-01 referans commiti gerekir. Orijinal sahne kareleri üzerine yalnız ölçülen kutuların çerçeveleri ve açıklamalar çizilir. Öneri çizimleri farklı klasöre gider.

```sh
python3 bench/quality-audit/boards.py
```

## Sürücüler ve kanıt türü

| Kayıt | Model ve ölçü |
| --- | --- |
| [play.json](play.json) / [play-sea.json](play-sea.json) | `k1-flow` 50k/863, `k1-sea` 3k/640 ve `s11` 500k/1280×720. Menü, Başlat, Faaliyet, inşa ve Ekonomi gerçek DOM/canvas. Dokunma sayısı yalnız başarılı sürücü dokunuşları. Metin girişi, sürücü kamera hareketi, JS ile normal emir ve dinamik bekleme ayrı. Panel scroll kapasitesi `[clientHeight, scrollHeight]` ile kaydedildi. Kaydırma jesti sayımı ve insan etkileşim süresi bu çalışma dışında. |
| [play-paced.json](play-paced.json) | `k1-flow` 50k, hızlandırılmış erken kurulum ardından canlı 1× 15 duvar dakikası. 0/1/5/15. dakika kareleri. Araştırma ve maden değişimi oyun tick'inden okunur. 60 tick = 1 oyun saati. |
| [gornat.json](gornat.json), [kolnat.json](kolnat.json), [astnat.json](astnat.json) | Gerçek Menü → Başlat ve normal oyun emirleri. `s11` sonda/ay kolonisi, `k11` mekanik ve `k7` biyo sucul asteroit. 500k. Mevcut e2e sürücüsü hızlı normal simülasyon için doğrudan görünüm/komut girişleri kullanıyor. Bazı kontroller seçili tıklama sayısını kaydediyor, toplam tıklama veya scroll sayısı değil. |
| [science.json](science.json), [vehicle.json](vehicle.json) | Mevcut gerçek ekranlı kabul sürücüleri. Bilim/araç durumları için hazırlık ve doğal emirler karma; fixture olarak değerlendirildi. `b1-screen-640.json` ve `b1-screen-863.json` renderer/arayüz denetim ayrıntıları. |
| [yersecb.json](yersecb.json), [yersecc.json](yersecc.json), [yersecd.json](yersecd.json), [yersece.json](yersece.json) | Kontrollü maden, optik, yabancı nesne/görüş ve HUD fixture'ları. Gerçek seçme, hareket, hedef ve görünürlük girişleriyle sonuç. |
| [gorfixed.json](gorfixed.json), [kolfixed.json](kolfixed.json), [yasfixed.json](yasfixed.json) | Görev, koloni ve yaşam koşulları için mevcut hazır sahneler. Yıllık uzun doğal çalışmayı temsil etmez. |
| [scenes.json](scenes.json) | 36 Faaliyet ON/OFF çifti, başlangıç ve ağır kompleks fixture'ı. `sparse` doğal başlangıç, `dense` eklenen karma tür/kapalı modül fixture'ı. Art, growth ve foreign fixture, native doğal gezegen. Kamera, HUD, modül envanteri, kutu koordinatı ve kaynak sayaçları. Her eşin aynı kamera ve tick'i programda doğrulandı. |
| [performance.json](performance.json) | Doğal 500 bin ve aynı tohumun 200 yerel araç + 200 uzay uçuşu fixture'ı. 863×360 CSS piksel, DPR 2, yakın kamera r=2400, HUD %100, yüksek render kalitesi. İki sıra OFF→ON ve ON→OFF. 60 eşit oyuna ait tick ve kare örneği, ardından 10× hızda 4× CPU yavaşlatmalı ayrı canlı örnek. Çizim, tick ve gerçek kare oranı ayrıdır. |
| [baseline-verification.json](baseline-verification.json), [vitest.txt](vitest.txt), [build.txt](build.txt) | Arşivden 1.512 Vitest ile 1.644 UI kaydı ve dört AG-02 dosyasının blob eşliği. Güncel çalışmada 9 hedef test dosyası ve build. Arşivdeki tüm testler yeniden çalıştırılmadı. |

Canlı süre örnekleri ayrı Chromium bağlamlarında ölçüldü. Bulut/Chromium CPU kısıtlaması aracı, fiziksel Android donanımı, ısı, güç, GPU, pil, PWA veya gerçek ağ yerine ölçüm vekili. Sabit ölçümde `getImageData` 1×1 pikselle raster kuyruğunu bekler, bu ek maliyet mutlak FPS olarak yorumlanmaz. Yük verisi yerel ve uzay nesne sayısını, cache kuyruklarını ve ekranda gerçekten çizilen öğeleri ayrı tutar.
