// Ayrıntılı tahminler: sunucu olasılığı, uygulama kuponu ve sonucu aynı tanımdan hesaplar.
export type Group = 'Maç sonucu' | 'Çifte şans' | 'Gol sayısı' | 'Karşılıklı gol' | 'Takım golleri' | 'İlk yarı' | 'Yarılar' | 'İlk yarı / maç sonucu';
/** h,a: maç skoru; i,j: ilk yarı skoru. */
type Test = (h: number, a: number, i: number, j: number) => boolean;
export interface PickDef { id: string; group: Group; label: string; half: boolean; goal: boolean; test: Test }

const sign = (x: number, y: number) => (x > y ? '1' : x === y ? 'X' : '2');
const def = (group: Group, id: string, label: string, test: Test, o: { half?: boolean; goal?: boolean } = {}): PickDef =>
  ({ id, group, label, test, half: !!o.half, goal: !!o.goal });
const H = { half: true, goal: true }, G = { goal: true };

export const PICKS: PickDef[] = [
  def('Maç sonucu', 'ms1', 'MS 1', (h, a) => h > a), def('Maç sonucu', 'msx', 'MS X', (h, a) => h === a), def('Maç sonucu', 'ms2', 'MS 2', (h, a) => h < a),
  def('Çifte şans', 'cs1x', '1 veya X', (h, a) => h >= a), def('Çifte şans', 'cs12', '1 veya 2', (h, a) => h !== a), def('Çifte şans', 'csx2', 'X veya 2', (h, a) => h <= a),
  ...[1, 2, 3].flatMap((n) => [
    def('Gol sayısı', `u${n}5`, `${n}.5 Üst`, (h, a) => h + a > n, G), def('Gol sayısı', `a${n}5`, `${n}.5 Alt`, (h, a) => h + a <= n, G)]),
  def('Karşılıklı gol', 'kgv', 'KG Var', (h, a) => h > 0 && a > 0, G), def('Karşılıklı gol', 'kgy', 'KG Yok', (h, a) => h === 0 || a === 0, G),
  def('Takım golleri', 'e05', 'Ev sahibi gol atar', (h) => h > 0, G), def('Takım golleri', 'e15', 'Ev sahibi 1.5 Üst', (h) => h > 1, G),
  def('Takım golleri', 'd05', 'Deplasman gol atar', (_, a) => a > 0, G), def('Takım golleri', 'd15', 'Deplasman 1.5 Üst', (_, a) => a > 1, G),
  def('İlk yarı', 'iy1', 'İlk yarı 1', (_h, _a, i, j) => i > j, H), def('İlk yarı', 'iyx', 'İlk yarı X', (_h, _a, i, j) => i === j, H), def('İlk yarı', 'iy2', 'İlk yarı 2', (_h, _a, i, j) => i < j, H),
  ...[0, 1].flatMap((n) => [
    def('İlk yarı', `iyu${n}5`, `İlk yarı ${n}.5 Üst`, (_h, _a, i, j) => i + j > n, H), def('İlk yarı', `iya${n}5`, `İlk yarı ${n}.5 Alt`, (_h, _a, i, j) => i + j <= n, H)]),
  def('İlk yarı', 'iykg', 'İlk yarı KG Var', (_h, _a, i, j) => i > 0 && j > 0, H),
  def('Yarılar', 'yb', 'İlk yarıda daha çok gol', (h, a, i, j) => 2 * (i + j) > h + a, H), def('Yarılar', 'yi', 'İkinci yarıda daha çok gol', (h, a, i, j) => 2 * (i + j) < h + a, H),
  ...['1', 'X', '2'].flatMap((x) => ['1', 'X', '2'].map((y) =>
    def('İlk yarı / maç sonucu', `im${x}${y}`, `İY ${x} / MS ${y}`, (h, a, i, j) => sign(i, j) === x && sign(h, a) === y, { half: true }))),
];
export const PICK: Record<string, PickDef> = Object.fromEntries(PICKS.map((p) => [p.id, p]));

// Geriye dönük testte lig ortalamasını geçemeyen ya da olasılığı şişen tahminler; gösterilir ama kupona girmez.
export const WEAK = new Set(['kgv', 'kgy', 'iykg', 'yb', 'yi', 'a15', 'a25', 'im1X', 'im12', 'im21', 'im2X', 'imXX']);

/** Maç skoru ve ilk yarı skoru: [ev, dep] veya [ev, dep, iy ev, iy dep]. */
export type Score = [number, number] | [number, number, number, number];
/** Sonuç bilinmiyorsa null. */
export function settle(pickId: string, s: Score | undefined): boolean | null {
  const p = PICK[pickId];
  if (!p || !s || (p.half && s.length < 4)) return null;
  return p.test(s[0], s[1], s[2] ?? 0, s[3] ?? 0);
}
