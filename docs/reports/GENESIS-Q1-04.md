# GENESIS Q1-04 doğrulama kapısı

**Durum: B1 üretim build'i ve birim testler geçti.** Tek build üzerinde Chromium, hedefli oyun ve eşli performans doğrulaması sürüyor. Dal `codex/genesis-q1-04`. [Sabit görev](../prompts/GENESIS-Q1-04.md) · [Ham kayıt ve yöntem](../../bench/quality1-04/README.md) · [Oyun kareleri](../screenshots/GENESIS-Q1-04/README.md)

| Referans | Commit |
| --- | --- |
| Bağımsız kabul/plan | `4f1ffde1651b241851bcc42a7f423962a024bc88` |
| Sabit görev ve B0 test checkout'u | `7a1453eec2311e2beeebc771ca05401512d191df` |
| Önceki Q1 teslimi | `96bbb0f81ee2353a1acbfde0cd207581b108f3e8` |
| B0 ile eş oyun kaynakları | `636efda245693af8471016ff12f3f7721cdb0c1b` |
| Q1 son özgün test değişikliği | `c46209f0ae7d5d2a1ba5c1248d0764349036208d` |
| Eşli performans tabanı A | `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58` |
| B1 kaynak ve test checkout'u | `5e08bd471c723eb4e3af39c676e4fdbb7da06612` |

B0, önceki Q1 teslimiyle oyun ve test kaynaklarında eş. A ve B0 ayrı çalışma ağaçlarında kuruldu. Chromium 156.0.8078.79, Playwright 1.63.0 ve Node v24.22.3. Manifestteki her dosya HTTP üzerinden de doğrulandı. A `127.0.0.1:4194` manifesti `92d54299e1321170d3460039bbd6cb7457becae867808753bcd3cec5e729c863`. B0 `127.0.0.1:4195` manifesti `8486a19ca4d4b220dee443d97d4f06ca1abbb4ba089d3756826d716e09f65196`. [Dosya ve Git kimliği](../../bench/quality1-04/raw/identity.json) · [Ortam](../../bench/quality1-04/raw/B0/environment.txt) · [Korunan yollar](../../bench/quality1-04/raw/B0/protected-diff.json)

B1 aynı Chromium ve bağımlılık kilidiyle temiz `5e08bd4` checkout'ında kuruldu. B1 `127.0.0.1:4195` manifesti `5e8d64476735400e00fa14f6727b2010ffd48be1303f01c923e7f57020898728`. Üretim dosyalarının tamamı yerel HTTP yanıtıyla birebir doğrulandı. [B1 dosya ve Git kimliği](../../bench/quality1-04/raw/B1/identity.json) · [Ortam](../../bench/quality1-04/raw/B1/environment.txt)

## A · Tek build regresyonu

B0 lint, TypeScript, **1.512/1.512** Vitest ve üretim build'i geçti. İlk Chromium koşusu 39 bölüm, 1.634 başarılı kontrol ve bir `uza1d` 640×360 hata kaydı üretti. Test önce geri dönüşü mümkün ve yuvarlanmış artığı `0,00 km/s` gösteren planı okudu. Oyun 10× ilerledikten sonra onay düğmesi ek mürettebat onayı isteyerek kapalı kaldı. Tam bölüm tekrarı aynı build ve eşiklerle 44/44 geçti. B0 birleşimi **39 bölüm, 1.644/1.644**. K2, YERSEC-D ve CLOSE-05 ilk B0 koşusunda geçti. [Verify](../../bench/quality1-04/raw/B0/candidate-verify.txt) · [İlk birleşim](../../bench/quality1-04/raw/B0/ui/merged/first/stdout.txt) · [Tekrar](../../bench/quality1-04/raw/B0/ui/retry/uza1d/results.json) · [Özgün kapsam](../../bench/quality1-04/raw/B0/ui-coverage.json)

B1 `npm ci` ve `npm run verify` geçti. Lint, TypeScript, 127 Vitest dosyası ve **1.512/1.512** test tamamlandı. Chromium kapısı aynı B1 üretim sunucusunda seri çalışıyor. [B1 Verify](../../bench/quality1-04/raw/B1/candidate-verify.txt)

