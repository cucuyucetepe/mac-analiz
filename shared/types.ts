// Sunucu ile uygulamanın paylaştığı API sözleşmesi. Yalnızca tip içerir.
export type MarketId = 'MS' | 'AU25' | 'KG';
export type SelectionId = '1' | 'X' | '2' | 'ALT' | 'UST' | 'VAR' | 'YOK';
export type Probs = Partial<Record<SelectionId, number>>;

export interface OddsMarket {
  market: MarketId;
  odds: Partial<Record<SelectionId, number>>;
}

export type StatsStatus = 'matched' | 'ambiguous' | 'none';

export interface PlayerPick { name: string; team: string; goals: number; p: number }

export interface BulletinRow {
  id: string;
  kickoff: string; // ISO UTC
  timeConfirmed: boolean;
  /** tahmini: kickoff açıklanan ama kesinleşmemiş saat. hafta: yalnızca maçın oynanacağı hafta belli; kickoff o haftanın günü. */
  timing?: 'tahmini' | 'hafta';
  /** Maçın listeden düşeceği an; yoksa kickoff. */
  until?: string;
  leagueId: string;
  league: string;
  country: string;
  home: string;
  away: string;
  msOdds: Partial<Record<'1' | 'X' | '2', number>> | null;
  /** Modelin maç sonucu olasılıkları; oran yokken listede gösterilir. */
  msProbs: Probs | null;
  stats: StatsStatus;
  hasPrediction: boolean;
  /** Tahmin 21 günden eski sonuçlara dayanıyor. */
  stale: boolean;
  /** Ayrıntılı tahminler: shared/picks.ts kimliği -> olasılık. Eski yayınlarda yoktur. */
  picks?: Record<string, number> | null;
  /** Gol atma ihtimali en yüksek oyuncular. */
  players?: PlayerPick[];
}

export interface SourceInfo {
  role: 'Bülten' | 'Oran' | 'İstatistik';
  name: string;
  updatedAt: string | null;
  demo: boolean;
  note: string;
}

export interface BulletinResponse {
  generatedAt: string;
  demo: boolean;
  notice: string | null;
  sources: SourceInfo[];
  rows: BulletinRow[];
}

export interface PlayedMatch {
  id: string;
  /** İlk yarı skoru [ev, dep]; kaynakta yoksa yok. */
  ht?: [number, number];
  date: string; // YYYY-MM-DD
  competition: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  /** İncelenen takımın ev sahibi olup olmadığı (H2H'de: bu maçın ev sahibi). */
  isHome: boolean;
}

export interface FormSummary {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface TeamForm {
  /** En yeni önce, en çok 10 maç, tüm sahalar. */
  overall: PlayedMatch[];
  /** Ev sahibi için iç saha, deplasman takımı için dış saha; en çok 10 maç. */
  venue: PlayedMatch[];
  last5: FormSummary;
  last10: FormSummary;
  venue10: FormSummary;
}

export interface MarketAnalysis {
  market: MarketId;
  title: string;
  selections: { id: SelectionId; label: string; odds: number | null }[];
  model: Probs | null;
  modelNote: string | null;
  marketProbs: Probs | null;
  marketNote: string | null;
  margin: number | null;
  reasons: string[];
}

export interface MatchDetail {
  row: BulletinRow;
  matching: { status: StatsStatus; reason: string; timeVerified: boolean };
  modelVersion: string;
  predictedAt: string | null;
  dataCutoff: string | null;
  expectedGoals: { home: number; away: number } | null;
  warnings: string[];
  markets: MarketAnalysis[];
  form: { home: TeamForm; away: TeamForm } | null;
  h2h: { matches: PlayedMatch[]; coverage: string } | null;
  oddsUpdatedAt: string | null;
  sources: SourceInfo[];
}

export interface Standing { leagueId: string; league: string; season: string; rows: { team: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }[] }

export interface ModelReportRow {
  market: MarketId;
  title: string;
  n: number;
  brier: number;
  baselineBrier: number;
  maxBrier: number;
}

export interface ModelReport {
  modelVersion: string;
  generatedAt: string;
  from: string;
  to: string;
  evaluated: number;
  skipped: number;
  rows: ModelReportRow[];
  calibration: { market: MarketId; bucket: string; n: number; predicted: number; actual: number }[];
  /** Hazır kuponların geriye dönük sınaması. */
  coupons?: { from: string; to: string; rows: { style: string; legs: number; n: number; hit: number; expected: number }[] } | null;
  live: { pending: number; rows: { market: MarketId; n: number; brier: number }[] };
  /** Tahmin başına olasılık dilimi (alt sınır, yüzde) -> [dilim, maç, tutan]. */
  hits?: { from: string; to: string; hits: Record<string, [number, number, number][]> } | null;
}
