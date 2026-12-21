import { normalizeName } from '../text.ts';
import { istanbulDate } from '../time.ts';
import { LEAGUES } from './openfootball.ts';
import type { StatsFixture, StatsProvider, StatsSnapshot } from './types.ts';

export interface FdMatch {
  utcDate: string;
  status: string;
  homeTeam: { id: number; name: string };
  awayTeam: { id: number; name: string };
  score: { fullTime: { home: number | null; away: number | null }; halfTime?: { home: number | null; away: number | null } };
}

// Ücretsiz plandaki ligler. Süper Lig ücretsiz planda yoktur.
export const FD_CODES: Record<string, string> = {
  'en.1': 'PL', 'en.2': 'ELC', 'es.1': 'PD', 'de.1': 'BL1', 'it.1': 'SA', 'fr.1': 'FL1', 'nl.1': 'DED', 'pt.1': 'PPL',
};
// Aynı kulübün iki kaynakta farklı yazılan adı.
const SAME: Record<string, string> = { 'Vitória SC': 'Vitória Guimarães' };
export const seasonStart = (now: Date) => (now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);

const seasonName = (start: number) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;

/** Güncel sezonu geçmiş verinin üzerine yazar; takım yalnızca birebir aynı adla birleştirilir. */
export function overlay(base: StatsSnapshot, leagueId: string, start: number, rows: FdMatch[]): void {
  const season = seasonName(start);
  const cc = leagueId.split('.')[0]!;
  const byName = new Map([...base.teams.values()].filter((t) => t.id.startsWith(`of:${cc}:`)).map((t) => [normalizeName(t.name), t.id]));
  const team = (t: { id: number; name: string }) => {
    const id = byName.get(normalizeName(SAME[t.name] ?? t.name)) ?? `fd:${t.id}`;
    if (!base.teams.has(id)) base.teams.set(id, { id, name: t.name });
    if (!base.teamLeagues.has(id)) base.teamLeagues.set(id, new Set());
    base.teamLeagues.get(id)!.add(leagueId);
    return id;
  };
  const keep = (x: StatsFixture) => !(x.leagueId === leagueId && x.season === season);
  base.matches = base.matches.filter(keep);
  base.fixtures = base.fixtures.filter(keep);
  for (const r of rows) {
    const homeId = team(r.homeTeam), awayId = team(r.awayTeam);
    const iso = new Date(r.utcDate).toISOString();
    const row: StatsFixture = { id: `of:${leagueId}:${season}:${homeId}:${awayId}`, leagueId, season, date: istanbulDate(iso),
      homeId, awayId,
      // SCHEDULED: saat açıklanmış olabilir ama kesin değil; 00:00 UTC saat bilinmiyor demektir.
      ...(r.status !== 'SCHEDULED' ? { kickoff: iso } : iso.endsWith('T00:00:00.000Z') ? { kickoff: null } : { kickoff: iso, timing: 'tahmini' as const }) };
    const { home, away } = r.score.fullTime;
    if (r.status === 'FINISHED' && home != null && away != null) {
      const ht = r.score.halfTime;
      base.matches.push({ ...row, hg: home, ag: away, ...(ht?.home != null && ht.away != null ? { ht: [ht.home, ht.away] as [number, number] } : {}) });
    }
    else if (r.status === 'SCHEDULED' || r.status === 'TIMED') base.fixtures.push(row);
  }
}

export interface FdScorer { player: { name: string }; team: { id: number; name: string }; goals: number | null }

export function addScorers(base: StatsSnapshot, leagueId: string, start: number, rows: FdScorer[]): void {
  const season = seasonName(start);
  const byName = new Map([...base.teams.values()].filter((t) => base.teamLeagues.get(t.id)?.has(leagueId)).map((t) => [normalizeName(t.name), t.id]));
  base.scorers ??= new Map();
  for (const r of rows) {
    const id = byName.get(normalizeName(SAME[r.team.name] ?? r.team.name));
    if (!id || !r.goals) continue;
    if (!base.scorers.has(id)) base.scorers.set(id, { players: [], teamGoals: base.matches
      .filter((m) => m.leagueId === leagueId && m.season === season && (m.homeId === id || m.awayId === id)).reduce((t, m) => t + (m.homeId === id ? m.hg : m.ag), 0) });
    base.scorers.get(id)!.players.push({ name: r.player.name, goals: r.goals });
  }
}

/** Geçmiş sezonlar openfootball'dan, güncel sezon football-data.org'dan. */
export class FootballDataProvider implements StatsProvider {
  private readonly key: string;
  private readonly history: StatsProvider;
  private readonly waitMs: number;
  constructor(key: string, history: StatsProvider, waitMs = 61_000) { this.key = key; this.history = history; this.waitMs = waitMs; }

  /** Ücretsiz planda dakikada 10 istek sınırı var; aşılırsa bir kez bekleyip yeniden denenir. */
  private async get(path: string): Promise<Response> {
    const once = () => fetch(`https://api.football-data.org/v4/competitions/${path}`, { headers: { 'X-Auth-Token': this.key }, signal: AbortSignal.timeout(20_000) });
    const res = await once();
    if (res.status !== 429) return res;
    await new Promise((r) => setTimeout(r, this.waitMs));
    return once();
  }

  async load(now = new Date()): Promise<StatsSnapshot> {
    const snap = await this.history.load();
    const start = seasonStart(now);
    const failed: string[] = [];
    for (const [leagueId, code] of Object.entries(FD_CODES)) {
      try {
        const res = await this.get(`${code}/matches?season=${start}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = ((await res.json()) as { matches: FdMatch[] }).matches;
        if (!rows?.length) throw new Error('maç yok');
        overlay(snap, leagueId, start, rows);
        // Golcüler ek bilgidir; alınamazsa maçlar yine yayınlanır.
        try {
          const s = await this.get(`${code}/scorers?season=${start}&limit=100`);
          if (s.ok) addScorers(snap, leagueId, start, ((await s.json()) as { scorers?: FdScorer[] }).scorers ?? []);
        } catch (e) { console.error(`golcüler ${code}: ${(e as Error).message}`); }
      } catch (e) {
        failed.push(LEAGUES[leagueId]!.name);
        console.error(`football-data.org ${code}: ${(e as Error).message}; eski veri kullanılıyor`);
      }
    }
    if (failed.length === Object.keys(FD_CODES).length) throw new Error('football-data.org hiçbir lig için yanıt vermedi');
    return { ...snap, providerId: 'football-data', sourceName: 'football-data.org ve openfootball', updatedAt: now.toISOString(),
      sourceNote: `Football data provided by the Football-Data.org API. Güncel sezon football-data.org; geçmiş sezonlar ve Süper Lig openfootball${failed.length ? `. Güncellenemeyen: ${failed.join(', ')}` : ''}` };
  }
}
