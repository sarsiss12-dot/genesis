# GENESIS — STATUS

Tarih: 2027-01-01 (Türkiye)

**Son geliştirme: QUALITY-1 — koşullu teknik kabul** `codex/genesis-quality-1@96bbb0f81ee2353a1acbfde0cd207581b108f3e8`, son oyun kaynağı `636efda245693af8471016ff12f3f7721cdb0c1b`. [Bağımsız kabul](reviews/GENESIS-QUALITY-1-KABUL.md) · [Uygulama raporu](reports/GENESIS-QUALITY-1.md) · [Güncel V3](ROADMAP_PRIORITY_V3.md).

| Alt iş | Durum |
|---|---|
| Q1-01 · Mobil panel/geri | TAMAMLANDI (Chromium; 7 düzen, 50/50 ek kontrol) |
| Q1-02 · Pregame | TAMAMLANDI (Chromium; 5 tick0 eşleşmesi ilk geniş build, son build pregame grubu) |
| Q1-03 · İlk karar/inşa/üretim | TAMAMLANDI (Chromium; 3k/50k/500k, doğal maden/rafineri, iptal/kilit/tek emir) |
| Q1-04 · Regresyon/performans/saha | KISMEN (tek final-build tam UI, performans, fiziksel saha açık) |

1512/1512 son verify (127 dosya); 39 bölüm, 1644 UI kapsamı = **716 son build/16 bölüm + 928 önceki aday/23 bölüm**; tek son build 1644 değil. Save32/protokol29 ve sim/net/persist/render/faaliyet/sanat korunuyor. Yoğun 60 kare p95 artışı uzun 120 karede tutarlı değil; performans açık. Gerçek Android, PWA, LAN/WAN, Safari/Firefox, yeni insan ve s46 yıllık profil koşulmadı. Main `85a559c` ayrı; Render/merge yok.

**Sıra:** Q1-04 son build doğrulama kapısı → QUALITY-2 (faaliyet/keşif) → AG-03 ilk sanat dilimi → QUALITY-3 (ekonomi/bilim/uzay) → UZAY-LOJİSTİK-1 yeniden onay → ana yol. KOL-03, AST-04, GEN-SPACE-09/10 kısmi; KI-0079/0085/0087/0088 açık. Yeni prompt veya uygulama başlatma yok.

**Tarihsel planlama olayı: GENESIS QUALITY AUDIT — bulgu/plan kabulü** (`codex/genesis-quality-audit@f739b14fe5243b7b2ce005e778d209df4dc0196c`). [Bağımsız inceleme](reviews/GENESIS-QUALITY-AUDIT-KABUL.md), [kalite planı](design/GENESIS-QUALITY-ROADMAP.md). Oyun kodu teslimi değişmedi; aşağıdaki KOLONİ-1.1 teknik kabulü geçerli. 93/93 hedef Vitest, 477/477 Chromium; arşiv 1512/1644 tekrar koşulmadı. Gerçek Android/ağ/yeni oyuncu/diğer tarayıcılar açık. **30 Aralık önerilen sıra: QUALITY-1 → QUALITY-2 → AG-03 ilk dilim → QUALITY-3 → UZAY-LOJİSTİK-1 yeniden onay → ana yol.** Bu satır denetimin o günkü planlama kararını kaydeder. QUALITY-1 uygulama adayı yukarıda izlenir. Faaliyet gerçek envanter/rol kapsamı, küçük ekran hit test, AG-01 gerçek sanat hedefi ve lojistik bağımlılıkları yol haritasında. Yeni prompt yok, merge/deploy yok.

Önceki paket **KOLONİ-1.1** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `claude/koloni-1-1`, taban KOLONİ-1 `5047a61`, oyun kodu `e797ee7`. Sıvı, besin ve insan artık her yerde aynı kilogramla sayılır; eskiden 3 kg'lık bir porsiyon evden 1 ton düşüyordu. Oyuncu gövdeye dokunur, işi seçer, tek emir varışa kadar yürür. İki biyoorganik gezegen yerleşimi ilk gelişten sonra dört yıllık ikmal penceresi boyunca kimseyi yitirmeden yaşadı. Vitest 1512/1512, arayüz e2e 39 bölümde 1644 geçti, 0 hata. Kayıt/şema 32, protokol 29. Kanıt ve sınırlar [KOLONİ-1.1 raporunda](reports/KOLONI-1-1.md), kalanlar KI-0088. Önceki sıradaki paket UZAY-LOJİSTİK-1, başlatılmadı; kalite denetimi sonrası ertelendi. Main merge, deploy ve Render değişikliği yok.

**Planlama incelemesi (2026-12-30):** [Bağımsız kabul ve güncel yol planı](reviews/KOLONI-1-1.md), [V3 güncel öncelikler](ROADMAP_PRIORITY_V3.md). Kod/emülasyon kabulü; gerçek saha kabulü bekler. GEN-SPACE-10 KISMEN; KOL-03, AST-04 açık/kısmi. UZAY-LOJİSTİK-1 önceki aday, kalite sırası ve kullanıcı onayı olmadan başlamaz. Yeni uygulama promptu yok.

| KOLONİ-1.1 | Durum | Commit |
|---|---|---|
| K11-01 · Fiziksel muhasebe | TAMAMLANDI (emülasyon) | `b96e222`, `70ce942`, `3eecc59` |
| K11-02 · Hedefe dokun, işi seç | TAMAMLANDI (emülasyon) | `4800893` |
| K11-03 · Yaşam hattı, pencere, genişleme | TAMAMLANDI (emülasyon) | `446ff27` – `942b8b5` |
| K11-04 · Regresyon, performans, kabul | TAMAMLANDI (emülasyon); gerçek cihaz, ağ ve yeni oyuncu KOŞULMADI | `0662382`, `a166c69`, `e797ee7` |
| KOL-03 · Yerleşim, yaşam, ikmal | KISMEN (kendi kendine yeten koloni yok) | — |
| Terk kuralı | GEÇİCİ (kullanıcı kararı bekliyor) | — |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **KOLONİ-1** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `claude/koloni-1`, taban ASTEROİT-1.1 `1740488`, oyun kodu `74980d5`. Oyuncu insan, kumanya ve kiti gerçek gemiyle taşır; yerleşim ancak kit kurulunca doğar. Hediyesiz mekanik ve biyoorganik koloniler uyduya ve başka gezegene yerleşti, ikmal aldı; insansız karakolların cevheri eve indi; üç YZ devleti kendi isteğiyle yerleşti. Vitest 1445/1445, arayüz e2e 36 bölümde 1508 geçti, 0 hata. Kayıt/şema 31, protokol 28. Kanıt ve sınırlar [KOLONİ-1 raporunda](reports/KOLONI-1.md), kalanlar KI-0087. Sonraki paket UZAY-LOJİSTİK-1, başlatılmadı. Main merge, deploy ve Render değişikliği yok.

| KOLONİ-1 | Durum | Commit |
|---|---|---|
| KOL-01 · Hedef bilgisi, yaşanabilirlik, yer seçimi | TAMAMLANDI (emülasyon) | `fc622d6`, `466ca97` |
| KOL-02 · Koloni gemisi, nüfus ve yük defteri | TAMAMLANDI (emülasyon) | `40b06aa`, `3127b7d` |
| KOL-03 · Yerleşim, yaşam desteği, ikmal | KISMEN (kendi kendine yeten koloni yok; biyoorganik gezegen yerleşimi iki ikmalden uzun yaşamadı) | `4506bb6`, `473557f`, `74980d5` |
| KOL-04 · Kalıcı maden karakolu | TAMAMLANDI (emülasyon; terk kuralı geçici) | `40b06aa`, `3127b7d` |
| KOL-05 · YZ ve tek emirli arayüz | TAMAMLANDI (emülasyon; YZ karakolu görülmedi) | `b4d4b97`, `1697436` |
| AST-04 · Kalıcı üs | KISMEN (karakol kanıtlandı; tanker, tersane, yörünge değiştirme yok) | `3127b7d` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **ASTEROİT-1.1 (birleşik aday + ekonomi)** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `claude/asteroit-1-1-ekonomi`, taban ASTEROİT-1 `a3e6905`, oyun kodu `f6c90f3`. Bazı asteroitler zengin stratejik damar taşır; görev ekranı evi, asteroidi ve seferin tahmini bedelini karşılaştırır; YZ yalnız evde olmayan kritik cevher için sefer tekrarlar. İki koloni, gezegeninde hiç bulunmayan titanyumu hediyesiz getirip ileri alaşıma çevirdi. Evde bol cevherde gezegen madeni açık farkla önde. Vitest 1389/1389, arayüz e2e 34 bölümde 1424 geçti, 0 hata. Kayıt/şema 30, protokol 27 (değişmedi). Kanıt [ASTEROİT-1.1 raporunda](reports/ASTEROIT-1-1-EKONOMI.md), kalanlar KI-0086. Önerilen sonraki paket KOLONİ-1; kullanıcı onayı bekliyor, başlatılmadı.

| ASTEROİT-1.1 | Durum | Commit |
|---|---|---|
| A · Birleşik aday geçidi | TAMAMLANDI (emülasyon) | `5bde12e` |
| B · Ekonomi analizi | TAMAMLANDI | `f6c90f3` |
| C · Damar, araç, YZ, görev ekranı, yol araması | TAMAMLANDI (emülasyon) | `f6c90f3` |
| D · KOLONİ-1, UZAY-LOJİSTİK-1, YÖRÜNGE-ALTYAPI-1 sözleşmesi | PLAN (uygulanmadı) | `636a02c` |
| AST-04 · Kalıcı üs, tanker, tersane | KISMEN | — |
| UZA1-08 · İleri alaşım | KISMEN (çoğu dünyada nadir; fırlatıcı hızlanmadı) | `f6c90f3` |
| Biyoorganik YZ madenciliği | KISMEN (tek doğal teslimat) | `f6c90f3` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **ASTEROİT-1** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `claude/asteroit-1`, taban UZAY-ARAÇ-1.1 `87fb50f`, oyun kodu `a939aba`. Koloni yakınındaki asteroidi bulur, madenci gönderir, cevheri yerinde çıkarır, yükle kendi karosuna iner ve depoya boşaltır; sefer kendiliğinden tekrarlanır. Vitest 1377/1377, arayüz e2e 1401 geçti, 0 hata. Kayıt/şema 30, protokol 27. Kanıt [ASTEROİT-1 raporunda](reports/ASTEROIT-1.md), kalanlar KI-0085. Sonraki paket KOLONİ-1, başlatılmadı.

