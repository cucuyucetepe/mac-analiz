import assert from 'node:assert/strict';
import test from 'node:test';
import { matchEvent } from '../src/matching.ts';
import { event, fixture, mapping, stats } from './helpers.ts';

test('kimlik, lig ve saat tutunca eşleşir', () => {
  const r = matchEvent(event(), mapping(), stats([fixture()]));
  assert.equal(r.status, 'matched'); assert.equal(r.timeVerified, true); assert.equal(r.fixture!.id, 'f');
});
test('kimlik yoksa yalnızca birebir ad kabul edilir', () => {
  assert.equal(matchEvent(event(), mapping({}), stats([fixture()])).status, 'matched');
  assert.equal(matchEvent(event({ home: { id: 'h', name: 'Galatasaray A.Ş.' } }), mapping({}), stats([fixture()])).fixture, null);
});
test('iki takıma uyan ad belirsizdir ve istatistik bağlanmaz', () => {
  const r = matchEvent(event({ home: { id: '?', name: 'Manchester' } }), mapping(), stats([fixture({ homeId: 'c' }), fixture({ id: 'g', homeId: 'd' })]));
  assert.equal(r.status, 'ambiguous'); assert.equal(r.fixture, null);
});
for (const [name, e, f] of [
  ['saat uyuşmazlığı', {}, [fixture({ kickoff: '2026-03-01T19:00:00.000Z' })]],
  ['ters ev sahibi', {}, [fixture({ homeId: 'b', awayId: 'a' })]],
  ['yinelenen fikstür', {}, [fixture(), fixture({ id: 'g' })]],
  ['saatsiz maçta farklı gün', {}, [fixture({ kickoff: null, date: '2026-03-02' })]],
] as const) test(`${name} belirsizdir`, () => {
  const r = matchEvent(event(e), mapping(), stats([...f]));
  assert.equal(r.status, 'ambiguous'); assert.equal(r.fixture, null);
});
test('saati açıklanmamış maç tarihle eşleşir ama işaretlenir', () => {
  const r = matchEvent(event({ timeConfirmed: false }), mapping(), stats([fixture({ kickoff: null })]));
  assert.equal(r.status, 'matched'); assert.equal(r.timeVerified, false);
});
test('kapsam dışı lig ve uzak tarih bağlanmaz', () => {
  assert.equal(matchEvent(event({ leagueId: 'yok' }), mapping(), stats([fixture()])).status, 'none');
  assert.equal(matchEvent(event(), mapping(), stats([fixture({ date: '2026-05-01', kickoff: '2026-05-01T17:00:00.000Z' })])).status, 'none');
});
