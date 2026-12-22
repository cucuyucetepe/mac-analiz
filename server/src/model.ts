import { fitMaher, type MaherFit } from './maher.ts';
import type { MarketId, Probs } from '../../shared/types.ts';
import { PICKS } from '../../shared/picks.ts';
import type { StatsMatch } from './providers/types.ts';
import { pickBase, pickProbs, type PickBase } from './picks.ts';
import { DAY } from './time.ts';
import { CALIBRATION, calibrate, type Calibration } from './calibration.ts';

export const MODEL_VERSION = 'gol-1.3.0';

export interface ModelParams {
  halfLifeDays: number; // maçın ağırlığının yarılanma süresi
  priorMatches: number; // az veride lig ortalamasına çekme gücü
  venueWeight: number; // iç saha/deplasman serisinin payı
  formExponent: number; // son 5 maçın etkisi
  h2hCap: number; // H2H'nin gol beklentisine azami etkisi (log ölçeği)
  rho: number; // Dixon-Coles düşük skor düzeltmesi
  goalBlend: number; // gol marketlerinde modelin payı; kalanı lig sıklığı
  onlineK: number; // maç başına güç puanı adımı (gol - beklenen gol)
  onlineShrink: number; // 40 günden uzun aradan sonra puanların korunan payı
  onlinePromo: number; // bir lig basamağının log-gol farkı
  onlineMix: number; // beklenen golde maç maç güncellenen puanların payı
  maherMix: number; // beklenen golde rakip gücüne göre düzeltilmiş gücün payı
  maherHalfLife: number;
  maherPrior: number; // ortalamaya çeken sanal maç sayısı
}
// 2023-24 ve 2024-25 sezonlarında seçildi; 2025-26 sonrası yalnızca ölçüm için (scripts/backtest.ts).
// online*, maher*: 2023-07 – 2025-06'da seçildi. Kalibrasyon öncesi 2025-26 MS Brier: 0.6005 -> 0.5985 -> 0.5981.
export const PARAMS: ModelParams = { halfLifeDays: 365, priorMatches: 8, venueWeight: 0.3, formExponent: 0.1, h2hCap: 0.05, rho: -0.06, goalBlend: 0.75,
  onlineK: 0.025, onlineShrink: 0.9, onlinePromo: 0.3, onlineMix: 0.5, maherMix: 0.5, maherHalfLife: 365, maherPrior: 4 };

export const MIN_TEAM = 6;
export const MIN_VENUE = 3;
export const MIN_LEAGUE = 40;
export const MAX_AGE_DAYS = 120;
const WINDOW = 730 * DAY;
// Alt ligden gelen takımın gol oranları üst ligde aynen geçerli sayılmaz.
const DIVISION = 0.8;

interface Entry { m: StatsMatch; known: number; home: boolean; gf: number; ga: number }

/** Sonucun bilinebileceği en erken an; saat yoksa ihtiyatla ertesi sabah. */
export function knownAt(m: StatsMatch): number {
  return m.kickoff ? Date.parse(m.kickoff) + 2.5 * 3600_000 : Date.parse(`${m.date}T06:00:00Z`) + DAY;
}

const ONLINE_HOME = 0.002; // lig gol ortalamasının maç başına adımı
const LONG_BREAK = 40 * DAY;
const tierOf = (l: string) => Number(l.split('.')[1] ?? 1);

interface RatingState { t: number; att: number; dfn: number; league: string }

/**
 * Maç maç güncellenen Poisson güç puanları: her sonuçtan sonra hücum ve savunma log-puanı (gol - beklenen gol) kadar kayar.
 * Her güncellemeden sonraki durum saklanır; böylece herhangi bir an için yalnızca o ana dek bilinen sonuçlar kullanılır.
 */
export class OnlineRatings {
  private readonly team = new Map<string, RatingState[]>();
  private readonly league = new Map<string, { t: number; mh: number; ma: number }[]>();
  private readonly p: ModelParams;

