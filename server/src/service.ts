import type { BulletinResponse, BulletinRow, FormSummary, MarketAnalysis, MarketId, MatchDetail, ModelReport, PlayedMatch, PlayerPick, SourceInfo, TeamForm } from '../../shared/types.ts';
import { matchEvent, type MatchResult } from './matching.ts';
import { HistoryIndex, MODEL_VERSION, predict, type Prediction } from './model.ts';
import { MARKET_DEFS, marketProbabilities } from '../../shared/odds.ts';
import { buildReasons } from './reasons.ts';
import type { Score } from '../../shared/picks.ts';
import { publicId } from './providers/fixtures.ts';
import { DAY, istanbulDate } from './time.ts';
import { standings } from './standings.ts';
import type { PredictionStore } from './store.ts';
import type { BulletinEvent, BulletinProvider, BulletinSnapshot, OddsProvider, OddsSnapshot, StatsMatch, StatsProvider, StatsSnapshot } from './providers/types.ts';

interface Entry { event: BulletinEvent; match: MatchResult; prediction: Prediction | null }

export interface Providers {
  stats: StatsProvider;
  bulletin: (stats: () => StatsSnapshot) => BulletinProvider;
  odds: OddsProvider;
}

export class AnalysisService {
  private stats!: StatsSnapshot;
  private index!: HistoryIndex;
  private bulletin!: BulletinSnapshot;
  private odds!: OddsSnapshot;
  private entries = new Map<string, Entry>();
  private predictedAt = '';
  private readonly bulletinProvider: BulletinProvider;
  private readonly p: Providers;
  private readonly store: PredictionStore;
  private readonly report: Omit<ModelReport, 'live'> | null;

  constructor(p: Providers, store: PredictionStore, report: Omit<ModelReport, 'live'> | null) {
    this.p = p; this.store = store; this.report = report;
    this.bulletinProvider = p.bulletin(() => this.stats);
  }

  async refreshStats(now = new Date()) {
    const stats = await this.p.stats.load(now);
    this.index = new HistoryIndex(stats.matches);
    this.stats = stats;
    const byId = new Map(stats.matches.map((m) => [m.id, m]));
    for (const id of this.store.openMatchIds()) {
      const m = byId.get(id);
      if (m) this.store.settle(id, m.hg, m.ag, now.toISOString());
    }
  }

  async refreshBulletin(now = new Date()) {
    const bulletin = await this.bulletinProvider.load(now);
    // Oran kaynağı yanıt vermezse bülten yine gösterilir.
    const odds = await this.p.odds.load(bulletin.events, now).catch((e): OddsSnapshot => {
      console.error('Oranlar alınamadı:', (e as Error).message);
      return { sourceName: 'Oran kaynağı', sourceNote: 'Şu anda ulaşılamıyor', demo: false, updatedAt: '', byEvent: new Map() };
    });
    const entries = new Map<string, Entry>();
    const predictedAt = now.toISOString();
    for (const event of bulletin.events) {
      const match = matchEvent(event, bulletin.mapping, this.stats);
      const f = match.fixture;
      const prediction = f ? predict(this.index, { leagueId: f.leagueId, homeId: f.homeId, awayId: f.awayId, at: now.getTime() }) : null;
      entries.set(event.id, { event, match, prediction });
    }
    this.store.tx(() => {
      for (const { event, match, prediction } of entries.values()) {
        if (!match.fixture || !prediction || predictedAt >= event.kickoff) continue;
        for (const market of Object.keys(MARKET_DEFS) as MarketId[]) {
          const probs = prediction.probs[market];
          if (probs) this.store.record({ kind: 'canli', matchId: match.fixture.id, kickoff: event.kickoff, predictedAt,
            dataCutoff: prediction.dataCutoff, modelVersion: MODEL_VERSION, market, probs });
        }
      }
    });
    this.bulletin = bulletin; this.odds = odds; this.entries = entries; this.predictedAt = predictedAt;
  }

