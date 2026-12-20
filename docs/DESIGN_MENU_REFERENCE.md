# GENESIS — Ana menü ve pregame görsel konsepti (taslak)

Tarih: 2026-12-20. Durum: Görsel yön önerisi; nihai sanat onayı ve uygulama henüz yok. Yol haritası öncelikleri değişmez.

## Görsel referanslar

### Ana menü
![Ana menü konsepti](references/genesis-main-menu.png)

### Irk oluşturma
![Irk oluşturma konsepti](references/genesis-pregame.png)

Bu iki görsel yapay zekâ ile oluşturulmuş sanat yönü örnekleridir. Çalışan oyun ekranı, gerçek zamanlı mesh veya doğrudan UI arka planı değildir. Uygulama bunları birebir raster olarak kullanmaz.

## Uygulama ilkeleri
- Özgün, ciddi bilimkurgu; karanlık antrasit, sıcak metalik kehribar vurgular, okunaklı açık metin, az dekorasyon. Ana menü ve pregame aynı tipografi ve renk sistemini paylaşmalı; görsellerdeki font farkı nihai karar değildir.
- Android yatay PWA (yaklaşık 2.2:1) ve PC; tam ekran, rahat dokunma alanları, hiçbir kontrol kesilmemeli. Menüde Yeni Oyun, Devam Et, Çok Oyunculu, Ayarlar. Uygulanmamış özellikleri çalışıyor gibi gösterme.
- Ana menü gezegeni ciddi, organik, yavaşça hareket eden bir görsel; gerçek oyun gezegenlerinin dairesel dış-kenar inşa mekaniği değişmez. Referansın yüksek detaylı manzarası bir sanat hedefidir, cihaz performansına göre sadeleştirilebilir.
- Pregame üç kolon: ayarlar, döndürülebilen canlı, ana dünya önizlemesi. Biyoloji/Anatomi/Özellikler/Gezegen sekmeleri. Tüm mevcut gerekli kontroller korunur (metabolizma, seed ve AI ayarları dahil); görselde gözükmeyen işlevler silinmemeli, uygun alt bölümlere yerleştirilmeli.
- Baz element, çözücü, habitat, organ seçimi ve görünüş parametreleri canlı önizlemelerine yansır; örnek karakter belirli bir humanoid zorunluluğu yaratmaz. Gövde planına göre farklı silüet, uzuv yuvası, materyal ve animasyon. Görünen taş benzeri ikonlar biyokimya için yalnızca sembolik.
- Canlı ve gezegen önizlemeleri oyun durumundan üretilir. Harici model programı veya ücretli hizmet zorunlu değil; kod tabanlı yeniden kullanılabilir geometri/materyal kütüphanesi. F2.1 temel prototipte konseptin fotogerçekçi ayrıntı seviyesine ulaşma zorunluluğu yok.
- Yerleşim, kontrast, tipografi ve canlı önizleme önce; daha ileri sanat iyileştirmeleri aşamalı. Simülasyon ile render ayrık; görünürlük ve kalite seviyesine göre optimizasyon.
- Test: yatay küçük ekran, web/masaüstü, dokunma ve kaydırma, tam ekran, kontrol erişimi, değişen biyoloji ve anatomi önizlemesi, önceki kayıtlar ve performans. Gerçek cihaz testi yoksa raporda açıkça yaz.
- Claude ilgili uygulama paketinde docs/DEVELOPMENT_REPORTING.md yönergelerine uyan ayrıntılı rapor yazıp commit'ler. Bu taslak kodlama, merge veya deploy talimatı değildir.

