# GENESIS — BİLİM-2 Uzak Gökcismi Bilgi Aşamaları ve Gözlem Arayüzü Konsepti

**Tarih:** 2026-12-25 · **Dal:** `design/ag-01` · **Taban SHA:** `c6dc441` (`claude/inspiring-archimedes-ote1wf`), `docs/prompts/BILIM-2.md`, `DEC-0120…0123`  
**Durum:** Tasarım spesifikasyonu (Seçenek A) — kodlanmış ekran değil. **Yeni mekanik icat edilmemiştir**; tüm alanlar doğrudan `src/sim/sky.ts` ve `src/sim/skyReport.ts` veri modelinden okunmuştur.

![TASARIM KONSEPTİ (kodlanmış ekran değil) — BİLİM-2 Uzak Keşif ve Gözlem Arayüzü](concepts/ag01-bilim2-observation-ui-863x360.jpg)

> [!IMPORTANT]
> **Konsept → Gerçek Oyun Gizlilik Düzeltmesi (`DEC-0121`):**  
> Yukarıdaki konsept paftasında bilgi aşamalarını tek karede anlatabilmek için `"Bilinmeyen (Aday)"` soru işareti çizilmiştir. **Gerçek oyunda tespit edilmemiş (`level === 0`) gökcisimleri haritada hiç gösterilmez, sayılmaz, adlandırılmaz ve yerleri/yörüngeleri ima edilmez.** Yalnızca oyuncunun kendi doğal uyduları silüet olarak bilinir.  
> Ayrıca konseptteki `"Gökcismi B"` etiketindeki `Uzaktan Tanındı` + `Yörünge Analizi: %64` ikilisi şematik gösterimdir; gerçek oyunda bir cisim aynı anda tek bir sonraki adıma (`step: 'find' | 'orbit' | 'read' | null`) sahiptir.

---

## 1. Bilgi Aşamaları Görsel Sözleşmesi (`SkyLevel`)

| Aşama (`skyReport.ts`) | Harita Görseli | İzin Verilen Bilgi | **Kesinlikle Gizli (Sızmayacak)** |
|---|---|---|---|
| **0 — Bilinmeyen** | **Hiçbir şey çizilmez** (boş uzay) | — | Varlık sayısı, ID, yön, yörünge, ad, sınıf |
| **1 — Silüet / Tespit** (`find`) | Sönük nokta / küçük koyu disk + son görüldüğü konumda sabit işaret; ince altın/gri yay | `seen` ("Son: 4 sa önce"), belirsizlik halkası (`uncertainty`) | Kesin yörünge, canlı konum, atmosfer, sıcaklık, maden, rakip |
| **2 — Takip / Yörünge** (`orbit`) | Kesikli kısmi yörünge yayı + daralan belirsizlik bandı (`arcLeft`) | Tahmini yörünge, `done/need` ilerleme yayı, kalan süre (`hours`) | Yüzey haritası, basınç, sıcaklık, kaynak, canlı |
| **3 — Uzaktan Tanıma** (`read`) | Gölgeli kaya veya gaz diski silüeti (`sky.read`) | Sınıf, sıcaklık (`10 K` yuvarlı), basınç (tek basamak), sıvı varlığı | Arazi detayı, damar/maden, yerli flora/fauna, yabancı koloni |
| **4 — Yerinde Keşif** *(sonraki paketler)* | Mevcut gezegen yüzeyi ve keşif kuralları | Sonda/araç ile ölçülen yerel veriler | Bu paketin (BİLİM-2) kapsamı dışındadır |

---

## 2. Gözlemevi Engel Nedenlerinin UI Eşlemesi (`SkyHold`)

`src/sim/skyReport.ts` içindeki gerçek `SkyHold` birleşiminin kısa, dokunmatikte hover'sız okunabilen Türkçe çip karşılıkları:

