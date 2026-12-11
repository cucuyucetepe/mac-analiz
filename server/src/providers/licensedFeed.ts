import { readFile } from 'node:fs/promises';
import type { BulletinEvent, BulletinProvider, BulletinSnapshot, OddsProvider, OddsSnapshot, ProviderMapping } from './types.ts';
import { MARKETS } from './types.ts';
import type { OddsMarket, SelectionId } from '../../../shared/types.ts';

// Lisanslı bülten/oran sağlayıcısı için bağdaştırıcı. Beklenen gövdeler:
//  bülten: { updatedAt, events: [{ id, leagueId, league, country, kickoff, home:{id,name}, away:{id,name} }] }
//  oran:   { updatedAt, odds: [{ eventId, updatedAt?, markets: [{ market:'MS'|'AU25'|'KG', odds:{...} }] }] }
async function getJson(url: string, key: string): Promise<any> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Besleme HTTP ${res.status}`);
  return res.json();
}

export function parseBulletin(body: any): BulletinEvent[] {
  if (!Array.isArray(body?.events)) throw new Error('Bülten gövdesi geçersiz: events yok');
  return body.events.map((e: any, i: number) => {
    const ok = e?.id && e.leagueId && e.home?.id && e.home?.name && e.away?.id && e.away?.name && !Number.isNaN(Date.parse(e.kickoff));
    if (!ok) throw new Error(`Bülten kaydı geçersiz (sıra ${i})`);
    return {
      id: String(e.id), leagueId: String(e.leagueId), league: String(e.league ?? ''), country: String(e.country ?? ''),
      kickoff: new Date(e.kickoff).toISOString(), timeConfirmed: e.timeConfirmed !== false,
      home: { id: String(e.home.id), name: String(e.home.name) }, away: { id: String(e.away.id), name: String(e.away.name) },
    };
  });
}

export function parseOdds(body: any): OddsSnapshot['byEvent'] {
  const out: OddsSnapshot['byEvent'] = new Map();
  for (const o of body?.odds ?? []) {
    const markets: OddsMarket[] = [];
    for (const m of o.markets ?? []) {
      if (!MARKETS.includes(m.market)) continue;
      const odds: OddsMarket['odds'] = {};
      // 1.00 ve altı oran kapalı seçenek demektir.
      for (const [k, v] of Object.entries(m.odds ?? {})) if (typeof v === 'number' && v > 1) odds[k as SelectionId] = v;
      markets.push({ market: m.market, odds });
    }
    out.set(String(o.eventId), { markets, updatedAt: new Date(o.updatedAt ?? body.updatedAt).toISOString() });
  }
  return out;
}

export async function loadMapping(file: string): Promise<ProviderMapping> {
  const j = JSON.parse(await readFile(file, 'utf8'));
  return { leagues: new Map(Object.entries(j.leagues ?? {})), teams: new Map(Object.entries(j.teams ?? {})) };
}

export class LicensedBulletinProvider implements BulletinProvider {
  private readonly o: { name: string; url: string; key: string; mappingFile: string };
  constructor(o: { name: string; url: string; key: string; mappingFile: string }) { this.o = o; }
  async load(): Promise<BulletinSnapshot> {
    const body = await getJson(this.o.url, this.o.key);
    return {
      sourceName: this.o.name, sourceNote: 'Lisanslı besleme', demo: false,
      updatedAt: new Date(body.updatedAt).toISOString(), events: parseBulletin(body),
      mapping: await loadMapping(this.o.mappingFile),
    };
  }
}

export class LicensedOddsProvider implements OddsProvider {
  private readonly o: { name: string; url: string; key: string };
  constructor(o: { name: string; url: string; key: string }) { this.o = o; }
  async load(): Promise<OddsSnapshot> {
    const body = await getJson(this.o.url, this.o.key);
    return { sourceName: this.o.name, sourceNote: 'Lisanslı besleme', demo: false,
      updatedAt: new Date(body.updatedAt).toISOString(), byEvent: parseOdds(body) };
  }
}
