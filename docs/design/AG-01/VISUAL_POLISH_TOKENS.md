# GENESIS — AG-01 Görsel Cila, Malzeme ve Okunabilirlik Token Kılavuzu

**Tarih:** 2026-12-25 · **Dal:** `design/ag-01` · **Taban SHA:** `c6dc441` (`claude/inspiring-archimedes-ote1wf`), koordinasyon `5f84413` (`main`)  
**Durum:** Tasarım spesifikasyonu (Seçenek A) — henüz `src/` altında kod değişikliği yapılmadı; kullanıcı ve ChatGPT onayı bekliyor.  
**Kapsam:** Mevcut beğenilen kompleks geometrisini (`COMPLEX_FILL = 0.76`, büyüyen modül bankaları, `raceMark` silüetleri), biyokimyasal çeşitliliği (`carbon`, `silicon`, `boron`, `carbonSilicon` × mekanik/biyoorganik) ve saf Canvas 2D + sprite cache performans mimarisini koruyarak görsel dili ciddi bilimkurgu standardına yaklaştırmak.

> [!NOTE]
> Bu belge **ağır shader, WebGL veya harici doku paketi önermez**. Tüm tokenlar mevcut Canvas 2D (`fill`, `stroke`, `createLinearGradient`, `globalAlpha`, `drawImage`) ve mevcut sprite cache altyapısı ile uygulanabilir olacak şekilde tanımlanmıştır.

---

## 1. Kontur Politikası (`INK` Azaltma — Okunabilirliği Koruyarak)

`AG-COORDINATION.md` koşulu: *"ağır `INK` konturları azalt, ancak küçük ekran/uzak LOD okunabilirliğini koru"*.

