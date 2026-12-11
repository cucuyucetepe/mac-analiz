import assert from 'node:assert/strict';
import test from 'node:test';
import { PICKS, settle, WEAK } from '../../shared/picks.ts';
import type { BulletinRow } from '../../shared/types.ts';
import { buildCoupon, chance, couponState, inRange, STYLE, STYLES } from '../../src/lib/coupon.ts';
import { pickBase, pickProbs } from '../src/picks.ts';
import { parseJson, parseTxt } from '../src/providers/openfootball.ts';
import type { StatsMatch } from '../src/providers/types.ts';

const base = pickBase(Array.from({ length: 60 }, (_, n) => ({ hg: n % 4, ag: n % 3, ht: [Math.min(n % 2, n % 4), n % 3 === 2 ? 1 : 0] }) as StatsMatch));
const probs = pickProbs(1.6, 1.1, -0.06, base, 0.75);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
test('olasılıklar tutarlı: tamamlayanların toplamı 1, üst çizgileri azalan', () => {
  const p = probs as Record<string, number>;
  close(p.ms1! + p.msx! + p.ms2!, 1); close(p.iy1! + p.iyx! + p.iy2!, 1); close(p.cs1x!, p.ms1! + p.msx!); close(p.iyc1x!, p.iy1! + p.iyx!); close(p.iycx2!, p.iyx! + p.iy2!);
  for (const n of ['1', '2', '3']) close(p[`u${n}5`]! + p[`a${n}5`]!, 1);
  close(PICKS.filter((x) => x.id.startsWith('im')).reduce((t, x) => t + p[x.id]!, 0), 1);
  assert.ok(p.u15! > p.u25! && p.u25! > p.u35! && p.u15! > p.iyu15! && p.e05! > p.e15!);
});
test('ilk yarı verisi yoksa ilk yarı tahmini üretilmez', () => {
  const rows = Array.from({ length: 50 }, () => ({ hg: 1, ag: 1 }) as StatsMatch);
  const b = pickBase(rows);
  assert.equal(b.share, null);
  const p = pickProbs(1.5, 1.2, -0.06, b, 0.75);
  assert.ok(!('iyu05' in p) && 'u15' in p);
});
test('ilk yarı skoru iki biçimden de okunur', () => {
  assert.deepEqual(parseJson('{"matches":[{"date":"2026-01-01","team1":"A","team2":"B","score":{"ft":[2,1],"ht":[1,0]}}]}')[0]!.ht, [1, 0]);
  const t = parseTxt('Fri Aug 14 2026\n  21:30   Galatasaray  2-2 (1-0)  Çorum   \n          Samsunspor   v   Eyüpspor   ', '2026-27');
  assert.deepEqual([t[0]!.home, t[0]!.away, t[0]!.score, t[0]!.ht, t[1]!.score, t[1]!.ht], ['Galatasaray', 'Çorum', [2, 2], [1, 0], null, undefined]);
});
const now = Date.parse('2026-12-11T06:00:00Z');
const rows = Array.from({ length: 12 }, (_, n) => ({ id: `m${n}`, kickoff: n === 11 ? '2026-12-10T12:00:00Z' : '2026-12-12T17:00:00Z', home: `H${n}`, away: `A${n}`, league: 'L', stale: n === 0, players: [{ name: `P${n}`, team: 'T', goals: 5, p: 0.3 }],
  picks: pickProbs(1 + n * 0.15, 1, -0.06, base, 0.75) }) as unknown as BulletinRow);
test('kupon: maç tekrarı, eski veri, başlamış maç ve zayıf seçim yok; her tür üretilebilir', () => {
  for (const st of STYLES) for (const seed of [0, 1, 7]) {
    const legs = buildCoupon(rows, st, { range: 'uc', legs: 3, seed, now });
    assert.ok(legs.length >= (st.id === 'skor' ? 1 : 2), `${st.id} ${legs.length}`);
    assert.equal(new Set(legs.map((l) => l.matchId)).size, legs.length);
    for (const l of legs) { assert.ok(!['m0', 'm11'].includes(l.matchId)); assert.ok(!WEAK.has(l.pick)); assert.ok(l.p >= st.min && l.p <= st.max); }
    if (st.id === 'ilkyari') assert.ok(legs.every((l) => l.pick.startsWith('iy')));
  }
  assert.deepEqual(buildCoupon(rows, STYLE.gol, { range: 'uc', legs: 3, seed: 4, now }), buildCoupon(rows, STYLE.gol, { range: 'uc', legs: 3, seed: 4, now }));
  assert.equal(buildCoupon(rows, STYLE.gol, { range: 'bugun', legs: 3, seed: 0, now }).length, 0);
});
test('gün aralığı İstanbul saatine göre', () => {
  assert.equal(inRange('2026-12-11T20:30:00Z', 'bugun', now), true);
  assert.equal(inRange('2026-12-11T21:30:00Z', 'bugun', now), false);
  assert.equal(inRange('2026-12-11T21:30:00Z', 'yarin', now), true);
});
test('kupon sonucu skordan hesaplanır', () => {
  const leg = (matchId: string, pick: string) => ({ matchId, pick, p: 0.5, kickoff: '', home: '', away: '', league: '' });
  assert.equal(chance([leg('a', 'ms1'), leg('b', 'u25')]), 0.25);
  assert.equal(couponState([leg('a', 'iyu05'), leg('b', 'ms1')], { a: [2, 1, 1, 0], b: [1, 0, 0, 0] }).state, 'tuttu');
  assert.equal(couponState([leg('a', 'iyu05'), leg('b', 'ms1')], { a: [2, 1, 0, 0] }).state, 'yatti');
  assert.equal(couponState([leg('a', 'ms1'), leg('b', 'ms1')], { a: [2, 1] }).state, 'bekliyor');
  assert.equal(settle('iyu05', [2, 1]), null); assert.equal(settle('imX1', [2, 1, 0, 0]), true);
});
test('oyuncu payı takım golüne göre hesaplanır ve eşleşmeyen takım atlanır', async () => {
  const { addScorers } = await import('../src/providers/footballData.ts');
  const snap = { teams: new Map([['t', { id: 't', name: 'Arsenal FC' }]]), teamLeagues: new Map([['t', new Set(['en.1'])]]),
    matches: [{ leagueId: 'en.1', season: '2026-27', homeId: 't', awayId: 'x', hg: 3, ag: 1 }] } as never as Parameters<typeof addScorers>[0];
  addScorers(snap, 'en.1', 2026, [{ player: { name: 'A' }, team: { id: 1, name: 'Arsenal FC' }, goals: 2 }, { player: { name: 'B' }, team: { id: 2, name: 'Yok FC' }, goals: 9 }]);
  assert.deepEqual([...snap.scorers!], [['t', { teamGoals: 3, players: [{ name: 'A', goals: 2 }] }]]);
});
