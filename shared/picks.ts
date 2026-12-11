// Ayrıntılı tahminler: sunucu olasılığı, uygulama kuponu ve sonucu aynı tanımdan hesaplar.
export type Group = 'Maç sonucu' | 'Çifte şans' | 'Gol sayısı' | 'Karşılıklı gol' | 'Takım golleri' | 'İlk yarı' | 'Yarılar' | 'İlk yarı / maç sonucu' | 'Kombo' | 'Gol aralığı' | 'Skor';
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
  ...([['1x', '1 veya X'], ['12', '1 veya 2'], ['x2', 'X veya 2']] as const).map(([k, l]) =>
    def('İlk yarı', `iyc${k}`, `İlk yarı ${l}`, (_h, _a, i, j) => (k === '1x' ? i >= j : k === '12' ? i !== j : i <= j), { half: true })),
  def('Yarılar', 'y2u05', 'İkinci yarı 0.5 Üst', (h, a, i, j) => h + a - i - j > 0, H), def('Yarılar', 'y2u15', 'İkinci yarı 1.5 Üst', (h, a, i, j) => h + a - i - j > 1, H),
  def('Yarılar', 'iky', 'İki yarıda da gol olur', (h, a, i, j) => i + j > 0 && h + a > i + j, H),
  def('Yarılar', 'eky', 'Ev sahibi iki yarıda da atar', (h, _a, i) => i > 0 && h > i, H), def('Yarılar', 'dky', 'Deplasman iki yarıda da atar', (_h, a, _i, j) => j > 0 && a > j, H),
  ...([['0-1', 0, 1], ['2-3', 2, 3], ['4-5', 4, 5], ['6+', 6, 99]] as const).map(([l, lo, hi]) => def('Gol aralığı', `ga${lo}`, `${l} gol`, (h, a) => h + a >= lo && h + a <= hi, G)),
  ...['1', 'X', '2'].flatMap((x) => [
    def('Kombo', `k${x}u`, `MS ${x} ve 2.5 Üst`, (h, a) => sign(h, a) === x && h + a > 2), def('Kombo', `k${x}a`, `MS ${x} ve 2.5 Alt`, (h, a) => sign(h, a) === x && h + a <= 2),
    def('Kombo', `k${x}v`, `MS ${x} ve KG Var`, (h, a) => sign(h, a) === x && h > 0 && a > 0)]),
  def('Kombo', 'k1y', 'MS 1 ve KG Yok', (h, a) => h > 0 && a === 0), def('Kombo', 'k2y', 'MS 2 ve KG Yok', (h, a) => a > 0 && h === 0),
  def('Kombo', 'kvu', 'KG Var ve 2.5 Üst', (h, a) => h > 0 && a > 0 && h + a > 2),
  ...([['1x', '1 veya X'], ['12', '1 veya 2'], ['x2', 'X veya 2']] as const).flatMap(([k, l]) => {
    const ok = (h: number, a: number) => (k === '1x' ? h >= a : k === '12' ? h !== a : h <= a);
    return [def('Kombo', `kc${k}u`, `${l}, 1.5 Üst`, (h, a) => ok(h, a) && h + a > 1), def('Kombo', `kc${k}a`, `${l}, 3.5 Alt`, (h, a) => ok(h, a) && h + a <= 3)];
  }),
  def('Kombo', 'kiu', 'İlk yarı 0.5 Üst ve 2.5 Üst', (h, a, i, j) => i + j > 0 && h + a > 2, { half: true }),
  def('Kombo', 'ki1', 'İlk yarı 1 ve maç 1.5 Üst', (h, a, i, j) => i > j && h + a > 1, { half: true }), def('Kombo', 'ki2', 'İlk yarı 2 ve maç 1.5 Üst', (h, a, i, j) => i < j && h + a > 1, { half: true }),
  def('Kombo', 'kim1', 'İY 1 / MS 1 ve 2.5 Üst', (h, a, i, j) => i > j && h > a && h + a > 2, { half: true }), def('Kombo', 'kim2', 'İY 2 / MS 2 ve 2.5 Üst', (h, a, i, j) => i < j && h < a && h + a > 2, { half: true }),
  ...[0, 1, 2, 3, 4].flatMap((x) => [0, 1, 2, 3, 4].filter((y) => x + y < 6).map((y) => def('Skor', `s${x}${y}`, `Skor ${x}-${y}`, (h, a) => h === x && a === y))),
];
export const PICK: Record<string, PickDef> = Object.fromEntries(PICKS.map((p) => [p.id, p]));

// Geriye dönük testte lig ortalamasını geçemeyen ya da olasılığı şişen tahminler; gösterilir ama kupona girmez.
export const WEAK = new Set(['kgv', 'kgy', 'iykg', 'yb', 'yi', 'a15', 'a25', 'ga0', 'y2u05', 'kXu', 'kvu', 'kiu', 's00', 's22']);

/** Maç skoru ve ilk yarı skoru: [ev, dep] veya [ev, dep, iy ev, iy dep]. */
export type Score = [number, number] | [number, number, number, number];
/** Sonuç bilinmiyorsa null. */
export function settle(pickId: string, s: Score | undefined): boolean | null {
  const p = PICK[pickId];
  if (!p || !s || (p.half && s.length < 4)) return null;
  return p.test(s[0], s[1], s[2] ?? 0, s[3] ?? 0);
}