| `SkyHold` | Kısa UI Çipi | İkincil Eylem / Bağlantı |
|---|---|---|
| `{ kind: 'tech', tech }` | Teknoloji gerekli | `Ağaçta gör` → ilgili düğüm, dönüşte aynı panel |
| `{ kind: 'none' }` | Gözlemevi yok | `Kur: Gözlemevi` (inşa kataloğu) |
| `{ kind: 'halt', halt: 'power' }` | Enerjisiz | `Santral / Şebeke` uyarısı |
| `{ kind: 'halt', halt: 'crew' }` | İşçi yok | `İşgücü` önceliği bağlantısı |
| `{ kind: 'halt', halt: 'broken' \| 'off' }` | Hasarlı / Kapalı | `Onar / Aç` |
| `{ kind: 'tool', tool }` | Alet eksik (ör. `Tayfölçer`) | İlgili donanımı takma / teknoloji bağlantısı |
| `{ kind: 'glare' }` / `{ kind: 'behind' }` | Yıldız parlaması / Arkada | Bekleniyor (pasif nötr çip) |
| `{ kind: 'day' }` / `{ kind: 'weather' }` / `{ kind: 'horizon' }` | Gündüz / Hava / Ufuk altı | Havasız dünyada gündüz engeli çıkmaz |
| `{ kind: 'arc', hours }` | 3 gün yay bekleniyor (`X sa`) | Radarsız yörünge kısıtı açıklaması |
| `{ kind: 'off' }` | Tarama/Takip kapalı | İlgili toggle anahtarına vurgu |

---

## 3. Mobil Yatay Yerleşim (`640×360` ve `863×360`)

- **Radyal piktogram uyumu:** Gökcisimleri uzak ölçekte mevcut onaylı koyu disk + altın kontur + ince lider çizgisi dilini kullanır (`mapSymbols.ts` standardı). Seçili cisim üzerinde ince ilerleme yayı bulunur.
- **Sağ panel (`GÖZLEMEVİ & HEDEF`):**
  - `863×360`: Sabit dar yan kart (~`220–240 px`); sol %72 uzay görünümü açık kalır.
  - `640×360`: Katlanabilir çekmece / seçilince açılan özet kartı; `HUD %70–%120` ölçeğinde düğmeler kesilmez ve panel kaydırması canlı yenilemede başa sıçramaz.
- **İçerik sırası (en önemli üstte):**
  1. Seçili gökcismi adı/kodu + aşama etiketi + sınıf özeti (yalnız izinli veri).
  2. Aktif adım ilerleme çubuğu (`done / need`, `hours`).
  3. En fazla 3 kısa `SkyHold` durum çipi (uzun paragraf yok).
  4. Tek birincil düğme: `Hedef Seç` (veya seçiliyse `Takibi Bırak`).
  5. İki kompakt anahtar: `Otomatik arama` (`plan.scan`) ve `Takip` (`plan.track`).
  6. Gözlemevi listesi (`sites`): `Karo X · Aletler · Durum` (yalnız 2 satır görünür, fazlası kaydırılır).
- **Deney düzeneği bağı (`src/sim/rigs.ts`):** Araştırma ağacında `Kızılötesi gökbilim`, `Radyo ve radar gözlemi` veya `Girişimölçer dizisi` seçiliyse `rigShort` metni kısa eylem kartına bağlanır (*"2 ayrı karoda girişimölçer ögesi gerekli"* → doğrudan gözlemevi yerleşimine/donanım takmaya götürür).
- **Geri dönüş:** Kaynak ekranından bilim ağacına geçip geri dönme deseninin aynısı `Gözlem → Bilim Ağacı → Gözlem` için de korunur.

---

## 4. Çok Oyunculu ve Deterministik Bilgi Güvenliği Kontrolü
- Bilinmeyen gökcisimleri hiçbir tooltip, harita seçimi, liste sayacı veya `net/view.ts` payload'ında görünmez.
- Gözlem ilerlemesi (`progress`), yörünge belirsizliği (`uncertainty`) ve `seen` zamanı devlet bazındadır; rakibin gözlem planı (`skyPlan`) ve hedefleri gösterilmez (`DEC-0123`).
- Aynı cismin aynı adımı ikinci kez bilim puanı vermez (`DEC-0122`); UI'da tamamlanan adımda tekrar ölçüm "bilim verir" gibi gösterilmez.
