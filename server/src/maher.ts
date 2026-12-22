// Rakip gücüne göre düzeltilmiş hücum/savunma: ağırlıklı Poisson modelinin yinelemeli çözümü (Maher yöntemi).
// Bir takımın attığı gol, karşılaştığı savunmaların gücüne bölünür; zayıf rakiplere atılan goller daha az sayılır.
import type { StatsMatch } from './providers/types.ts';

const DAY = 86_400_000;
export interface MaherFit { mh: number; ma: number; att: Map<string, number>; def: Map<string, number>; n: Map<string, number> }
export interface MaherRow { m: StatsMatch; known: number }

export function fitMaher(rows: MaherRow[], at: number, halfLifeDays: number, prior: number, iters = 8): MaherFit | null {
  const use = rows.filter((r) => r.known <= at);
  if (use.length < 40) return null;
  const w = use.map((r) => 0.5 ** ((at - r.known) / DAY / halfLifeDays));
  let W = 0, H = 0, A = 0;
  use.forEach((r, i) => { W += w[i]!; H += w[i]! * r.m.hg; A += w[i]! * r.m.ag; });
  const mh = H / W, ma = A / W, mu = (mh + ma) / 2;
  const att = new Map<string, number>(), def = new Map<string, number>(), n = new Map<string, number>();
  for (const r of use) for (const t of [r.m.homeId, r.m.awayId]) { att.set(t, 1); def.set(t, 1); n.set(t, (n.get(t) ?? 0) + 1); }
  const P = prior * mu;
  for (let k = 0; k < iters; k++) {
    const aN = new Map<string, number>(), aD = new Map<string, number>(), dN = new Map<string, number>(), dD = new Map<string, number>();
    const add = (m: Map<string, number>, t: string, v: number) => m.set(t, (m.get(t) ?? 0) + v);
    use.forEach((r, i) => {
      const x = w[i]!, h = r.m.homeId, a = r.m.awayId, hg = Math.min(r.m.hg, 6), ag = Math.min(r.m.ag, 6);
      add(aN, h, x * hg); add(aD, h, x * mh * def.get(a)!); add(aN, a, x * ag); add(aD, a, x * ma * def.get(h)!);
      add(dN, h, x * ag); add(dD, h, x * ma * att.get(a)!); add(dN, a, x * hg); add(dD, a, x * mh * att.get(h)!);
    });
    for (const t of att.keys()) {
      att.set(t, (aN.get(t)! + P) / (aD.get(t)! + P));
      def.set(t, (dN.get(t)! + P) / (dD.get(t)! + P));
    }
    // Ortalama takım 1 kalsın.
    for (const m of [att, def]) { let g = 0; for (const v of m.values()) g += Math.log(v); g = Math.exp(g / m.size); for (const [t, v] of m) m.set(t, v / g); }
  }
  return { mh, ma, att, def, n };
}