  constructor(sorted: { m: StatsMatch; known: number }[], p: ModelParams) {
    this.p = p;
    const cur = new Map<string, RatingState>(), mu = new Map<string, { mh: number; ma: number }>();
    const enter = (id: string, league: string, t: number): RatingState => {
      const prev = cur.get(id);
      if (!prev) return { t, att: tierOf(league) === 1 ? -p.onlinePromo : 0, dfn: tierOf(league) === 1 ? -p.onlinePromo : 0, league };
      const d = (tierOf(league) - tierOf(prev.league)) * p.onlinePromo; // + : küme düştü
      const k = t - prev.t > LONG_BREAK ? p.onlineShrink : 1; // yaz arasında ortalamaya doğru
      return { t, att: (prev.att + d) * k, dfn: (prev.dfn + d) * k, league };
    };
    for (const { m, known: t } of sorted) {
      const L = mu.get(m.leagueId) ?? { mh: Math.log(1.5), ma: Math.log(1.2) };
      const h = enter(m.homeId, m.leagueId, t), a = enter(m.awayId, m.leagueId, t);
      const gh = Math.min(m.hg, 6) - Math.exp(L.mh + h.att - a.dfn), ga = Math.min(m.ag, 6) - Math.exp(L.ma + a.att - h.dfn);
      const nh = { t, att: h.att + p.onlineK * gh, dfn: h.dfn - p.onlineK * ga, league: m.leagueId };
      const na = { t, att: a.att + p.onlineK * ga, dfn: a.dfn - p.onlineK * gh, league: m.leagueId };
      const nl = { t, mh: L.mh + ONLINE_HOME * gh, ma: L.ma + ONLINE_HOME * ga };
      cur.set(m.homeId, nh); cur.set(m.awayId, na); mu.set(m.leagueId, nl);
      for (const [map, k, v] of [[this.team, m.homeId, nh], [this.team, m.awayId, na], [this.league, m.leagueId, nl]] as const) {
        const arr = (map as Map<string, unknown[]>).get(k); if (arr) arr.push(v); else (map as Map<string, unknown[]>).set(k, [v]);
      }
    }
  }

  private static last<T extends { t: number }>(arr: T[] | undefined, at: number): T | null {
    if (!arr?.length || arr[0]!.t > at) return null;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (arr[mid]!.t <= at) lo = mid; else hi = mid - 1; }
    return arr[lo]!;
  }

  /** Beklenen goller; iki takımdan biri hiç oynamamışsa null. */
  expected(leagueId: string, homeId: string, awayId: string, at: number): { home: number; away: number } | null {
    const h = OnlineRatings.last(this.team.get(homeId), at), a = OnlineRatings.last(this.team.get(awayId), at);
    const L = OnlineRatings.last(this.league.get(leagueId), at);
    if (!h || !a || !L) return null;
    const adj = (s: RatingState) => (tierOf(leagueId) - tierOf(s.league)) * this.p.onlinePromo;
    return { home: Math.exp(L.mh + h.att + adj(h) - a.dfn - adj(a)), away: Math.exp(L.ma + a.att + adj(a) - h.dfn - adj(h)) };
  }
}

/** Yalnızca sorulan andan önce bilinen sonuçları veren dizin. */
export class HistoryIndex {
  private readonly byTeam = new Map<string, Entry[]>();
  private readonly byLeague = new Map<string, { known: number; hg: number; ag: number; m: StatsMatch }[]>();
  private readonly avgCache = new Map<string, LeagueAvg | null>();
  private readonly sorted: { m: StatsMatch; known: number }[];
  private readonly online = new Map<string, OnlineRatings>();
  private readonly maherCache = new Map<string, MaherFit | null>();

