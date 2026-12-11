import assert from 'node:assert/strict';
import test from 'node:test';
import { applyFilter, EMPTY_FILTER } from '../../src/lib/filter.ts';
import type { BulletinRow } from '../../shared/types.ts';

const row = (o: Partial<BulletinRow>): BulletinRow => ({ id: '1', kickoff: '2026-12-12T17:00:00Z', timeConfirmed: true, leagueId: 'tr', league: 'Süper Lig', country: 'Türkiye', home: 'Beşiktaş', away: 'İstanbul Başakşehir', msOdds: null, msProbs: null, stale: false, stats: 'none', hasPrediction: false, ...o });
const rows = [row({}), row({ id: '2', leagueId: 'en', home: 'Arsenal FC', away: 'Chelsea FC' }), row({ id: '3', kickoff: '2026-12-12T22:30:00Z' })];
const ids = (f: object) => applyFilter(rows, { ...EMPTY_FILTER, ...f }).map((r) => r.id);

test('filtre yokken istatistiksiz maçlar dahil hepsi görünür', () => assert.deepEqual(ids({}), ['1', '2', '3']));
test('takım araması Türkçe karakterden bağımsızdır', () => { assert.deepEqual(ids({ query: 'besiktas' }), ['1', '3']); assert.deepEqual(ids({ query: 'ISTANBUL' }), ['1', '3']); });
test('lig ve İstanbul gününe göre süzer', () => { assert.deepEqual(ids({ leagues: ['en'] }), ['2']); assert.deepEqual(ids({ day: '2026-12-13' }), ['3']); assert.deepEqual(ids({ leagues: ['en'], day: '2026-12-13' }), []); });