| ASTEROİT-1 | Durum | Commit |
|---|---|---|
| AST-01 · Gerçek asteroitler ve bilgi | TAMAMLANDI (emülasyon) | `da14ea2`, `4743f4b` |
| AST-02 · Tarama, tutunma, eve iniş | TAMAMLANDI (emülasyon) | `2f6d95b`, `4a39bbc` |
| AST-03 / IND2-12 · Çıkarım ve gerçek teslim | TAMAMLANDI (emülasyon) | `2f6d95b`, `0c612ed`, `25bff0a` |
| AST-04 · Otomatik görev | KISMEN (kalıcı üs, tanker, tersane, yörünge değiştirme yok) | `4743f4b`, `4a39bbc` |
| UZA1-08 · İleri alaşım | KISMEN (bir dünyada asteroit titanyumuyla fırlatıcı kuruldu; çoğu dünyada nadir) | `25bff0a` |
| BIL2-03 · Kuyruklu yıldız | KISMEN (gerçek gövde; doğal uçuş yok) | `da14ea2` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **UZAY-ARAÇ-1.1 + YER-SEÇİM-1** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `codex/uzay-arac-1-1`, taban UZAY-ARAÇ-1 `87fb7cd`, oyun kodu `d2b2ab3`. Biyoorganik sondalar uyduya iner, 3.000 kişilik sucul koloni yörüngeye çıkar. Maden ve gözlemevi kurulmadan önce erişimini gösterir; uzak gövdeler karo karo keşfedilir; görüşten çıkan yabancı yapı "?" olarak kalır. Vitest 1329/1329, arayüz e2e 1311 geçti, 0 hata. Kayıt/şema 29, protokol 26. Kanıt ve sınırlar [UZAY-ARAÇ-1.1 raporunda](reports/UZAY-ARAC-1-1.md). Sonraki paket ASTEROİT, kullanıcı onayı bekliyor. Main merge, deploy ve Render değişikliği yok.

| UZAY-ARAÇ-1.1 + YER-SEÇİM-1 | Durum | Commit |
|---|---|---|
| UZA1-08 · Erken biyoorganik denge | KISMEN (ileri alaşım bilerek nadir; ASTEROİT sonrası yeniden ölçülecek) | `d6d94cc` |
| YERSEC-01 · Maden yeri ve faaliyeti | TAMAMLANDI (emülasyon) | `fae0d8b` |
| YERSEC-02 · Gözlemevi yeri ve görüş alanı | TAMAMLANDI (emülasyon) | `b4e4cab`, `d2b2ab3` |
| YERSEC-03 · Yönlü yüzey keşfi | TAMAMLANDI (emülasyon) | `b4e4cab` |
| YERSEC-04 · Son bilinen yapı ve "?" | KISMEN (uzak gövdedeki yabancı yapı yalnız hazır sahneyle sınandı) | `b1ac359` |
| UZA1-05 · Kabul | KISMEN | `d2b2ab3` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **UZAY-ARAÇ-1** — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık. Dal `codex/uzay-arac-1`, taban YÖRÜNGE-1 `3dbe530`, oyun kodu `23e13ed`. Oyuncu kendi ekonomisiyle uzay aracı kurar, dört yoldan fırlatır, uyduya veya başka gezegene gönderir ve indirir. Vitest 1273/1273, arayüz e2e 1184 geçti, 0 hata. Kayıt/şema 28, protokol 25. Kanıt ve sınırlar [UZAY-ARAÇ-1 raporunda](reports/UZAY-ARAC-1.md). Sonraki paket ASTEROİT, başlatılmadı. Main merge, deploy ve Render değişikliği yok.

| UZAY-ARAÇ-1 | Durum | Commit |
|---|---|---|
| UZA1-01 · Sonda akışı, elektrik, performans | TAMAMLANDI (emülasyon) | `853c483` |
| UZA1-02 · Modüler araçlar, enerji, yaşam, YZ'nin ilk sondası | TAMAMLANDI (emülasyon) | `bc64be4`, `032bf95` |
| UZA1-03 · Dört fırlatma yolu | KISMEN (elektromanyetik fırlatıcı 13 doğal koşunun birinde kurulabildi) | `b945494`, `032bf95` |
| UZA1-04 · Transfer, çok düğümlü plan, kontrollü iniş | TAMAMLANDI (emülasyon) | `fc352e7` |
| UZA1-05 · Kabul ve teslim | KISMEN | `23e13ed` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **YÖRÜNGE-1**. Dal `codex/yorunge-1`, BİLİM-2 tabanı `87c4760`. İlk mürettebatsız sonda ve yerel yörünge manevrası oynanabilir. Kayıt/şema 27, protokol 24. Kanıt ve kapsam sınırları [YÖRÜNGE-1 raporunda](reports/YORUNGE-1.md).

| Görev | Durum | Commit ve kanıt |
|---|---|---|
| YOR1-01 · Gövde efemerisi ve fiziksel uçuş | TAMAMLANDI | `1144687`, `d260d1a` · deterministik fizik, eski uydu, kayıt ve emülasyon |
| YOR1-02 · İlk sonda | TAMAMLANDI (doğal simülasyon) | `27bd9d0`, `7cfd4c5`, `d260d1a` · 9 yerleşimde araştırma, yerel montaj ve park yörüngesi |
| YOR1-03 · Manevra ve planlama | KISMEN | `7cfd4c5` · yerel otomatik iki yanma, tek elle girilen düğüm, iptal ve tahmin. Çok düğümlü düzenleme, diğer hedefler ve filo bekler |
| YOR1-04 · Kabul ve teslim | KISMEN | `d260d1a` · [test ve kapsam](reports/YORUNGE-1.md) |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | Saha kabulü açık |

Önceki paket: **BİLİM-2 — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık** ([istem](prompts/BILIM-2.md); rapor [reports/BILIM-2](reports/BILIM-2.md)). Test edilen oyun kodu `1b86f2c`; vitest 1179/1179, arayüz e2e 1025 geçti, 0 hata. YZ devletleri kendini besleyebildiği dünyada başlar. Gökyüzü gözlemeviyle öğrenilir: tespit, yörünge, uzaktan tanıma; altı alet ve yeni gökyüzü ekranı. Kayıt ve şema 26, protokol 23. Sonraki paket YÖRÜNGE-1. Main merge, deploy ve Render değişikliği yok.

| BİLİM-2 | Durum | Commit |
|---|---|---|
| A YZ başlangıcı ve besin | TAMAMLANDI | `078a18f` |
| B gözlem çekirdeği | TAMAMLANDI | `c6dc441`, `1b86f2c` |
| B bilim dengesi | KISMEN (puan birikmiyor; ağaç yine erken bitiyor) | `c6dc441`, `b80979a` |
| C gökyüzü ekranı | TAMAMLANDI (emülasyon) | `d4bc0c9` |
| C çizim gerilemesi | TAMAMLANDI (emülasyon; gerileme yok) | `d4bc0c9` |
| D kabul, ölçümler | TAMAMLANDI (emülasyon) | `1b86f2c` |
| Kuyruklu yıldız, çoklu yıldız | BEKLİYOR (kuyruklu yıldız üreticide yok; çoklu yıldız denenmedi) | — |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **BİLİM-1 — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık** ([istem](prompts/BILIM-1.md); rapor [reports/BILIM-1](reports/BILIM-1.md)). Test edilen oyun kodu `a71ea68`; vitest 1134/1134, arayüz e2e 972 geçti, 0 hata. Üç araştırma ağacı ve üç puan havuzu var; her araştırma gerçek donanım, bina, tarif veya işlev açar; birkaç araştırma ortak laboratuvarlarla aynı anda yürür. Kayıt ve şema 25, protokol 22. Sonraki paket BİLİM-2. Main merge, deploy ve Render değişikliği yok.

| BİLİM-1 | Durum | Commit |
|---|---|---|
| A üç ağaç, donanım, paralel ekipler, eski kayıtlar | TAMAMLANDI | `fd78f06` |
| B araştırma ekranı | TAMAMLANDI (emülasyon) | `3182220` |
| B denge ve YZ | KISMEN (ağaç erken bitiyor, puan birikiyor) | `3182220`, `a71ea68` |
| C kabul, ölçümler | TAMAMLANDI (emülasyon) | `ec86f08`, `a71ea68`, `a212592` |
| Fırlatma ve yörünge | PLAN — kapalı | — |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **LOJİSTİK-1.1 — teslim edildi; gerçek Android, ağ ve yeni oyuncu kabulü açık** ([istem](prompts/LOJISTIK-1.1.md); rapor [reports/LOJISTIK-1.1](reports/LOJISTIK-1.1.md)). Test edilen oyun kodu `8eaf7ff`; vitest 1008/1008, arayüz e2e 932/0. Her kaynağın ayrıntısı ve üretilememe nedeni ekranda; boş işçi başka işe geçer; taşıyıcılar kendini ödeyecekse yapılır ve yolda yakıt alabilir. Kayıt ve şema 24, protokol 21. Main merge, deploy ve Render değişikliği yok.

| LOJİSTİK-1.1 | Durum | Commit |
|---|---|---|
| A kaynak ayrıntısı, doğal üretim | TAMAMLANDI (emülasyon) | `dfa6fd5` |
| B işgücü, çok duraklı ikmal | TAMAMLANDI (emülasyon) | `56047ab` |
| B taşıyıcı yatırımı | KISMEN (tahmin iyimser) | `56047ab`, `613b68d` |
| C kabul, çizim önbelleği | KISMEN (yakın görünüm hâlâ ağır) | `1701038`, `4110d66` |
| Gerçek Android, ağ, yeni oyuncu | KOŞULMADI | — |

Önceki paket: **LOJİSTİK-1 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/LOJISTIK-1.md); rapor [reports/LOJISTIK-1](reports/LOJISTIK-1.md)). Test edilen oyun kodu `07711c9`; vitest 972/972, arayüz e2e 897 geçti, 0 hata. Malzeme artık kompleks deposunda durur ve gerçekten taşınır; nihai emir taşımayı kendisi doğurur. Kayıt ve şema 23, protokol 20. Main merge, deploy ve Render değişikliği yok.

| LOJİSTİK-1 | Durum | Commit |
|---|---|---|
| A fiziksel stok, eski kayıtlar | TAMAMLANDI | `a52f9e3` |
| B taşıma, otomasyon, YZ | TAMAMLANDI (YZ hava taşıyıcısı seçmiyor) | `ba213cf`, `07711c9` |
| C panel, harita, gizlilik | TAMAMLANDI (emülasyon) | `42cb9d7`, `07711c9` |
| Gerçek Android ve ağ kabulü | KOŞULMADI | — |

Önceki paket: **ARAÇ-TASARIM-3 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/ARAC-TASARIM-3.md); rapor [reports/ARAC-TASARIM-3](reports/ARAC-TASARIM-3.md)). Test edilen oyun kodu `a4fa8be`; vitest 893/893, arayüz e2e 856 geçti, 0 hata. Araçlar artık gezegenin yerçekimine ve havasına göre davranır; hava araçları kalkar, gider ve iner; YZ kendi tasarımını yapar. Kayıt ve şema 22, protokol 19. Main merge, deploy ve Render değişikliği yok.

| ARAÇ-TASARIM-3 | Durum | Commit |
|---|---|---|
| A araç dengesi, dokunma düzeltmeleri | TAMAMLANDI (emülasyon) | `5096e59` |
| B yerçekimi, hava, uçuş | TAMAMLANDI (emülasyon) | `f371976` |
| B kargo | KISMEN: yalnız kendi aracına ikmal | `f371976` |
| C YZ tasarımı, katmanlı animasyon | TAMAMLANDI (emülasyon) | `520e003`, `a4fa8be` |
| Gerçek Android ve ağ kabulü | KOŞULMADI | — |

Önceki paket: **ARAÇ-TASARIM-2 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/ARAC-TASARIM-2.md); rapor [reports/ARAC-TASARIM-2](reports/ARAC-TASARIM-2.md)). Test edilen oyun kodu `34e4113`; vitest 820/820, arayüz e2e 822 geçti, 0 hata. Basit tasarım ekranı duruyor; isteğe bağlı 2.5D editörde parça dokunarak sürüklenir, döndürülür, ölçeklenir, simetriyle çoğaltılır. Kayıt ve şema 21, protokol 18. Main merge, deploy ve Render değişikliği yok.

