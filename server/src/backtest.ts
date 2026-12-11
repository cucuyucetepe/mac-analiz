import type { MarketId, ModelReport, Probs } from '../../shared/types.ts';
import { brier, outcome } from './brier.ts';
import { HistoryIndex, MODEL_VERSION, PARAMS, knownAt, predict, type ModelParams } from './model.ts';
import { MARKET_DEFS } from '../../shared/odds.ts';
import type { PredictionStore } from './store.ts';
import type { StatsMatch } from './providers/types.ts';
import { DAY } from './time.ts';

const MARKETS = Object.keys(MARKET_DEFS) as MarketId[];

/** Maçtan 1 saat önce; saati bilinmeyen maçta o günün başı. */
export const predictionTime = (m: StatsMatch) => (m.kickoff ? Date.parse(m.kickoff) - 3600_000 : Date.parse(`${m.date}T00:00:00Z`));

/**
 * Yürüyen (walk-forward) test: her maç yalnızca o an bilinen sonuçlarla tahmin edilir.
 * Karşılaştırma tabanı, aynı anda bilinen son bir yılın lig frekanslarıdır.
 */
export function backtest(matches: StatsMatch[], from: string, to: string, params: ModelParams = PARAMS, store?: PredictionStore) {
  const idx = new HistoryIndex(matches);
  const leagues = new Map<string, { known: number; m: StatsMatch }[]>();
  for (const m of matches) {
    if (!leagues.has(m.leagueId)) leagues.set(m.leagueId, []);
    leagues.get(m.leagueId)!.push({ known: knownAt(m), m });
  }
  const target = matches.filter((m) => m.date >= from && m.date <= to);
  const acc = Object.fromEntries(MARKETS.map((k) => [k, { n: 0, brier: 0, base: 0 }])) as Record<MarketId, { n: number; brier: number; base: number }>;
  const cal = new Map<string, { market: MarketId; bucket: string; n: number; predicted: number; actual: number }>();
  const freqCache = new Map<string, Record<MarketId, Probs>>();
  let skipped = 0;

  for (const m of target) {
    const at = predictionTime(m);
    const pr = predict(idx, { leagueId: m.leagueId, homeId: m.homeId, awayId: m.awayId, at }, params);
    if (!pr.expected) { skipped++; continue; }
    const day = Math.floor(at / DAY) * DAY;
    const key = `${m.leagueId}|${day}`;
    let freq = freqCache.get(key);
    if (!freq) {
      const past = leagues.get(m.leagueId)!.filter((x) => x.known <= day && x.known > day - 365 * DAY);
      freq = Object.fromEntries(MARKETS.map((k) => [k, Object.fromEntries(MARKET_DEFS[k].selections.map((s) =>
        [s.id, past.filter((x) => outcome(k, x.m.hg, x.m.ag) === s.id).length / past.length]))])) as Record<MarketId, Probs>;
      freqCache.set(key, freq);
    }
    for (const k of MARKETS) {
      const probs = pr.probs[k];
      if (!probs) continue;
      const o = outcome(k, m.hg, m.ag);
      acc[k].n++; acc[k].brier += brier(k, probs, o); acc[k].base += brier(k, freq[k], o);
      const ref = MARKET_DEFS[k].selections[0]!.id === 'ALT' ? 'UST' : MARKET_DEFS[k].selections[0]!.id;
      const lo = Math.min(90, Math.floor(probs[ref]! * 10) * 10);
      const ck = `${k}|${lo}`;
      const c = cal.get(ck) ?? { market: k, bucket: `%${lo}–${lo + 10}`, n: 0, predicted: 0, actual: 0 };
      c.n++; c.predicted += probs[ref]!; c.actual += o === ref ? 1 : 0;
      cal.set(ck, c);
      store?.record({ kind: 'geriye-donuk', matchId: m.id, kickoff: m.kickoff ?? `${m.date}T12:00:00.000Z`, predictedAt: new Date(at).toISOString(),
        dataCutoff: pr.dataCutoff, modelVersion: MODEL_VERSION, market: k, probs });
    }
    store?.settle(m.id, m.hg, m.ag, new Date(knownAt(m)).toISOString());
  }
  const report: Omit<ModelReport, 'live'> = {
    modelVersion: MODEL_VERSION, generatedAt: new Date().toISOString(),
    from: target.reduce((a, m) => (m.date < a ? m.date : a), to), to: target.reduce((a, m) => (m.date > a ? m.date : a), from),
    evaluated: target.length - skipped, skipped,
    rows: MARKETS.map((k) => ({ market: k, title: MARKET_DEFS[k].title, n: acc[k].n, brier: acc[k].brier / acc[k].n,
      baselineBrier: acc[k].base / acc[k].n, maxBrier: k === 'MS' ? 2 : 1 })),
    calibration: [...cal.values()].sort((a, b) => a.market.localeCompare(b.market) || a.predicted / a.n - b.predicted / b.n)
      .map((c) => ({ ...c, predicted: c.predicted / c.n, actual: c.actual / c.n })),
  };
  return report;
}
