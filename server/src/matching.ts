import { normalizeName } from './text.ts';
import { DAY, istanbulDate } from './time.ts';
import type { BulletinEvent, ProviderMapping, StatsFixture, StatsSnapshot } from './providers/types.ts';
import type { StatsStatus } from '../../shared/types.ts';

export interface MatchResult {
  status: StatsStatus;
  reason: string;
  timeVerified: boolean;
  fixture: StatsFixture | null;
}

const KICKOFF_TOLERANCE = 30 * 60_000;

/**
 * Bülten maçını istatistik fikstürüne bağlar. Lig, iki takım ve başlama saati birlikte tutmalıdır;
 * herhangi bir şüphede hiçbir istatistik bağlanmaz.
 */
export function matchEvent(e: BulletinEvent, mapping: ProviderMapping, stats: StatsSnapshot): MatchResult {
  const fail = (status: 'ambiguous' | 'none', reason: string): MatchResult => ({ status, reason, timeVerified: false, fixture: null });

  const leagueId = mapping.leagues.get(e.leagueId);
  if (!leagueId || !stats.leagues.has(leagueId)) return fail('none', 'Bu lig istatistik kaynağının kapsamında değil.');

  const inLeague = [...stats.teams.values()].filter((t) => stats.teamLeagues.get(t.id)?.has(leagueId));
  const resolve = (team: { id: string; name: string }): string | 'ambiguous' | null => {
    const mapped = mapping.teams.get(team.id);
    if (mapped) return stats.teams.has(mapped) ? mapped : null;
    const key = normalizeName(team.name);
    const exact = inLeague.filter((t) => normalizeName(t.name) === key);
    if (exact.length === 1) return exact[0]!.id;
    return inLeague.some((t) => ` ${normalizeName(t.name)} `.includes(` ${key} `)) ? 'ambiguous' : null;
  };
  const home = resolve(e.home);
  const away = resolve(e.away);
  for (const [r, name] of [[home, e.home.name], [away, e.away.name]] as const) {
    if (r === 'ambiguous') return fail('ambiguous', `“${name}” adı istatistik kaynağında tek bir takıma karşılık gelmiyor.`);
  }
  if (!home || !away) return fail('none', 'Takımlardan biri istatistik kaynağında bulunamadı.');
  if (home === away) return fail('ambiguous', 'İki takım aynı kayda eşleşti.');

  const t = Date.parse(e.kickoff);
  const near = (f: StatsFixture) => Math.abs(Date.parse(f.kickoff ?? `${f.date}T12:00:00Z`) - t) < 3 * DAY;
  const league = stats.fixtures.filter((f) => f.leagueId === leagueId);
  const found = league.filter((f) => f.homeId === home && f.awayId === away && near(f));
  if (found.length > 1) return fail('ambiguous', 'Aynı takımlar için birden fazla yakın tarihli maç var.');
  const f = found[0];
  if (!f) {
    const reversed = league.some((x) => x.homeId === away && x.awayId === home && near(x));
    return reversed
      ? fail('ambiguous', 'Ev sahibi ve deplasman bilgisi kaynaklar arasında çelişiyor.')
      : fail('none', 'Bu maç istatistik kaynağının fikstüründe bulunamadı.');
  }
  if (f.kickoff && e.timeConfirmed) {
    if (Math.abs(Date.parse(f.kickoff) - t) > KICKOFF_TOLERANCE) return fail('ambiguous', 'Başlama saati kaynaklar arasında uyuşmuyor.');
    return { status: 'matched', reason: 'Lig, takımlar ve başlama saati doğrulandı.', timeVerified: true, fixture: f };
  }
  if (istanbulDate(e.kickoff) !== f.date) return fail('ambiguous', 'Maç tarihi kaynaklar arasında uyuşmuyor.');
  return { status: 'matched', reason: 'Lig, takımlar ve tarih doğrulandı; başlama saati henüz açıklanmadı.', timeVerified: false, fixture: f };
}
