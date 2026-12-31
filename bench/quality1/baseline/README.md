# QUALITY-1 taban kaydı

Test kaynağı `e3c3142dd71e77d68dcfc6bced50e334ef0e7f58`. Plan kabulü `072ec76f82ff616ec9355ac6e6bd71af4da8d82e`. Oyun kaynakları son test kaynağı `e797ee78cc6402495fd200fda55c59ab59ea3629` ile eş. Chromium 156, CSS viewport, Android yatay emülasyonu, DPR 2 (masaüstü DPR 1).

`k1-sea` bor/amonyak, sucul biyoorganik, 3.000 kişi. Gerçek Menü → Başlat → karo dokunuşu → inşa → maden → onay → Ekonomi → Kapat. Kamera ve HUD test sürücüsünde ayarlı, oyun verisine hediye/enjeksiyon yok. İnşa emri aynı normal oturum tick'inde işlenir. [Ham merkez/kenar ve tap sonucu](panel.json)

- 640×360 HUD100 doğal akış kapatma merkezinde Ekonomi'yi buldu ve geçti. Denetim sürücüsünün önceki kaydını birebir tekrarlamak için ayrıca seçim ve özel kart cache anahtarı sıfırlanan teşhis koşusu var. Bu koşuda `#card` yakaladı. Bu satır doğallık veya aday kabul kanıtı değildir.
- 863×360 HUD120 doğal akışta `#card` kapatma merkezini gerçekten yakaladı ve zorlamasız tap zaman aşımına uğradı. Sabit `CARD_ROOM=240`, büyüyen gerçek sağ kartı ve sağ boşluğu hesaba katmıyordu.
- Önceki cache kısa devresinde `cardKey` boş olduğunda gizleme sınıfı uygulanmadan dönülebiliyordu. Aday gerçek kutu kesişimini kullanır ve kartın mantıksal açık/gizli durumunu cache erken dönüşünden önce uygular.

[Gerçek önce kareleri](../../../docs/screenshots/GENESIS-QUALITY-1/before) · [Gerçek sonra kareleri](../../../docs/screenshots/GENESIS-QUALITY-1/after)

[Tam taban `verify`](verify.txt) · [İlk 39 bölüm](../tests/ui-baseline-original.json) · [Değişmeyen K2 eşikleriyle tekrar](../tests/ui-baseline-k2-retry.json) · [Eşli ilk performans matrisi](../performance.json) · [Eşli Faaliyet açık tekrarı](../performance-activity-repeat.json)
