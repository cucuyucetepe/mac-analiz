import type { BulletinEvent, ProviderMapping, StatsFixture, StatsMatch, StatsSnapshot } from '../src/providers/types.ts';

export function stats(fixtures: StatsFixture[] = [], matches: StatsMatch[] = []): StatsSnapshot {
  const names: Record<string, string> = { a: 'Galatasaray', b: 'Fenerbahçe', c: 'Manchester City FC', d: 'Manchester United FC' };
  return {
    providerId: 't', sourceName: 't', sourceNote: '', updatedAt: '2026-01-01T00:00:00Z', coverage: 'test',
    leagues: new Map([['x.1', { id: 'x.1', name: 'Lig', country: 'Ü' }]]),
    teams: new Map(Object.entries(names).map(([id, name]) => [id, { id, name }])),
    teamLeagues: new Map(Object.keys(names).map((id) => [id, new Set(['x.1'])])), matches, fixtures,
  };
}
export const fixture = (o: Partial<StatsFixture> = {}): StatsFixture => ({ id: 'f', leagueId: 'x.1', season: 's', date: '2026-03-01', kickoff: '2026-03-01T17:00:00.000Z', homeId: 'a', awayId: 'b', ...o });
export const event = (o: Partial<BulletinEvent> = {}): BulletinEvent => ({ id: 'e', leagueId: 'L', league: 'Lig', country: 'Ü', kickoff: '2026-03-01T17:00:00.000Z', timeConfirmed: true, home: { id: 'h', name: 'Galatasaray' }, away: { id: 'w', name: 'Fenerbahçe' }, ...o });
export const mapping = (teams: Record<string, string> = { h: 'a', w: 'b' }): ProviderMapping => ({ leagues: new Map([['L', 'x.1']]), teams: new Map(Object.entries(teams)) });

/** Dört takımlı, çift devreli yapay lig; her gün bir maç. */
export function season(start: string, days: number): StatsMatch[] {
  const ids = ['a', 'b', 'c', 'd'];
  const pairs = ids.flatMap((h) => ids.filter((x) => x !== h).map((w) => [h, w] as const));
  return Array.from({ length: days }, (_, i) => {
    const [homeId, awayId] = pairs[i % pairs.length]!;
    const t = new Date(Date.parse(start) + i * 86_400_000).toISOString();
    return { id: `m${i}`, leagueId: 'x.1', season: 's', date: t.slice(0, 10), kickoff: t, homeId, awayId, hg: homeId === 'a' ? 3 : 1, ag: awayId === 'a' ? 2 : i % 2 };
  });
}
