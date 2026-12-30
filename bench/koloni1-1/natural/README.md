# Doğal koloni koşuları (KOLONİ-1.1)

Hediyesiz normal başlangıç. Oyuncunun yerini `bench/kolnat.bench.ts` alır; yalnız oyuncunun verebildiği komutları verir, bir sonraki pencerenin yükünü ekrandaki "Sonraki pencereye hazırla" hesabından okur. `OZET.txt` bütün koşuları birer satırda verir (`python3 -I bench/koloni1-1/natural/ozet.py`).

- Bu klasördeki sekiz dosya: son oyun kodu `3eecc59`.
- `koloni1-tekrar/`: KOLONİ-1'in kendi doğal ve YZ koşuları, aynı ayarlarla, yine `3eecc59`.
- `onceki/`: paketin ara kodlarıyla alınan koşular, başarısızlar dahil. Baştaki sayı ara kopyanın sırasıdır (17 → 22). Her başarısızlığın nedeni bulunup düzeltildi; nedenler `docs/DECISIONS.md` DEC-0157 ve DEC-0158'dedir.

`s2biomoon` 700 günde hiç yerleşemedi: iki sonda indi, ama yerleşim gemisi 635 denemenin hepsinde "iniş yakıtı yetmiyor" cevabı aldı. Kompozit gövdeyle tekrarı `s2biomoonk`.

Yeniden çalıştırma örneği:

```
KOL_CASES=uiland-biyo-500000-s46 KOL_PLAN=planet KOL_DAYS=2200 KOL_AFTER=1500 KOL_FLEET=3 KOL_TECH=B_MATERIALS KOL_OUT=/tmp/s46.jsonl npx vitest run -c bench/vitest.config.ts bench/kolnat.bench.ts --root .
```