| ARAÇ-TASARIM-2 | Durum | Commit |
|---|---|---|
| A/B ortak veri, göç, dokunmatik editör | TAMAMLANDI (emülasyon) | `513d7a7` |
| C/D biçimler, süsler, maliyet, denetim | TAMAMLANDI | `cf47e63`, `7f6ebbf` |
| E önbellek, parça bütçesi, ölçümler | TAMAMLANDI (emülasyon) | `3484ee8` |
| Gerçek Android ve ağ kabulü | KOŞULMADI | — |

Önceki paket: **ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/ENDUSTRI-2.1-ARAC-TASARIM-1.md); rapor [reports/ENDUSTRI-2.1-ARAC-TASARIM-1](reports/ENDUSTRI-2.1-ARAC-TASARIM-1.md)). Test edilen oyun kodu `8e238fb`; vitest 792/792, arayüz e2e 760/0. Tek emirle araç üretilir; hazır şablonlar, malzeme sınıfı ve gerçekleşen kalite var; ırkların araçları farklı görünür. Kayıt ve şema 20, protokol 17. Main merge, deploy ve Render değişikliği yok.

| ENDÜSTRİ-2.1 + ARAÇ-TASARIM-1 | Durum | Commit |
|---|---|---|
| A üretim otomasyonu, özet, denge | TAMAMLANDI | `0c39e39`, `33fec55`, `93ed56b` |
| B ortak veri, göç, malzeme, kalite, YZ, görünüş | TAMAMLANDI | `a90a583` |
| B şablonların yerçekimine uyumu | BEKLİYOR (simülasyonda değer yok) | — |
| Kabul, ölçümler, rapor | KISMEN (gerçek Android ve ağ yok) | `8e238fb`, rapor commit'i |

Önceki paket: **ENDÜSTRİ-2 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/ENDUSTRI-2.md); rapor [reports/ENDUSTRI-2](reports/ENDUSTRI-2.md)). Test edilen oyun kodu `c2571c2`; vitest 742/742, arayüz e2e 693/0. Damarsız karoda çevresel kaynak toplanır; 12 işlenmiş sınıf ve 40 tarif, artık yığınından geri kazanım, deniz tuzundan mineral var; karbonu biten koloni sanayisini sürdürür. Kayıt ve şema 18, protokol 15. Main merge, deploy ve Render değişikliği yok.

| ENDÜSTRİ-2 | Durum | Commit |
|---|---|---|
| 2A tarif verisi, çevresel kaynaklar, 12 sınıf, kayıt 18 | TAMAMLANDI | `7a782f6`, `2508d74`, `d95534d` |
| 2B artık, geri kazanım, sıvıdan mineral | TAMAMLANDI | `b195a19` |
| Mekanik / biyoorganik eşdeğer (IND2-08) | KISMEN (malzeme adları ortak) | `2508d74` |
| Kabul, ölçümler, rapor | KISMEN (gerçek Android ve ağ yok) | `0c6e01d`, `c2571c2`, rapor commit'i |

Önceki paket: **KOMPLEKS-3.1 + ENDÜSTRİ-1 — teslim edildi; gerçek Android ve ağ kabulü açık** ([istem](prompts/KOMPLEKS-3.1-ENDUSTRI-1.md); rapor [reports/KOMPLEKS-3.1-ENDUSTRI-1](reports/KOMPLEKS-3.1-ENDUSTRI-1.md)). Test edilen oyun kodu `eedd20d`; arayüz e2e 631/0. Araçlar limanda beklemiyor, sucul koloni deniz dibini kazıyor; yeni dünyalarda 15 cevher ailesi, tenör ve yan ürün var. Kayıt ve şema 17, protokol 14. Main merge, deploy ve Render değişikliği yok.

| KOMPLEKS-3.1 + ENDÜSTRİ-1 | Durum | Commit |
|---|---|---|
| A stabilizasyon | KISMEN (gerçek Android ve ağ yok) | `52f16d8`, `052182f`, `b298534`, `956169f` |
| B katalog, jeoloji, yan ürün, kayıt 17 | TAMAMLANDI | `9caa229`, `eedd20d` |
| B arayüz, bilgi sınırı | KISMEN (gerçek Android ve ağ yok) | `4e08f25`, `688e949` |
| C ENDÜSTRİ-2 sözleşmesi, D gelecek kararları | TAMAMLANDI (yalnız belge) | rapor commit'i |
| E kabul, rapor | KISMEN (gerçek Android ve ağ yok) | `bfd7026`, rapor commit'i |

Önceki paket: **KOMPLEKS-3 — teslim edildi (7 TAMAMLANDI / 3 KISMEN)** ([KOMPLEKS-3](prompts/KOMPLEKS-3.md); rapor [reports/KOMPLEKS-3](reports/KOMPLEKS-3.md)). Test edilen oyun kodu `dbb81c4`; verify 668/668, UI e2e 593/0. Mekanik ve biyoorganik iki ayrı mimari, ırka özgü silüet, büyüyen modüller, elemente bağlı yerli doğa; otomasyon 2–3 yuvaya büyüyor; 3k biyoorganik YZ kolonileri araç üretiyor; ilk yeni element daha erken. Kayıt 16, protokol 13. Gerçek Android ve gerçek ağ **KOŞULMADI**. Merge, deploy ve F7 yok.

| KOMPLEKS-3 | Durum | Commit |
|---|---|---|
| K3-0 denetim | TAMAMLANDI | `3d79cae` |
| K3-1 ünite yönü, keşif | TAMAMLANDI | `07fbd3f` |
| K3-1 YZ derin maden, MP belirti | KISMEN (doğal koşuda galeri ve gerçek ağ görülmedi) | `8ba80af` |
| K3-2 görsel kimlik | TAMAMLANDI | `92f3a09` |
| K3-3 doğal çevre | TAMAMLANDI | `ed1e6a1` |
| K3-4, K3-5 mimari, modüller | TAMAMLANDI | `f9f50cd` |
| K3-6 otomasyon | TAMAMLANDI | `264786c`, `0672d7d` |
| K3-7 performans | KISMEN (gerçek Android yok; simülasyon adımı %6 – 28 pahalı) | `5a2e859` |
| K3-8 kabul | KISMEN (gerçek Android ve ağ yok) | `5a2e859`, `216740d`, `0096b5e`, `0672d7d`, `dbb81c4` |
| K3-9 teslim | TAMAMLANDI | rapor commit'i |

Önceki paket: **KOMPLEKS-2.1 — teslim edildi (3 TAMAMLANDI / 1 KISMEN)** ([KOMPLEKS-2.1](prompts/KOMPLEKS-2.1.md); rapor [reports/KOMPLEKS-2.1](reports/KOMPLEKS-2.1.md)). Test edilen kod `d5c7959`; verify 627/627 (`0aeb9a1`), UI e2e 556/556. Yeni dünyalarda seyrek ve kümeli damarlar, gerçek boş karolar; pregame maden bolluğu %50–200; başlangıç rezervi tabanı; derinliğe bağlı yeraltı bilgisi; etiketsiz normal görünüm ve küçük sembollü maden katmanı; YZ bilinen madene karakolla ilerler; "Devam Et" çökmesi düzeltildi. Kayıt v15. Gerçek Android KOŞULMADI; main merge/deploy yok; KOMPLEKS-3 ve F7 başlatılmadı.

| KOMPLEKS-2.1 | Durum | Commit |
|---|---|---|
| K21-0 denetim, taban | TAMAMLANDI | `37141bb` |
| K21-1 jeoloji, pregame, başlangıç rezervi | TAMAMLANDI | `37141bb`, `b14d17e` |
| K21-2 derinlik bilgisi, görsel | TAMAMLANDI | `0f643ec` |
| K21-3 kabul, rapor | KISMEN (gerçek Android yok) | `633282a`, `b14d17e`, `263a468`, `f842b74`, `081cae8`, `d5c7959`, rapor commit'i |

Önceki paket: **KOMPLEKS-2 — teslim edildi (5 TAMAMLANDI / 1 KISMEN)** ([KOMPLEKS-2](prompts/KOMPLEKS-2.md); rapor [reports/KOMPLEKS-2](reports/KOMPLEKS-2.md)). Test edilen kod `3de3410`; verify 600/600, UI e2e 500/0. Birim hızı km/oyun saati; otomatik keşif; ayrı yüzey ve yeraltı bilgisi; taralı "?" damarlar, element rengi ve sembolü, ilk keşif bildirimi; karakolla komşu karo alma; hedefli madencilik ve ortak saatlik kota; sade sağ panel. Kayıt v14. Gerçek Android KOŞULMADI; main merge/deploy yok; KOMPLEKS-3 ve F7 başlatılmadı.

| KOMPLEKS-2 | Durum | Commit |
|---|---|---|
| K2-0 denetim, tempo | TAMAMLANDI | `e342c0e` |
| K2-1 bilgi, keşif | TAMAMLANDI | `6c4cf4d`, `b075f3c`, `266f85b`, `f4fc480` |
| K2-2 karakol | TAMAMLANDI | `f8d88c7` |
| K2-3 madencilik | TAMAMLANDI | `fc15a1c` |
| K2-4 sağ panel | TAMAMLANDI | `a18570d`, `61980e4` |
| K2-5 kabul, rapor | KISMEN (gerçek Android yok) | `61980e4`, `3de3410`, rapor commit'i |

Önceki paket: **KOMPLEKS-1.1 / TERRAIN-1 — teslim edildi (4 TAMAMLANDI / 1 KISMEN)** ([KOMPLEKS-1.1-TERRAIN-1](prompts/KOMPLEKS-1.1-TERRAIN-1.md); rapor [reports/KOMPLEKS-1.1-TERRAIN-1](reports/KOMPLEKS-1.1-TERRAIN-1.md)). Test edilen kod `8cb8073`; verify 566/566, UI e2e 432/0. Yeni dünyalarda geniş ovalar, tepeler, kanyonlar ve inşaatı engelleyen dağlar; dik binalar ve küçük doğal dolgu; sucul canlı ve birimler su içinde; kayıt v13. Eski kayıtlar eski araziyi korur. Gerçek Android KOŞULMADI; main merge/deploy yok; KOMPLEKS-2 başlatılmadı.

| TERRAIN-1 | Durum | Commit |
|---|---|---|
| T0 taban, kök neden | TAMAMLANDI | `8962cc9` |
| T1 doğal relief | TAMAMLANDI | `8962cc9`, `72a6ce0` |
| T2 ayak izi, temel | TAMAMLANDI | `48f5f5e`, `72a6ce0` |
| T3 sucul çapa | TAMAMLANDI | `48f5f5e` |
| T4 kabul, rapor | KISMEN (gerçek Android yok) | `392f1b6`, `8cb8073`, rapor commit'i |

