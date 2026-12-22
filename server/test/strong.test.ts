import assert from 'node:assert/strict';
import test from 'node:test';
import { pastFor, strongPicks } from '../../src/lib/strong.ts';
import type { BulletinRow } from '../../shared/types.ts';

const row = (id: string, picks: Record<string, number>, o: Partial<BulletinRow> = {}) => ({
  id, kickoff: '2030-01-01T17:00:00.000Z', timeConfirmed: true, leagueId: 'x', league: 'L', country: 'Ü', home: 'A', away: 'B',
  msOdds: null, msProbs: null, stats: 'matched', players: [], hasPrediction: true, stale: false, picks, ...o,
}) as unknown as BulletinRow;

test('en güçlü tahminler geçmiş dilime göre sıralanır, zayıf ve eski tahminler girmez', () => {
  const hits = { u15: [[80, 100, 70]], cs1x: [[80, 100, 88]] } as Record<string, [number, number, number][]>;
  const rows = [
    row('a', { u15: 0.82, u25: 0.7, kgv: 0.9, s10: 0.95 }),
    row('b', { cs1x: 0.81, ms1: 0.55 }),
    row('c', { cs1x: 0.99 }, { stale: true }),
  ];
  const r = strongPicks(rows, hits, 'hepsi', Date.parse('2029-01-01'));
  // b'nin %81'i geçmişte %88 tuttu; a'nın %82'si %70 tuttu: b öne geçer. KG Var zayıf, skor ve eski maç girmez.
  assert.deepEqual(r.map((x) => `${x.row.id}:${x.pick}`), ['b:cs1x', 'a:u15']);
  assert.equal(strongPicks(rows, hits, 'gol', Date.parse('2029-01-01')).length, 1);
  assert.equal(pastFor(hits, 'u15', 0.5), null);
  assert.deepEqual(pastFor(hits, 'cs1x', 0.84), { n: 100, hit: 88 });
});
