import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOdds, prune, setOdds, toOdds } from '../../src/lib/userOdds.ts';
import { marketProbabilities } from '../../shared/odds.ts';

test('oran virgülle de noktayla da okunur, geçersiz değer reddedilir', () => {
  assert.equal(parseOdds('1,85'), 1.85); assert.equal(parseOdds(' 2.10 '), 2.1); assert.equal(parseOdds('4'), 4);
  for (const x of ['', undefined, '1', '0,9', '-2', 'abc', '1,2,3', '99999', '1,']) assert.equal(parseOdds(x), null);
});
test('eksik oranda yüzde hesaplanmaz, tam olunca toplam 1 olur', () => {
  let s = setOdds({}, 'm', '2026-12-12T17:00:00Z', 'MS', '1', '1,85');
  assert.equal(marketProbabilities('MS', toOdds(s.m!.markets.MS)), null);
  s = setOdds(s, 'm', '2026-12-12T17:00:00Z', 'MS', 'X', '3,40');
  s = setOdds(s, 'm', '2026-12-12T17:00:00Z', 'MS', '2', '4,10');
  const p = marketProbabilities('MS', toOdds(s.m!.markets.MS))!;
  assert.ok(Math.abs(p.probs['1']! + p.probs.X! + p.probs['2']! - 1) < 1e-9); assert.ok(p.probs['1']! > 0.49 && p.probs['1']! < 0.51);
  s = setOdds(s, 'm', '2026-12-12T17:00:00Z', 'MS', 'X', '');
  assert.deepEqual(toOdds(s.m!.markets.MS), { '1': 1.85, '2': 4.1 });
});
test('eski maçların oranları silinir', () => {
  const s = { a: { kickoff: '2026-11-01T00:00:00Z', markets: {} }, b: { kickoff: '2026-12-12T00:00:00Z', markets: {} } };
  assert.deepEqual(Object.keys(prune(s, Date.parse('2026-12-13'))), ['b']);
});
