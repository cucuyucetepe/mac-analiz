import assert from 'node:assert/strict';
import test from 'node:test';
import { backtest, predictionTime } from '../src/backtest.ts';
import { brier, outcome } from '../src/brier.ts';
import { HistoryIndex, PARAMS, knownAt, predict, scoreMatrixProbs } from '../src/model.ts';
import { marketProbabilities } from '../../shared/odds.ts';
import { PredictionStore } from '../src/store.ts';
import { season } from './helpers.ts';
import { fitMaher } from '../src/maher.ts';

const M = season('2026-01-01T17:00:00.000Z', 120);
const at = Date.parse('2026-04-20T00:00:00Z');
const q = { leagueId: 'x.1', homeId: 'a', awayId: 'b', at };
const sum = (o: object) => Object.values(o).reduce((a: number, b) => a + (b as number), 0);

test('olasılıklar 1 eder ve güçlü takım öne çıkar', () => {
  const p = predict(new HistoryIndex(M), q);
  for (const k of ['MS', 'AU25', 'KG'] as const) assert.ok(Math.abs(sum(p.probs[k]!) - 1) < 1e-9);
  assert.ok(p.probs.MS!['1']! > p.probs.MS!['2']!);
  for (const k of Object.values(scoreMatrixProbs(1.4, 1.1, -0.06))) assert.ok(Math.abs(sum(k) - 1) < 1e-9);
});
test('gelecekteki sonuçlar tahmini değiştirmez (veri sızıntısı yok)', () => {
  const past = M.filter((m) => knownAt(m) <= at);
  const tampered = M.map((m) => (knownAt(m) > at ? { ...m, hg: 9, ag: 0 } : m));
  assert.deepEqual(predict(new HistoryIndex(past), q), predict(new HistoryIndex(tampered), q));
});
test('oynanmakta olan maçın sonucu bilinmiyor sayılır', () => {
  const m = M.at(-1)!;
  assert.ok(knownAt(m) > Date.parse(m.kickoff!)); assert.ok(predictionTime(m) < Date.parse(m.kickoff!));
  assert.equal(new HistoryIndex([m]).team(m.homeId, Date.parse(m.kickoff!) + 60_000).length, 0);
});
test('H2H yokken de tahmin üretilir', () => {
  const p = predict(new HistoryIndex(M.filter((m) => !(['a', 'b'].includes(m.homeId) && ['a', 'b'].includes(m.awayId)))), q);
  assert.equal(p.h2hCount, 0); assert.ok(p.probs.MS);
});
test('H2H etkisi sınırlıdır ve eskidikçe azalır', () => {
  const base = M.filter((m) => !(['a', 'b'].includes(m.homeId) && ['a', 'b'].includes(m.awayId)));
  const h2h = (date: string) => ({ id: 'z' + date, leagueId: 'z.9', season: 's', date, kickoff: `${date}T17:00:00.000Z`, homeId: 'b', awayId: 'a', hg: 9, ag: 0 });
  const lh = (ms: typeof M, cap: number) => predict(new HistoryIndex(ms), q, { ...PARAMS, h2hCap: cap }).expected!.home;
  // Ligi bilinmeyen (z.9) maç güç hesabına girmez; fark yalnızca H2H payıdır.
  const effect = (d: string) => Math.abs(Math.log(lh([...base, h2h(d)], 0.05) / lh([...base, h2h(d)], 0)));
  assert.ok(effect('2026-04-01') <= 0.05 + 1e-9);
  const small = (d: string) => { const m = { ...h2h(d), hg: 3 }; return Math.abs(Math.log(lh([...base, m], 0.5) / lh([...base, m], 0))); };
  assert.ok(small('2026-04-01') > small('2024-06-01')); assert.ok(small('2024-06-01') > 0);
});
test('az veride tahmin yok; saha serisi eksikse yalnızca MS kapanır', () => {
  const p = predict(new HistoryIndex(M), { ...q, homeId: 'yeni' });
  assert.equal(p.probs.MS, null); assert.match(p.insufficient.AU25!, /maç gerekiyor/);
  const noHome = M.filter((m) => m.homeId !== 'a');
  const r = predict(new HistoryIndex(noHome), q);
  assert.equal(r.probs.MS, null); assert.ok(r.probs.AU25); assert.ok(r.probs.KG);
});
test('piyasa olasılığı yalnızca tam markette hesaplanır', () => {
  const p = marketProbabilities('MS', { '1': 2, X: 3.4, '2': 3.6 })!;
  assert.ok(Math.abs(sum(p.probs) - 1) < 1e-9); assert.ok(p.margin > 0);
  assert.equal(marketProbabilities('MS', { '1': 2, '2': 3.6 }), null);
  assert.equal(marketProbabilities('KG', { VAR: 1.8, YOK: 1 }), null);
  assert.equal(marketProbabilities('AU25', undefined), null);
});
test('Brier skoru', () => {
  assert.equal(outcome('MS', 1, 1), 'X'); assert.equal(outcome('AU25', 2, 1), 'UST'); assert.equal(outcome('AU25', 1, 1), 'ALT'); assert.equal(outcome('KG', 3, 0), 'YOK');
  assert.equal(brier('MS', { '1': 1, X: 0, '2': 0 }, '2'), 2);
  assert.ok(Math.abs(brier('KG', { VAR: 0.7, YOK: 0.3 }, 'VAR') - 0.09) < 1e-12);
});
test('tahmin günlüğü: tekrar yazılmaz, geç tahmin reddedilir, sonuçla kapanır', () => {
  const s = new PredictionStore(':memory:');
  const p = { kind: 'canli' as const, matchId: 'm', kickoff: '2026-03-01T17:00:00Z', predictedAt: '2026-03-01T10:00:00Z', dataCutoff: '2026-02-28T00:00:00Z', modelVersion: 'v', market: 'KG' as const, probs: { VAR: 0.7, YOK: 0.3 } };
  s.record(p); s.record({ ...p, predictedAt: '2026-03-01T11:00:00Z' });
  assert.equal(s.count(), 1);
  assert.throws(() => s.record({ ...p, predictedAt: '2026-03-01T18:00:00Z' }));
  s.settle('m', 1, 1, '2026-03-01T20:00:00Z');
  const row = s.all()[0]!;
  assert.equal(row.outcome, 'VAR'); assert.equal(row.predicted_at, p.predictedAt); assert.equal(row.model_version, 'v');
  assert.equal(s.summary('canli', 'v')[0]!.n, 1); assert.equal(s.openMatchIds().length, 0);
});
test('geriye dönük test her tahminin zamanını ve sonucunu kaydeder', () => {
  const s = new PredictionStore(':memory:');
  const r = backtest(M, '2026-03-15', '2026-04-30', PARAMS, s);
  assert.ok(r.evaluated > 0);
  for (const x of s.all()) { assert.ok(String(x.data_cutoff) <= String(x.predicted_at)); assert.ok(x.outcome); assert.ok(String(x.predicted_at) < String(x.kickoff)); }
  assert.equal(r.rows[0]!.n, s.summary('geriye-donuk', r.modelVersion).find((x) => x.market === 'MS')!.n);
});

