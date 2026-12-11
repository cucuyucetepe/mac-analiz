import { istanbulDate } from '../time.ts';
import type { StatsFixture, StatsMatch, StatsProvider, StatsSnapshot } from './types.ts';

interface ApiFixture {
  fixture: { id: number; date: string; status: { short: string } };
  league: { id: number; name: string; country: string; season: number };
  teams: { home: { id: number; name: string }; away: { id: number; name: string } };
  score: { fulltime: { home: number | null; away: number | null } };
}

const DONE = new Set(['FT', 'AET', 'PEN']);
const UPCOMING = new Set(['NS', 'TBD']);

export function mapApiFixtures(list: ApiFixture[], updatedAt: string): StatsSnapshot {
  const s: StatsSnapshot = {
    providerId: 'api-football', sourceName: 'API-Football', sourceNote: 'Lisanslı API',
    updatedAt, coverage: 'Sunucuda tanımlı lig ve sezonlar',
    leagues: new Map(), teams: new Map(), teamLeagues: new Map(), matches: [], fixtures: [],
  };
  for (const x of list) {
    const leagueId = `af:${x.league.id}`;
    s.leagues.set(leagueId, { id: leagueId, name: x.league.name, country: x.league.country });
    const id = (t: { id: number; name: string }) => {
      const key = `af:${t.id}`;
      s.teams.set(key, { id: key, name: t.name });
      if (!s.teamLeagues.has(key)) s.teamLeagues.set(key, new Set());
      s.teamLeagues.get(key)!.add(leagueId);
      return key;
    };
    const status = x.fixture.status.short;
    const kickoff = new Date(x.fixture.date).toISOString();
    const base: StatsFixture = {
      id: `af:${x.fixture.id}`, leagueId, season: String(x.league.season),
      date: istanbulDate(kickoff), kickoff: status === 'TBD' ? null : kickoff,
      homeId: id(x.teams.home), awayId: id(x.teams.away),
    };
    // Uzatma/penaltı olsa da 90 dakika skoru: İddaa marketleri normal süreye göredir.
    const ft = x.score.fulltime;
    if (DONE.has(status) && ft.home != null && ft.away != null) s.matches.push({ ...base, hg: ft.home, ag: ft.away } as StatsMatch);
    else if (UPCOMING.has(status)) s.fixtures.push(base);
  }
  return s;
}

export class ApiFootballProvider implements StatsProvider {
  private readonly key: string;
  private readonly leagues: string[];
  private readonly seasons: string[];
  constructor(key: string, leagues: string[], seasons: string[]) {
    this.key = key; this.leagues = leagues; this.seasons = seasons;
  }
  async load(): Promise<StatsSnapshot> {
    const all: ApiFixture[] = [];
    for (const league of this.leagues) for (const season of this.seasons) {
      const url = `https://v3.football.api-sports.io/fixtures?league=${encodeURIComponent(league)}&season=${encodeURIComponent(season)}`;
      const res = await fetch(url, { headers: { 'x-apisports-key': this.key }, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`API-Football HTTP ${res.status}`);
      const body = (await res.json()) as { response: ApiFixture[]; errors: unknown };
      const errors = body.errors && Object.keys(body.errors as object).length ? Object.keys(body.errors as object) : [];
      if (errors.length) throw new Error(`API-Football hatası: ${errors.join(', ')}`);
      all.push(...body.response);
    }
    return mapApiFixtures(all, new Date().toISOString());
  }
}
