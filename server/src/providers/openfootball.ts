import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { slug } from '../text.ts';
import { localToUtc } from '../time.ts';
import type { StatsFixture, StatsLeague, StatsMatch, StatsProvider, StatsSnapshot } from './types.ts';

export const LEAGUES: Record<string, StatsLeague & { zone: string }> = {
  'tr.1': { id: 'tr.1', name: 'Süper Lig', country: 'Türkiye', zone: 'Europe/Istanbul' },
  'en.1': { id: 'en.1', name: 'Premier Lig', country: 'İngiltere', zone: 'Europe/London' },
  'en.2': { id: 'en.2', name: 'Championship', country: 'İngiltere', zone: 'Europe/London' },
  'es.1': { id: 'es.1', name: 'La Liga', country: 'İspanya', zone: 'Europe/Madrid' },
  'de.1': { id: 'de.1', name: 'Bundesliga', country: 'Almanya', zone: 'Europe/Berlin' },
  'it.1': { id: 'it.1', name: 'Serie A', country: 'İtalya', zone: 'Europe/Rome' },
  'fr.1': { id: 'fr.1', name: 'Ligue 1', country: 'Fransa', zone: 'Europe/Paris' },
  'nl.1': { id: 'nl.1', name: 'Eredivisie', country: 'Hollanda', zone: 'Europe/Amsterdam' },
  'pt.1': { id: 'pt.1', name: 'Primeira Liga', country: 'Portekiz', zone: 'Europe/Lisbon' },
};

// Aynı kulübün kaynakta sezonlara göre değişen adları: ülke -> eski ad -> güncel ad.
// Yalnızca elle doğrulanmış karşılıklar; otomatik benzerlik kullanılmaz.
const ALIASES: Record<string, Record<string, string>> = {
  tr: { 'Atiker Konyaspor': 'Konyaspor', 'Aytemiz Alanyaspor': 'Alanyaspor', 'Kasımpaşa SK': 'Kasımpaşa',
    Kasimpasa: 'Kasımpaşa', 'BB Erzurumspor': 'Erzurumspor FK', Gençlerbirligi: 'Gençlerbirliği',
    Amed: 'Amedspor', Çorum: 'Çorum FK' },
  fr: { 'AS Monaco': 'AS Monaco FC', 'ESTAC Troyes': 'ES Troyes AC', 'Olympique Marseille': 'Olympique de Marseille',
    'Paris Saint-Germain': 'Paris Saint-Germain FC', 'RC Lens': 'Racing Club de Lens',
    'RC Strasbourg': 'RC Strasbourg Alsace', 'Stade Rennais': 'Stade Rennais FC 1901' },
  nl: { 'AZ Alkmaar': 'AZ', 'FC Twente': "FC Twente '65", Feyenoord: 'Feyenoord Rotterdam', 'NEC Nijmegen': 'NEC',
    'PSV Eindhoven': 'PSV', 'SC Cambuur': 'SC Cambuur-Leeuwarden', 'sc Heerenveen': 'SC Heerenveen',
    Vitesse: 'SBV Vitesse', 'Willem II': 'Willem II Tilburg' },
  pt: { Boavista: 'Boavista FC', 'GD Estoril': 'GD Estoril Praia', 'Gil Vicente': 'Gil Vicente FC',
    'SL Benfica': 'Sport Lisboa e Benfica', 'Sporting Braga': 'Sporting Clube de Braga',
    'Sporting CP': 'Sporting Clube de Portugal' },
};

export interface RawRow { date: string; time: string | null; home: string; away: string; score: [number, number] | null; ht?: [number, number] }

export function parseJson(text: string): RawRow[] {
  const data = JSON.parse(text) as { matches: Record<string, unknown>[] };
  return data.matches.filter((m) => !m.status).map((m) => {
    const s = m.score as undefined | number[] | { ft?: number[]; ht?: number[] };
    const ft = Array.isArray(s) ? s : s?.ft;
    const ht = Array.isArray(s) ? undefined : s?.ht;
    return {
      date: String(m.date), time: m.time ? String(m.time).slice(0, 5) : null,
      home: String(m.team1), away: String(m.team2),
      score: ft && ft.length === 2 ? [Number(ft[0]), Number(ft[1])] : null,
      ...(ht && ht.length === 2 ? { ht: [Number(ht[0]), Number(ht[1])] as [number, number] } : {}),
    };
  });
}

