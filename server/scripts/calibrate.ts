// Kalibrasyonu yeniden kurar: node server/scripts/calibrate.ts
// Ölçüm dönemi (2025-07 sonrası) kullanılmaz; böylece pick-test.ts sonucu dürüst kalır.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { PICKS } from '../../shared/picks.ts';
import { predictionTime } from '../src/backtest.ts';
import { fitPlatt, type Calibration } from '../src/calibration.ts';
import { HistoryIndex, predict } from '../src/model.ts';
import { OpenFootballProvider } from '../src/providers/openfootball.ts';

const [from, to] = ['2021-07-01', '2025-06-30'];
const { matches } = await new OpenFootballProvider(path.join(import.meta.dirname, '../data/openfootball')).load();
const idx = new HistoryIndex(matches);
const rows = new Map(PICKS.map((p) => [p.id, [] as { p: number; y: number }[]]));
for (const m of matches.filter((x) => x.date >= from && x.date <= to)) {
  const pr = predict(idx, { leagueId: m.leagueId, homeId: m.homeId, awayId: m.awayId, at: predictionTime(m) }, undefined, null);
  if (!pr.picks) continue;
  for (const d of PICKS) {
    const p = pr.picks[d.id];
    if (p == null || (d.half && !m.ht)) continue;
    rows.get(d.id)!.push({ p, y: d.test(m.hg, m.ag, m.ht?.[0] ?? 0, m.ht?.[1] ?? 0) ? 1 : 0 });
  }
}
const params: Calibration['params'] = {};
for (const [id, r] of rows) if (r.length >= 500) params[id] = fitPlatt(r).map((x) => Math.round(x * 1e4) / 1e4) as [number, number];
writeFileSync(path.join(import.meta.dirname, '../src/calibration.json'), JSON.stringify({ from, to, params }, null, 1) + '\n');
console.log(Object.entries(params).map(([k, [a, b]]) => `${k} a=${a} b=${b}`).join('\n'));
