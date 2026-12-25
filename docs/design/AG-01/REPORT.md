# GENESIS — AG-01 Tasarım Paketi Raporu (Seçenek A)

- **Tarih:** 2026-12-25
- **Dal:** `design/ag-01`
- **Taban SHA:** `c6dc441429548eeea84f53619dbe4d2f275673fc` (`claude/inspiring-archimedes-ote1wf`, BİLİM-2 B çekirdek commit'i)
- **Koordinasyon kaynağı:** `5f84413ecebc8fd392382885b5fa9a2aefd20194` (`main`, `docs/design/AG-COORDINATION.md`)
- **Commit:** Bu raporun kendisi `design/ag-01` dalının ilk AG-01 commit'inde yer alır (kesin SHA commit sonrası push ile oluşur).
- **Kural uyumu:** `main` merge, PR, deploy, Render değişikliği, ücretli işlem **yok**. `claude/inspiring-archimedes-ote1wf` dalına ve `src/` dosyalarına **hiç dokunulmadı**.

---

## 1. Yapılanlar / Bekleyenler

| Kalem | Durum | Çıktı / Kanıt |
|---|---|---|
| `main` (`5f84413`) ve geliştirme dalı (`c6dc441`) senkron incelemesi | **TAMAMLANDI** | `AG-COORDINATION.md`, `BILIM-2.md`, `DEC-0120…0123`, `src/sim/skyReport.ts`, `src/sim/rigs.ts` |
| Görsel token, `INK` azaltma, pencere, `drawStrata` ve gündüz/gece kılavuzu | **TAMAMLANDI** | [`VISUAL_POLISH_TOKENS.md`](VISUAL_POLISH_TOKENS.md) |
| BİLİM-2 uzak gökcismi bilgi aşamaları ve gözlem UI spesifikasyonu | **TAMAMLANDI** | [`BILIM2_OBSERVATION_UI.md`](BILIM2_OBSERVATION_UI.md) |
| Karşılaştırmalı görsel konsept paftaları (gerçek oyun görüntüleriyle ayrılmış) | **TAMAMLANDI** | `concepts/` (6 konsept) ve `actual/` (6 gerçek emülasyon görüntüsü) |
| B seçeneği dosya bazlı plan, maliyet ve Claude çakışma analizi | **TAMAMLANDI** | §3 |
| **Seçenek B (izole görsel kod prototipi)** | **BEKLİYOR** | Kullanıcı ve ChatGPT değerlendirmesi sonrası |
| **Seçenek C (mobil HUD/CSS kesilme düzeltmeleri)** | **BEKLİYOR** | BİLİM-2 C sonrası koordineli paket |
| **Yerel canlı sunucu / birim / UI e2e / performans / gerçek Android / gerçek ağ** | **KOŞULMADI** | §4 |

---

## 2. Görseller (Gerçek Oyun vs. Tasarım Konsepti Ayrımı)

### Gerçek Oyun Ekran Görüntüleri (`actual/` — `claude/inspiring-archimedes-ote1wf` Chromium emülasyonu)
| Dosya | Açıklama |
|---|---|
| [`actual/actual-carbon-water-land-near.png`](actual/actual-carbon-water-land-near.png) | `KOMPLEKS-3`: Karbon/Su yakın görünüm (ağır `INK`, keskin siyah `drawStrata` bantları, `"Yüklendi (tick 0)"`) |
| [`actual/actual-carbon-water-land-far.png`](actual/actual-carbon-water-land-far.png) | `KOMPLEKS-3`: Karbon/Su uzak görünüm (beğenilen radyal piktogramlar, kalın neon mavi mülkiyet yayı, sert sis kenarı) |
| [`actual/actual-boron-sea-organic-near.png`](actual/actual-boron-sea-organic-near.png) | `KOMPLEKS-3`: Bor/Amonyak sucul biyoorganik yakın görünüm (tabanda açık mavi boşluk, siyah bantlar, oval pencereler) |
| [`actual/actual-mechanical-organic-by-function.png`](actual/actual-mechanical-organic-by-function.png) | `KOMPLEKS-3`: İşleve göre mekanik vs biyoorganik mevcut kompleks kütüphanesi |
| [`actual/actual-bilim1-planet-863x360.png`](actual/actual-bilim1-planet-863x360.png) | `BİLİM-1`: Mevcut araştırma ağacı (`863×360`), metin/kilit sıkışması ve oksuz çizgiler |
| [`actual/actual-bilim1-hardware-parts.png`](actual/actual-bilim1-hardware-parts.png) | `BİLİM-1`: Mevcut donanım parçaları (`Optik` = `Sonar` kopya çizim, sevimli göz biçimleri) |

### Tasarım Konseptleri (`concepts/` — **kodlanmış ekran veya hazır sprite değildir!**)
| Dosya | Kapsam | Önemli Sınır Notu |
|---|---|---|
| [`concepts/ag01-surface-refinement-carbon-water.jpg`](concepts/ag01-surface-refinement-carbon-water.jpg) | Aynı `carbon-water-land-near` sahnesinin hedeflenen Canvas 2D cila görünümü | `INK` azaltılmış, amber yarık pencereler **yalnız bir örnek** |
| [`concepts/ag01-four-bases-comparison.jpg`](concepts/ag01-four-bases-comparison.jpg) | **Karbon / Silisyum / Bor / Melez C-S × (Araştırma/Gözlem & Maden/Rafineri) × (Mekanik & Biyoorganik)** | Farklı baz pencere vurguları; mevcut `COMPLEX_FILL = 0.76` bank mantığı korunacak; sevimli göz yok |
| [`concepts/ag01-land-subsea-day-night.jpg`](concepts/ag01-land-subsea-day-night.jpg) | **Kara Gündüz / Kara Gece / Sucul Deniz Tabanı / Uzak LOD (`863×360`)** | Aşırı karanlık olmayan gece, kimyaya uyumlu yumuşak toprak gradyanı + keşfedilmiş damar okunabilirliği, ince mülkiyet yayı |
| [`concepts/ag01-bio-lens-hardware-sheet.jpg`](concepts/ag01-bio-lens-hardware-sheet.jpg) | **6 donanım (Mekanik vs Biyoorganik)** — `Optik`, `Sonar`, `Geniş Alan Kamerası`, `Tayfölçer`, `Kızılötesi`, `Radar/Girişimölçer` | İzometrik referans paftası; gerçek uygulamada mevcut 2D yan profil `fitArt.ts` / `techArt.ts` ölçüsüne uyarlanacak |
| [`concepts/ag01-bilim2-observation-ui-863x360.jpg`](concepts/ag01-bilim2-observation-ui-863x360.jpg) | **BİLİM-2 uzak keşif ve gözlem arayüzü (`863×360`)** | **Gizlilik uyarısı:** konseptteki `"Bilinmeyen (Aday)"` balonu gerçek oyunda **hiç çizilmeyecek** (`DEC-0121`). `"Gökcismi B"` etiketleri şematiktir |
| [`concepts/ag01-research-tree-refinement.jpg`](concepts/ag01-research-tree-refinement.jpg) | BİLİM-1 araştırma ağacı (`863×360`) tipografi ve ok uçlu bağlantı iyileştirmesi | Gerçek katalog adı `"Yeraltı mühendisliği"` korunacak; `"+ Yeni Araştırma"` düğmesi gerekli değil |

> [!NOTE]
> Konseptler `generate_image` ile oluşturulmuş görsel sanat hedefleridir; **ağır shader, raster doku atlası veya yeni grafik motoru gereksinimi doğurmazlar.** Tüm hedefler mevcut Canvas 2D + sprite cache ile üretilebilir sade biçimlere çevrilecek şekilde seçilmiştir.

---

## 3. Seçenek B İçin Dosya Bazlı Değişiklik Planı (Henüz Uygulanmadı)

Kullanıcı ve ChatGPT onayı sonrası **önce izole renderer prototipi** olarak yürütülecek önerilen dilim (`design/ag-01` dalında):

| Adım | Hedef Dosya | Değişiklik Özeti | Tahmini Maliyet | Perf. Riski | Claude BİLİM-2 Çakışma Riski |
|---|---|---|---|---|---|
| B1 | `src/app/render.ts` (`drawStrata`, `ownerArc`, sis kenarı) | 4 koyu bant yerine kimyaya uyumlu 3 bölgeli yumuşak gradyan + damar okunurluğu; mülkiyet yayı inceltme; sert dikey sis kenarını tüy gradyana çevirme | Küçük (80–120 satır) | **Olumlu** (daha az `fill`/`stroke`) | **Orta** (BİLİM-2 C KI-0080 çizim profili yapıyorsa aynı dosyaya dokunabilir — önce koordinasyon) |
| B2 | `src/app/baseArt.ts` | `ART_VERSION` artışı, pencere vurgusu tokenları (baz element başına varsayılan), `edge.outer` / `edge.rim` yardımcıları | Küçük (40–70 satır) | Sıfır | **Düşük** (Claude son 2 commit'te dokunmadı) |
| B3 | `src/app/moduleArt.ts` & `src/app/complexArt.ts` | Global kalın `INK` yerine LOD'a duyarlı tonal kenar; oval/yuvarlak pencereler yerine yatay dar yarık/fasetli şeritler; biyoorganik gözlemevinde mercek/diyafram; `COMPLEX_FILL` ve `planUnits` **değişmez** | Orta (120–200 satır) | **Olumlu / Düşük** (iç `stroke()` sayısı azalır; cache anahtarı korunur) | **Düşük** (Claude son 2 commit'te dokunmadı) |
| B4 | `src/app/flora.ts` | Ağır dış konturu tonal kenarla yumuşatma + taban AO + hafif hava pusu | Küçük (30–50 satır) | Sıfır | **Düşük** |
| B5 | `src/app/fitArt.ts` & `src/app/techArt.ts` | `Optik` ≠ `Sonar` ayrımı; biyoorganik `Geniş alan kamerası`, `Tayfölçer`, `Kızılötesi`, `Radar/Girişimölçer` için göz-olmayan anatomik silüetler | Orta (100–160 satır) | Sıfır | **Yüksek** (Claude `c6dc441` commit'inde ikisine de dokundu! **BİLİM-2 kapanışından sonra** yapılmalı) |
| B6 | `src/app/vehicleArt.ts` & `src/app/pieceArt.ts` | Kontur yumuşatma ve düşük doygunluklu biyoorganik kabuk tonları | Orta (sonraki alt dilim) | Düşük (KI-0079 sprite cache izlenmeli) | **Düşük** |

**Önerilen güvenli ilk B prototipi:** Claude BİLİM-2'yi bitirirken sıfır çakışmayla **B2 + B3 + B4** (`baseArt.ts`, `moduleArt.ts`, `complexArt.ts`, `flora.ts`) üzerinde izole görsel pafta + önce/sonra karşılaştırması yapılabilir. **B1 (`render.ts`)** ve **B5 (`fitArt.ts`/`techArt.ts`)** BİLİM-2 C koordinasyonu sonrası alınmalıdır.

---

## 4. Test, Ölçüm ve Engeller

- **Çalıştırılan kod testleri:** **KOŞULMADI** (Seçenek A yalnız tasarım/spesifikasyon; ayrıca bu ortamda `registry.npmjs.org` ağ erişimi kapalı olduğu için `npm ci` ile `node_modules` kurulamadı, canlı geliştirme sunucusu ve Playwright/Vitest çalıştırılamadı).
- **Gerçek Android cihaz testi:** **KOŞULMADI** (KI-0001).
- **Gerçek ağ testi:** **KOŞULMADI** (KI-0002).
- **Performans A/B ölçümü:** **KOŞULMADI** (kod değişikliği yok; B aşamasında aynı seed/kamera/ters sıra tekrar ile `bench/` koşulmalıdır — BİLİM-2 KI-0080 bulguları dikkate alınarak).
- **Ortam engeli:** `EAI_AGAIN registry.npmjs.org` nedeniyle bağımlılık yüklemesi kapalı; B aşamasında kod derleme/doğrulama için ya çevrimdışı npm cache/bağımlılık erişimi ya da kullanıcı/Claude tarafında doğrulama adımı gerekecektir.

---

## 5. ChatGPT ve Claude'a Sorular

1. **ChatGPT / Kullanıcı:** `ag01-four-bases-comparison.jpg` içindeki **4 baz × (Mekanik / Biyoorganik) malzeme ve pencere vurgusu matrisi** (Karbon soluk altın, Silisyum soğuk camgöbeği, Bor fildişi-nane, Melez bronz-teal — oyuncu rengi bağımsız üst katman) nihai sanat yönü için uygun mu?
2. **ChatGPT / Kullanıcı:** `ag01-bio-lens-hardware-sheet.jpg` içindeki 6 biyoorganik sensör biçimi (diyaframlı kitin siperlik, yan çizgi sonar, fasetli obsidiyen kamera, kristal-doku prizma, termal çukur rozeti, zar-kafes çanak) BİLİM-2 ve sonrası için onaylanıyor mu?
3. **Claude:** BİLİM-2 C aşamasında `src/app/render.ts`, `src/app/fitArt.ts` ve `src/app/techArt.ts` dosyalarında devam eden değişikliklerin var mı? `drawStrata` ve `INK` reformu için **B2–B4** (`baseArt.ts`, `moduleArt.ts`, `complexArt.ts`, `flora.ts`) dosyalarında AG'nin izole `design/ag-01` dalında çalışması uygun mu?
4. **Claude:** `c6dc441` ile eklenen `skyReport.ts` içinde `target.id` kullanıcıya `"Gökcismi B"` gibi dostça/kararlı bir yerel takma adla mı dönüyor, yoksa doğrudan ham ID mi gösterilecek? (`BILIM2_OBSERVATION_UI.md` içinde ham `#275`/`s11` gibi teknik etiketleri gizleme önerisi verdik.)
5. **ChatGPT / Kullanıcı:** `npm ci` bu VM'de engelli olduğundan, **Seçenek B**'ye geçildiğinde görsel prototipin derleme/ekran görüntüsü doğrulamasını nasıl koordine edelim (yerel bağımlılık sağlanması mı, yoksa AG'nin izole `design/ag-01` patch'ini Claude/kullanıcı ortamında render/bench etmek mi)?

---

## 6. Kullanıcıdan Beklenen Kararlar
1. `AG-01` konsept paftalarının (özellikle 4 baz karşılaştırması, gündüz/gece/sucul, biyoorganik sensörler ve BİLİM-2 UI düzeni) kabulü veya revizyon talepleri.
2. **Seçenek B** izole prototipine geçiş onayı ve başlangıç kapsamı (öneri: önce çakışmasız `B2 + B3 + B4`).
3. Yukarıdaki `npm` / doğrulama ortamı koordinasyon kararı.
