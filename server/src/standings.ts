import type { Standing } from '../../shared/types.ts';
import type { StatsSnapshot } from './providers/types.ts';

/** Her ligin en son sezonunun puan durumu. Eşitlikte averaj, sonra atılan gol. */
export function standings(s: StatsSnapshot): Standing[] {
  return [...s.leagues.values()].flatMap((l) => {
    const games = s.matches.filter((m) => m.leagueId === l.id);
    const season = games.reduce((t, m) => (m.season > t ? m.season : t), '');
    const rows = new Map<string, Standing['rows'][number]>();
    const add = (id: string, gf: number, ga: number) => {
      if (!rows.has(id)) rows.set(id, { team: s.teams.get(id)!.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
      const r = rows.get(id)!;
      r.p++; r.gf += gf; r.ga += ga;
      if (gf > ga) { r.w++; r.pts += 3; } else if (gf === ga) { r.d++; r.pts++; } else r.l++;
    };
    for (const m of games) if (m.season === season) { add(m.homeId, m.hg, m.ag); add(m.awayId, m.ag, m.hg); }
    const list = [...rows.values()].sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.team.localeCompare(b.team, 'tr'));
    return list.length ? [{ leagueId: l.id, league: l.name, season, rows: list }] : [];
  });
}