Şu an [`src/app/moduleArt.ts`](../../../src/app/moduleArt.ts#L19) içindeki `INK = 'rgba(12,12,12,0.85)'` değeri tüm yakın/orta/uzak çizimlerde kalın siyah çizgi üreterek oyun dünyasını çizgi-roman üslubuna çekiyor. Bunun yerine **LOD'a duyarlı tonal kenar politikası** önerilir:

| Token | Yakın LOD (`slot ≥ 36 px`) | Orta LOD (`16–35 px`) | Uzak LOD (`< 16 px`) | Kullanım Kuralı |
|---|---|---|---|---|
| `edge.outer` | `shade(baseTone, 0.42)`, `alpha: 0.55`, `0.75 px` | `shade(baseTone, 0.36)`, `alpha: 0.72`, `1.0 px` | `shade(baseTone, 0.32)`, `alpha: 0.85`, `1.0 px` | Yalnız ana dış siluet; iç parçalar siyah çizgi almaz |
| `edge.seam` | `shade(baseTone, 0.58)`, `alpha: 0.35`, `0.6 px` | Gizli | Gizli | Panel ekleri, kaburga ve kafes çizgileri |
| `edge.rim` | `mix(baseTone, '#e8e4dc', 0.38)`, `alpha: 0.38`, `0.8 px` | `alpha: 0.25`, `0.6 px` | Gizli | Üst/yıldıza bakan kenarda ince ayrıştırıcı ışık |
| `shadow.ao` | `rgba(10,12,16,0.34)` (radyal/eliptik) | `rgba(10,12,16,0.26)` | Gizli | Her ayak, temel ve flora tabanında yumuşak temas gölgesi |

**Tasarruf etkisi:** İç parçalardaki siyah `ctx.stroke()` çağrıları kaldırıldığında görsel gürültü azalır ve kare başına rasterleştirme maliyeti düşer.

---

## 2. Dört Baz Element + Mekanik / Biyoorganik Token Matrisi

`AG-COORDINATION.md` koşulu: *"ince amber yarık pencereler bir örnek, tüm ırklara zorunlu değil"*.  
Mevcut `BASE_TONE` (`src/app/baseArt.ts`) ve `GROWN_TONE` (`src/app/complexArt.ts`) değerleri korunup **düşük doygunluklu pencere/vurgu aileleriyle** genişletilir. Irkın kendi vurgu rengi ve çözücü (`water`/`ammonia`/`methane`/`formamide`) şerit tonu bunların üstünde **bağımsız katman** olarak kalır.

| Baz Element | Mekanik Ana Gövde (`baseTone`) | Biyoorganik Ana Gövde (`grownTone`) | Yapısal Gramer | Varsayılan Pencere/Vurgu (Öneri — ırka göre değiştirilebilir) | İç/Cam Yüzey |
|---|---|---|---|---|---|
| **Karbon (`carbon`)** | `#6f7368` (mat zeytin-kurşun) | `#7c6a58` (mat organik kabuk) | Kavisli gövde, Y-kaburga, yumuşak köşe | Soluk sıcak altın-amber `#dfb974` (yatay dar yarık) | `#232925` mat füme |
| **Silisyum (`silicon`)** | `#69727d` (soğuk mineral arduvaz) | `#6f768c` (mineralize hücre kabuğu) | Kontrollü fasetli eğim, açılı payanda, net eklem | Soğuk camgöbeği-mavi `#8ecae0` (açılı dar şerit) | `#4d697a` yarı saydam taklit cam |
| **Bor (`boron`)** | `#b0a386` (seramik-krem kompozit) | `#a38b6b` (lifli seramik kabuk) | İnce üçgen kafes, gerilim paneli, hafif kemer | Yumuşak fildişi-nane `#b8d8c4` (kafes içi küçük yarık) | `#3b4640` lifli mat panel |
| **Melez (`carbonSilicon`)** | `#60666c` (karışık kompozit) | `#667576` (zırh plakalı doku) | Yumuşak çekirdek + köşeli dış zırh plakaları | Ölçülü bronz-teal `#76b3ad` / `#c8a26e` (ikili ritim) | `#38474c` geçişli mineral cam |

### Pencere Geometrisi Kuralı
- **Mevcut:** Büyük oval/yuvarlak parlak portlar (`#ffd54f`, pembe, mavi daireler — çizgi-film denizaltı hissi).
- **Yeni kural:** Yatay modül genişliğinin en fazla `%48`'i genişliğinde, `%14–%18` yüksekliğinde **dar yarık/kapsül** veya fasetli şeritler.
  - **Faal modül:** `%75–%90` opaklıkta kendi pencere rengi + yumuşak kısa hale (`alpha: 0.16`, sadece yakın LOD).
  - **Duran / kapalı (`off`) modül:** `%20` opaklıkta soğuk arduvaz (`#3a4048`).
  - **Boş yuva:** `%12` opaklıkta ince girinti çizgisi; ışık yok.
  - **Enerjisiz / arızalı:** Düz koyu cam + sağ üstte tek küçük durum işareti (sürekli yanıp sönen neon yok).

---

## 3. Toprak Katmanları (`drawStrata`), Jeolojik Damarlar ve Gündüz/Gece Dengesi

`AG-COORDINATION.md` koşulu: *"Kimyaya uygun yumuşak toprak gradyanı, jeolojik katman ve damar görünürlüğü; aşırı karanlık sahne istemiyoruz."*

Mevcut [`render.ts`](../../../src/app/render.ts#L2050-L2121) içindeki `drawStrata` sabit koyu kahverengi-siyah dört bant (`rgba(34,31,30,0.8)`'e kadar) ve `1 px` sert kenar çizgisi kullandığı için yüksek kalitede tepelerin içinde simsiyah yatay kesik oluşturuyor ve 120 px altında aniden gezegenin taban rengine atlıyor.

### Önerilen Token ve Katman Formülü
Sabit koyu siyah yerine, **gezegenin yerel yüzey rengi (`soilColor`)** üzerinden türetilen 3 yumuşak bölge + tek dolgu gradyanı:

| Derinlik Bölgesi | Renk Türetimi | Kenar / Doku | Amaç |
|---|---|---|---|
| **Üst toprak (0 – 16 px)** | `mix(soilColor, '#2e2923', 0.18)` | Kenar çizgisi **yok**, yumuşak üst gölge | Kompleks ayağının ve floranın oturduğu canlı kabuk |
| **Alt kabuk (16 – 64 px)** | `mix(soilColor, '#1f2226', 0.48)` | En fazla `alpha: 0.18` ince dalgalı tabaka izi (düz `1px` değil) | Kimyaya bağlı jeoloji ve **keşfedilmiş damarların** net okunması |
| **Derin kaya → manto (64+ px)** | `mix(soilColor, '#14171d', 0.78)` → `#14171d` | Dikey/radyal lineer gradyan ile **dikişsiz** sönüm | 120 px sınırında aniden mavi/yeşil tabana atlama hatasının sıfırlanması |

### Damar Görünürlüğü Kuralı
- **Keşfedilmiş damar:** Yumuşak alt kabuk üzerinde element rengiyle uyumlu, düşük gürültülü ince şerit + çok hafif parlama (`alpha: 0.55–0.75`). Yüksek kontrastlı karanlık bant olmadığından element renkleri (demir pas-kehribar, bakır turkuaz-bronz, silisyum buz-gri, bor fildişi) **aşırı parlak olmadan** okunur.
- **Keşfedilmemiş / derin belirsiz bölge:** Sert siyah dikey duvar yerine **yumuşak sis geçişi** (`linearGradient` 24–40 px yatay tüy kenar). Bilgi sızıntısı sıfır: damar ve deniz tabanı yine çizilmez.

### Gündüz / Gece Parlaklık Dengesi (`640×360` mobil okunabilirlik)
- **Gündüz:** Gökyüzü üstte `#263547`–`#3d556e` (atmosfer kalınlığına ve yıldıza göre kayar), ufukta yumuşak puslu `#889aa8`. Arka tepe siluetleri `%18–%25` hava pusu ile ayrılır.
- **Gece (aşırı karanlık yasak):** Gökyüzü en koyu `#121824` (saf `#000` değil); zemin ve kompleksler **gece çarpanında en az `%45–%52` aydınlık** tutar. İnce `edge.rim` ışığı ve pencere yarıkları sayesinde mobil ekranda güneş battığında bile bina silueti ve faaliyet durumu net seçilir.
- **Sucul / Deniz Tabanı:** Sıvı sütunu üstten alta çözücü tonuna göre (su: `#286478 → #162e3a`, amonyak: `#3a4c6b → #1b2234`, metan: `#6e5032 → #2a1e16`, formamid: `#3a5e4b → #192922`) şeffaf gradyan. Deniz tabanındaki kompleksler gerçek tabana kök/kazıkla oturur; üstte en fazla 2–3 yumuşak kostik ışık bandı.

---

## 4. Biyoorganik Göz / Sensör Standardı (Ciddi Bilimkurgu)

Mevcut [`fitArt.ts`](../../../src/app/fitArt.ts) ve [`moduleArt.ts`](../../../src/app/moduleArt.ts) içindeki bazı biyoorganik gözlemevi ve sensör parçaları sevimli/çizgi-film "göz bebeği" gibi algılanıyor. **Onaylanan yeni standart:**
- **İnsan/karikatür gözü yok:** Beyaz sklera + siyah yuvarlak göz bebeği kombinasyonu tamamen kaldırılır.
- **Yerine soyut biyolojik optik:**
  - *Biyoorganik Optik Teleskop:* Kaburgalı kitin siperlik + çok halkalı koyu iris/diyafram (`#1e2529` çekirdek, `#557a84` veya baz renginde ince konsantrik halka).
  - *Biyoorganik Geniş Alan Kamerası:* Fasetli bileşik obsidiyen mercek kubbesi (altıgen/bölümlü yüzey yansıması).
  - *Biyoorganik Tayfölçer:* Katmanlı kristal-doku kırınım prizması + ince tayf vurgusu (`alpha: 0.55`).
  - *Biyoorganik Sonar:* Yan çizgi (lateral-line) benzeri kavisli rezonans kaburgası (optik teleskoptan **silüet olarak tamamen ayrı**!).
  - *Biyoorganik Kızılötesi:* Koyu kızıl/bakır termal çukur rozeti.
  - *Biyoorganik Radar / Girişimölçer:* Gergin zar-kafes çanak tacı.

---

## 5. HUD, Radyal Piktogramlar ve Mobil (`640×360` / `863×360`) Tokenları

| Token | Değer | Not |
|---|---|---|
| `ui.bg` | `#12151a` (`rgba(18,21,26,0.92)`) | Mevcut sevilen koyu antrasit zemin korunur |
| `ui.border` | `rgba(181,138,82,0.28)` | İnce bronz çerçeve; aktif seçimde `rgba(218,174,108,0.85)` |
| `ui.text` / `ui.muted` | `#ebe6dc` / `#9aa0a8` | Yüksek kontrast, düşük göz yorgunluğu |
| `map.ownerArc` | `1.5–2.0 px`, `alpha: 0.55` | Mevcut kalın neon mavi şerit yerine ince, zarif mülkiyet yayı |
| `map.symbol` | Koyu disk `#14171c`, altın halka `#d3a765`, `1.2 px` | Kullanıcının onayladığı radyal piktogram dili **aynen korunur** |
| `ui.debugToast` | Oyuncu akışında **gizli** | `"Yüklendi (tick 0)"` ve `#275 · s11` gibi iç etiketler yalnız debug kipinde |
| `ui.touchMin` | Hedef `≥ 36 px` | KI-0056: `%70` ölçekteki `28 px` düğmeler için dokunmatik dolgu planı (C paketi) |

---

## 6. Korunacak Mevcut Sistemler (Değişmeyecekler)
- Kompleks genişlik/slot matematiği (`COMPLEX_FILL = 0.76`, `planUnits` büyüyen modül bankaları).
- `raceMark` tabanlı 4 farklı halk silüeti (`upright`/`axial`, `radial`, `worm`/`chain`, `fish`/`offset`).
- 20+ prosedürel flora ailesi (`src/app/flora.ts`) — yalnız kontur/doku/pus yumuşatılacak.
- Yerli doğanın gezegen sahibi değiştiğinde değişmemesi kuralı.
- Sprite önbelleği (`drawComplexCached`, `VehicleSprites`, `symbolCache`) ve Canvas 2D mimarisi.