const half = (h?: string, a?: string): { ht?: [number, number] } => (h && a ? { ht: [Number(h), Number(a)] } : {});
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** openfootball "Football.txt" biçimi: golcü satırlarını atlar, saat aynı gün içinde devralınır. */
export function parseTxt(text: string, season: string): RawRow[] {
  const startYear = Number(season.slice(0, 4));
  let date: string | null = null;
  let time: string | null = null;
  const rows: RawRow[] = [];
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (!line || /^[#=▪(]/.test(line)) continue;
    const d = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Z][a-z]{2})\s+(\d{1,2})(?:\s+(\d{4}))?$/.exec(line);
    if (d) {
      const month = MONTHS.indexOf(d[1]!) + 1;
      const year = d[3] ? Number(d[3]) : month >= 7 ? startYear : startYear + 1;
      date = `${year}-${String(month).padStart(2, '0')}-${d[2]!.padStart(2, '0')}`;
      time = null;
      continue;
    }
    if (!date) continue;
    const t = /^(\d{1,2}:\d{2})\s+/.exec(line);
    if (t) { time = t[1]!.padStart(5, '0'); line = line.slice(t[0].length); }
    if (/\[[^\]]+\]$/.test(line)) continue; // ertelenen / iptal / hükmen
    const v = /^(.+?)\s+v\s+(.+?)(?:\s+(\d+)-(\d+)(?:\s+\((\d+)-(\d+)\))?)?$/.exec(line);
    const inline = v ? null : /^(.+?)\s{2,}(\d+)-(\d+)(?:\s+\((\d+)-(\d+)\))?\s{2,}([^'()]+)$/.exec(line);
    if (v) rows.push({ date, time, home: v[1]!, away: v[2]!, score: v[3] ? [Number(v[3]), Number(v[4])] : null, ...half(v[5], v[6]) });
    else if (inline) rows.push({ date, time, home: inline[1]!, away: inline[6]!.trim(), score: [Number(inline[2]), Number(inline[3])], ...half(inline[4], inline[5]) });
  }
  return rows;
}

export class OpenFootballProvider implements StatsProvider {
  private readonly dir: string;
  constructor(dir: string) { this.dir = dir; }

  async load(): Promise<StatsSnapshot> {
    const files = (await readdir(this.dir)).filter((f) => /^\d{4}-\d{2}\.[a-z]{2}\.\d\.(json|txt)$/.test(f)).sort();
    const teams: StatsSnapshot['teams'] = new Map();
    const teamLeagues: StatsSnapshot['teamLeagues'] = new Map();
    const matches: StatsMatch[] = [];
    const fixtures: StatsFixture[] = [];
    const seen = new Set<string>();
    for (const f of files) {
      const [season, cc, tier, ext] = f.split('.') as [string, string, string, string];
      const leagueId = `${cc}.${tier}`;
      const league = LEAGUES[leagueId];
      if (!league) continue;
      const full = path.join(this.dir, f);
      const text = await readFile(full, 'utf8');
      const rows = ext === 'json' ? parseJson(text) : parseTxt(text, season);
      const team = (name: string) => {
        const canonical = ALIASES[cc]?.[name] ?? name;
        const id = `of:${cc}:${slug(canonical)}`;
        teams.set(id, { id, name: canonical });
        if (!teamLeagues.has(id)) teamLeagues.set(id, new Set());
        teamLeagues.get(id)!.add(leagueId);
        return id;
      };
      for (const r of rows) {
        const homeId = team(r.home);
        const awayId = team(r.away);
        const base: StatsFixture = {
          id: `of:${leagueId}:${season}:${homeId}:${awayId}`,
          leagueId, season, date: r.date, homeId, awayId,
          kickoff: r.time ? localToUtc(r.date, r.time, league.zone) : null,
        };
        // Play-off'ta aynı eşleşme aynı sezonda yinelenebilir.
        if (seen.has(base.id)) base.id += `:${r.date}`;
        seen.add(base.id);
        if (r.score) matches.push({ ...base, hg: r.score[0], ag: r.score[1], // Kaynak 0-0 biten maçta ilk yarıyı yazmayabiliyor; sonuç yine kesindir.
          ...(r.ht ? { ht: r.ht } : r.score[0] + r.score[1] === 0 ? { ht: [0, 0] as [number, number] } : {}) });
        else fixtures.push(base);
      }
    }
    const meta = JSON.parse(await readFile(path.join(this.dir, 'meta.json'), 'utf8')) as { fetchedAt: string };
    return {
      providerId: 'openfootball', sourceName: 'openfootball',
      sourceNote: 'Kamu malı (CC0) lig sonuçları',
      updatedAt: meta.fetchedAt,
      coverage: '2020-21 sezonundan itibaren lig maçları; kupa ve Avrupa maçları kapsam dışı',
      leagues: new Map(Object.values(LEAGUES).map((l) => [l.id, { id: l.id, name: l.name, country: l.country }])),
      teams, teamLeagues, matches, fixtures,
    };
  }
}