## B · Oyunun gerçek girişinden etkileşim

B0'da doğal 863×360 HUD %120 Ekonomi kapatma çakışmasının A→B0 karşılığı, yedi ekran/HUD düzeni, 50 ek panel kontrolü, beş pregame başlangıcı, ilk iş akışları ve Save32/31 tekrarı geçti. 640 HUD %100 doğal taban ve eski özel cache/selection fixture'ı ayrı. 3k sucul maden ve 50k/500k rafineri ile teknoloji, demir, iptal ve tek emir ayrı loglarda. [B0 hedefli koşular](../../bench/quality1-04/raw/B0/targets/archive-driver)

Ek doğal 3k sucul senaryoda İlk karar açıkken pan, 0,5 radyan dönüş ve pinch yapıldı. Normal harita görünümünde yerel sürükleme keşif diskini erişilir konuma getirdi. Hedefleme açılınca disk iki genişlikte çubuğun altında kaldı. 640'ta disk `x=396,10 y=82,96`, çubuk `160…480 × 56…110`. 863'te disk `x=507,60 y=82,96`, çubuk `230,97…632,03 × 56…110`. Gerçek dokunuşun sahibi ikisinde de hedefleme çubuğuydu. Hedef açık kaldı ve komut oluşmadı. Dört son bilinen `?` fixture senaryosu, gerektiğinde kutu açıkken yerel sürükleme ile son bilinen kartı açtı. [İlk etkileşim](../../bench/quality1-04/raw/B0/targets/interaction) · [İki genişlikte gerçek engel](../../bench/quality1-04/raw/B0/targets/covered-red/natural.json)

## C · Eşli performans

B0 üzerinde ölçüm sürücüsü ve ilk doğal, Faaliyet kapalı AB eşi tamamlandı. 240 sabit karede p95 29,3→34,2 ms. Canlı 453→428 karede p95 150,1→166,7 ms. Her oturumda üç panel çevrimi. Eksik BA oturumu ayrı işaretlendi. B0 iki koşusu kabul matrisine girmez. B1 için dört hücre ve iki tam ABBA çevrimi planlandı. [B0 ham örnekleri](../../bench/quality1-04/raw/B0/performance)

## D · Dar düzeltme ve korunan sözleşmeler

Hedefleme çubuğu Q1 panel sınırı envanterine dahil değildi. B1 var olan çubuğu ölçülen HUD alanlarına ekledi. İşaret yerleştiricisi gerçek CSS kutusunu kullanır. Üretim diff'i `src/app/hud.ts` ve `src/app/panelLayout.ts` ile sınırlı. Resmi E2E sürücüsü değişmedi. Yeni hedefli sürücü dokunulan öğenin sahibini, çubuk sınırını ve emir sayısını da ölçüyor. A ve Q1 teslimine göre korunan yol farkı sıfır. [B1 kaynak farkı](https://github.com/sarsiss12-dot/genesis/commit/5e08bd471c723eb4e3af39c676e4fdbb7da06612) · [Blob ve diff kanıtı](../../bench/quality1-04/raw/B1/protected-diff.json)

## E · Saha kabulü

**KOŞULMADI / AÇIK.** Fiziksel Android yatay, kurulu PWA'nın OS Back/önbellek/güncellemesi, gerçek LAN/WAN host ve misafir, Safari/Firefox, yeni insan oyuncu ve `s46` yıllık rota profili. KI-0079/0085/0087/0088 açık. [Bilinen sorunlar](../KNOWN_ISSUES.md)

- 640 ve 863 CSS px'e yakın iki fiziksel Android'de HUD %70/%100/%120, 3k sucul ve 50k kara. Hedefleme, geri, kaydırma, çift dokunuş, ilk emir/üretim/sondayı gözle.
- 1, 5, 15 ve 30. dakikada karar, bekleme, yardım ihtiyacı ve hata kaydı tut. Ekran ve güç durumu, sıcaklık ve kare sürelerini aynı oturumda ölç.
- PWA OS Back ve sürüm geçişi. Eski Save32 açılışı. Gerçek ağda host/misafir komutu ve fog yetkisi. Safari/Firefox giriş ve kaydırma.