  constructor(matches: StatsMatch[]) {
    const sorted = matches.map((m) => ({ m, known: knownAt(m) })).sort((a, b) => a.known - b.known);
    this.sorted = sorted;
    const push = <T>(map: Map<string, T[]>, k: string, v: T) => { const a = map.get(k); if (a) a.push(v); else map.set(k, [v]); };
    for (const { m, known } of sorted) {
      push(this.byTeam, m.homeId, { m, known, home: true, gf: m.hg, ga: m.ag });
      push(this.byTeam, m.awayId, { m, known, home: false, gf: m.ag, ga: m.hg });
      push(this.byLeague, m.leagueId, { known, hg: m.hg, ag: m.ag, m });
    }
  }

  /** En yeni önce. */
  team(id: string, at: number): Entry[] {
    return (this.byTeam.get(id) ?? []).filter((e) => e.known <= at).reverse();
  }
  /** Parametre başına bir kez kurulur. */
  ratings(p: ModelParams): OnlineRatings {
    const key = `${p.onlineK}|${p.onlineShrink}|${p.onlinePromo}`;
    let r = this.online.get(key);
    if (!r) { r = new OnlineRatings(this.sorted, p); this.online.set(key, r); }
    return r;
  }
  /** Lig başına günde bir kez çözülür. */
  maher(leagueId: string, at: number, p: ModelParams): MaherFit | null {
    const day = Math.floor(at / DAY) * DAY;
    const key = `${leagueId}|${day}|${p.maherHalfLife}|${p.maherPrior}`;
    if (!this.maherCache.has(key)) {
      const rows = (this.byLeague.get(leagueId) ?? []).filter((r) => r.known <= day && r.known > day - WINDOW);
      this.maherCache.set(key, fitMaher(rows, day, p.maherHalfLife, p.maherPrior));
    }
    return this.maherCache.get(key)!;
  }
  h2h(a: string, b: string, at: number): Entry[] {
    return this.team(a, at).filter((e) => (e.home ? e.m.awayId : e.m.homeId) === b);
  }
  leagueAvg(id: string, at: number): LeagueAvg | null {
    const day = Math.floor(at / DAY) * DAY; // gün başına yuvarlama yalnızca geçmişe doğrudur
    const key = `${id}|${day}`;
    if (!this.avgCache.has(key)) {
      const rows = (this.byLeague.get(id) ?? []).filter((r) => r.known <= day && r.known > day - WINDOW);
      this.avgCache.set(key, rows.length < MIN_LEAGUE ? null : {
        n: rows.length, picks: pickBase(rows.map((r) => r.m)),
        home: rows.reduce((s, r) => s + r.hg, 0) / rows.length,
        away: rows.reduce((s, r) => s + r.ag, 0) / rows.length,
        over: rows.filter((r) => r.hg + r.ag > 2.5).length / rows.length,
        btts: rows.filter((r) => r.hg > 0 && r.ag > 0).length / rows.length,
      });
    }
    return this.avgCache.get(key)!;
  }
}
export interface LeagueAvg { n: number; home: number; away: number; over: number; btts: number; picks: PickBase }

export interface Prediction {
  expected: { home: number; away: number } | null;
  probs: Record<MarketId, Probs | null>;
  /** shared/picks.ts kimliği -> olasılık */
  picks: Record<string, number> | null;
  insufficient: Record<MarketId, string | null>;
  dataCutoff: string | null;
  staleDays: number;
  leagueAvg: LeagueAvg | null;
  h2hCount: number;
}

/** Bağıl hücum/savunma gücü: 1 = lig ortalaması. */
function strength(entries: Entry[], at: number, idx: HistoryIndex, leagueId: string, p: ModelParams): { att: number; def: number } {
  let gf = 0, ga = 0, bf = 0, ba = 0;
  const tier = (l: string) => Number(l.split('.')[1] ?? 1);
  for (const e of entries) {
    const avg = idx.leagueAvg(e.m.leagueId, at);
    if (!avg) continue;
    const w = 0.5 ** ((at - e.known) / DAY / p.halfLifeDays);
    const adj = DIVISION ** (tier(e.m.leagueId) - tier(leagueId) || 0);
    gf += w * e.gf * adj; ga += (w * e.ga) / adj;
    bf += w * (e.home ? avg.home : avg.away); ba += w * (e.home ? avg.away : avg.home);
  }
  const prior = p.priorMatches * 1.35;
  return { att: (gf + prior) / (bf + prior), def: (ga + prior) / (ba + prior) };
}

