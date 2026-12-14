// Tahmin yüzdelerinin geçmiş sonuçlara göre düzeltilmesi (Platt ölçekleme) ve tahminlerin birbiriyle tutarlı kalması.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** p' = σ(a + b·logit p), tahmin türü başına. */
export interface Calibration { from: string; to: string; params: Record<string, [number, number]> }

const FILE = path.join(import.meta.dirname, 'calibration.json');
export const CALIBRATION: Calibration | null = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;

const EPS = 1e-4;
const logit = (p: number) => { const q = Math.min(1 - EPS, Math.max(EPS, p)); return Math.log(q / (1 - q)); };
const sigma = (x: number) => 1 / (1 + Math.exp(-x));

/** Log kaybını en aza indiren (a, b); az veride (0, 1) yönüne hafifçe çekilir. */
export function fitPlatt(rows: { p: number; y: number }[], l2 = 2): [number, number] {
  let a = 0, b = 1;
  for (let it = 0; it < 50; it++) {
    let ga = l2 * a, gb = l2 * (b - 1), haa = l2, hab = 0, hbb = l2;
    for (const { p, y } of rows) {
      const x = logit(p), q = sigma(a + b * x), w = q * (1 - q);
      ga += q - y; gb += (q - y) * x; haa += w; hab += w * x; hbb += w * x * x;
    }
    const det = haa * hbb - hab * hab;
    const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det;
    a -= da; b -= db;
    if (Math.abs(da) + Math.abs(db) < 1e-7) break;
  }
  return [a, b];
}

// Birbirini tamamlayan seçimler: toplamı 1 olur.
const FAMILIES = [['ms1', 'msx', 'ms2'], ['iy1', 'iyx', 'iy2'], ['ga0', 'ga2', 'ga4', 'ga6'],
  ['1', 'X', '2'].flatMap((x) => ['1', 'X', '2'].map((y) => `im${x}${y}`))];
// Bir seçim, onu içeren daha geniş seçimden daha olası olamaz: [dar, geniş...].
const WITHIN: [string, ...string[]][] = [
  ['u25', 'u15'], ['u35', 'u25'], ['iyu15', 'iyu05'], ['e15', 'e05'], ['d15', 'd05'], ['y2u15', 'y2u05'],
  ...['1', 'X', '2'].flatMap((x): [string, ...string[]][] => [[`k${x}u`, `ms${x}`, 'u25'], [`k${x}a`, `ms${x}`, 'a25'], [`k${x}v`, `ms${x}`, 'kgv']]),
  ['k1y', 'ms1', 'kgy'], ['k2y', 'ms2', 'kgy'], ['kvu', 'kgv', 'u25'],
  ...['1x', '12', 'x2'].flatMap((c): [string, ...string[]][] => [[`kc${c}u`, `cs${c}`, 'u15'], [`kc${c}a`, `cs${c}`, 'a35']]),
  ['kiu', 'iyu05', 'u25'], ['ki1', 'iy1', 'u15'], ['ki2', 'iy2', 'u15'], ['kim1', 'im11', 'u25'], ['kim2', 'im22', 'u25'],
  ['iky', 'iyu05', 'y2u05'], ['eky', 'e15'], ['dky', 'd15'], ['iykg', 'iyu15', 'kgv'],
];
const COMPLEMENT: [string, string][] = [['u15', 'a15'], ['u25', 'a25'], ['u35', 'a35'], ['kgv', 'kgy'], ['iyu05', 'iya05'], ['iyu15', 'iya15']];

export function calibrate(raw: Record<string, number>, cal: Calibration | null = CALIBRATION): Record<string, number> {
  if (!cal) return raw;
  const out: Record<string, number> = {};
  for (const [id, p] of Object.entries(raw)) {
    const c = cal.params[id];
    out[id] = c ? sigma(c[0] + c[1] * logit(p)) : p;
  }
  for (const f of FAMILIES) {
    if (!f.every((id) => out[id] != null)) continue;
    const t = f.reduce((s, id) => s + out[id]!, 0);
    for (const id of f) out[id] = out[id]! / t;
  }
  const set = (id: string, v: number) => { if (out[id] != null) out[id] = v; };
  // Çifte şans tek tek değil, maç sonucundan türetilir; böylece iki ekran aynı şeyi söyler.
  if (out.ms1 != null) { set('cs1x', out.ms1 + out.msx!); set('cs12', out.ms1 + out.ms2!); set('csx2', out.msx! + out.ms2!); }
  if (out.iy1 != null) { set('iyc1x', out.iy1 + out.iyx!); set('iyc12', out.iy1 + out.iy2!); set('iycx2', out.iyx! + out.iy2!); }
  if (out.ga0 != null) set('a15', out.ga0), set('u15', 1 - out.ga0);
  for (const [o, u] of COMPLEMENT) if (out[o] != null && out[u] != null) out[u] = 1 - out[o]!;
  for (const [narrow, ...wide] of WITHIN) {
    if (out[narrow] == null) continue;
    for (const w of wide) if (out[w] != null) out[narrow] = Math.min(out[narrow]!, out[w]!);
  }
  for (const [o, u] of COMPLEMENT) if (out[o] != null && out[u] != null) out[u] = 1 - out[o]!;
  return out;
}
