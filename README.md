# Maç Analiz

İddaa futbol bültenini temel alan maç analiz uygulaması (iOS ve Android, Expo SDK 55). Maç programı ve sonuçlar gerçektir; İddaa bülteni veya oranı içermez. Football data provided by the Football-Data.org API. Geçmiş sezonlar ve Süper Lig: openfootball (CC0).

## Çalıştırma

```bash
npm install
npm run sunucu
npm run ios
```

Sunucu Node 22.18+ ister ve 8787 portunu kullanır. Sunucuya ulaşılamazsa uygulama içindeki kayıtlı demo açılır. Gerçek telefonda `EXPO_PUBLIC_API_URL=http://<mac-ip>:8787` ve sunucuda `HOST=0.0.0.0` gerekir. Android için JDK ve Android SDK kurulu olmalıdır (`npm run android`).

| Komut | İş |
|---|---|
| `npm test` | Testler |
| `npm run tip` | Tip denetimi |
| `npm run geriye-donuk-test` | Kronolojik model testi; `-- --ayar` parametre taraması |
| `npm run veri` | Açık lig verisini günceller |
| `npm run anlik-goruntu` | Uygulamaya gömülü kayıtlı veriyi yeniler |

## Yapı

- `server/src/providers/`: bülten, oran ve istatistik bağdaştırıcıları (demo, lisanslı besleme, openfootball, API-Football)
- `server/src/matching.ts`: kimlik + lig + saat eşleştirmesi; şüphede hiçbir şey bağlanmaz
- `server/src/model.ts`: açıklanabilir gol modeli; LLM kullanılmaz
- `server/src/store.ts`: tahmin günlüğü (SQLite, `server/data/tahminler.sqlite`)
- `shared/types.ts`: API sözleşmesi; `src/`: uygulama

## Model

Lig gol ortalaması × hücum gücü × savunma gücü, Dixon-Coles düzeltmeli Poisson. Güçler zaman ağırlıklı geçmiş skorlardan, iç saha/deplasman serisinden (%30) ve son 5 maçtan gelir. H2H etkisi en çok ±%5 ve her yıl yarılanır. Gol marketleri %25 lig sıklığına yumuşatılır. Parametreler 2023-25 sezonlarında seçildi, 2025-26 ve sonrası yalnızca ölçüm içindir.

## Canlı veri

Ücretsiz yol: `FOOTBALL_DATA_KEY`. GitHub Actions (`.github/workflows/veri.yml`) her gün `npm run yayinla` çalıştırıp sonucu GitHub Pages'e koyar; uygulama oradan okur.

`server/.env.example` dosyasını `server/.env` yapıp doldurun:

1. **İddaa bülteni ve oranları**: kullanım izni olan bir besleme (`BULTEN_*`, `ORAN_*`). Biçim `licensedFeed.ts` başında. Besleme biçimi farklıysa yalnızca o dosya değişir.
2. **Güncel istatistik**: `API_FOOTBALL_KEY` ve lig/sezon listesi.
3. **Kimlik eşleştirme**: `server/data/eslestirme.json` (bülten kimliği → istatistik kimliği).

Bilinen sınırlar: kupa maçları H2H'de yok; açık kaynağın son sonuçları haftalarca geriden gelebilir (uygulama bunu uyarır).
