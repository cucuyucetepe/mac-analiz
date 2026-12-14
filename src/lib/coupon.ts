import { PICK, settle, WEAK, type Group, type Score } from '../../shared/picks.ts';
import type { BulletinRow } from '../../shared/types';
import { dayKey } from './format.ts';

export interface Leg { matchId: string; kickoff: string; home: string; away: string; league: string; pick: string; p: number; /** Oyuncu seçimi: gol atacak oyuncu. */ player?: string; /** Maç saati açıklanmadı. */ noTime?: boolean }
export interface Coupon { id: string; style: StyleId; createdAt: string; legs: Leg[] }
export type StyleId = 'guvenli' | 'dengeli' | 'sonuc' | 'gol' | 'ilkyari' | 'iygol' | 'karisik' | 'iyms' | 'donus' | 'kombo' | 'skor' | 'oyuncu' | 'surpriz' | 'aralik' | 'cokgol' | 'kendi';
export interface Style { id: StyleId; title: string; about: string; legs: number; min: number; max: number; groups: Group[]; perGroup?: number; only?: string[] }

const ALL: Group[] = ['Maç sonucu', 'Çifte şans', 'Gol sayısı', 'Takım golleri', 'İlk yarı'];
export const STYLES: Style[] = [
  { id: 'guvenli', title: 'Güvenli', about: 'Tutma ihtimali en yüksek seçimler; oranı düşük olur.', legs: 3, min: 0.72, max: 0.97, groups: ALL, perGroup: 1 },
  { id: 'dengeli', title: 'Dengeli', about: 'İhtimal ile oran arasında orta yol.', legs: 3, min: 0.55, max: 0.72, groups: ALL },
  { id: 'karisik', title: 'Karışık', about: 'Her maçtan farklı türde seçim.', legs: 4, min: 0.5, max: 0.95, groups: ALL, perGroup: 1 },
  { id: 'ilkyari', title: 'İlk yarı sonucu', about: 'İlk yarıyı kim önde bitirir; çifte şans dahil.', legs: 3, min: 0.4, max: 0.95, groups: ['İlk yarı'], only: ['iy1', 'iyx', 'iy2', 'iyc1x', 'iyc12', 'iycx2'] },
  { id: 'iygol', title: 'İlk yarı gol', about: 'İlk yarıda atılacak gol sayısı.', legs: 3, min: 0.35, max: 0.97, groups: ['İlk yarı'], only: ['iyu05', 'iyu15', 'iya15'] },
  { id: 'gol', title: 'Goller', about: 'Toplam gol ve takım golü seçimleri.', legs: 4, min: 0.55, max: 0.95, groups: ['Gol sayısı', 'Takım golleri'] },
  { id: 'sonuc', title: 'Maç sonucu', about: 'Yalnızca 1, X ve 2.', legs: 3, min: 0.45, max: 1, groups: ['Maç sonucu'] },
  { id: 'iyms', title: 'İY / MS', about: 'İlk yarı ve maç sonucu birlikte; tutması zor.', legs: 2, min: 0.15, max: 1, groups: ['İlk yarı / maç sonucu'] },
  { id: 'donus', title: 'İY / MS ters', about: 'İlk yarı ile maç sonucunun farklı olduğu çok yüksek oranlı seçimler.', legs: 1, min: 0, max: 1, groups: ['İlk yarı / maç sonucu'], only: ['im12', 'im21', 'im1X', 'im2X'] },
  { id: 'aralik', title: 'Gol aralığı', about: 'Maçta kaç gol olur: 0-1, 2-3, 4-5 ya da 6+.', legs: 2, min: 0.2, max: 1, groups: ['Gol aralığı'] },
  { id: 'cokgol', title: '6+ gol', about: 'Gol yağmuru en çok beklenen maç. 6+ gol 100 maçın ancak 5–15’inde çıkar; çoğu zaman yatar.', legs: 1, min: 0.05, max: 1, groups: ['Gol aralığı'], only: ['ga6'] },
  { id: 'kombo', title: 'Kombo', about: 'Aynı maçta iki şart birden: sonuç ve gol.', legs: 3, min: 0.35, max: 0.95, groups: ['Kombo'] },
  { id: 'oyuncu', title: 'Oyuncu', about: 'Gol atması beklenen oyuncular. Kadro ve sakatlık bilinmez; ilk 11’e bakmadan oynamayın.', legs: 2, min: 0.25, max: 1, groups: [] },
  { id: 'skor', title: 'Skor', about: 'Kesin skor; her 10 denemede yaklaşık 1 tutar.', legs: 1, min: 0.08, max: 1, groups: ['Skor'] },
  { id: 'surpriz', title: 'Sürpriz', about: 'Yüksek oranlı, çoğu zaman yatan seçimler.', legs: 3, min: 0.25, max: 0.42, groups: ['Maç sonucu', 'Gol sayısı', 'Takım golleri', 'İlk yarı', 'İlk yarı / maç sonucu', 'Kombo'] },
];
export const STYLE = Object.fromEntries(STYLES.map((s) => [s.id, s])) as Record<StyleId, Style>;
export const styleTitle = (id: StyleId) => (id === 'kendi' ? 'Kendi' : STYLE[id]?.title ?? '');
export const legLabel = (l: Leg) => (l.player ? `${l.player} gol atar` : PICK[l.pick]?.label ?? l.pick);

