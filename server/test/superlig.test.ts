import assert from 'node:assert/strict';
import test from 'node:test';
import { fillResults, parseResults } from '../src/providers/wikipedia.ts';
import { standings } from '../src/standings.ts';
import type { StatsSnapshot } from '../src/providers/types.ts';

const wiki = `| name_BAŞ = [[İstanbul Başakşehir F.K.|Başakşehir]]\n| name_GÖZ=  [[Göztepe S.K.|Göztepe]]\n| name_YOK = [[Yok SK]]\n| match_BAŞ_GÖZ = 2–1\n| match_GÖZ_BAŞ =\n| match_GÖZ_YOK = 1−1\n`;
const snap = (): StatsSnapshot => ({ providerId: '', sourceName: '', sourceNote: '', updatedAt: '', coverage: '', leagues: new Map([['tr.1', { id: 'tr.1', name: 'Süper Lig', country: 'Türkiye' }]]),
  teams: new Map([['b', { id: 'b', name: 'İstanbul Başakşehir' }], ['g', { id: 'g', name: 'Göztepe' }]]), teamLeagues: new Map(), matches: [],
  fixtures: [{ id: '1', leagueId: 'tr.1', season: '2026-27', date: '2026-12-06', kickoff: null, homeId: 'b', awayId: 'g' }, { id: '2', leagueId: 'tr.1', season: '2026-27', date: '2027-03-06', kickoff: null, homeId: 'g', awayId: 'b' }] });
test('Wikipedia tablosu okunur; boş hücre bir sonraki satırın skorunu almaz', () => {
  assert.deepEqual(parseResults(wiki).map((r) => [r.home, r.away, r.hg, r.ag]), [['Başakşehir', 'Göztepe', 2, 1], ['Göztepe', 'Yok SK', 1, 1]]);
});
test('eksik Süper Lig sonucu doldurulur, tanınmayan takım atlanır, puan durumu çıkar', () => {
  const s = snap();
  assert.equal(fillResults(s, '2026-27', wiki, new Date('2026-12-11')), 1);
  assert.deepEqual([s.fixtures.length, s.matches[0]!.hg, s.matches[0]!.date], [1, 2, '2026-12-06']);
  assert.deepEqual(standings(s)[0]!.rows.map((r) => [r.team, r.pts, r.gf - r.ga]), [['İstanbul Başakşehir', 3, 1], ['Göztepe', 0, -1]]);
});
