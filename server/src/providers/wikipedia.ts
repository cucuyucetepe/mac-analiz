import { normalizeName } from '../text.ts';
import { seasonStart } from './footballData.ts';
import type { StatsProvider, StatsSnapshot } from './types.ts';

// Süper Lig'in güncel sonuçları: İngilizce Wikipedia'daki sonuç tablosu (CC BY-SA 4.0), resmî MediaWiki API'siyle okunur.
const LEAGUE = 'tr.1';

export function parseResults(wikitext: string): { home: string; away: string; hg: number; ag: number }[] {
  const names = new Map<string, string>();
  for (const m of wikitext.matchAll(/\|[ ]*name_([^\s=]+)[ ]*=[ ]*\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]/g)) names.set(m[1]!, m[2]!);
  const out: { home: string; away: string; hg: number; ag: number }[] = [];
  for (const m of wikitext.matchAll(/\|[ ]*match_([^\s_=]+)_([^\s_=]+)[ ]*=[ ]*(\d{1,2})[ ]*[–−-][ ]*(\d{1,2})(?!\d)/g)) {
    const home = names.get(m[1]!), away = names.get(m[2]!);
    if (home && away) out.push({ home, away, hg: Number(m[3]), ag: Number(m[4]) });
  }
  return out;
}

/** Skoru eksik maçları doldurur; takım adı tek bir takıma uymuyorsa o maç atlanır. Eklenen maç sayısını döndürür. */
export function fillResults(s: StatsSnapshot, season: string, wikitext: string, now: Date): number {
  const mine = (x: { leagueId: string; season: string }) => x.leagueId === LEAGUE && x.season === season;
  const ids = new Set([...s.fixtures, ...s.matches].filter(mine).flatMap((x) => [x.homeId, x.awayId]));
  const teamId = (name: string) => {
    const n = normalizeName(name);
    const hit = [...ids].filter((id) => { const t = normalizeName(s.teams.get(id)!.name); return t === n || ` ${t} `.includes(` ${n} `); });
    return hit.length === 1 ? hit[0]! : null;
  };
  const today = now.toISOString().slice(0, 10), yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  let added = 0;
  for (const r of parseResults(wikitext)) {
    const homeId = teamId(r.home), awayId = teamId(r.away);
    const i = s.fixtures.findIndex((f) => mine(f) && f.homeId === homeId && f.awayId === awayId);
    if (i < 0) continue;
    const [f] = s.fixtures.splice(i, 1);
    // Tablo gün bilgisi vermez; programdaki gün kullanılır. Oynanmış maçın günü ileride olamaz.
    s.matches.push({ ...f!, ...(f!.date >= today ? { date: yesterday, kickoff: null } : {}), hg: r.hg, ag: r.ag });
    added++;
  }
  return added;
}

export class WithSuperLig implements StatsProvider {
  private readonly base: StatsProvider;
  constructor(base: StatsProvider) { this.base = base; }

  async load(now = new Date()): Promise<StatsSnapshot> {
    const s = await this.base.load(now);
    // openfootball Süper Lig'de her haftanın maçlarını tek bir güne, saatsiz yazar; asıl gün ve saat bilinmez.
    for (const f of s.fixtures) if (f.leagueId === LEAGUE && !f.kickoff) f.timing = 'hafta';
    const start = seasonStart(now), yy = String((start + 1) % 100).padStart(2, '0');
    try {
      const q = new URLSearchParams({ action: 'parse', page: `${start}–${yy} Süper Lig`, prop: 'wikitext', format: 'json', formatversion: '2', redirects: '1' });
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { 'User-Agent': 'MacAnaliz/1.0 (gunluk tek istek)' }, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = ((await res.json()) as { parse?: { wikitext?: string } }).parse?.wikitext;
      if (!text) throw new Error('sayfa boş');
      const n = fillResults(s, `${start}-${yy}`, text, now);
      console.log(`Süper Lig: Wikipedia'dan ${n} sonuç eklendi`);
      return { ...s, sourceNote: `${s.sourceNote}. Süper Lig'in güncel sonuçları: Wikipedia, "${start}–${yy} Süper Lig" (CC BY-SA 4.0)` };
    } catch (e) {
      console.error(`Süper Lig sonuçları alınamadı: ${(e as Error).message}`);
      return s;
    }
  }
}