export type Range = 'bugun' | 'yarin' | 'uc' | 'hafta';
export const RANGES: { v: Range; label: string }[] = [{ v: 'bugun', label: 'Bugün' }, { v: 'yarin', label: 'Yarın' }, { v: 'uc', label: '3 gün' }, { v: 'hafta', label: '7 gün' }];
export function inRange(kickoff: string, range: Range, now: number): boolean {
  if (Date.parse(kickoff) <= now) return false;
  const day = dayKey(kickoff), after = (n: number) => dayKey(now + n * 86_400_000);
  if (range === 'bugun') return day === after(0);
  if (range === 'yarin') return day === after(1);
  return day < after(range === 'uc' ? 3 : 7);
}

/** Aynı tohum aynı kuponu verir. */
function random(seed: number) {
  let t = (seed + 1) * 0x9e3779b9;
  return () => { t = (t + 0x6d2b79f5) | 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

/** Eski veriye dayanan maçlar ve testte zayıf çıkan seçimler kupona girmez; maç başına tek seçim yapılır. */
export function buildCoupon(rows: BulletinRow[], style: Style, o: { range: Range; legs: number; seed: number; now: number }): Leg[] {
  const rnd = random(o.seed);
  const pool: (Leg & { score: number })[] = [];
  for (const r of rows) {
    if (!r.picks || r.stale || !inRange(r.kickoff, o.range, o.now)) continue;
    const add = (pick: string, p: number, player?: string) => pool.push({ matchId: r.id, kickoff: r.kickoff, home: r.home, away: r.away, league: r.league, pick, p, ...(player ? { player } : {}), ...(r.timeConfirmed === false ? { noTime: true } : {}),
      // İlk kupon en yüksek ihtimallilerden, "başka kupon" biraz daha geniş havuzdan gelir.
      score: p * (o.seed ? 1 - rnd() * 0.3 : 1) });
    if (style.id === 'oyuncu') { for (const x of r.players ?? []) if (x.p >= style.min) add('oyuncu', x.p, x.name); continue; }
    for (const [pick, p] of Object.entries(r.picks)) {
      const d = PICK[pick];
      if (!d || WEAK.has(pick) || !style.groups.includes(d.group) || (style.only && !style.only.includes(pick)) || p < style.min || p > style.max) continue;
      add(pick, p);
    }
  }
  pool.sort((a, b) => b.score - a.score || a.matchId.localeCompare(b.matchId));
  const legs: Leg[] = [];
  // Önce çeşitlilik kuralıyla seç; maç yetmezse kuralı gevşet.
  for (const same of [style.perGroup ?? 99, 99]) for (const maxPick of [Math.max(1, Math.ceil(o.legs / 2)), 99]) for (const c of pool) {
    if (legs.length >= o.legs) break;
    if (legs.some((l) => l.matchId === c.matchId)) continue;
    if (legs.filter((l) => l.pick === c.pick).length >= maxPick || legs.filter((l) => PICK[l.pick]?.group === PICK[c.pick]?.group).length >= same) continue;
    const { score: _, ...leg } = c;
    legs.push(leg);
  }
  return legs.sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

/** Farklı maçlar bağımsız kabul edilir. */
export const chance = (legs: Leg[]) => legs.reduce((t, l) => t * l.p, 1);

export type State = 'bekliyor' | 'tuttu' | 'yatti';
export function couponState(legs: Leg[], results: Record<string, Score>): { legs: (boolean | null)[]; state: State } {
  const each = legs.map((l) => settle(l.pick, results[l.matchId]));
  return { legs: each, state: each.includes(false) ? 'yatti' : each.every((x) => x === true) ? 'tuttu' : 'bekliyor' };
}

export function couponText(c: { style: StyleId; legs: Leg[] }, when: (l: Leg) => string): string {
  return [`${styleTitle(c.style)} kupon (Maç Analiz)`, ...c.legs.map((l) => `${when(l)}  ${l.home} – ${l.away}: ${legLabel(l)} (%${Math.round(l.p * 100)})`),
    `Modelin verdiği toplam ihtimal: %${Math.round(chance(c.legs) * 100)}. Tahmindir, kesin değildir.`].join('\n');
}