Önceki paket: **KOMPLEKS-1 — teslim edildi (4 TAMAMLANDI / 1 KISMEN)** ([KOMPLEKS-1](prompts/KOMPLEKS-1.md); rapor [reports/KOMPLEKS-1](reports/KOMPLEKS-1.md)). Test edilen kod `41b494e`; verify 547/547, UI e2e 400/0. Karoda 3 makro yuva; 1/2/3 yuvalık 5/10/15 modüllü kompleksler tek yapı defteri; gerçek maliyet, iş, kadro ve enerji; karo panelinden kurma, modül, büyütme, iptal, yıkım; geniş yatay ırka özgü siluetler; kayıt v12; yetkisiz damar üretimi kapatıldı. Gerçek Android KOŞULMADI; main merge/deploy yok; KOMPLEKS-2, BİLİM-1 ve F7 başlatılmadı.

| KOMPLEKS-1 | Durum | Commit |
|---|---|---|
| B0 denetim, damar P0 | TAMAMLANDI | `79ebc54` |
| B1 yuva, kompleks, modül | TAMAMLANDI | `5d73057` |
| B2 göç, başlangıç, otomasyon | TAMAMLANDI | `5d73057`, `bb5eaf6` |
| B3 karo paneli, görseller | TAMAMLANDI | `45ba0d2`, `bb5eaf6` |
| B4 doğrulama, rapor | KISMEN (gerçek Android yok) | `942395e`, `a24fb1a`, `41b494e`, rapor commit'i |

Önceki paket: **F6.3-CLOSE — teslim edildi (4 TAMAMLANDI / 4 KISMEN)** ([F6.3-CLOSE](prompts/F6.3-CLOSE.md); rapor [reports/F6.3-CLOSE](reports/F6.3-CLOSE.md)). Test edilen kod `69c45ae`; verify 491/491, UI e2e 344/0. Öne çıkanlar: near2400 çizim −%26, stress10k −%21 (vehicles200 değişmedi, KI-0064); M1'de 19/19 araç hareket, M7 bor 50k biyo deniz araçları 0 → 13.758 km; sualtı kompleks şablonu + sınırlı maden/rafineri otomasyonu; gerçek dokunuşlu karo görevi e2e, çekmece grup komutları, graf iki parmak pan; harita rol piktogramları; görev ortası UI kayıt/yükleme. Gerçek Android KOŞULMADI (K1/KI-0063 bekliyor); main merge/deploy yok; F7 başlatılmadı.

Önceki paket: **F6.3 (CONTINUE) — teslim edildi (3 TAMAMLANDI / 6 KISMEN)** ([F6.3-CONTINUE](prompts/F6.3-CONTINUE.md); rapor [reports/F6.3](reports/F6.3.md)). Test edilen kod `3cd959d`; verify 430/430. Gerçek Android KOŞULMADI; main merge/deploy yok; F7 başlatılmadı.

Önceki iş: **F6.3-ART — onaylı baz element mimarisi, F6.3-06 bina dilimi olarak KISMEN** ([F6.3-ART](prompts/F6.3-ART.md); rapor [reports/F6.3-ART](reports/F6.3-ART.md)). Test edilen kod `75a0501`; verify 394/394, UI e2e 245/0. F6.3'ün 01–05 ve 07 blokları başlatılmadı. Main merge/deploy yok.

Son paket: **F6.2 — teslim edildi (3 TAMAMLANDI / 4 KISMEN / 2 BEKLİYOR)** ([F6.2](prompts/F6.2.md); rapor [reports/F6.2](reports/F6.2.md)). Taban `ecdf641`; test edilen kod `dfbd5e7`. Main merge/deploy yok; gerçek Android kabulü bekliyor.

Son paket: **F6.1 — KISMEN, teslim edildi** ([F6.1](prompts/F6.1.md), rapor [reports/F6.1](reports/F6.1.md)). 9 görevin 4'ü TAMAMLANDI (F6.1-00, 02, 06, 08), 4'ü KISMEN (F6.1-01, 03, 05, 07), 1'i BEKLİYOR (F6.1-04). Öne çıkanlar:
- Android HUD ölçeği %70–120, canlı listelerde konum korunuyor, kilitte pinch+pan (yalnız emülasyon);
- 6 iş kategorisi + öncelik düzeyleri, kayıt v11/şema 11/protokol 11 ve v10 göçü;
- hibrit 3k ilk rafine ürün (KI-0046 kapandı), 500k karbon bilim 11 → 28, B50k biyo-organik YZ 2 araç;
- hava/sualtı UI turu (KI-0052 kapandı), uçak acil inişi, sektör sınırında dönüş denetimi, sınır salınımı düzeltmesi;
- açık: çok yuvalı footprint/depo seçimi (F6.1-04), kargo/grup özeti (KI-0050), menzil dışı keşif (KI-0055), 10k bina çizim maliyeti (KI-0054), gerçek cihaz.

Önceki paket: **F5.1 + F6.0 — KISMEN, teslim edildi** ([F5.1-F6.0](prompts/F5.1-F6.0.md), rapor [reports/F5.1-F6.0](reports/F5.1-F6.0.md)). 13 alt görevin 2'si TAMAMLANDI (F5.1-00, F5.1-01), 11'i KISMEN (F5.1-02..05, F6.0-01..07). Uygulanan ve test edilenler:
- P0 bilgi sınırı: açık izin listeli görünüm; gizli gövde gönderilmiyor; kalıcı harita, canlı görüş ve son görülen ayrı; analitik gözlem engeli; kenar oku (KI-0042 kapandı);
- bina site'leri ve kompleksler, hayalet yerleşim, deniz tabanı zemini, eğim sınırı (KI-0045 kapandı);
- depo ekip kapasitesi, gerçek yürüyüş mesafesi, habitat erişimi; deniz tabanı portu testli (KI-0043 kapandı, kalan KI-0048);
- maden damarları: ortak rezerv ve debi sınırı (KI-0041 kapandı); kayıt v10, şema 10, protokol 10;
- araştırma hızı: açık araştırmada yumuşak kapasite (KI-0044 kapandı); araştırma paneli;
- yerel araçlar: mekanik/biyo-organik üretim, parça kataloğu, revizyon, üretim kuyruğu, retrofit, 4 sınıf, görevler, yakıt/ikmal, gruplar, Araçlar modülü, 2.5D modeller, YZ keşif araçları.

F5.1 + F6.0 eksikleri:
- hibrit 3k 30 günde rafine üretim gerilemesi (KI-0046);
- bilgi sınırı kalanları (KI-0047);
- yerleşim ve depo kalanları (KI-0048);
- damar kalanları (KI-0049);
- araç taşıma emri ve filo yakıt aktarımı (KI-0050);
- araç ortam fiziği (KI-0051);
- hava/sualtı e2e (KI-0052);
- araç teknoloji alt dalları (KI-0053);
- gerçek Android ve ağ (KI-0001, KI-0002).

F5.0-02, bağımsız incelemeye ([reviews/F5.0](reviews/F5.0.md)) göre KISMEN olarak yeniden açıldı; açığı F5.1-01'de kapatıldı.

Önceki paket: **F5.0 — KISMEN, teslim edildi** ([F5.0](prompts/F5.0.md), rapor [reports/F5.0](reports/F5.0.md)): 11 alt görevin 4'ü TAMAMLANDI (00, 01, 04, 05), 7'si KISMEN (02 yeniden açıldı, 03, 06–10). Araştırma çekirdeği, bilgi sözleşmesi, göksel keşif, depo menzilinin ilk dilimi; kayıt v9.

Önceki paket: **F4.1 + HUD.1 — KISMEN, teslim edildi** ([F4.1-HUD.1](prompts/F4.1-HUD.1.md), rapor [reports/F4.1-HUD.1](reports/F4.1-HUD.1.md)): 10 alt görevin 5'i TAMAMLANDI (F4.1-00, 01, 03; HUD.1-02, 04), 5'i KISMEN (F4.1-02, 04, 05; HUD.1-01, 03). Uygulanan ve test edilenler:
- KI-0036 kapandı: mera sürdürülebilir kapasitede, açık girdili kapalı yetiştirmeyle kapanıyor; f40-s 500k etçil 30 günde +%8,1, 120 günde YZ +%19–23; ayrı besin işlevleri ve türe göre tesis adı;
- iş gücü sırası: yaşam güvenliği tabanı → geçici öncelik (`boostLabor`) → inşaat → sanayi; 3k koloniler aynı kurallarla rafineriye ulaşıyor;
- akışkan kaydı, tanklar (basınç/ısı profili, hasar, taşma), tek sayılan yaşam + yakıt rezervi, F5'e kilitli yakıt tarifleri; kayıt v8, şema 8, protokol 8;
- bölge şablonları, sektör inşa durumu, harita katmanları (bölge/şebeke/kaynak), enerji uyarısı histerezisi + sessiz dönem; gece güneşi düzeltmesi (KI-0037);
- kalıcı HUD: koyu antrasit/bronz tek satır üst çubuk, canlı kaynak açılır menüleri (yerel/toplam), modül şeridi, seçim kartı, hızlı seçim, geliştirici katmanı, yakın yüzey odağı; A/B/C stil aileleri.

F4.1 + HUD.1 eksikleri: 500k YZ 30 günde ilk ürünü çıkarmıyor (KI-0039); yeraltı/deniz tabanı katman portu (KI-0040); başlangıçta batarya yok, ilk gece açığı (KI-0038); vinyet, uzun basma, sorun listesi filtresi; denge oyun testi (KI-0031); gerçek Android ve ağ (KI-0001, KI-0002).

Önceki paket: **F4.0 — KISMEN, teslim edildi** ([F4.0](prompts/F4.0.md), rapor [reports/F4.0](reports/F4.0.md)): 12 görevin 3'ü TAMAMLANDI (00, 01, 10), 9'u KISMEN (02–09, 11). Kalanların çoğu F4.1'de ele alındı (KI-0033, KI-0034, KI-0036 kapandı).

