// npm run geriye-donuk-test [-- --ayar]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { backtest } from '../src/backtest.ts';
import { PARAMS } from '../src/model.ts';
import { OpenFootballProvider } from '../src/providers/openfootball.ts';
import { PredictionStore } from '../src/store.ts';

const data = path.join(import.meta.dirname, '../data');
const { matches } = await new OpenFootballProvider(path.join(data, 'openfootball')).load();

if (process.argv.includes('--ayar')) {
  // Parametre seçimi ölçüm döneminden önce biter.
  const results: { p: typeof PARAMS; score: number }[] = [];
  for (const halfLifeDays of [240, 365]) for (const priorMatches of [8, 12]) for (const venueWeight of [0.15, 0.3])
    for (const formExponent of [0.1]) for (const h2hCap of [0.05])
    for (const goalBlend of [0.2, 0.35, 0.5, 0.75, 1]) {
      const p = { ...PARAMS, halfLifeDays, priorMatches, venueWeight, formExponent, h2hCap, goalBlend };
      const r = backtest(matches, '2023-07-01', '2025-06-30', p);
      results.push({ p, score: r.rows.reduce((s, x) => s + x.brier / x.baselineBrier, 0) / 3 });
    }
  results.sort((a, b) => a.score - b.score);
  for (const r of results.slice(0, 8)) console.log(r.score.toFixed(5), JSON.stringify(r.p));
  console.log('en kötü', results.at(-1)!.score.toFixed(5));
} else {
  const store = new PredictionStore(path.join(data, 'tahminler.sqlite'));
  let report!: ReturnType<typeof backtest>;
  store.tx(() => { store.clear('geriye-donuk'); report = backtest(matches, '2025-07-01', '2099-01-01', PARAMS, store); });
  store.close();
  writeFileSync(path.join(data, 'backtest-report.json'), JSON.stringify(report, null, 1));
  console.log(`${report.modelVersion}  ${report.from} – ${report.to}  tahmin: ${report.evaluated}  atlanan: ${report.skipped}`);
  console.table(report.rows.map((r) => ({ market: r.title, n: r.n, Brier: r.brier.toFixed(4), 'lig ort. Brier': r.baselineBrier.toFixed(4) })));
}
