// Hazır kuponların geriye dönük sınaması. Kalibrasyonun kurulduğu dönemden (2025-06 sonuna kadar) sonrası ölçülür. Her 3 günlük dilimin kuponu yalnızca dilim başlamadan bilinen sonuçlarla kurulur.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BulletinRow } from '../../shared/types.ts';
import { buildCoupon, chance, couponState, STYLES } from '../../src/lib/coupon.ts';
import type { Score } from '../../shared/picks.ts';
import { HistoryIndex, predict } from '../src/model.ts';
import { OpenFootballProvider } from '../src/providers/openfootball.ts';

const DAY = 86_400_000;
const FROM = '2025-07-01';
const data = path.join(import.meta.dirname, '../data');
const { matches } = await new OpenFootballProvider(path.join(data, 'openfootball')).load();
const idx = new HistoryIndex(matches);
const last = matches.reduce((t, m) => (m.date > t ? m.date : t), '');
const acc = new Map(STYLES.map((s) => [s.id, { n: 0, hit: 0, p: 0 }]));
for (let t = Date.parse(`${FROM}T00:00:00Z`); t <= Date.parse(last); t += 3 * DAY) {
  const to = t + 3 * DAY;
  const part = matches.filter((m) => { const d = Date.parse(m.date); return d >= t && d < to; });
  if (part.length < 8) continue;
  const results: Record<string, Score> = {};
  const rows = part.map((m) => {
    const pr = predict(idx, { leagueId: m.leagueId, homeId: m.homeId, awayId: m.awayId, at: t });
    results[m.id] = [m.hg, m.ag, ...(m.ht ?? [])] as Score;
    return { id: m.id, kickoff: `${m.date}T12:00:00Z`, home: '', away: '', league: '', stale: pr.staleDays > 21, picks: pr.picks } as unknown as BulletinRow;
  });
  for (const st of STYLES) {
    const seen = new Set<string>();
    for (const seed of [0, 1, 2]) {
      const legs = buildCoupon(rows, st, { range: 'uc', legs: st.legs, seed, now: t });
      const key = legs.map((l) => l.matchId + l.pick).join();
      if (legs.length < st.legs || seen.has(key)) continue;
      seen.add(key);
      const r = couponState(legs, results);
      if (r.state === 'bekliyor') continue;
      const a = acc.get(st.id)!;
      a.n++; a.p += chance(legs); if (r.state === 'tuttu') a.hit++;
    }
  }
}
const rows = STYLES.flatMap((s) => { const a = acc.get(s.id)!; return a.n >= 50 ? [{ style: s.id, legs: s.legs, n: a.n, hit: a.hit, expected: Math.round((a.p / a.n) * 1000) / 1000 }] : []; });
console.table(rows.map((r) => ({ ...r, gerçek: (r.hit / r.n).toFixed(3) })));
writeFileSync(path.join(data, 'kupon-karnesi.json'), JSON.stringify({ from: FROM, to: last, rows }));
