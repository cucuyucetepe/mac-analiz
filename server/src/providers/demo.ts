import { createHash } from 'node:crypto';
import { DAY } from '../time.ts';
import type { BulletinEvent, BulletinProvider, BulletinSnapshot, OddsProvider, OddsSnapshot, StatsFixture, StatsSnapshot } from './types.ts';
import type { OddsMarket } from '../../../shared/types.ts';

const hash = (s: string) => createHash('sha1').update(s).digest('hex');
/** Kimlikten türeyen, her çalıştırmada aynı kalan 0-1 arası sayı. */
const rnd = (seed: string) => parseInt(hash(seed).slice(0, 8), 16) / 0xffffffff;
const short = (s: string) => hash(s).slice(0, 10);

export const DEMO_DAYS = Number(process.env.DEMO_GUN ?? 7);

/**
 * Örnek bülten. Fikstürler açık istatistik kaynağından, bülten kimlikleri bu bağdaştırıcıdan gelir;
 * böylece gerçek bir bülten sağlayıcısındaki kimlik eşleştirme akışı aynen çalışır.
 */
export class DemoBulletinProvider implements BulletinProvider {
  private readonly stats: () => StatsSnapshot;
  constructor(stats: () => StatsSnapshot) { this.stats = stats; }

  async load(now: Date): Promise<BulletinSnapshot> {
    const s = this.stats();
    const mapping = { leagues: new Map<string, string>(), teams: new Map<string, string>() };
    // Saati bilinmeyen maç için günün ortası kullanılır ve ekranda "saat belli değil" yazılır.
    const at = (f: StatsFixture) => f.kickoff ?? `${f.date}T12:00:00.000Z`;
    const fixtures = s.fixtures.filter((f) => {
      const t = Date.parse(at(f));
      return t > now.getTime() && t < now.getTime() + DEMO_DAYS * DAY;
    });
    // Kaynağın adı eksik verdiği durumun örneği: "Manchester" iki kulübe de uyar.
    const ambiguous = fixtures.find((f) => /manchester/.test(f.homeId));
    const events: BulletinEvent[] = fixtures.map((f) => {
      const l = s.leagues.get(f.leagueId)!;
      const leagueId = `DL-${short(f.leagueId)}`;
      mapping.leagues.set(leagueId, f.leagueId);
      const side = (id: string, vague: boolean) => {
        const tid = vague ? `DT-?${short(id)}` : `DT-${short(id)}`;
        if (!vague) mapping.teams.set(tid, id);
        return { id: tid, name: vague ? 'Manchester' : s.teams.get(id)!.name };
      };
      return {
        id: `D-${short(f.id)}`, leagueId, league: l.name, country: l.country,
        kickoff: at(f), timeConfirmed: f.kickoff !== null,
        home: side(f.homeId, f === ambiguous), away: side(f.awayId, false),
      };
    });
    // İstatistik kapsamı dışında kalan lig örneği (kurgusal kulüpler).
    const base = Math.floor(now.getTime() / DAY) * DAY + DAY;
    [['Örnek Körfezspor', 'Deneme Yaylaspor'], ['Örnek Çınarspor', 'Deneme Limanspor']].forEach(([h, a], i) => {
      events.push({
        id: `D-ornek-${i}`, leagueId: 'DL-ornek', league: 'Örnek Lig (kurgusal)', country: 'Demo',
        kickoff: new Date(base + 11 * 3600_000 + i * 2 * 3600_000).toISOString(), timeConfirmed: true,
        home: { id: `DT-o${i}h`, name: h! }, away: { id: `DT-o${i}a`, name: a! },
      });
    });
    events.sort((x, y) => x.kickoff.localeCompare(y.kickoff) || x.id.localeCompare(y.id));
    return {
      sourceName: 'Demo bülten', demo: true, events, mapping, updatedAt: now.toISOString(),
      sourceNote: 'Örnek bülten; resmî İddaa bülteni değildir',
    };
  }
}

const price = (p: number, margin: number) => Math.max(1.03, Math.round((1 / (p * margin)) * 100) / 100);

/** Örnek oranlar: yalnızca maç kimliğinden türetilir, modelden ve gerçek piyasadan bağımsızdır. */
export class DemoOddsProvider implements OddsProvider {
  async load(events: BulletinEvent[], now: Date): Promise<OddsSnapshot> {
    const byEvent: OddsSnapshot['byEvent'] = new Map();
    const updatedAt = now.toISOString();
    events.forEach((e, i) => {
      const draw = 0.21 + rnd(e.id + 'x') * 0.08;
      const home = (1 - draw) * (0.28 + rnd(e.id + 'h') * 0.5);
      const over = 0.42 + rnd(e.id + 'o') * 0.2;
      const btts = 0.43 + rnd(e.id + 'b') * 0.16;
      const ms: OddsMarket = { market: 'MS', odds: { '1': price(home, 1.08), X: price(draw, 1.08), '2': price(1 - draw - home, 1.08) } };
      const au: OddsMarket = { market: 'AU25', odds: { ALT: price(1 - over, 1.07), UST: price(over, 1.07) } };
      const kg: OddsMarket = { market: 'KG', odds: { VAR: price(btts, 1.07), YOK: price(1 - btts, 1.07) } };
      // Eksik market senaryoları gerçek hayattaki gibi birkaç maça serpiştirilir.
      if (i % 9 === 4) delete kg.odds.YOK;
      if (i % 11 === 6) delete ms.odds.X;
      byEvent.set(e.id, { updatedAt, markets: i % 13 === 8 ? [ms] : [ms, au, kg] });
    });
    return { sourceName: 'Demo oran', sourceNote: 'Örnek oranlar; gerçek İddaa oranı değildir', demo: true, updatedAt, byEvent };
  }
}
