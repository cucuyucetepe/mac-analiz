// Ayrıntılı tahminlerin geriye dönük ölçümü: node server/scripts/pick-test.ts [başlangıç] [bitiş]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { PICKS } from '../../shared/picks.ts';
import { predictionTime } from '../src/backtest.ts';
import { HistoryIndex, predict } from '../src/model.ts';
import { OpenFootballProvider } from '../src/providers/openfootball.ts';

const data = path.join(import.meta.dirname, '../data');
const [from = '2025-07-01', to = '2099-01-01'] = process.argv.slice(2);
const { matches } = await new OpenFootballProvider(path.join(data, 'openfootball')).load();
const idx = new HistoryIndex(matches);
const acc = new Map(PICKS.map((p) => [p.id, { n: 0, b: 0, base: 0, p: 0, y: 0, hiN: 0, hiP: 0, hiY: 0 }]));
// Olasılık aralığına göre gerçekleşme: %50'den başlayarak 5'er puanlık dilimler.
const bins = new Map(PICKS.map((p) => [p.id, new Map<number, { n: number; hit: number }>()]));
let last = '';
for (const m of matches.filter((x) => x.date >= from && x.date <= to)) {
  const pr = predict(idx, { leagueId: m.leagueId, homeId: m.homeId, awayId: m.awayId, at: predictionTime(m) }, undefined, process.env.CAL === '0' ? null : undefined);
  if (!pr.picks) continue;
  for (const d of PICKS) {
    const p = pr.picks[d.id], f = pr.leagueAvg!.picks.freq[d.id];
    if (p == null || f == null || (d.half && !m.ht)) continue;
    const y = d.test(m.hg, m.ag, m.ht?.[0] ?? 0, m.ht?.[1] ?? 0) ? 1 : 0;
    const a = acc.get(d.id)!;
    if (p >= 0.5) { const lo = Math.min(95, Math.floor(p * 20) * 5); const b = bins.get(d.id)!; const x = b.get(lo) ?? { n: 0, hit: 0 }; x.n++; x.hit += y; b.set(lo, x); }
    if (m.date > last) last = m.date;
    a.n++; a.b += (p - y) ** 2; a.base += (f - y) ** 2; a.p += p; a.y += y;
    if (p > f + 0.05) { a.hiN++; a.hiP += p; a.hiY += y; }
  }
}
const rows = PICKS.map((d) => { const a = acc.get(d.id)!; return { id: d.id, n: a.n, gain: 1 - a.b / a.base, predicted: a.p / a.n, actual: a.y / a.n, hiN: a.hiN, hiP: a.hiP / a.hiN, hiY: a.hiY / a.hiN }; });
console.table(rows.map((r) => ({ id: r.id, n: r.n, 'kazanç %': (r.gain * 100).toFixed(2), tahmin: r.predicted.toFixed(3), gerçek: r.actual.toFixed(3), 'yüksek n': r.hiN, 'y.tahmin': r.hiP.toFixed(3), 'y.gerçek': r.hiY.toFixed(3) })));
if (!process.argv[2]) {
  writeFileSync(path.join(data, 'pick-report.json'), JSON.stringify(rows.map(({ id, n, gain }) => ({ id, n, gain: Math.round(gain * 1e4) / 1e4 }))));
  const hits = Object.fromEntries([...bins].map(([id, b]) => [id, [...b].sort((x, y) => x[0] - y[0]).map(([lo, x]) => [lo, x.n, x.hit])]).filter(([, v]) => (v as unknown[]).length));
  writeFileSync(path.join(data, 'isabet.json'), JSON.stringify({ from, to: last, hits }));
}
