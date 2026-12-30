# GENESIS kalite denetimi görsel dizini

## Gerçek oyun

- **Ham kareler** [raw/](raw/). Canvas ve HUD Chromium 156 üzerinden doğrudan alındı. `land`, `sea`, `desk`, `paced-land`, `gornat`, `kolnat` ve `sparse` doğal başlangıçlardır. `dense`, `art`, `growth` ve hazırlıklı kabul serileri fixture'dır. `native-silicon`, `native-boron` ve `native-hybrid` gerçek menüden üretilmiş dünyalardır.
- **Faaliyet karşılaştırma matrisi** `raw/{sparse,dense}-{640,863}-{70,100,120}-{near,mid,far}-{off,on}.png`. Her eşte kamera, saat ve simülasyon aynı. [Kare envanteri ve ölçülen kutular](../../../bench/quality-audit/scenes.json)
- **Kapsam ve eleme** [Faaliyet ON/OFF paftası](boards/activity-evidence.png)
- **AG karşılaştırması** [Altı onaylı referans ve ilgili gerçek oyun](boards/ag01-vs-current.jpg) · [Dört baz, iki üretim kimliği ve beş doluluk](boards/art-matrix.jpg)
- **Panel çakışması** [640×360 sucul doğal koşu](raw/sea-economy-obstruction.png)
- **Bilgi sınırları** [Maden önizleme](raw/yersecb-y2-mine-ghost-640x360.png) · [Gözlemevi ve kısmi görünür ay](raw/yersecc-y7-moon-part-863x360.png) · [Gerçekten gözlenmiş eski konum](raw/yersecd-y9-last-seen-640x360.png)

## Öneri çizimleri

Aşağıdaki üç pafta uygulama taslağıdır. Sayılar temsili. Gerçek oyun ve test görselleri üstte.

- [Yakın Faaliyet](mockups/activity-near.png)
- [Uzak Faaliyet ve çözülür sektör grubu](mockups/activity-far.png)
- [AG-03 maden ve gözlemevi gündüz/gece dilimi](mockups/ag03-slice.png)