  private sources(): SourceInfo[] {
    const b = this.bulletin, o = this.odds, s = this.stats;
    return [
      { role: 'Bülten', name: b.sourceName, updatedAt: b.updatedAt, demo: b.demo, note: b.sourceNote },
      ...(o.sourceName ? [{ role: 'Oran' as const, name: o.sourceName, updatedAt: o.updatedAt || null, demo: o.demo, note: o.sourceNote }] : []),
      { role: 'İstatistik', name: s.sourceName, updatedAt: s.updatedAt, demo: false, note: s.sourceNote },
    ];
  }

  private notice(): string | null {
    if (this.bulletin.demo) return 'Bülten ve oranlar örnektir, gerçek İddaa verisi değildir. Takım sonuçları gerçektir.';
    return this.odds.sourceName ? null : 'Yüzdeler model tahminidir. Bahis oranı içermez.';
  }

  /** Takımın gol beklentisi × oyuncunun takım golleri içindeki payı (az veride küçültülür). Kadro bilgisi yoktur. */
  private players({ fixture: f }: MatchResult, pr: Prediction | null): PlayerPick[] {
    if (!f || !pr?.expected || pr.staleDays > 21) return [];
    const side = (id: string, goals: number) => {
      const t = this.stats.scorers?.get(id);
      return (t?.players ?? []).filter((x) => x.goals >= 2).map((x) => ({ name: x.name, team: this.stats.teams.get(id)!.name, goals: x.goals,
        p: Math.round((1 - Math.exp((-goals * x.goals) / (t!.teamGoals + 8))) * 1000) / 1000 })).sort((a, b) => b.p - a.p).slice(0, 4);
    };
    return [...side(f.homeId, pr.expected.home), ...side(f.awayId, pr.expected.away)];
  }

  private row({ event: e, match, prediction }: Entry): BulletinRow {
    const ms = this.odds.byEvent.get(e.id)?.markets.find((m) => m.market === 'MS');
    return {
      id: e.id, kickoff: e.kickoff, timeConfirmed: e.timeConfirmed, ...(e.timing ? { timing: e.timing } : {}), ...(e.until ? { until: e.until } : {}), leagueId: e.leagueId, league: e.league, country: e.country,
      home: e.home.name, away: e.away.name, msOdds: ms?.odds ?? null, msProbs: prediction?.probs.MS ?? null, stats: match.status,
      players: this.players(match, prediction),
      picks: prediction?.picks ? Object.fromEntries(Object.entries(prediction.picks).map(([k, v]) => [k, Math.round(v * 1000) / 1000])) : null,
      stale: (prediction?.staleDays ?? 0) > 21,
      hasPrediction: !!prediction && Object.values(prediction.probs).some(Boolean),
    };
  }

