# A: arayüz e2e (Chromium öykünmesi; gerçek cihaz değil)

19 bağımsız bölümün hepsi hatasız: 923 / 0. İlk turda dört denetim yalnız kayıt şeması numarası (23 → 24) yüzünden düştü; beklenti sürüme uyarlandı ve o bölümler yeniden koşuldu. Ayrıntı: `e2e/results/ui-results.json`.
`e2` bölümü ayrıca artık yığını bölümüne geçmeden önce kaynak ayrıntısını "Geri" ile kapatır (ayrıntı artık sekmelerin yerine açılıyor).