test('maç maç güncellenen puanlar yalnızca o ana dek bilinen sonuçları kullanır', () => {
  const idx = new HistoryIndex(M);
  const r = idx.ratings(PARAMS);
  const before = r.expected('x.1', 'a', 'b', at)!;
  // Sonradan eklenen farklı sonuçlar o anki beklentiyi değiştirmez.
  const later = [...M, ...season('2026-05-01T17:00:00.000Z', 30).map((m) => ({ ...m, id: `z${m.id}`, hg: 0, ag: 4 }))];
  assert.deepEqual(new HistoryIndex(later).ratings(PARAMS).expected('x.1', 'a', 'b', at), before);
  // Güçlü takım (a) evinde daha çok gol bekler; hiç oynamamış takım için tahmin yok.
  assert.ok(before.home > before.away);
  assert.equal(r.expected('x.1', 'a', 'yok', at), null);
});

test('rakip gücüne göre düzeltilmiş güç: güçlü takımın hücumu en yüksek, yediği gol en düşük çıkar', () => {
  const fit = fitMaher(M.map((m) => ({ m, known: knownAt(m) })), at, 365, 4)!;
  assert.ok(fit.att.get('a')! > 1 && fit.att.get('a')! > fit.att.get('b')!);
  for (const t of ['b', 'c', 'd']) assert.ok(fit.def.get('a')! < fit.def.get(t)!); // savunma değeri düşük = az gol yer
});
