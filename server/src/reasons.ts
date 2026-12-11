import type { FormSummary, MarketId, TeamForm } from '../../shared/types.ts';
import type { Prediction } from './model.ts';

const n1 = (x: number) => x.toFixed(1).replace('.', ',');
const avg = (s: FormSummary, k: 'goalsFor' | 'goalsAgainst') => (s.played ? s[k] / s.played : 0);

/** Yalnızca hesaplanan göstergelerden kurulan kısa Türkçe gerekçeler. */
export function buildReasons(market: MarketId, p: Prediction, home: string, away: string, f: { home: TeamForm; away: TeamForm }): string[] {
  if (!p.expected || !p.probs[market]) return [];
  const { home: lh, away: la } = p.expected;
  const h = f.home, a = f.away;
  if (market === 'MS') {
    const out = [`Beklenen gol: ${home} ${n1(lh)}, ${away} ${n1(la)}.`];
    if (h.venue10.played && a.venue10.played) out.push(
      `${home} iç sahadaki son ${h.venue10.played} maçının ${h.venue10.won} tanesini, ${away} deplasmandaki son ${a.venue10.played} maçının ${a.venue10.won} tanesini kazandı.`);
    const pts = (s: FormSummary) => s.won * 3 + s.drawn;
    const d = pts(h.last5) - pts(a.last5);
    out.push(Math.abs(d) >= 4
      ? `Son 5 maçta ${d > 0 ? home : away} daha formda (${pts(h.last5)} – ${pts(a.last5)} puan).`
      : `Son 5 maç formu yakın (${pts(h.last5)} – ${pts(a.last5)} puan).`);
    if (p.h2hCount) out.push(`Aralarındaki son ${p.h2hCount} maç hesaba küçük bir payla katıldı.`);
    return out;
  }
  if (market === 'AU25') {
    const total = lh + la;
    const lg = p.leagueAvg!.home + p.leagueAvg!.away;
    const cmp = total > lg + 0.15 ? 'üzerinde' : total < lg - 0.15 ? 'altında' : 'düzeyinde';
    return [`Beklenen toplam gol ${n1(total)}; lig ortalaması ${n1(lg)} ${cmp === 'düzeyinde' ? 'ile aynı düzeyde' : `, yani ortalamanın ${cmp}`}.`.replace(' ,', ','),
      `${home} son 10 maçta maç başı ${n1(avg(h.last10, 'goalsFor'))} attı, ${n1(avg(h.last10, 'goalsAgainst'))} yedi; ${away} ${n1(avg(a.last10, 'goalsFor'))} attı, ${n1(avg(a.last10, 'goalsAgainst'))} yedi.`];
  }
  const both = (t: TeamForm) => t.overall.filter((m) => m.hg > 0 && m.ag > 0).length;
  return [`Son 10 maçta iki takımın da gol attığı maç sayısı: ${home} ${both(h)}, ${away} ${both(a)}.`,
    `En az bir gol atma olasılığı: ${home} %${Math.round((1 - Math.exp(-lh)) * 100)}, ${away} %${Math.round((1 - Math.exp(-la)) * 100)}.`];
}
