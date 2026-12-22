// En güçlü tahminler: bültendeki her maçın en yüksek olasılıklı seçimleri, geçmişte aynı olasılık diliminde ne kadar tuttuklarıyla.
import { PICK, WEAK, type Group } from '../../shared/picks.ts';
import type { BulletinRow } from '../../shared/types.ts';

export type Kind = 'hepsi' | 'sonuc' | 'gol' | 'iy' | 'kombo';
export const KINDS: { v: Kind; label: string }[] = [
  { v: 'hepsi', label: 'Tümü' }, { v: 'sonuc', label: 'Sonuç' }, { v: 'gol', label: 'Gol' }, { v: 'iy', label: 'İlk yarı' }, { v: 'kombo', label: 'Kombo' },
];
const KIND: Record<Group, Kind | null> = {
  'Maç sonucu': 'sonuc', 'Çifte şans': 'sonuc', 'Gol sayısı': 'gol', 'Karşılıklı gol': 'gol', 'Takım golleri': 'gol', 'Gol aralığı': 'gol',
  'İlk yarı': 'iy', 'Yarılar': 'iy', 'İlk yarı / maç sonucu': 'iy', Kombo: 'kombo', Skor: null,
};
/** Geçmiş: tahmin kimliği -> [dilim alt sınırı (yüzde), maç, tutan]. */
export type Hits = Record<string, [number, number, number][]>;
export interface Past { n: number; hit: number }
export interface Strong { row: BulletinRow; pick: string; label: string; p: number; past: Past | null; kind: Kind }

export const MIN_P = 0.6;
export const MIN_PAST = 30;
const PER_MATCH = 2;

export function pastFor(hits: Hits | undefined, pick: string, p: number): Past | null {
  const lo = Math.min(95, Math.floor(p * 20) * 5);
  const b = hits?.[pick]?.find((x) => x[0] === lo);
  return b && b[1] >= MIN_PAST ? { n: b[1], hit: b[2] } : null;
}

/** Sıralama ölçüsü: geçmiş dilim yeterliyse gerçekleşen oran, yoksa model olasılığı; ikisinden düşüğü. */
const score = (x: Strong) => (x.past ? Math.min(x.p, x.past.hit / x.past.n) : x.p);

export function strongPicks(rows: BulletinRow[], hits: Hits | undefined, kind: Kind = 'hepsi', now = Date.now()): Strong[] {
  const out: Strong[] = [];
  for (const row of rows) {
    if (!row.picks || !row.hasPrediction || row.stale || Date.parse(row.until ?? row.kickoff) <= now) continue;
    const mine: Strong[] = [];
    for (const [pick, p] of Object.entries(row.picks)) {
      const d = PICK[pick], k = d ? KIND[d.group] : null;
      if (!d || !k || WEAK.has(pick) || p < MIN_P || (kind !== 'hepsi' && k !== kind)) continue;
      mine.push({ row, pick, label: d.label, p, past: pastFor(hits, pick, p), kind: k });
    }
    mine.sort((a, b) => score(b) - score(a) || b.p - a.p);
    // Aynı maçtan aynı türde iki seçim (ör. 1.5 Üst ve 2.5 Üst) listeyi doldurmasın.
    const seen = new Set<Group>();
    for (const x of mine) {
      const g = PICK[x.pick]!.group;
      if (seen.has(g)) continue;
      seen.add(g); out.push(x);
      if (seen.size >= PER_MATCH) break;
    }
  }
  return out.sort((a, b) => score(b) - score(a) || b.p - a.p);
}
