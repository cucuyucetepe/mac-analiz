import type { MarketId, SelectionId } from '../../shared/types';

/** Kullanıcının yazdığı oranlar; yazıldığı gibi saklanır ("1,85"). */
export type OddsText = Partial<Record<SelectionId, string>>;
export interface SavedMatch { kickoff: string; markets: Partial<Record<MarketId, OddsText>> }
export type Saved = Record<string, SavedMatch>;

export function parseOdds(text: string | undefined): number | null {
  const t = (text ?? '').trim().replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  return n > 1 && n <= 1000 ? n : null;
}
export function toOdds(text: OddsText | undefined): Partial<Record<SelectionId, number>> {
  return Object.fromEntries(Object.entries(text ?? {}).map(([k, v]) => [k, parseOdds(v)]).filter(([, v]) => v != null));
}
/** Bir haftadan eski maçların oranları silinir. */
export function prune(saved: Saved, now: number): Saved {
  return Object.fromEntries(Object.entries(saved).filter(([, m]) => Date.parse(m.kickoff) > now - 7 * 86_400_000));
}
export function setOdds(saved: Saved, id: string, kickoff: string, market: MarketId, sel: SelectionId, text: string): Saved {
  const old = saved[id]?.markets ?? {};
  const row: OddsText = { ...old[market], [sel]: text };
  if (!text.trim()) delete row[sel];
  return { ...saved, [id]: { kickoff, markets: { ...old, [market]: row } } };
}
