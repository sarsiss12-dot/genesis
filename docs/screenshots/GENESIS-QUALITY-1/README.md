# QUALITY-1 · Gerçek oyun kanıtları

Kareler yerel üretim build'inde Chromium ile alındı. Telefon boyutları yatay emülasyon, ebeveyn klasörü `before` taban ve `after` aday. Ekranlar uygulamanın gerçek girişinden. Komut sürücülü hızlı oyun saati ve hazırlıklı ölçümler koşu kaydında etiketli. Mockup kullanılmadı. [Ölçülen iki kapatma merkezi](economy-hit-compare.png).

| Durum | Önce / sonra | Ham kayıt |
| --- | --- | --- |
| Doğal `k1-sea`, 863×360 HUD %120 | [Kapatma engeli](before/economy-863-hud120.png) · [Kapatma erişilebilir](after/economy-863-hud120.png) | [Taban](../../../bench/quality1/baseline/panel.json) · [Aday](../../../bench/quality1/panel.json) |
| 640×360 HUD %100 | [Önceki denetim sürücüsünün birebir teşhisi](before/economy-640-hud100-audit-driver.png) · [Aday doğal koşusu](after/economy-640-hud100.png) · [Aynı seçim](after/economy-return-640.png) | Denetim sürücüsü özel cache ve seçimi sıfırladığı için ilk kare fixture'dır. Tabanın [doğal 640 karesi](before/economy-640-hud100.png) ayrı. |
| HUD ölçekleri ve masaüstü | [640 HUD %70](after/economy-640-hud70.png) · [640 HUD %120](after/economy-640-hud120.png) · [863 HUD %70](after/economy-863-hud70.png) · [863 HUD %100](after/economy-863-hud100.png) · [1280×720 yan yana](after/economy-1280-hud100.png) | [Kutu merkez/kenar koordinatları ve tap](../../../bench/quality1/panel.json) |
| Pregame | [50k kara mekanik önce](before/pregame-k1-flow.png) · [sonra](after/pregame-k1-flow.png) · [3k bor/amonyak sucul önce](before/pregame-k1-sea.png) · [sonra](after/pregame-k1-sea.png) · [amfibi](after/pregame-amphibious.png) · [Zorlu uyumsuzluk](after/pregame-incompatible.png) | [Beş gerçek Başlat ve dünya eşlemesi](../../../bench/quality1/pregame.json) |
| İlk karar ve uygulanan iş | [Doğal öneri](after/guided-k1-flow-entry.png) · [Rafineri önizleme](after/guided-k1-flow-preview.png) · [Emir](after/guided-k1-flow-ordered.png) · [Tamamlanan yapı](after/guided-k1-flow-finished.png) | [Öneri koşuları](../../../bench/quality1/guided.json) |
| Eşit komutlu maden | [Önizleme önce](before/early-k1-flow-preview.png) · [sonra](after/early-k1-flow-preview.png) · [3k bekleyen maden](after/early-k1-sea-tick-6000.png) | [Eşit zaman ve durum özeti](../../../bench/quality1/compare.json) |
| Bekleme, çözüm ve geri | [İşgücü bağlantısı](after/cancel-k1-flow-work-link.png) · [Aynı iş](after/cancel-k1-flow-job-return.png) · [İptal](after/cancel-k1-flow-cancelled.png) | [Gerçek k1-flow](../../../bench/quality1/cancel.json) |
| Hazırlıklı eksik malzeme | [Demir eksik](after/fixture-shortage-k1-flow-shortage.png) · [Malzeme kartı](after/fixture-shortage-k1-flow-material.png) · [Girdi geri kondu](after/fixture-shortage-k1-flow-restored.png) | [Açıkça ayrılmış fixture](../../../bench/quality1/fixture-shortage.json) |
| Canlı 1×, 15 duvar dakika | [Taban](before/paced-k1-flow-minute-15.png) · [Aday](after/paced-k1-flow-minute-15.png) | [Zaman, tick ve gerçek emir](../../../bench/quality1/paced.json) |
