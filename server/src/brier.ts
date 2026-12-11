import type { MarketId, Probs, SelectionId } from '../../shared/types.ts';

export function outcome(market: MarketId, hg: number, ag: number): SelectionId {
  if (market === 'MS') return hg > ag ? '1' : hg === ag ? 'X' : '2';
  if (market === 'AU25') return hg + ag > 2.5 ? 'UST' : 'ALT';
  return hg > 0 && ag > 0 ? 'VAR' : 'YOK';
}
/** MS: üç seçeneğin kare hataları toplamı (0-2). İkili marketler: tek olayın kare hatası (0-1). */
export function brier(market: MarketId, probs: Probs, actual: SelectionId): number {
  const sq = Object.entries(probs).map(([k, v]) => (v! - (k === actual ? 1 : 0)) ** 2);
  const sum = sq.reduce((a, b) => a + b, 0);
  return market === 'MS' ? sum : sum / 2;
}
