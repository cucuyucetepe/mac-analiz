import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calibrate, fitPlatt } from '../src/calibration.ts';
import { pickProbs } from '../src/picks.ts';
import { PICKS } from '../../shared/picks.ts';

test('kalibrasyon, az tahmin eden modeli yukarı düzeltir', () => {
  // Model %40 diyor, olay %60 oranında oluyor.
  const rows = Array.from({ length: 1000 }, (_, i) => ({ p: 0.4, y: i < 600 ? 1 : 0 }));
  const [a, b] = fitPlatt(rows);
  const p = 1 / (1 + Math.exp(-(a + b * Math.log(0.4 / 0.6))));
  assert.ok(Math.abs(p - 0.6) < 0.01, String(p));
});

test('düzeltilmiş tahminler birbiriyle tutarlı kalır', () => {
  const freq = Object.fromEntries(PICKS.map((p) => [p.id, 0.3]));
  const raw = pickProbs(2.1, 0.7, -0.06, { share: 0.45, freq }, 0.75);
  const params = Object.fromEntries(PICKS.map((p, i) => [p.id, [((i % 5) - 2) / 10, 1 + (i % 3) / 5] as [number, number]]));
  const c = calibrate(raw, { from: '', to: '', params });
  const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-9, `${x} ${y}`);
  near(c.ms1! + c.msx! + c.ms2!, 1);
  near(c.iy1! + c.iyx! + c.iy2!, 1);
  near(['1', 'X', '2'].flatMap((x) => ['1', 'X', '2'].map((y) => c[`im${x}${y}`]!)).reduce((s, v) => s + v, 0), 1);
  near(c.cs1x!, c.ms1! + c.msx!);
  near(c.u25! + c.a25!, 1);
  near(c.a15!, c.ga0!);
  assert.ok(c.u35! <= c.u25! && c.u25! <= c.u15!);
  assert.ok(c.k1u! <= Math.min(c.ms1!, c.u25!) && c.kim1! <= c.im11!);
  for (const v of Object.values(c)) assert.ok(v >= 0 && v <= 1);
});
