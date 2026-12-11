import { DatabaseSync } from 'node:sqlite';
import type { MarketId, Probs } from '../../shared/types.ts';
import { brier, outcome } from './brier.ts';

export interface StoredPrediction {
  kind: 'canli' | 'geriye-donuk';
  matchId: string;
  kickoff: string;
  predictedAt: string;
  dataCutoff: string | null;
  modelVersion: string;
  market: MarketId;
  probs: Probs;
}

/** Tahmin günlüğü. Kayıtlar değiştirilmez; yalnızca sonuç sonradan eklenir. */
export class PredictionStore {
  private readonly db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS predictions (
        kind TEXT NOT NULL, match_id TEXT NOT NULL, kickoff TEXT NOT NULL, predicted_at TEXT NOT NULL,
        data_cutoff TEXT NOT NULL, model_version TEXT NOT NULL, market TEXT NOT NULL, probs TEXT NOT NULL,
        home_goals INTEGER, away_goals INTEGER, outcome TEXT, brier REAL, settled_at TEXT,
        UNIQUE (kind, match_id, model_version, market, data_cutoff));
      CREATE INDEX IF NOT EXISTS open_predictions ON predictions (match_id) WHERE outcome IS NULL;`);
  }
  tx(fn: () => void) { this.db.exec('BEGIN'); try { fn(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; } }

  /** Aynı veriyle yinelenen tahmin yeni kayıt açmaz; başlama saatinden sonraki tahmin reddedilir. */
  record(p: StoredPrediction) {
    if (p.predictedAt >= p.kickoff) throw new Error('Maç başladıktan sonra tahmin kaydedilemez');
    this.db.prepare(`INSERT OR IGNORE INTO predictions (kind, match_id, kickoff, predicted_at, data_cutoff, model_version, market, probs)
      VALUES (?,?,?,?,?,?,?,?)`).run(p.kind, p.matchId, p.kickoff, p.predictedAt, p.dataCutoff ?? '', p.modelVersion, p.market, JSON.stringify(p.probs));
  }
  settle(matchId: string, hg: number, ag: number, at: string) {
    const open = this.db.prepare('SELECT rowid AS id, market, probs FROM predictions WHERE match_id=? AND outcome IS NULL').all(matchId) as { id: number; market: MarketId; probs: string }[];
    for (const r of open) {
      const o = outcome(r.market, hg, ag);
      this.db.prepare('UPDATE predictions SET home_goals=?, away_goals=?, outcome=?, brier=?, settled_at=? WHERE rowid=?')
        .run(hg, ag, o, brier(r.market, JSON.parse(r.probs), o), at, r.id);
    }
  }
  openMatchIds(): string[] {
    return this.db.prepare("SELECT DISTINCT match_id AS id FROM predictions WHERE outcome IS NULL AND kind='canli'").all().map((r) => String(r.id));
  }
  /** Maç başına yalnızca başlamadan önceki son tahmin sayılır. */
  summary(kind: StoredPrediction['kind'], version: string): { market: MarketId; n: number; brier: number }[] {
    return this.db.prepare(`SELECT market, COUNT(*) AS n, AVG(brier) AS brier FROM predictions p
      WHERE kind=? AND model_version=? AND outcome IS NOT NULL AND predicted_at =
        (SELECT MAX(predicted_at) FROM predictions q WHERE q.kind=p.kind AND q.match_id=p.match_id AND q.model_version=p.model_version AND q.market=p.market)
      GROUP BY market`).all(kind, version) as never;
  }
  count(): number { return Number(this.db.prepare('SELECT COUNT(*) AS n FROM predictions').get()!.n); }
  all(): Record<string, unknown>[] { return this.db.prepare('SELECT * FROM predictions').all(); }
  /** Kalıcı diski olmayan ortamlarda günlüğü dosyayla taşır. */
  exportLive(): Record<string, unknown>[] { return this.db.prepare("SELECT * FROM predictions WHERE kind='canli'").all(); }
  importLive(rows: Record<string, unknown>[]) {
    const cols = ['kind', 'match_id', 'kickoff', 'predicted_at', 'data_cutoff', 'model_version', 'market', 'probs', 'home_goals', 'away_goals', 'outcome', 'brier', 'settled_at'];
    const st = this.db.prepare(`INSERT OR IGNORE INTO predictions (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
    this.tx(() => { for (const r of rows) st.run(...cols.map((c) => (r[c] ?? null) as string | number | null)); });
  }
  clear(kind: StoredPrediction['kind']) { this.db.prepare('DELETE FROM predictions WHERE kind=?').run(kind); }
  close() { this.db.close(); }
}
