import { createHash } from 'node:crypto';
import { DAY } from '../time.ts';
import type { BulletinProvider, OddsProvider, StatsFixture, StatsSnapshot } from './types.ts';

/** Uygulamaya açılan maç kimliği. */
export const publicId = (statsId: string) => createHash('sha1').update(statsId).digest('hex').slice(0, 12);

/** Maç programını doğrudan istatistik kaynağının fikstüründen kurar; oran içermez. */
export class FixtureListProvider implements BulletinProvider {
  private readonly stats: () => StatsSnapshot;
  private readonly days: number;
  constructor(stats: () => StatsSnapshot, days: number) { this.stats = stats; this.days = days; }

  async load(now: Date) {
    const s = this.stats();
    const mapping = { leagues: new Map<string, string>(), teams: new Map<string, string>() };
    const side = (id: string) => { mapping.teams.set(id, id); return { id, name: s.teams.get(id)!.name }; };
    const at = (f: StatsFixture) => f.kickoff ?? `${f.date}T12:00:00.000Z`;
    // Yalnızca haftası bilinen maç o haftanın günüyle yazılır ama hafta sonu bitene dek (ertesi gün sonuna kadar) listede kalır.
    const until = (f: StatsFixture) => f.timing === 'hafta' ? new Date(Date.parse(`${f.date}T00:00:00.000Z`) + 2 * DAY).toISOString() : at(f);
    const events = s.fixtures.filter((f) => Date.parse(until(f)) > now.getTime() && Date.parse(at(f)) < now.getTime() + this.days * DAY).map((f) => {
      const l = s.leagues.get(f.leagueId)!;
      mapping.leagues.set(f.leagueId, f.leagueId);
      return { id: publicId(f.id), leagueId: f.leagueId, league: l.name, country: l.country,
        kickoff: at(f), timeConfirmed: f.kickoff !== null && !f.timing, ...(f.timing ? { timing: f.timing } : {}),
        ...(f.timing === 'hafta' ? { until: until(f) } : {}), home: side(f.homeId), away: side(f.awayId) };
    });
    return { sourceName: s.sourceName, sourceNote: 'Maç programı; resmî İddaa bülteni değildir', demo: false, updatedAt: s.updatedAt, events, mapping };
  }
}

/** Oran kaynağı yokken kullanılır; uygulama oran alanlarını gizler. */
export const noOdds: OddsProvider = { load: async () => ({ sourceName: '', sourceNote: '', demo: false, updatedAt: '', byEvent: new Map() }) };
