import assert from 'node:assert/strict';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { buildProviders, buildService } from '../src/config.ts';
import { createApi } from '../src/http.ts';
import { mapApiFixtures } from '../src/providers/apiFootball.ts';
import { parseBulletin, parseOdds } from '../src/providers/licensedFeed.ts';
import { parseJson, parseTxt } from '../src/providers/openfootball.ts';
import { localToUtc } from '../src/time.ts';
import type { BulletinResponse, MatchDetail } from '../../shared/types.ts';

const NOW = new Date('2026-12-11T06:00:00Z');
const service = await buildService(':memory:', NOW);
const bulletin = service.getBulletin();
const details = bulletin.rows.map((r) => service.getMatch(r.id)!);

test('bülten: farklı liglerden tüm maçlar tek listede ve saat sırasında', () => {
  assert.equal(bulletin.demo, true);
  const leagues = new Set(bulletin.rows.map((r) => r.league));
  assert.ok(leagues.size >= 6, [...leagues].join()); assert.ok(leagues.has('Süper Lig'));
  assert.deepEqual(bulletin.rows.map((r) => r.kickoff), bulletin.rows.map((r) => r.kickoff).sort());
  assert.ok(bulletin.sources.every((s) => s.updatedAt)); assert.equal(new Set(bulletin.rows.map((r) => r.id)).size, bulletin.rows.length);
});
test('istatistiği olmayan ve belirsiz maçlar bültende kalır, tahmin bağlanmaz', () => {
  for (const status of ['none', 'ambiguous'] as const) {
    const d = details.filter((x) => x.matching.status === status);
    assert.ok(d.length > 0, status);
    for (const x of d) { assert.equal(x.form, null); assert.equal(x.h2h, null); assert.ok(x.markets.every((m) => m.model === null && m.modelNote!.startsWith('Yeterli veri yok'))); }
  }
});
test('eksik H2H belirtilir, tahmin yine üretilir', () => {
  const d = details.filter((x) => x.h2h && x.h2h.matches.length < 5 && x.markets[0]!.model);
  assert.ok(d.length > 0);
  for (const x of d) assert.match(x.h2h!.coverage, /5 yerine \d kayıt/);
  assert.ok(details.every((x) => !x.h2h || x.h2h.matches.length <= 5));
});
test('eksik market oranında piyasa olasılığı yok, model olasılığı durur', () => {
  const partial = details.flatMap((d) => d.markets).filter((m) => m.selections.some((s) => s.odds === null));
  assert.ok(partial.some((m) => m.selections.some((s) => s.odds !== null))); assert.ok(partial.some((m) => m.model));
  assert.ok(partial.every((m) => m.marketProbs === null && m.marketNote));
});
test('iç saha/deplasman serileri doğru tarafı içerir', () => {
  for (const d of details) if (d.form) { assert.ok(d.form.home.venue.every((m) => m.isHome)); assert.ok(d.form.away.venue.every((m) => !m.isHome)); assert.ok(d.form.home.overall.length <= 10); }
});
test('HTTP uçları', async () => {
  const s = createApi(service).listen(0, '127.0.0.1');
  await new Promise((r) => s.once('listening', r));
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`;
  try {
    const b = (await (await fetch(`${base}/bulten`)).json()) as BulletinResponse;
    const d = (await (await fetch(`${base}/mac/${b.rows[0]!.id}`)).json()) as MatchDetail;
    assert.equal(d.row.id, b.rows[0]!.id);
    assert.equal((await fetch(`${base}/mac/yok`)).status, 404); assert.equal((await fetch(`${base}/bulten`, { method: 'POST' })).status, 405);
    assert.equal((await fetch(`${base}/model`)).status, 200);
  } finally { s.close(); s.closeAllConnections(); }
});
test('Football.txt: iki satır biçimi, golcüler, yıl dönüşü, ertelenen maç', () => {
  const rows = parseTxt(`= X\n▪ Regular Season - 1\nFri Aug 14 2026\n  21:30   Galatasaray  2-2 (0-0)  Çorum   \n          (Victor OSIMHEN 53', 90';\n           Jesus RAMIREZ 61')\n          A   v   B   \nSat Jan 9\n  20:00  C FC v D '65  3-1 (1-0)\n  E v F  [postponed]\nSun Jan 10\n  G v H`, '2026-27');
  assert.deepEqual(rows.map((r) => [r.date, r.time, r.home, r.away, r.score]), [
    ['2026-08-14', '21:30', 'Galatasaray', 'Çorum', [2, 2]], ['2026-08-14', '21:30', 'A', 'B', null],
    ['2027-01-09', '20:00', 'C FC', "D '65", [3, 1]], ['2027-01-10', null, 'G', 'H', null]]);
  assert.deepEqual(parseJson('{"matches":[{"date":"2026-01-01","team1":"A","team2":"B","score":[0,0]}]}')[0]!.score, [0, 0]);
});
test('yerel saat UTC çevrimi yaz saatini dikkate alır', () => {
  assert.equal(localToUtc('2026-08-22', '15:00', 'Europe/London'), '2026-08-22T14:00:00.000Z');
  assert.equal(localToUtc('2026-12-12', '15:00', 'Europe/London'), '2026-12-12T15:00:00.000Z');
  assert.equal(localToUtc('2026-12-12', '19:00', 'Europe/Istanbul'), '2026-12-12T16:00:00.000Z');
});
test('API-Football bağdaştırıcısı 90 dakika skorunu alır', () => {
  const f = (id: number, short: string, h: number | null, a: number | null) => ({ fixture: { id, date: '2026-12-12T16:00:00+00:00', status: { short } }, league: { id: 203, name: 'Süper Lig', country: 'Turkey', season: 2026 }, teams: { home: { id: 1, name: 'A' }, away: { id: 2, name: 'B' } }, score: { fulltime: { home: h, away: a } } });
  const s = mapApiFixtures([f(1, 'AET', 1, 1), f(2, 'NS', null, null), f(3, 'PST', null, null), f(4, '1H', 1, 0)], '2026-12-11T00:00:00Z');
  assert.deepEqual([s.matches.length, s.fixtures.length, s.matches[0]!.hg], [1, 1, 1]);
});
test('lisanslı besleme doğrulanır; kapalı oran alınmaz', () => {
  assert.throws(() => parseBulletin({ events: [{ id: 1 }] }));
  const o = parseOdds({ updatedAt: '2026-12-11T00:00:00Z', odds: [{ eventId: 5, markets: [{ market: 'KG', odds: { VAR: 1.8, YOK: 1 } }, { market: 'BASKA', odds: {} }] }] });
  assert.deepEqual(o.get('5')!.markets, [{ market: 'KG', odds: { VAR: 1.8 } }]);
});
test('gerçek bültene örnek oran karışmaz', async () => {
  await assert.rejects(buildProviders({ BULTEN_URL: 'https://x', BULTEN_KEY: 'k' }).odds.load([], NOW));
});
test('kaynakta skoru eksik geçmiş maçlar uyarı üretir', () => {
  const d = details.find((x) => x.row.league === 'Süper Lig' && x.form)!;
  assert.ok(d.warnings.some((w) => /eksik sonuç/.test(w)));
});
