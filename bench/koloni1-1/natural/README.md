# Doğal koloni koşuları (KOLONİ-1.1)

Hediyesiz normal başlangıç. Oyuncunun yerini `bench/kolnat.bench.ts` alır; yalnız oyuncunun verebildiği komutları verir, bir sonraki pencerenin yükünü ekrandaki "Sonraki pencereye hazırla" hesabından okur. `OZET.txt` bütün koşuları birer satırda verir (`python3 -I bench/koloni1-1/natural/ozet.py`).

- Bu klasördeki `s2mek`, `s3bio`, `s40bio`, `s46bio`, `s11mek`: son oyun kodu (`70ce942`).
- `k7biomoon`, `s11biomoon`: `0199e33` öncesi ara kod. Sonraki değişiklikler yalnız yılda bir açılan gezegen yollarını ve serbest uçuş hesabını etkiler; bu iki uydu koşusu son kodda **tekrarlanmadı**.
- `onceki/`: paketin ara kodlarıyla alınan koşular, başarısızlar dahil. Baştaki sayı ara kopyanın sırasıdır (17 → 22). Her başarısızlığın nedeni bulunup düzeltildi; nedenler `docs/DECISIONS.md` DEC-0157 ve DEC-0158'dedir.

Ayrıca `uiland-biyo-500000-s2` uydu koşusu hiç yerleşemedi: her denemede "iniş yakıtı yetmiyor". Ham satırı saklanmadı, yalnız sonuç kaydedildi.

Yeniden çalıştırma örneği:

```
KOL_CASES=uiland-biyo-500000-s46 KOL_PLAN=planet KOL_DAYS=2200 KOL_AFTER=1500 KOL_FLEET=3 KOL_TECH=B_MATERIALS KOL_OUT=/tmp/s46.jsonl npx vitest run -c bench/vitest.config.ts bench/kolnat.bench.ts --root .
```
