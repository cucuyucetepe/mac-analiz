import assert from 'node:assert/strict';
import test from 'node:test';
import { matchEvent } from '../src/matching.ts';
import { FootballDataProvider, overlay, seasonStart, type FdMatch } from '../src/providers/footballData.ts';
import { FixtureListProvider } from '../src/providers/fixtures.ts';
import { PredictionStore } from '../src/store.ts';
import type { StatsSnapshot } from '../src/providers/types.ts';

const base = (): StatsSnapshot => ({ providerId: 't', sourceName: '', sourceNote: '', updatedAt: '', coverage: '', leagues: new Map([['es.1', { id: 'es.1', name: 'La Liga', country: 'İspanya' }]]),
  teams: new Map([['of:es:fc-barcelona', { id: 'of:es:fc-barcelona', name: 'FC Barcelona' }], ['of:es:rcd', { id: 'of:es:rcd', name: 'RCD Espanyol de Barcelona' }], ['of:es:betis', { id: 'of:es:betis', name: 'Real Betis Balompié' }]]),
  teamLeagues: new Map(['of:es:fc-barcelona', 'of:es:rcd', 'of:es:betis'].map((k) => [k, new Set(['es.1'])])),
  matches: [], fixtures: [{ id: 'eski', leagueId: 'es.1', season: '2026-27', date: '2026-12-01', kickoff: null, homeId: 'of:es:rcd', awayId: 'of:es:betis' }] });
const fd = (status: string, home: string, away: string, h: number | null = null, a: number | null = null): FdMatch => ({ utcDate: '2026-12-13T20:00:00Z', status, homeTeam: { id: 1, name: home }, awayTeam: { id: 2, name: away }, score: { fullTime: { home: h, away: a } } });
test('football-data güncel sezonun üzerine yazar, aynı adlı takımı birleştirir', () => {
  const s = base();
  overlay(s, 'es.1', 2026, [fd('FINISHED', 'FC Barcelona', 'Real Betis Balompié', 2, 1), fd('SCHEDULED', 'Real Betis Balompié', 'FC Barcelona'), fd('POSTPONED', 'FC Barcelona', 'Yeni SK')]);
  assert.deepEqual(s.matches.map((m) => [m.homeId, m.hg, m.ag]), [['of:es:fc-barcelona', 2, 1]]);
  // SCHEDULED maçın açıklanmış saati korunur ama kesin sayılmaz.
  assert.deepEqual(s.fixtures.map((f) => [f.homeId, f.kickoff, f.timing]), [['of:es:betis', '2026-12-13T20:00:00.000Z', 'tahmini']]);
  const t = base(); overlay(t, 'es.1', 2026, [{ ...fd('SCHEDULED', 'FC Barcelona', 'Real Betis Balompié'), utcDate: '2027-02-13T00:00:00Z' }]);
  assert.deepEqual(t.fixtures.map((f) => [f.kickoff, f.timing]), [[null, undefined]]);
  assert.ok(s.teams.has('fd:2'));
  assert.equal(seasonStart(new Date('2027-03-01')), 2026);
});
test('oransız maç programı fikstürden kurulur ve eksiksiz eşleşir', async () => {
  const s = base(); overlay(s, 'es.1', 2026, [fd('TIMED', 'FC Barcelona', 'Real Betis Balompié'), { ...fd('TIMED', 'RCD Espanyol de Barcelona', 'FC Barcelona'), utcDate: '2027-02-13T20:00:00Z' }]);
  const b = await new FixtureListProvider(() => s, 14).load(new Date('2026-12-12T06:00:00Z'));
  assert.equal(b.events.length, 1); assert.equal(b.demo, false);
  assert.match(b.events[0]!.id, /^[0-9a-f]{12}$/);
  const m = matchEvent(b.events[0]!, b.mapping, s);
  assert.equal(m.status, 'matched'); assert.equal(m.fixture!.homeId, 'of:es:fc-barcelona');
});
test('tahmin günlüğü dosyaya taşınıp geri yüklenir', () => {
  const a = new PredictionStore(':memory:');
  a.record({ kind: 'canli', matchId: 'm', kickoff: '2026-12-13T20:00:00Z', predictedAt: '2026-12-12T06:00:00Z', dataCutoff: null, modelVersion: 'v', market: 'KG', probs: { VAR: 0.5, YOK: 0.5 } });
  const b = new PredictionStore(':memory:'); b.importLive(JSON.parse(JSON.stringify(a.exportLive()))); b.importLive(a.exportLive() );
  assert.equal(b.count(), 1); b.settle('m', 1, 1, 'x'); assert.equal(b.all()[0]!.outcome, 'VAR');
});

test('dakikalık sınır aşılırsa bekleyip yeniden dener', async (t) => {
  let n = 0;
  t.mock.method(globalThis, 'fetch', async () => ++n === 1 ? new Response('{}', { status: 429 }) : new Response(JSON.stringify({ matches: [fd('TIMED', 'A', 'B')] })));
  const s = await new FootballDataProvider('k', { load: async () => base() }, 1).load(new Date('2026-12-11'));
  assert.equal(n, 17); assert.match(s.sourceNote, /provided by the Football-Data\.org API/); assert.doesNotMatch(s.sourceNote, /Güncellenemeyen/);
});

test('kesinleşmemiş saat ve yalnızca haftası bilinen maç doğru işaretlenir', async () => {
  const s = base();
  s.fixtures = [
    { id: 'a', leagueId: 'es.1', season: '2026-27', date: '2026-12-13', kickoff: '2026-12-13T20:00:00.000Z', timing: 'tahmini', homeId: 'of:es:fc-barcelona', awayId: 'of:es:betis' },
    { id: 'b', leagueId: 'es.1', season: '2026-27', date: '2026-12-13', kickoff: null, timing: 'hafta', homeId: 'of:es:rcd', awayId: 'of:es:betis' },
  ];
  // Pazar öğleden sonra: haftası bilinen maç pazartesi oynanabilir, listede kalır.
  const b = await new FixtureListProvider(() => s, 14).load(new Date('2026-12-13T15:00:00Z'));
  const ev = Object.fromEntries(b.events.map((e) => [e.home.id, e]));
  assert.equal(ev['of:es:fc-barcelona']!.timing, 'tahmini'); assert.equal(ev['of:es:fc-barcelona']!.timeConfirmed, false);
  assert.equal(ev['of:es:rcd']!.timing, 'hafta'); assert.equal(ev['of:es:rcd']!.until, '2026-12-15T00:00:00.000Z');
  const later = await new FixtureListProvider(() => s, 14).load(new Date('2026-12-15T01:00:00Z'));
  assert.equal(later.events.length, 0);
});