  getBulletin(): BulletinResponse {
    return {
      generatedAt: this.predictedAt, demo: this.bulletin.demo || this.odds.demo, notice: this.notice(), sources: this.sources(),
      rows: [...this.entries.values()].map((e) => this.row(e)).sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.home.localeCompare(b.home, 'tr')),
    };
  }

  private played(m: StatsMatch, teamId: string): PlayedMatch {
    return {
      id: m.id, date: m.kickoff ? istanbulDate(m.kickoff) : m.date, competition: this.stats.leagues.get(m.leagueId)!.name,
      home: this.stats.teams.get(m.homeId)!.name, away: this.stats.teams.get(m.awayId)!.name, hg: m.hg, ag: m.ag, isHome: m.homeId === teamId,
      ...(m.ht ? { ht: m.ht } : {}),
    };
  }

  private form(teamId: string, home: boolean, at: number): TeamForm {
    const all = this.index.team(teamId, at).map((e) => this.played(e.m, teamId));
    const overall = all.slice(0, 10);
    const venue = all.filter((m) => m.isHome === home).slice(0, 10);
    return { overall, venue, last5: summarize(overall.slice(0, 5)), last10: summarize(overall), venue10: summarize(venue) };
  }

  /** Tarihi geçtiği hâlde kaynakta skoru olmayan maç sayısı. */
  private missingResults(teamId: string, at: number): number {
    return this.stats.fixtures.filter((x) => {
      const age = at - Date.parse(`${x.date}T00:00:00Z`);
      return (x.homeId === teamId || x.awayId === teamId) && age > 2 * DAY && age < 365 * DAY;
    }).length;
  }

  getMatch(id: string): MatchDetail | null {
    const entry = this.entries.get(id);
    if (!entry) return null;
    const { event: e, match, prediction } = entry;
    const f = match.fixture;
    const at = Date.parse(this.predictedAt);
    const form = f ? { home: this.form(f.homeId, true, at), away: this.form(f.awayId, false, at) } : null;
    const odds = this.odds.byEvent.get(id);

    const markets = (Object.keys(MARKET_DEFS) as MarketId[]).map((market): MarketAnalysis => {
      const def = MARKET_DEFS[market];
      const quoted = odds?.markets.find((m) => m.market === market)?.odds;
      const mp = marketProbabilities(market, quoted);
      return {
        market, title: def.title,
        selections: def.selections.map((s) => ({ ...s, odds: quoted?.[s.id] ?? null })),
        model: prediction?.probs[market] ?? null,
        modelNote: prediction?.probs[market] ? null : `Yeterli veri yok. ${prediction?.insufficient[market] ?? match.reason}`,
        marketProbs: mp?.probs ?? null, margin: mp?.margin ?? null,
        marketNote: mp ? null : quoted ? 'Marketin tüm seçenekleri açık olmadığı için piyasa olasılığı hesaplanmadı.' : 'Bu market için oran yok.',
        reasons: prediction && form ? buildReasons(market, prediction, e.home.name, e.away.name, form) : [],
      };
    });

    const warnings: string[] = [];
    if (prediction && prediction.staleDays > 21) warnings.push(`Form verisi güncel değil: takımlardan birinin kaynaktaki son maçı ${prediction.staleDays} gün önce.`);
    const missing = f ? Math.max(this.missingResults(f.homeId, at), this.missingResults(f.awayId, at)) : 0;
    if (missing) warnings.push(`Kaynakta eksik sonuç var: takımlardan birinin son bir yıldaki ${missing} maçının skoru girilmemiş. Form ve aralarındaki maçlar eksik olabilir.`);
    if (f && !match.timeVerified) warnings.push('Başlama saati henüz açıklanmadı; eşleşme lig, takım ve tarihle doğrulandı.');
    const h2h = f ? this.index.h2h(f.homeId, f.awayId, at).slice(0, 5).map((x) => this.played(x.m, x.m.homeId)) : null;
    return {
      row: this.row(entry), matching: { status: match.status, reason: match.reason, timeVerified: match.timeVerified },
      modelVersion: MODEL_VERSION, predictedAt: prediction ? this.predictedAt : null, dataCutoff: prediction?.dataCutoff ?? null,
      expectedGoals: prediction?.expected ?? null, warnings, markets, form,
      h2h: h2h && { matches: h2h, coverage: `${h2h.length < 5 ? `5 yerine ${h2h.length} kayıt bulundu. ` : ''}Kapsam: ${this.stats.coverage}.` },
      oddsUpdatedAt: odds?.updatedAt ?? null, sources: this.sources(),
    };
  }

  /** Son günlerin skorları; kayıtlı kuponların sonucu için. */
  getResults(now = new Date(), days = 30): Record<string, Score> {
    const from = new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);
    return Object.fromEntries(this.stats.matches.filter((m) => m.date >= from).map((m) => [publicId(m.id), [m.hg, m.ag, ...(m.ht ?? [])] as Score]));
  }

  getStandings() { return standings(this.stats); }

  getReport(): ModelReport | null {
    if (!this.report) return null;
    return { ...this.report, live: { pending: this.store.openMatchIds().length, rows: this.store.summary('canli', MODEL_VERSION) } };
  }
}

export function summarize(list: PlayedMatch[]): FormSummary {
  const s: FormSummary = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const m of list) {
    const gf = m.isHome ? m.hg : m.ag, ga = m.isHome ? m.ag : m.hg;
    s.played++; s.goalsFor += gf; s.goalsAgainst += ga;
    if (gf > ga) s.won++; else if (gf === ga) s.drawn++; else s.lost++;
  }
  return s;
}