export function scoreMatrixProbs(lh: number, la: number, rho: number): Record<MarketId, Probs> {
  const N = 10;
  const pois = (l: number) => { const a = [Math.exp(-l)]; for (let k = 1; k <= N; k++) a.push((a[k - 1]! * l) / k); return a; };
  const ph = pois(lh), pa = pois(la);
  let total = 0, h = 0, d = 0, over = 0, btts = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    let t = 1;
    if (i === 0 && j === 0) t = 1 - lh * la * rho;
    else if (i === 0 && j === 1) t = 1 + lh * rho;
    else if (i === 1 && j === 0) t = 1 + la * rho;
    else if (i === 1 && j === 1) t = 1 - rho;
    const q = ph[i]! * pa[j]! * Math.max(t, 0);
    total += q;
    if (i > j) h += q; else if (i === j) d += q;
    if (i + j > 2) over += q;
    if (i > 0 && j > 0) btts += q;
  }
  h /= total; d /= total; over /= total; btts /= total;
  return { MS: { '1': h, X: d, '2': 1 - h - d }, AU25: { ALT: 1 - over, UST: over }, KG: { VAR: btts, YOK: 1 - btts } };
}

export function predict(idx: HistoryIndex, q: { leagueId: string; homeId: string; awayId: string; at: number }, p: ModelParams = PARAMS, cal: Calibration | null = CALIBRATION): Prediction {
  const { at } = q;
  const recent = (id: string) => idx.team(id, at).filter((e) => at - e.known < WINDOW);
  const H = recent(q.homeId), A = recent(q.awayId);
  const Hv = H.filter((e) => e.home), Av = A.filter((e) => !e.home);
  const avg = idx.leagueAvg(q.leagueId, at);
  const h2h = idx.h2h(q.homeId, q.awayId, at).slice(0, 5);
  const last = Math.max(H[0]?.known ?? 0, A[0]?.known ?? 0);
  const staleDays = Math.floor((at - Math.min(H[0]?.known ?? 0, A[0]?.known ?? 0)) / DAY);

  let why: string | null = null;
  if (!avg) why = 'Ligde son iki yılda yeterli sonuç yok.';
  else if (Math.min(H.length, A.length) < MIN_TEAM) why = `Takım başına en az ${MIN_TEAM} maç gerekiyor (${H.length} / ${A.length}).`;
  else if (staleDays > MAX_AGE_DAYS) why = `Takımların son verisi ${staleDays} günlük; güncel form bilinmiyor.`;
  const thinVenue = Math.min(Hv.length, Av.length) < MIN_VENUE;
  // Sonuç tahmini saha avantajına dayanır; saha serisi yoksa yalnızca o market kapanır.
  const insufficient: Prediction['insufficient'] = {
    MS: why ?? (thinVenue ? `İç saha/deplasman için en az ${MIN_VENUE} maç gerekiyor (${Hv.length} / ${Av.length}).` : null),
    AU25: why, KG: why,
  };
  const out: Prediction = {
    expected: null, probs: { MS: null, AU25: null, KG: null }, picks: null, insufficient,
    dataCutoff: last ? new Date(last).toISOString() : null, staleDays, leagueAvg: avg, h2hCount: h2h.length,
  };
  if (why || !avg) return out;

  const s = (e: Entry[]) => strength(e, at, idx, q.leagueId, p);
  const sh = s(H), sa = s(A), vh = s(Hv), va = s(Av), fh = s(H.slice(0, 5)), fa = s(A.slice(0, 5));
  const mix = (all: number, venue: number, form: number) => all ** (1 - p.venueWeight) * venue ** p.venueWeight * form ** p.formExponent;
  let lh = avg.home * mix(sh.att, vh.att, fh.att) * mix(sa.def, va.def, fa.def);
  let la = avg.away * mix(sa.att, va.att, fa.att) * mix(sh.def, vh.def, fh.def);

  // H2H: beklenenden sapan gol farkı; eskidikçe azalır ve üst sınırla kırpılır.
  let num = 0, den = 0;
  for (const e of h2h) {
    const w = 0.5 ** ((at - e.known) / DAY / 365);
    num += w * (e.gf - e.ga - (lh - la)); den += w;
  }
  const shift = Math.max(-p.h2hCap, Math.min(p.h2hCap, 0.04 * (num / (den + 4))));
  lh = Math.min(5, Math.max(0.2, lh * Math.exp(shift)));
  la = Math.min(5, Math.max(0.2, la * Math.exp(-shift)));
  // İki yöntemin geometrik ortalaması: biri son iki yılın ağırlıklı ortalaması, öbürü maç maç güncellenen puanlar.
  const on = p.onlineMix > 0 ? idx.ratings(p).expected(q.leagueId, q.homeId, q.awayId, at) : null;
  if (on) {
    lh = Math.min(5, Math.max(0.2, lh ** (1 - p.onlineMix) * on.home ** p.onlineMix));
    la = Math.min(5, Math.max(0.2, la ** (1 - p.onlineMix) * on.away ** p.onlineMix));
  }
  const fit = p.maherMix > 0 ? idx.maher(q.leagueId, at, p) : null;
  if (fit && (fit.n.get(q.homeId) ?? 0) >= MIN_TEAM && (fit.n.get(q.awayId) ?? 0) >= MIN_TEAM) {
    const mh = fit.mh * fit.att.get(q.homeId)! * fit.def.get(q.awayId)!, ma = fit.ma * fit.att.get(q.awayId)! * fit.def.get(q.homeId)!;
    lh = Math.min(5, Math.max(0.2, lh ** (1 - p.maherMix) * mh ** p.maherMix));
    la = Math.min(5, Math.max(0.2, la ** (1 - p.maherMix) * ma ** p.maherMix));
  }

  const probs = scoreMatrixProbs(lh, la, p.rho);
  // Gol marketlerinde tek başına model aşırı emin; lig sıklığına doğru yumuşatılır.
  const blend = (model: number, base: number) => p.goalBlend * model + (1 - p.goalBlend) * base;
  const over = blend(probs.AU25.UST!, avg.over), btts = blend(probs.KG.VAR!, avg.btts);
  probs.AU25 = { ALT: 1 - over, UST: over };
  probs.KG = { VAR: btts, YOK: 1 - btts };
  out.expected = { home: lh, away: la };
  const raw = pickProbs(lh, la, p.rho, avg.picks, p.goalBlend);
  // Aynı tahmin iki yerde farklı görünmesin.
  Object.assign(raw, { ms1: probs.MS['1'], msx: probs.MS.X, ms2: probs.MS['2'], u25: over, a25: 1 - over, kgv: btts, kgy: 1 - btts });
  // Model emin olduğu maçlarda yüzdeyi düşük veriyordu; geçmiş sonuçlara göre düzeltilir.
  out.picks = calibrate(raw, cal);
  const c = out.picks;
  probs.MS = { '1': c.ms1!, X: c.msx!, '2': c.ms2! };
  probs.AU25 = { ALT: c.a25!, UST: c.u25! };
  probs.KG = { VAR: c.kgv!, YOK: c.kgy! };
  if (insufficient.MS) for (const x of PICKS) if (!x.goal) delete out.picks[x.id];
  for (const m of ['MS', 'AU25', 'KG'] as const) out.probs[m] = insufficient[m] ? null : probs[m];
  return out;
}
