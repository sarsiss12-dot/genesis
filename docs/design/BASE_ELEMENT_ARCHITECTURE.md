# GENESIS — baz elemente özgü mimari gramer (görsel ek not)
2026-12-22. Kullanıcı F6.3 gezegen paftasını beğendi ancak yapıların baz elemente göre yeterince farklılaşmadığını belirtti. Bu geliştirme yönlendirmesi [F6.3 görsel yönünü](F6.3_VISUAL_DIRECTION.md), [A/B/C bina şablonu sözleşmesini](../DESIGN_BUILDING_TEMPLATES.md) tamamlar; yürüyen F6.3 promptuna kapsam genişletmesi veya yeni bir motor değildir. Mevcut F6.3-06 içindeki farklı yapı biçimi hedefinin nasıl uygulanabileceğine örnek; yetişmezse sonraki görsel iterasyon.
![Aynı araştırma kompleksinin dört biyokimyasal mimari yorumu](base-element-architecture.png)
## Esas karar
Fonksiyon + pregame A/B/C familyası + baz element grameri + fiziksel habitat + mekanik/biyo-organik üretim + kültürel/seed varyasyonu + oyuncu renk aksanı. Bunlar bağımsız eksenlerdir. Sabit şablon, işlevsel parçalar (yaşam girişi, research sensör/anten, maden çıkış aracı, depolama/işleme), anchor, footprint ve kapasite korunur. Baz element yalnız renk değiştirmez; çatı/kaplama alt biçimi, taşıyıcı ve birleşim dili, malzeme ve montaj detayına etki eder. Üç mevcut A/B/C aileyi karbon=A/silisyum=B/bor=C diye kilitleme. Aynı baz seçen iki devlet farklı A/B/C mimari seçebilir; bor biyokimyası mekanik araçla, karbon mineral-kompozit mimariyle mümkün. Biyoloji tek başına tarihi mimariyi belirlemez; bunlar GENESIS spekülatif sanat varsayımları.
## Dört dil
- Karbon: kavisli gövde/soft corner, yatay kaburgalar, organik kompozit mat yüzey, kabukla bütünleşik kapı/kanal. Canlı et/organlar zorunlu değil.
- Silisyum: kontrollü fasetli eğim, kırıklı ama düzgün mühendislik yüzeyi, açılı taşıyıcı ve hassas eklem, kısmi yarı saydam mineral-cam panel (taklit gradient/highlight). Düzensiz kristal/kaya yığını, her yerde şeffaflık yok.
- Bor: hafif görünen ince seramik taşıyıcılar, üçgen/kavisli kafes, gerilim paneli ve lif desenleri; gövde sağlam, gizli basınç/çevre şartı. Basınçlı ortam açık kafes tek başına habitat olamaz.
- Melez C-S: daha yumuşak çekirdek ve üzerinde köşeli dış plakalar, ritmik modüler geçiş, mineral kompozit kabuk + organik damar. İki stilin rastgele parçalarını karıştırma.
- Renk oyuncu serbest; faction highlight/tint fiziksel materyalden ayrı. Bir baz elementin tüm mimarisi tek renge mahkûm değil.
## Tasarruflu çeşitlendirme
Örneğin iki fonksiyon (yaşam/bilim veya sanayi) × mevcut 3 aile × dört gramer. 24 ayrı çizim üretmek yerine mevcut geometry recipe üzerinde üç kontrollü alt parametre grubu: roof/outer shell curve vs facets, structural rib & support type, material seams/specularity/roughness. Habitat adapter gerçek pressure/port/ground kontaktı, biyolojik üretim için organik yapısal bağlantı, mekanikte panel/strut; seed ile ikincil modüller. Ana işlev ve aile silueti (kabaca %60), baz yapısal yorum (%25), kozmetik küçük farklılık (%15) sanat dengesi önerisi, numerik oyun mekanizması değil. Aynı bina türünde yalnız makul küçük ölçü değişimleri ve uyumlu soketler. Seed kalıcı, no random-on-reload, render preview ve gerçek oyun aynı. 
Detail: statik gövde + kaplama + işlevsel parça + yüzey katmanı; shared path/gradient/shadow & caching. Yakın zoomda eğri, faset, kafes, kabuk farkı; uzak zoomda ortak işlev simgesi. Paftadaki konsept resim hazır sprite değil, fotoreal sahne veya harici 3D model değil. Diğer konseptteki benzer binalar bu yeni grameri kesin olarak sınırlandırmaz. Kullanıcıya örnek, actual test screenshots ayrı.

## Uygulama durumu — KOMPLEKS-3 (2026-12-23)
Bağımsız katmanlar (DEC-0074, DEC-0076):

| Katman | Kaynak | Neyi belirler |
|---|---|---|
| İşlev | modül ve kompleks kataloğu (`macro.ts`) | hangi hacim çizilir |
| Mimari aile | pregame "Üretim ve mimari" | mekanik (panel, kafes, kule, reaktör, boru) veya biyoorganik (kabuk, kese, damar, kök, zar) çizim yordamları |
| Baz element | tür | gövdelerin profili ve malzemesi |
| Çözücü | ırk imzasında | borular, damarlar ve depo dolgusu |
| Irk imzası | beden planı, uzuv, simetri, örtü, başlangıç gövdesi | kütle düzeni, yükseliş, destek, tekrar, çatı motifi, yüzey, ırk tohumu |
| Yerel çevre | gövdenin yerli yaşamı | yabancı kolonide soluk getirilmiş yatak |
| Modüller | kompleksin modül listesi | bankaların sayısı, genişliği ve yüksekliği |

Baz element mimari aileyi belirlemez. Aynı katmanlar ileride araç, gemi, istasyon ve şehirde kullanılabilir; bu pakette yalnız kara ve deniz dibi kompleksleri kullanır. Hibrit mimari yok.
