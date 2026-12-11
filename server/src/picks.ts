import { PICKS } from '../../shared/picks.ts';
import type { StatsMatch } from './providers/types.ts';

export interface PickBase { share: number | null; freq: Record<string, number> }

/** Ligin geçmişte gerçekleşen sıklıkları ve gollerin ilk yarıda atılan payı. */
export function pickBase(rows: StatsMatch[]): PickBase {
  const ht = rows.filter((m) => m.ht);
  const enough = ht.length >= 40;
  const freq: Record<string, number> = {};
  for (const p of PICKS) {
    if (p.half && !enough) continue;
    const from = p.half ? ht : rows;
    freq[p.id] = from.filter((m) => p.test(m.hg, m.ag, m.ht?.[0] ?? 0, m.ht?.[1] ?? 0)).length / from.length;
  }
  const goals = ht.reduce((s, m) => s + m.hg + m.ag, 0);
  return { share: enough && goals ? ht.reduce((s, m) => s + m.ht![0] + m.ht![1], 0) / goals : null, freq };
}

const pois = (l: number, n: number) => { const a = [Math.exp(-l)]; for (let k = 1; k <= n; k++) a.push((a[k - 1]! * l) / k); return a; };

/** Maç skoru = ilk yarı + ikinci yarı (bağımsız Poisson); düşük skorlarda Dixon-Coles düzeltmesi. */
export function pickProbs(lh: number, la: number, rho: number, base: PickBase, goalBlend: number): Record<string, number> {
  const s = base.share ?? 0.45;
  const F = 5, S = 7;
  const h1 = pois(lh * s, F), a1 = pois(la * s, F), h2 = pois(lh * (1 - s), S), a2 = pois(la * (1 - s), S);
  const sums = new Float64Array(PICKS.length);
  let total = 0;
  for (let i = 0; i <= F; i++) for (let j = 0; j <= F; j++) for (let k = 0; k <= S; k++) for (let l = 0; l <= S; l++) {
    const h = i + k, a = j + l;
    let t = 1;
    if (h === 0 && a === 0) t = 1 - lh * la * rho;
    else if (h === 0 && a === 1) t = 1 + lh * rho;
    else if (h === 1 && a === 0) t = 1 + la * rho;
    else if (h === 1 && a === 1) t = 1 - rho;
    const q = h1[i]! * a1[j]! * h2[k]! * a2[l]! * Math.max(t, 0);
    total += q;
    for (let n = 0; n < PICKS.length; n++) if (PICKS[n]!.test(h, a, i, j)) sums[n]! += q;
  }
  const out: Record<string, number> = {};
  PICKS.forEach((p, n) => {
    const b = base.freq[p.id];
    if (p.half && (base.share == null || b == null)) return;
    const m = sums[n]! / total;
    out[p.id] = p.goal && b != null ? goalBlend * m + (1 - goalBlend) * b : m;
  });
  return out;
}