Önceki paket: **F3.0 — KISMEN, teslim edildi** ([F3.0](prompts/F3.0.md), rapor [reports/F3.0](reports/F3.0.md)): 11 görevin 8'i TAMAMLANDI, 3'ü KISMEN (06, 08, 09). Uygulanan ve test edilenler:
- nüfus defteri: seçilen başlangıç nüfusu tam (3.000–500.000, devlet veya gezegen kapsamı), devlet+gövde başına yerel koloni stokları (ışınlanma yok);
- iş gücü: binaların çalışan ihtiyacı, otomatik/öncelikli/elle dağılım komutu, ayrı eksiklik nedenleri;
- sağlık, refah, yaşam döngüsü ve büyüme; etçil kıtlık krizi (engellenebilir, cooldown'lu);
- ekoloji: 8 biyom, sektör flora/fauna/toprak stokları, hasat modları, çölleşme ve restorasyon;
- baz/çözücü/habitat stratejik kimliği (pregame'de en çok 3+3);
- bölgesel hava ve yakın zoom hava/ekoloji görseli;
- YZ yaşam döngüsü aynı komutlarla; ad zarı ve ad sicili;
- Nüfus/Yaşam paneli; kayıt v6, şema 6, protokol 6.

F3.0 eksikleri: gerçek Android ve gerçek ağ kanıtı yok (KI-0001); KI-0020 açık; baz/çözücüye göre flora şekil farkı ve kullanıcı görsel değerlendirmesi yok; denge oynanarak doğrulanmadı (KI-0029); KI-0030 F4.0'da kapandı.

Önceki paket: **F2.1 — KISMEN** ([F2.1](prompts/F2.1.md), rapor [reports/F2.1](reports/F2.1.md)): 11 görevin 6'sı TAMAMLANDI, 5'i KISMEN. Uygulanan ve test edilenler:
- tür modeli v2;
- tarımsal başlangıç ve besin/yaşam sıvısı döngüsü;
- keşif ve sis;
- arazi sorgusu ve deniz tabanı;
- gövdeye göre kamera kilidi;
- prosedürel canlı ve biyota;
- ana menü ve üç sütunlu oyun öncesi.

F2.1 eksikleri: gerçek Android kanıtı ve kullanıcı görsel değerlendirmesi yok; KI-0020 açık; işçi/iş ataması yoktu (F3.0'da eklendi). Önceki paket: **F2.0 — KISMEN**. Daha önce: **F1.0 — KISMEN**, **FOUNDATION.0 — KISMEN**.
Dal: `claude/inspiring-archimedes-ote1wf` (F0 uygulaması üzerine; main'e merge yok, force push yok). Render dağıtımı Claude tarafından yapılmadı. [reviews/F2.0](reviews/F2.0.md) kaydına göre canlı Render sürümü F2.0 adayı `5c351ca`'dır (dep-dck0s8qfngtc73fbi2kg, kullanıcı tarafında); bu oturumdan Render erişimi yok, güncel durum doğrulanamadı.
Talimat kaynakları: FOUNDATION.0 (745fd31) · F1.0 ve DESIGN_ADDENDUM_01..06 (main @ 9f233d7; merge edilmeden dosya olarak alındı, DEC-0012) · F2.0 (kullanıcı mesajı, docs/prompts/F2.0.md) ve DESIGN_ADDENDUM_07..14 (main'den dosya olarak, DEC-0018)

## F6.3 paketi (F6.3-CONTINUE)
Kaynak: [F6.3-CONTINUE](prompts/F6.3-CONTINUE.md) (önceki [F6.3](prompts/F6.3.md), [F6.3-ART](prompts/F6.3-ART.md)). Görevler ROADMAP'in F6.3 bölümünde; rapor [reports/F6.3](reports/F6.3.md). Test edilen kod `3cd959d`.

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F6.3-00 | TAMAMLANDI | istem/tasarım dosyaları; bütçe planı | f8ade93 |
| F6.3-01 | TAMAMLANDI | f63grid (10); DEC-0054; M1 12/12 başlangıç sektörleri bağlı | f8ade93 |
| F6.3-02 | KISMEN | f63explore (5); M1 araçlı 0 km 7/12 → 0/12; KI-0060 kapandı, KI-0055 açık | 654b096 |
| F6.3-03 | TAMAMLANDI | f63teams (7); ilerleme çubukları e2e | 029bb5b |
| F6.3-04 | KISMEN | f63complex (4); f63 e2e hayalet/etiket/kaydırma | 2acd470 |
| F6.3-05 | KISMEN | f63tech (3), f63assign (2); çekmece/hedefleme/pinch e2e; KI-0063 emülasyon | 1826cad, 6c1826b, a58195f |
| F6.3-06 | KISMEN | f63visual (4); DEC-0056; araç malzeme görüntüleri | 28cd957 |
| F6.3-07 | KISMEN | f63visual; katman/derecelendirme e2e | 28cd957, 8ec14bb |
| F6.3-08 | KISMEN | TR-048; gerçek cihaz KOŞULMADI | 3cd959d + rapor commit'i |

## F6.2 paketi
Kaynak: [F6.2](prompts/F6.2.md). Görevler ve kabul ölçütleri ROADMAP'in F6.2 bölümünde; ayrıntılı rapor [reports/F6.2](reports/F6.2.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F6.2-00 | TAMAMLANDI | istem/inceleme/görsel yön dalda | 348e9d8 |
| F6.2-01 | TAMAMLANDI | f62energy (10); bench aynı; DEC-0050 | 626703b |
| F6.2-02 | KISMEN | f62complex (5); KI-0048 kalanı | c6feae4, b3d4d9b |
| F6.2-03 | KISMEN | bench keşif ölçümleri; airsub 9/9; KI-0055/0060 | b3d4d9b, ea5f047 |
| F6.2-04 | KISMEN | hud e2e grafik 3/3; iki parmak yakınlaştırma yok | b3d4d9b, 627248b |
| F6.2-05 | KISMEN | inşa/kompleks kartları; life e2e 2/2; filo okunabilirliği yok | b3d4d9b, 627248b, dfbd5e7 |
| F6.2-06 | BEKLİYOR | yapılmadı | — |
| F6.2-07 | BEKLİYOR | yapılmadı | — |
| F6.2-08 | TAMAMLANDI | TR-044..046; rapor | rapor commit'i |

## F6.1 paketi
Kaynak: [F6.1](prompts/F6.1.md). Görevler ve kabul ölçütleri ROADMAP'in F6.1 bölümünde; ayrıntılı rapor [reports/F6.1](reports/F6.1.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F6.1-00 | TAMAMLANDI | istem/V3/inceleme dalda | 74b35a0 |
| F6.1-01 | KISMEN | android e2e 42/42; f61android (3); KI-0056; gerçek cihaz yok | 87128e5, fa4b9b5 |
| F6.1-02 | TAMAMLANDI | f61labor (8); life e2e; v10 fikstürü; KI-0027 azaltıldı | 706d622 |
| F6.1-03 | KISMEN | f61industry (5); M1/M6/M7; KI-0046 kapandı; KI-0055/0057 | bdc3fa2 |
| F6.1-04 | BEKLİYOR | yeni kod yok; KI-0048/0049 → F6.2 | — |
| F6.1-05 | KISMEN | airsub e2e 5/5; f61vehicles (5); KI-0052 kapandı; KI-0050/0058 | bdc3fa2, fa4b9b5 |
| F6.1-06 | TAMAMLANDI | yetki, göç, replay, korunum testleri | 706d622 |
| F6.1-07 | KISMEN | TR-042; KI-0054 açık | rapor commit'i |
| F6.1-08 | TAMAMLANDI | TR-041..043; rapor | rapor commit'i |

## F5.1 + F6.0 paketi
Kaynak: [F5.1-F6.0](prompts/F5.1-F6.0.md). Görevler ve kabul ölçütleri ROADMAP'in F5.1 + F6.0 bölümünde; ayrıntılı rapor [reports/F5.1-F6.0](reports/F5.1-F6.0.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F5.1-00 | TAMAMLANDI | istem/inceleme dalda; F5.0-02 yeniden açıldı | 853968d |
| F5.1-01 | TAMAMLANDI (sim + emülasyon) | f51sim (7); TR-037; KI-0047 kalan | f989336 |
| F5.1-02 | KISMEN | f51sim (4); görüntü 04; KI-0048 | a6bcccb, rapor commit'i |
| F5.1-03 | KISMEN | f51sim (4); KI-0048 | dd49925, 2ac12a2 |
| F5.1-04 | KISMEN | f51sim (3); v9 fikstürü; KI-0049 | 34336aa |
| F5.1-05 | KISMEN | f51sim (3); M1/M6; KI-0046 | 2ac12a2 |
| F6.0-01 | KISMEN | f60vehicles; pregame e2e; KI-0051/0052 | aaee5bf, f25c732 |
| F6.0-02 | KISMEN | f60vehicles; vehicles e2e; KI-0053 | aaee5bf, f25c732 |
| F6.0-03 | KISMEN | f60vehicles (üretim, iptal, retrofit) | aaee5bf |
| F6.0-04 | KISMEN | f60vehicles; M1/M7; KI-0050/0051 | aaee5bf |
| F6.0-05 | KISMEN | f60vehicles (park, ikmal, uyarı); KI-0050/0051 | aaee5bf |
| F6.0-06 | KISMEN | f60vehicles; vehicles e2e; M1/M7 | aaee5bf, f25c732 |
| F6.0-07 | KISMEN | TR-037..040; gerçek cihaz/ağ yok | rapor commit'i |

## F5.1 + F6.0 teslimatı
- **Dal:** `claude/inspiring-archimedes-ote1wf`; main'e merge yok, PR yok, force push yok.
- **Dağıtım:** Claude Render'a dağıtım yapmadı; canlı sürüm bu oturumdan doğrulanamadı.
- **Sürümler:** kayıt v10, şema 10, protokol 10. v9 → v10 gerçek fikstürle testli.

## F4.0 paketi
Kaynak: [F4.0](prompts/F4.0.md). Görevler ve kabul ölçütleri ROADMAP'in F4.0 bölümünde; ayrıntılı rapor [reports/F4.0](reports/F4.0.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F4.0-00 | TAMAMLANDI | belgeler alındı; v6 fixture; docs.test | 2c1f4f0 |
| F4.0-01 | TAMAMLANDI | TR-028; S2; DEC-0029 | 6ac2bb2 |
| F4.0-02 | KISMEN | TR-028; tank yok (KI-0034) | 4183a5b, 97d3624 |
| F4.0-03 | KISMEN | TR-028; damar simgesi yok | 4183a5b, b1b10aa |
| F4.0-04 | KISMEN | TR-028; besin tesisi ayrımı yok (KI-0034) | 4183a5b |
| F4.0-05 | KISMEN | TR-028; katman şebekesi ve harita katmanı yok | 4183a5b |
| F4.0-06 | KISMEN | TR-028, TR-029; yüzen platform/tesviye yok | 4183a5b, b1b10aa |
| F4.0-07 | KISMEN | TR-028, TR-029; şablon yok | 4183a5b, b1b10aa |
| F4.0-08 | KISMEN | TR-029, TR-030; 2D silüet (KI-0032) | b1b10aa, 97d3624 |
| F4.0-09 | KISMEN | TR-028, TR-029; harita katmanı/histerezis yok (KI-0033) | 4183a5b, b1b10aa |
| F4.0-10 | TAMAMLANDI | TR-028, TR-030; gerçek cihaz/ağ yok (KI-0001) | 6ac2bb2, 4183a5b, 97d3624 |
| F4.0-11 | KISMEN | reports/F4.0; yalnız emülasyon | 97d3624, rapor commit'i |

## F4.0 teslimatı
- **Dal:** `claude/inspiring-archimedes-ote1wf`.
- **Merge ve dağıtım:** main'e merge yok; Claude Render'a dağıtım yapmadı. Bilinen son canlı sürüm `5c351ca` (F2.0), bu oturumdan doğrulanamadı.
- **Sürümler:** kayıt v7, şema 7, protokol 7, şablon v3. v1–v6 kayıtları migrasyonla açılır; v6 global mineral stoku toplam korunarak kolonilere dağıtılır; klasik (life null) v6 kayıtları F3.0 ile aynı hash'le sürer.
- **Test edilen kod:** `97d3624` üzerinde verify + UI e2e + senaryolar + son A/B (TR-028..030).
- **Sonraki iş:** kullanıcının HUD seçimi; ardından F5 araştırma. Kendiliğinden başlatılmadı.
- **Gerçek Android'de bekleyen kontroller:** [reports/F4.0](reports/F4.0.md) §9. Hiçbiri yapılmadı (KI-0001).

## F3.0 paketi
Kaynak: [F3.0](prompts/F3.0.md). Görevler ve kabul ölçütleri ROADMAP'in F3.0 bölümünde; ayrıntılı rapor [reports/F3.0](reports/F3.0.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F3.0-00 | TAMAMLANDI | belgeler alındı; docs.test | 01a7577 |
| F3.0-01 | TAMAMLANDI | TR-025; DEC-0027 | bece4c3, ae32e46, 269e98b |
| F3.0-02 | TAMAMLANDI | TR-025; koloni düzeyi (KI-0027) | bece4c3, ae32e46 |
| F3.0-03 | TAMAMLANDI | TR-025; denge oynanmadı (KI-0029) | bece4c3, ae32e46 |
| F3.0-04 | TAMAMLANDI | TR-025; DEC-0028 | bece4c3, ae32e46 |
| F3.0-05 | TAMAMLANDI | TR-025; kimlik tablosu | a527796, 269e98b |
| F3.0-06 | KISMEN | TR-025, TR-026; flora şekil farkı ve görsel değerlendirme yok | e869df9 |
| F3.0-07 | TAMAMLANDI | TR-025; KI-0026 | bece4c3, e869df9 |
| F3.0-08 | KISMEN | TR-025, TR-026; gerçek ağ/cihaz ve uzun basma yok | bece4c3, ae32e46, d243af6, 30d758d |
| F3.0-09 | KISMEN | TR-025..027; yalnız emülasyon, KI-0020 açık | d243af6, 269e98b, 30d758d |
| F3.0-10 | TAMAMLANDI | reports/F3.0 | rapor commit'i |

## F3.0 teslimatı
- **Dal:** `claude/inspiring-archimedes-ote1wf`.
- **Merge ve dağıtım:** main'e merge yok; Claude Render'a dağıtım yapmadı. Bilinen son canlı sürüm `5c351ca` (F2.0), bu oturumdan doğrulanamadı.
- **Sürümler:** kayıt v6, şema 6, protokol 6, şablon v3. v1–v5 kayıtları migrasyonla açılır; F2.1 tür kayıtlarının stokları koloni defterine toplam korunarak aktarılır, klasik (life null) kayıtlar F2.1 ile aynı hash'le sürer.
- **Test edilen kod:** son kod `30d758d` üzerinde verify + UI e2e; performans A/B `d243af6`'da (sonraki değişiklikler pregame kapsam çipi, amfibik başlangıç yerleşimi ve panel konumu).
- **Sonraki iş:** kullanıcının HUD seçimi; ardından F4 ekonomi/inşa (yerel kaynak, metaller, cevher→rafine→bileşen, enerji, depo, maliyetli iş/otomatik inşa, tür mimarisi). Kendiliğinden başlatılmadı.
- **Gerçek Android'de bekleyen kontroller:** [reports/F3.0](reports/F3.0.md) §9. Hiçbiri yapılmadı (KI-0001).

## F2.1 paketi
Kaynak: [F2.1](prompts/F2.1.md). Görevler ve kabul ölçütleri ROADMAP'in F2.1 bölümünde; ayrıntılı rapor [reports/F2.1](reports/F2.1.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F2.1-00 | TAMAMLANDI | belgeler alındı; docs.test | 3fa5fee |
| F2.1-01 | TAMAMLANDI | TR-022; DEC-0023; şablon v2, kayıt v5 | 30921c7 |
| F2.1-02 | KISMEN | TR-022; görsel değerlendirme yok (KI-0025) | 830d9b3 |
| F2.1-03 | TAMAMLANDI | TR-022; görüntü 03 | 210b334, a3f6eb0 |
| F2.1-04 | TAMAMLANDI | TR-022 (emülasyon) | 210b334 |
| F2.1-05 | TAMAMLANDI | TR-022 | 30921c7, 830d9b3 |
| F2.1-06 | KISMEN | TR-022; işçi/iş ataması yok | 30921c7, c08090c |
| F2.1-07 | KISMEN | TR-022, TR-024 (emülasyon) | 7ca658c, be887f3 |
| F2.1-08 | KISMEN | TR-023; KI-0020 açık | a3f6eb0, 6bd69b8 |
| F2.1-09 | KISMEN | TR-024; gerçek cihaz yok | 6bd69b8 (test edilen kod) |
| F2.1-10 | TAMAMLANDI | reports/F2.1 | rapor commit'i |

## F2.1 teslimatı
- **Dal:** `claude/inspiring-archimedes-ote1wf`.
- **Merge ve dağıtım:** main'e merge yok; Claude Render'a dağıtım yapmadı. Bilinen son canlı sürüm `5c351ca` (F2.0), bu oturumdan doğrulanamadı.
- **Sürümler:** kayıt v5, şema 5, protokol 5, şablon v2. Eski kayıtlar migrasyonla aynen devam ediyor.
- **Sonraki iş (ROADMAP_PRIORITY_V2):** F3 nüfus/ekoloji → F4 ekonomi/inşa → F5 araştırma → F6 yerel araçlar → F7 uzay.
- **Gerçek Android'de bekleyen kontroller:** [reports/F2.1](reports/F2.1.md) §8. Hiçbiri yapılmadı (KI-0001).

## F2.0 paketi
Kaynak: [F2.0](prompts/F2.0.md). Görev tanımları ve kabul kriterleri ROADMAP'in F2.0 bölümünde.

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F2.0-00 | TAMAMLANDI | 64 GEN kimliği; DEC-0018; docs.test | 56bdc71 |
| F2.0-01 | TAMAMLANDI | TR-018, DEC-0020; kayıt v3, protokol 3 | d52abc6 |
| F2.0-02 | KISMEN | TR-017, DEC-0019; çarpma regresyonu azaldı, kalıcı çizim farkı ve gerçek cihaz eksik (KI-0020 açık) | e5c9d4e |
| F2.0-03 | KISMEN | TR-019, DEC-0021; tür modeli ve 5 sınırlı etki; besin etkisi ve görsel beden yok (KI-0022) | 4040c62 |
| F2.0-04 | KISMEN | TR-019; uyumlu ana gezegen ve renkler; biyom/besin ağı yok (KI-0023) | 4040c62, b95b12b |
| F2.0-05 | KISMEN | TR-019; tohumlu YZ türleri, geçersiz başlangıç yok; YZ davranışı yok (KI-0024) | 4040c62 |
| F2.0-06 | TAMAMLANDI | TR-019, TR-020; şablon v1, kayıt v4 | ef46b6a, 4040c62 |
| F2.0-07 | KISMEN | TR-020; emülasyonda 21/21; gerçek cihaz yok | e0d0b3c |
| F2.0-08 | KISMEN | TR-021; verify + UI e2e 94/94 + bench/A/B; gerçek cihaz yok | 1e85946 |

## F2.0 teslimatı
- **Dal:** `claude/inspiring-archimedes-ote1wf`; main'e merge yok, Claude Render'a dağıtım yapmadı (inceleme kaydına göre canlı sürüm daha sonra kullanıcı tarafında `5c351ca` oldu). Build ayarları F1.0 ile aynı.
- **Uygulanan:** dönüş yönü (F2.0-01), çarpma sonrası yerel doku yaması (F2.0-02), tür modeli ve etkileri (F2.0-03), uyumlu ana gezegen ve iklim renkleri (F2.0-04), YZ türleri ve başlangıçları (F2.0-05), tür şablonları ve kayıt v4 (F2.0-06), oyun öncesi editör (F2.0-07).
- **Kısmi:** besin yalnızca özet (KI-0022), biyom/flora/fauna yok (KI-0023), YZ davranışı yok (KI-0024), tür görseli yalnızca renk (KI-0021), KI-0020 açık.
- **Gerçek Android'de bekleyen kontroller (hiçbiri yapılmadı, KI-0001):**
  1. `seed` olmadan açılışta oyun öncesi ekranı: yatay ve dikey, adres çubuğu açık/kapalı; çakışma, kesilme, yatay kaydırma yok mu?
  2. Sekmeler, seçim düğmeleri, metin/renk/sayı girişleri ve ekran klavyesi düzeni bozuyor mu?
  3. Önizleme çizimi ve özetin güncellenme hızı (orta sınıf telefonda gecikme).
  4. Şablon kaydet, sayfayı yenile, yükle; bozuk şablon mesajı.
  5. "Başlat" sonrası FPS (çarpmasız ve 10× meteor), otomatik kalitenin düşüşü; KI-0020 karşılaştırması F0 ile aynı cihazda.
  6. Metan/silisyum gibi su dışı bir türle başlatıp gezegen renkleri ve ayrıntı panelindeki iklim satırı.
  7. Kaydet/yükle ve `seed=` bağlantısıyla klasik başlangıç.

## F1.0 paketi
| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F1.0-00 | TAMAMLANDI | MASTER_DESIGN §2.5–2.7; ROADMAP GEN tablosu; DEC-0012; TR-010; `tests/docs.test.ts` GEN kapsama denetimi | 8711466 |
| F1.0-01 | KISMEN | TR-011: elips mekanizması yeniden üretildi (oran 0,846) ve düzeltildi (0,997–1,003, emülasyon); tam ekran giriş/çıkış/ret/desteksiz e2e; gerçek Android doğrulaması yok | df20539 |
| F1.0-02 | TAMAMLANDI | TR-012: deterministik doku, kenar↔sektör eşleşmesi, gizli veri bağımsızlığı, önbellek/LOD/kalite testleri; 3 zoom ekran görüntüsü (emülasyon) | b0d9c27 |
| F1.0-03 | TAMAMLANDI | TR-013, DEC-0015 | 19fcd01 |
| F1.0-04 | TAMAMLANDI | TR-014, DEC-0016 | e17b4ce |
| F1.0-05 | KISMEN | TR-015, KI-0020 (emülasyonda regresyon; gerçek cihaz yok) | 7b0042f |
| F1.0-06 | TAMAMLANDI | TR-016; STATUS teslimat ve Android kabul listesi | e8c9b3c |

## F1.0 teslimatı
- **Aday dal:** `claude/inspiring-archimedes-ote1wf`. Aday commit, bu dalın son commit'idir; F1.0-06 satırına bakın.
- **Main ve Render:** Main'e merge yapılmadı. F1.0 teslim edildiğinde Render'daki canlı sürüm F0 idi; daha sonra kullanıcı tarafında F2.0 adayı `5c351ca` dağıtıldı (reviews/F2.0).
- **Build ayarları (Render static site):**
  - Build command: `npm ci && npm run build`
  - Publish directory: `dist`
  - Node: ≥ 22.12 (`package.json` engines; test edilen sürüm v22.23.5). Gerekirse `NODE_VERSION=22.23.5` ortam değişkeni verilebilir.
  - Ek ortam değişkeni gerekmez.
  - SPA yönlendirmesi gerekmez (tek `index.html`).
- **Build doğrulaması** (TR-016): `npm ci && npm run build` temiz. Çıktı: `dist/index.html`, `assets/index-*.js` (~80 kB, gzip ~29 kB), CSS, manifest, ikonlar, damgalı `sw.js`.
- **Ekran görüntüleri:** [docs/screenshots/F1.0/](screenshots/F1.0/), 11 adet. Masaüstü ve Pixel 7 **emülasyonu**; gerçek cihaz değil.
- **Uyumluluk:**
  - Kayıt v2. v1 kayıtlar otomatik migrate edilir.
  - Protokol v2; v1 istemcilerle uyumsuz (KI-0019).
  - Canlı F0 sürümüyle aynı tarayıcıda açılan kayıtlar F1.0'da yüklenir. Tersi desteklenmez: F0, v2 kaydını reddeder.

## F1.0 Android kabul listesi (gerçek cihazda yapılacak; henüz yapılmadı)
1. **Daireler:** Yatay tarayıcıda gezegen ve yörünge halkaları daire olmalı; URL çubuğu açılıp kapanırken de bozulmamalı (KI-0014). Tam ekranda ve ana ekrana eklenmiş PWA'da tekrarlayın.
2. **⛶ tam ekran:** Düğme tam ekrana girip çıkmalı. Olmuyorsa "Tam ekran açılamadı" rehberi görünmeli ve oyun çalışmaya devam etmeli. "Ana ekrana ekle" ile kurulan uygulama adres çubuğu olmadan açılmalı (KI-0015).
3. **HUD:** Düğmeler parmakla rahat basılmalı, çakışmamalı ve ekran dışına taşmamalı. Çentik ve güvenli alan kontrol edilmeli.
4. **Gezegen görünümü:**
   - Organik doku görünmeli; dilim ("pizza") görünmemeli.
   - Seçilen sektör kenarda kısa bir yayla işaretlenmeli.
   - Meteor çarpmasından sonra krater kalıcı olmalı ve kaydet/yükle sonrası da durmalı.
5. **Katmanlar:**
   - Yeraltı, Yörünge ve Kesit düğmeleri çalışmalı.
   - Kendi sektöründe uzun bas → "Kazı yap" → yuva görünmeli → yeraltı konutu kurulabilmeli.
   - Başka devletin sektörü "bilinmiyor" görünmeli.
6. **Kamera:** ⌂, ☉ ve çift dokunuş akıcı bir geçiş yapmalı. Geçiş sırasında sürüklemek geçişi durdurmalı. İki parmakla yakınlaştırma ve uzun basma doğru sektörü bulmalı.
7. **Performans:**
   - Performans panelini açın (⚙).
   - 1×, 2× ve 10× hızda (10×'te ☄ ile çok meteor göndererek) FPS ve kare süresi değerlerinin ekran görüntüsünü alın.
   - Otomatik kalite düşerse görünen bildirimi not edin.
   - Yüksek ve Düşük kaliteyi ayrıca karşılaştırın (KI-0020).
8. **Kayıt:** 💾 kaydet, sayfayı yenile, 📂 yükle; durum aynı kalmalı.
9. **Kanıt biçimi:** Cihaz modeli, Android ve tarayıcı sürümü, tarih ve her madde için GEÇTİ/KALDI ile ekran görüntüleri. Bu kanıt geldiğinde F1.0-01 ve F1.0-05 yeniden değerlendirilir.

## F0 saha kanıtı (kullanıcı bildirimi, sınırlı)
Kullanıcı https://genesis-q1f9.onrender.com adresini gerçek bir Android cihazda, tarayıcıda, yatay konumda ve 2× ile test etti. Üç ekran görüntüsü: tick 1433/1560/1815; 49–60 FPS; çizim 1,36–1,64 ms; tick 0,096–0,101 ms; düşen tick 0. Bu, **kullanıcının bildirdiği sınırlı ekran görüntüsü kanıtıdır**: bağımsız ve sürekli bir benchmark değildir; dokunma, kayıt, meteor, 10× ve ağ kabulünün kanıtı değildir. Bu yüzden F0-06 ve F0-09 **KISMEN** kalır (TR-010). Görüntülerde fark edilen sorunlar: gövdeler ve yörünge halkaları elips (KI-0014), büyük tarayıcı arayüzü (KI-0015), "pizza dilimi" yüzey ve üçgen seçim (F1.0-02/03).

## FOUNDATION.0
| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F0-01 | TAMAMLANDI | 7 takip belgesi; gereksinim kataloğu MASTER_DESIGN §2 | ea5a594 |
| F0-02 | TAMAMLANDI | TR-001: npm ci + verify temiz; PWA dosyaları dist'te | af31876 |
| F0-03 | TAMAMLANDI | TR-002: replay/hash, komut doğrulama, saat bağımsızlığı, lint kuralı testleri | 6ea43ef |
| F0-04 | TAMAMLANDI | TR-003: gidiş-dönüş, devam=kesintisiz, replay, ret durumları, migrasyon zinciri | 8e3f4ac |
| F0-05 | TAMAMLANDI | TR-004: sarma, dönüş, katman çerçeveleri, yörüngeler | 20eac3e |
| F0-06 | KISMEN | TR-007: birim testleri ve 21/21 e2e (yalnızca emülasyon); TR-010: kullanıcı ekran görüntüleri (sınırlı); dokunma kabulü gerçek cihazda doğrulanmadı | e6e47d0 |
| F0-07 | TAMAMLANDI | TR-005: tunneling yok, isabet/ıskalama, yerellik, tek seferlik uygulama, kalıcılık, kütle korunumu | 841131e |
| F0-08 | TAMAMLANDI | TR-006: iki istemci, gecikme/sıra bozulması, ret, izinler, yeniden bağlanma (yalnızca bellek içi ağ) | fd3253b |
| F0-09 | KISMEN | TR-008: emülasyon ve Node ölçümleri; TR-010: kullanıcı ekran görüntülerinde 49–60 FPS (sınırlı, sürekli ölçüm değil) | c587175 |
| F1–F10 | BEKLİYOR | Uygulama yok (F1.0 paketi dışındaki işler yeni talimat olmadan başlanmaz) | — |

## FOUNDATION.0 kabul kriterleri (REQ-A)
| Kriter | Sonuç | Kanıt |
|---|---|---|
| REQ-A01 Temiz kurulum, build, tip kontrolü, testler | GEÇTİ | TR-001, TR-009 |
| REQ-A02 Aynı tohum ve komut günlüğü → aynı hash | GEÇTİ | `replay.test.ts`, `meteor.test.ts`, `net.test.ts` |
| REQ-A03 Kaydet/yükle ile devam = kesintisiz çalıştırma | GEÇTİ | `save.test.ts`, `meteor.test.ts` |
| REQ-A04 Açısal sarma ve gezegen dönüşü | GEÇTİ | `coords.test.ts` |
| REQ-A05 Meteor isabet/ıskalama, yerellik, tekrarsız birikinti, kalıcı krater | GEÇTİ | `meteor.test.ts` |
| REQ-A06 Duraklatma/hız ve kamera bağımsızlığı | GEÇTİ | `clock.test.ts`, `camera.test.ts`, e2e |
| REQ-A07 Dokunmatik kontroller ve yatay arayüz | KISMEN: yalnızca emülasyonda geçti | `e2e/ui.e2e.mjs`; gerçek cihaz yok (KI-0001) |
| REQ-A08 İki istemci tutarlı ve yetkili durum alır; geçersiz komutlar reddedilir | GEÇTİ (bellek içi ağ) | `net.test.ts`; gerçek ağ yok (KI-0002) |
| REQ-A09 Ortam ve iş yüküyle ölçülmüş FPS, kare ve tick süresi | ÖLÇÜLDÜ (emülasyon ve Node) | TR-008 |
| REQ-A10 Eksik gerçek cihaz ve ağ testleri kayıtlı | GEÇTİ | KNOWN_ISSUES KI-0001, KI-0002, KI-0004 |

## Test özeti (son koşu, TR-009)
`npm ci` temiz · lint 0 · typecheck 0 · Vitest 12 dosya / 86 test geçti · build başarılı · UI e2e 21/21 PASS · perf e2e 5 senaryo · Node benchmark 7 ölçüm.
Başarısız test: yok. Koşulmayan: gerçek Android, gerçek ağ, Safari/Firefox.

## Blokajlar
- Gerçek Android cihaz bu ortamda yok. F0-06 ve F0-09'un kalan kısmı cihaz erişimi gerektiriyor (BLOKE değil, BEKLİYOR: cihazla yapılacak).

## Açık riskler ve eksikler (ayrıntı: KNOWN_ISSUES)
KI-0001 gerçek Android yok · KI-0002 gerçek ağ yok · KI-0003 yaklaşık fizik · KI-0004 motorlar arası determinizm doğrulanmadı · KI-0005 çarpma defteri büyüyor · KI-0006 ıskalayan meteorlar siliniyor · KI-0007 snapshot boyutu ve maliyeti · KI-0008 UI host/istemci sınırını kullanmıyor · KI-0009 yerelleştirme yok · KI-0010 geniş faz yok · KI-0011 hash/kayıt maliyeti · KI-0012 emülasyonda yüksek DPR'de düşük FPS · KI-0013 zamanlayıcı çözünürlüğü · KI-0014 gerçek Android ekranında elips gövdeler · KI-0015 tarayıcı arayüzü ekranı daraltıyor · KI-0016 sis/bilgi sınırı UI'da yok (tür ve yerli yaşam gizli) · KI-0017 F0 kaynak adları GEN-ECO-03 kataloğuyla uyumsuz · KI-0018 yeraltı binalarının etkisi yok · KI-0019 protokol v1–v4 uyumsuz · KI-0020 organik dokular yavaş CPU'da F0'dan yavaş · KI-0021 tür etkileri/görünümü sınırlı · KI-0022 besin yalnızca özet · KI-0023 iklim modeli basit · KI-0024 YZ devletleri davranışsız.

## Bekleyen kararlar
Diplomasi (F6-05..08) ve ekoloji (F4-08..11) ayrıntıları onay bekliyor. YZ mimarisi, çok oyunculu protokolün son hali, performans hedefleri, oyun öncesi yapılandırmanın son hali, tick/hız ölçeği (DEC-0006) ve Ay'a iniş süresi (60–90 dk) oyun testiyle belirlenecek.

## Tasarım ekleri (GEN-*) — 64 kimlik (DESIGN_ADDENDUM_01..14)
Durumlar uygulama kanıtına göredir. Tanımlar MASTER_DESIGN §2.5'te, eşlemeler ROADMAP'in GEN bölümünde, çakışma çözümleri DEC-0012'de.

F2.0'ın KISMEN karşıladığı kimlikler (kanıt TR-019/TR-020; ayrıntı MASTER_DESIGN §9.5):
- GEN-BIO-01..04: dört biyokimya, dört çözücü, yaşam alanları, kanat = hareket, sentetik yok, spekülatif etiket. Eksik: bilinç ekseni, denge.
- GEN-BIO-05: 9 pasif özellik, bütçe, uyumsuz çiftler, YZ aynı kurallar, doğrulama. Eksik: geniş katalog, denge.
- GEN-WORLD-01/04: iki yönlü uyum ve basit iklim. Eksik: tarımsal ekosistem, jeotermal/gelgit, elle düzenleme.
- GEN-WORLD-02: yalnızca yerli yaşamın biyokimyası ve görünümü. Eksik: flora/fauna/besin ağı.
- GEN-WORLD-03: determinizm, kayıt, uyum, tohum tekrarı ve YZ üretimi testleri. Eksik: besin zinciri ve koloni ikmali.
- GEN-WORLD-08: tohumlu YZ türü/gövde ortak üretimi, yedek, açık hata. Eksik: kaynak ve enerji uygunluğu yalnızca risk.
- GEN-START-01: oyun öncesi giriş ve ayarlanabilir nüfus; yerleşim F0 binalarıyla. Eksik: depo, yönetim, işçi, askerî güç, metal işleme.

| ID | Durum | Bağımlılık |
|---|---|---|
| GEN-DESIGN-01 | BEKLİYOR | — |
| GEN-START-01 | KISMEN | GEN-WORLD-01, GEN-BIO-01 |
| GEN-BIO-01 | KISMEN | F1-02, GEN-WORLD-04 |
| GEN-BIO-02 | KISMEN | GEN-BIO-01 |
| GEN-BIO-03 | KISMEN | GEN-BIO-01 |
| GEN-BIO-04 | KISMEN | GEN-BIO-01 |
| GEN-BIO-05 | KISMEN | GEN-BIO-01, F2-04 |
| GEN-WORLD-01 | KISMEN | GEN-BIO-01..04, GEN-WORLD-04 |
| GEN-WORLD-02 | KISMEN | GEN-WORLD-01 |
| GEN-WORLD-03 | KISMEN | GEN-WORLD-01, GEN-WORLD-02, F0-04 |
| GEN-WORLD-04 | KISMEN | F1-01 |
| GEN-WORLD-05 | BEKLİYOR | GEN-WORLD-04 |
| GEN-WORLD-06 | KISMEN | F1-02, GEN-BLD-04 |
| GEN-WORLD-07 | KISMEN | F1-03, F1.0-02 |
| GEN-WORLD-08 | KISMEN | GEN-WORLD-01, GEN-BIO-01 |
| GEN-ECO-01 | KISMEN | F3-01, GEN-ECO-03 |
| GEN-ECO-02 | BEKLİYOR | GEN-ECO-01, F5-10, GEN-HIVE-01 |
| GEN-ECO-03 | KISMEN | F3-01 |
| GEN-ECO-04 | BEKLİYOR | GEN-ECO-03, F5-10 |
| GEN-ECO-05 | KISMEN | GEN-ECO-01, GEN-WORLD-07 |
| GEN-ECO-06 | KISMEN | GEN-BLD-04 |
| GEN-ECO-07 | KISMEN | GEN-ECO-03 |
| GEN-TECH-01 | BEKLİYOR | F2-02, F3-06 |
| GEN-TECH-02 | KISMEN | GEN-BLD-03, GEN-TECH-01 |
| GEN-RES-01 | BEKLİYOR | GEN-TECH-01 |
| GEN-HIVE-01 | BEKLİYOR | GEN-RES-01 |
| GEN-HIVE-02 | BEKLİYOR | GEN-SPACE-01, GEN-BLD-03 |
| GEN-EXP-01 | KISMEN | F1-12 |
| GEN-EXP-02 | KISMEN | GEN-EXP-01, GEN-TECH-01 |
| GEN-EXP-03 | KISMEN | GEN-EXP-02, F0-08 |
| GEN-UI-01 | BEKLİYOR | GEN-EXP-03 |
| GEN-UI-02 | BEKLİYOR | F5-01, F0-06 |
| GEN-ART-01 | KISMEN | F2-01 |
| GEN-ART-02 | KISMEN | GEN-ART-01 |
| GEN-ART-03 | KISMEN | GEN-ART-02 |
| GEN-BLD-01 | KISMEN | GEN-BIO-01, GEN-ART-01 |
| GEN-BLD-02 | KISMEN | GEN-SPACE-02, GEN-SPACE-06, F3-12 |
| GEN-BLD-03 | KISMEN | GEN-BLD-02 |
| GEN-BLD-04 | KISMEN | GEN-BLD-01, F3-12 |
| GEN-BLD-05 | KISMEN | GEN-BLD-04, GEN-WORLD-06 |
| GEN-BLD-06 | KISMEN | GEN-WORLD-07, GEN-BLD-05 |
| GEN-BLD-07 | KISMEN | GEN-BLD-05 |
| GEN-DEF-01 | BEKLİYOR | GEN-BLD-04, F7-01 |
| GEN-SPACE-01 | KISMEN | GEN-SPACE-02, GEN-BLD-02 |
| GEN-SPACE-02 | KISMEN | F1-01, F5-01 |
| GEN-SPACE-03 | KISMEN | GEN-SPACE-02, GEN-EXP-03 |
| GEN-SPACE-04 | KISMEN | GEN-SPACE-02 |
| GEN-SPACE-05 | KISMEN | GEN-SPACE-03, GEN-SPACE-04, GEN-FLEET-02, F0-08 |
| GEN-SPACE-06 | KISMEN | GEN-SPACE-03 |
| GEN-SPACE-07 | BEKLİYOR | GEN-SPACE-06 |
| GEN-SPACE-08 | BEKLİYOR | GEN-SPACE-04 |
| GEN-SPACE-09 | KISMEN | GEN-BLD-03, F2-08 |
| GEN-SPACE-10 | BEKLİYOR | GEN-EXP-03, GEN-SPACE-06, GEN-BLD-02, GEN-WORLD-01 |
| GEN-FLEET-01 | KISMEN | GEN-SPACE-03 |
| GEN-FLEET-02 | BEKLİYOR | GEN-FLEET-01, F5-06 |
| GEN-UNIT-01 | BEKLİYOR | GEN-WORLD-07, GEN-ECO-05 |
| GEN-AI-01 | BEKLİYOR | F6-01 |
| GEN-REL-01 | BEKLİYOR | F2-01 |
| GEN-REL-02 | BEKLİYOR | GEN-REL-01, GEN-TECH-01 |
| GEN-REL-03 | BEKLİYOR | GEN-REL-01, GEN-BLD-04 |
| GEN-REL-04 | BEKLİYOR | GEN-REL-02, F2-08 |
| GEN-REL-05 | BEKLİYOR | GEN-REL-04, F6-05 |
| GEN-DIP-01 | BEKLİYOR | GEN-EXP-03, F6-05 |
| GEN-DIP-02 | BEKLİYOR | GEN-DIP-01, GEN-WORLD-01 |

## Sonraki görev
F5.1 + F6.0'da durulmuştur. F7'ye kendiliğinden geçilmez. Bundan sonraki adımlar kullanıcıya bağlıdır:
1. [reports/F5.1-F6.0](reports/F5.1-F6.0.md) §10'daki kabul listesi gerçek cihazda yürütülür.
2. Dağıtım yalnız kullanıcının açık onayıyla; Claude dağıtım yapmaz.
3. Sıra önerisi: KI-0046 (hibrit 3k üretim), KI-0050 (taşıma emri, filo yakıt aktarımı), KI-0048 (çok yuvalı footprint) → F7 uzay (C_LAUNCH, C_ORBIT, uydu başlangıcı) → F8 lojistik. Yeni talimat olmadan uygulanmaz.

### F5.0 sonrası (tarihî)
F5.0'da durulmuştu. Bundan sonraki adımlar kullanıcıya bağlıdır:
1. [reports/F5.0](reports/F5.0.md) §10'daki kabul listesi gerçek cihazda yürütülür.
2. Dağıtım yalnız kullanıcının açık onayıyla; Claude dağıtım yapmaz.
3. ROADMAP_PRIORITY_V2 sırası: F5.0 kalanları (KI-0041, KI-0043, KI-0045) → F6 yerel araçlar ve YZ davranışı → F7 uzay → F8 lojistik. Yeni talimat olmadan uygulanmaz.

### F4.1 + HUD.1 sonrası (tarihî)
F4.1 + HUD.1'de durulmuştu. Bundan sonraki adımlar kullanıcıya bağlıdır:
1. [reports/F4.1-HUD.1](reports/F4.1-HUD.1.md) §9'daki kabul listesi gerçek Android cihazda yürütülür; sonuç KI-0001/KI-0020/KI-0025'e işlenir.
2. Kullanıcı açıkça onaylarsa dal Render'a ayrı bir önizleme olarak dağıtılır. Claude dağıtım yapmaz.
3. ROADMAP_PRIORITY_V2 sırası: F5 araştırma (yakıt tariflerinin kilidi, bilim kaynağı, nadir metaller) → F6 yerel araçlar ve YZ davranışı → F7 uzay → F8 lojistik. Açık kalanlar: KI-0038, KI-0039, KI-0040, KI-0031. Yeni talimat olmadan uygulanmaz.

GEN güncellemesi (F2.1): GEN-WORLD-07, GEN-ECO-01, GEN-ECO-05 ve GEN-EXP-01 BEKLİYOR'dan KISMEN'e geçti; ayrıntı raporda. GEN-ART-01..03 (mimari şablonlar ve bina varyasyonu) F2.1 canlı görseliyle karşılanmadı, BEKLİYOR kaldı.

## F5.0 paketi
Kaynak: [F5.0](prompts/F5.0.md). Görevler ROADMAP'in F5.0 bölümünde; ayrıntılı rapor [reports/F5.0](reports/F5.0.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F5.0-00 | TAMAMLANDI | belgeler alındı | 943ab74 |
| F5.0-01 | TAMAMLANDI | f50sim, M1 (KI-0038/0039/0040 kapandı) | 444b1ae |
| F5.0-02 | KISMEN (bağımsız incelemeyle yeniden açıldı; F5.1-01'de kapatıldı) | f50sim, f40sim, hud1data, hudui e2e | 567831a, f3e9d71 |
| F5.0-03 | KISMEN | seçim testi, hudui e2e; footprint oturması yok (KI-0045) | 567831a, 7dcb82a |
| F5.0-04 | TAMAMLANDI | f50sim (6 test), M1 | 567831a, 8344f94 |
| F5.0-05 | TAMAMLANDI (emülasyon) | hudui e2e 3 boyut | f3e9d71 |
| F5.0-06 | KISMEN | f50sim; damar modeli yok (KI-0041) | 8344f94 |
| F5.0-07 | KISMEN | f50sim (3 test), görüntüler (KI-0042) | 9adb050 |
| F5.0-08 | KISMEN | f50sim; kompleks yok (KI-0043) | 7dcb82a |
| F5.0-09 | KISMEN | M1, v8 fikstürü | f3e9d71, 7dcb82a |
| F5.0-10 | KISMEN | TR-034..036; gerçek cihaz yok | rapor commit'i |

## F4.1 + HUD.1 paketi
Kaynak: [F4.1-HUD.1](prompts/F4.1-HUD.1.md). Görevler ve kabul ölçütleri ROADMAP'in F4.1 + HUD.1 bölümünde; ayrıntılı rapor [reports/F4.1-HUD.1](reports/F4.1-HUD.1.md).

| Görev | Durum | Kanıt | Commit |
|---|---|---|---|
| F4.1-00 | TAMAMLANDI | belgeler ve referanslar alındı; docs.test | 8ab4a11 |
| F4.1-01 | TAMAMLANDI | f41sim; M1/M2/M3 (KI-0036 kapandı) | 24afc06 |
| F4.1-02 | KISMEN | f41sim, M1/M3/M4; 500k YZ ürün gecikmesi (KI-0039) | 24afc06, fd930dc |
| F4.1-03 | TAMAMLANDI | f41sim (defter, tank, v7 → v8), M4 | 8e85c66, a91166c |
| F4.1-04 | KISMEN | f41sim, hud1data, hudui e2e; katman portu yok (KI-0040) | 8e85c66, a91166c, 76be3a8 |
| F4.1-05 | KISMEN | TR-031..033; gerçek cihaz/ağ yok | 2863301, 76be3a8, rapor commit'i |
| HUD.1-01 | KISMEN | hudui e2e (3 boyut); vinyet/uzun basma yok | a91166c, 2863301 |
| HUD.1-02 | TAMAMLANDI | hud1data, hudui e2e | c8bc00d, a91166c |
| HUD.1-03 | KISMEN | hudui e2e; sorun listesi filtresi yok | a91166c |
| HUD.1-04 | TAMAMLANDI | hud1data, hudui e2e (yakın odak kayma 0) | c8bc00d, a91166c |
