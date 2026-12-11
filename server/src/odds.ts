import type { MarketId, Probs, SelectionId } from '../../shared/types.ts';

export const MARKET_DEFS: Record<MarketId, { title: string; selections: { id: SelectionId; label: string }[] }> = {
  MS: { title: 'Maç Sonucu', selections: [{ id: '1', label: 'MS 1' }, { id: 'X', label: 'Beraberlik' }, { id: '2', label: 'MS 2' }] },
  AU25: { title: '2.5 Gol Alt/Üst', selections: [{ id: 'ALT', label: '2.5 Alt' }, { id: 'UST', label: '2.5 Üst' }] },
  KG: { title: 'Karşılıklı Gol', selections: [{ id: 'VAR', label: 'KG Var' }, { id: 'YOK', label: 'KG Yok' }] },
};

/** Marj temizlenmiş piyasa olasılığı; seçeneklerden biri bile eksikse null. */
export function marketProbabilities(market: MarketId, odds: Partial<Record<SelectionId, number>> | undefined): { probs: Probs; margin: number } | null {
  const ids = MARKET_DEFS[market].selections.map((s) => s.id);
  if (!odds || ids.some((id) => !(Number.isFinite(odds[id]) && odds[id]! > 1))) return null;
  const sum = ids.reduce((t, id) => t + 1 / odds[id]!, 0);
  return { probs: Object.fromEntries(ids.map((id) => [id, 1 / odds[id]! / sum])), margin: sum - 1 };
}
