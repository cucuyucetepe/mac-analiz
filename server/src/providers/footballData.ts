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

/** Güncel sezonu geçmiş verinin üzerine yazar; takım yalnızca birebir aynı adla birleştirilir. */
export function overlay(base: StatsSnapshot, leagueId: string, start: number, rows: FdMatch[]): void {
  const season = `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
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
      // SCHEDULED: gün belli, saat kesin değil.
      kickoff: r.status === 'SCHEDULED' ? null : iso, homeId, awayId };
    const { home, away } = r.score.fullTime;
    if (r.status === 'FINISHED' && home != null && away != null) {
      const ht = r.score.halfTime;
      base.matches.push({ ...row, hg: home, ag: away, ...(ht?.home != null && ht.away != null ? { ht: [ht.home, ht.away] as [number, number] } : {}) });
    }
    else if (r.status === 'SCHEDULED' || r.status === 'TIMED') base.fixtures.push(row);
  }
}

/** Geçmiş sezonlar openfootball'dan, güncel sezon football-data.org'dan. */
export class FootballDataProvider implements StatsProvider {
  private readonly key: string;
  private readonly history: StatsProvider;
  private readonly waitMs: number;
  constructor(key: string, history: StatsProvider, waitMs = 61_000) { this.key = key; this.history = history; this.waitMs = waitMs; }

  async load(now = new Date()): Promise<StatsSnapshot> {
    const snap = await this.history.load();
    const start = seasonStart(now);
    const failed: string[] = [];
    for (const [leagueId, code] of Object.entries(FD_CODES)) {
      try {
        const get = () => fetch(`https://api.football-data.org/v4/competitions/${code}/matches?season=${start}`,
          { headers: { 'X-Auth-Token': this.key }, signal: AbortSignal.timeout(20_000) });
        let res = await get();
        // Ücretsiz planda dakikada 10 istek sınırı var; aşılırsa bir kez bekleyip yeniden denenir.
        if (res.status === 429) { await new Promise((r) => setTimeout(r, this.waitMs)); res = await get(); }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = ((await res.json()) as { matches: FdMatch[] }).matches;
        if (!rows?.length) throw new Error('maç yok');
        overlay(snap, leagueId, start, rows);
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