## Kullanıcı netleştirmesi — ortak yandan canlı görseli (2026-12-20)
- GENESIS'in oynanış alanı 2D çevresel gezegen yüzeyi olduğundan tür için arka görünüm ve tam 360° döndürülebilir model zorunlu değildir. Asıl sanat hedefi anatomik olarak tutarlı, kaliteli, okunabilir **yandan** veya hafif açılı profil. Ana pregame önizlemesini ve oyun içi canlı birimini aynı prosedürel görsel kaynaktan türet; görev, nüfus, portre ve ilgili panellerde aynı tür kimliğini kullan. Görünüş tek bir sabit bitmap olmak zorunda değildir: hareket/poz, yöne göre güvenli aynalama (asimetrik anatomiyi yanlış göstermeden), zoom/LOD ve materyal korunur. Organ sayıları/örtülen parçalar editör verisinden anlaşılır. Gereksiz arka görünüm varlığı/animasyonu üretmeye öncelik verme. 3D motor değerlendirilirse yüksek kaliteli yandan görünüm ve sprite üretimi için araç olabilir; tam 3D oynanış ya da yeni motor şart değildir. Bu netleştirme aktif F2.1 promptunu geriye dönük değiştirmez; sonraki görsel değerlendirmede uygulanır.

## Görsel kalite kabulü — canlı ve gezegen yakın planı (2026-12-20)
Kullanıcı F2.1 çalışma ekranlarındaki canlı ve gezegen görsellerini nihai kalite açısından yetersiz buluyor. Saha ekranında engebeli katı sınır ve su tabanı mevcut görünür; fakat dağ/tepe geometrisi sert testere dişi, yüzey içi bulanık doku ve düz renk geçişleri, ağaçlar tekrarlı yuvarlak formlar, yerleşimler ikon grupları, kalın mavi halka görüntüyü baskılıyor. Bu ekran görüntüsü işlev/kamera/performans kabulü değildir. Tür prototiplerinde eklemler kopuk/plastik, kafalar ve yüzeyler basit, materyal ve gövde farkları az. Sanat kabulü yalnızca testlerin çalışmasına indirgenmemeli.
- Öncelikli yakın görünüm: özgün, ciddi, okunaklı sinematik profil; katı yüzey topolojisini bozmayacak çok ölçekli yamaç/vadi/kıyı detayı, kaya/toprak katmanları ve ışık yönüne göre gölgeleme; su yüzeyi ve katı taban görsel olarak ayrık, derinlikle kararma, uygun saydamlık; keşfedilmemiş taban gizli. Ortak otoriter yükseklik/katman/picking sözleşmesi korunur. Uzak görünümde LOD ve atmosfere bağlı ince rim-light, kullanıcıya gereken yörünge/egemenlik çizgileri kompakt ve isteğe bağlı; HUD bilgisi okunur.
- Flora seed ile biçim, ölçek, dallanma, silüet, kümelenme, materyal çeşidi; baz/çözücü/habitat profiline göre görsel kimlik, uygun olmayan dünyaya Dünya ağaçlarını zorlamama. Yerleşim ikonlarının yakın planda türe/habitata özgü küçük yapılar ve temsili çalışanlarla değişmesi, uzak plan ikonlarına geri dönmesi. Sayılar ve seçilebilirlik korunur.
- Tür sanatı: temel profil yandan, kas/deri/kabuk/segment geçişleri bütünleşik, inandırıcı anatomi; kafa/çene/göz/sensör, eklem ve hareket benzersiz tasarım; baz etkisi yalnız renk değil materyal ve morfoloji. Aynı prosedürel tasarımdan pregame yüksek kalite ve simülasyon içi hafif sprite/LOD. Arka görünüm zorunlu değil.
- Efekt: hafif sinematik renk derecelendirmesi, vinyet, kontrollü ışık parlaması; oyun kontrolleri ve görünürlük maskeleri bunlardan etkilenmez. Düşük kalite ve kapatma seçenekleri; ayrı postprocess maliyeti ölçülür.
- F2.1 sonucundan sonra, rapor/inceleme üzerinden sınırlandırılmış bir görsel teknoloji deneyi değerlendir: mevcut Canvas art pipeline ile ücretsiz Babylon.js (gerekirse Three.js) aynı özgün tür ve aynı yakın gezegen sahnesi. Bir örnek canlı, bir örnek kıyı/dağ/deniz tabanı, eşit çözünürlük/iş yükü; kalite, FPS/frame p95, RAM/GPU kaynak maliyeti ve ilk yükleme kıyası. Oyunun simülasyon/koordinat/kayıt/MP katmanına dokunma; üretim motorunun değiştirilmesi sonuç ve kullanıcı onayına bağlı. Aktif F2.1 promptuna ek yük bindirme, bu belge ileri görsel kalite hedefidir.
