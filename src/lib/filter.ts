import type { BulletinRow } from '../../shared/types';
import { dayKey, fold } from './format.ts';

export interface Filter { day: string | null; leagues: string[]; query: string }
export const EMPTY_FILTER: Filter = { day: null, leagues: [], query: '' };

export function applyFilter(rows: BulletinRow[], f: Filter): BulletinRow[] {
  const q = fold(f.query.trim());
  return rows.filter((r) =>
    (!f.day || dayKey(r.kickoff) === f.day) &&
    (!f.leagues.length || f.leagues.includes(r.leagueId)) &&
    (!q || fold(`${r.home} ${r.away}`).includes(q)));
}
