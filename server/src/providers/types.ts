import type { MarketId, OddsMarket } from '../../../shared/types.ts';

export interface StatsTeam { id: string; name: string }
export interface StatsLeague { id: string; name: string; country: string }

export interface StatsFixture {
  id: string;
  leagueId: string;
  season: string;
  /** Yerel takvim günü. */
  date: string;
  /** Kaynak saat vermiyorsa null. */
  kickoff: string | null;
  homeId: string;
  awayId: string;
  /** tahmini: saat açıklandı ama kesinleşmedi. hafta: kaynak yalnızca haftanın gününü veriyor; asıl gün ve saat bilinmiyor. */
  timing?: Timing;
}
export type Timing = 'tahmini' | 'hafta';
export interface StatsMatch extends StatsFixture { hg: number; ag: number;
  /** İlk yarı skoru; kaynakta yoksa tanımsız. */
  ht?: [number, number];
}

export interface StatsSnapshot {
  providerId: string;
  sourceName: string;
  sourceNote: string;
  /** Verinin sunucuya en son alındığı an. */
  updatedAt: string;
  coverage: string;
  leagues: Map<string, StatsLeague>;
  teams: Map<string, StatsTeam>;
  /** teamId -> takımın yer aldığı lig kimlikleri */
  teamLeagues: Map<string, Set<string>>;
  matches: StatsMatch[];
  fixtures: StatsFixture[];
  /** teamId -> bu sezonki golcüler ve takımın bu sezonki golü */
  scorers?: Map<string, { teamGoals: number; players: { name: string; goals: number }[] }>;
}
export interface StatsProvider { load(now?: Date): Promise<StatsSnapshot> }

export interface BulletinEvent {
  id: string;
  leagueId: string;
  league: string;
  country: string;
  kickoff: string;
  timeConfirmed: boolean;
  timing?: Timing;
  /** Maçın listeden düşeceği an; yoksa başlama saati. */
  until?: string;
  home: { id: string; name: string };
  away: { id: string; name: string };
}
export interface BulletinSnapshot {
  sourceName: string;
  sourceNote: string;
  demo: boolean;
  updatedAt: string;
  events: BulletinEvent[];
  mapping: ProviderMapping;
}
export interface BulletinProvider { load(now: Date): Promise<BulletinSnapshot> }

export interface OddsSnapshot {
  sourceName: string;
  sourceNote: string;
  demo: boolean;
  updatedAt: string;
  byEvent: Map<string, { markets: OddsMarket[]; updatedAt: string }>;
}
export interface OddsProvider { load(events: BulletinEvent[], now: Date): Promise<OddsSnapshot> }

/** Bülten sağlayıcısı kimliği -> istatistik sağlayıcısı kimliği. */
export interface ProviderMapping { leagues: Map<string, string>; teams: Map<string, string> }

export const MARKETS: MarketId[] = ['MS', 'AU25', 'KG'];
