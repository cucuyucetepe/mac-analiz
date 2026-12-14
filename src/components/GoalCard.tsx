import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PlayedMatch, TeamForm } from '../../shared/types';
import { num } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Card, Segment, T } from './ui';

type Range = '10' | 'saha';
/** Takımın gözünden: attığı, yediği, ilk yarıda attığı ve yediği. */
const side = (m: PlayedMatch) => {
  const [f, a] = m.isHome ? [m.hg, m.ag] : [m.ag, m.hg];
  const [hf, ha] = m.ht ? (m.isHome ? m.ht : [m.ht[1], m.ht[0]]) : [null, null];
  return { f, a, hf, ha };
};
interface Row { label: string; test: (x: ReturnType<typeof side>) => boolean | null }
const ROWS: Row[] = [
  { label: 'Gol attı', test: (x) => x.f > 0 },
  { label: 'Gol yemedi', test: (x) => x.a === 0 },
  { label: 'Karşılıklı gol', test: (x) => x.f > 0 && x.a > 0 },
  { label: '1.5 Üst', test: (x) => x.f + x.a > 1 },
  { label: '2.5 Üst', test: (x) => x.f + x.a > 2 },
  { label: '3.5 Üst', test: (x) => x.f + x.a > 3 },
  { label: 'İlk yarıda gol oldu', test: (x) => (x.hf == null ? null : x.hf + x.ha! > 0) },
  { label: 'İlk yarıda gol attı', test: (x) => (x.hf == null ? null : x.hf > 0) },
  { label: 'İlk yarı 1.5 Üst', test: (x) => (x.hf == null ? null : x.hf + x.ha! > 1) },
  { label: 'İkinci yarıda gol oldu', test: (x) => (x.hf == null ? null : x.f + x.a - x.hf - x.ha! > 0) },
  { label: 'İkinci yarıda daha çok gol', test: (x) => (x.hf == null ? null : x.f + x.a > 2 * (x.hf + x.ha!)) },
];

function stats(list: PlayedMatch[]) {
  const xs = list.map(side);
  const half = xs.filter((x) => x.hf != null);
  const avg = (v: number[]) => (v.length ? v.reduce((s, y) => s + y, 0) / v.length : null);
  return {
    n: xs.length,
    rows: ROWS.map((r) => { const t = xs.map(r.test).filter((v) => v != null); return { k: t.filter(Boolean).length, n: t.length }; }),
    att: avg(xs.map((x) => x.f)), con: avg(xs.map((x) => x.a)),
    att1: avg(half.map((x) => x.hf!)), con1: avg(half.map((x) => x.ha!)),
  };
}

/** Son maçlarda gollerin dağılımı: kaç maçta oldu, sayı olarak. */
export function GoalCard({ home, away, form }: { home: string; away: string; form: { home: TeamForm; away: TeamForm } }) {
  const c = useTheme();
  const [range, setRange] = useState<Range>('10');
  const h = stats(range === '10' ? form.home.overall : form.home.venue), a = stats(range === '10' ? form.away.overall : form.away.venue);
  if (!h.n || !a.n) return null;
  const cell = (x: { k: number; n: number }) => (x.n ? `${x.k}/${x.n}` : '–');
  const color = (x: { k: number; n: number }) => (!x.n ? c.sub : x.k / x.n >= 0.7 ? c.win : x.k / x.n <= 0.3 ? c.loss : c.ink);
  return (
    <Card title="Gol analizi">
      <Segment value={range} onChange={setRange} options={[{ v: '10', label: 'Son 10 maç' }, { v: 'saha', label: 'İç / dış saha' }]} />
      <View style={s.row}>
        <T kind="sub" style={s.label}> </T>
        <T kind="strong" style={s.num} numberOfLines={1}>{home}</T>
        <T kind="strong" style={s.num} numberOfLines={1}>{away}</T>
      </View>
      {ROWS.map((r, i) => (
        <View key={r.label} style={[s.row, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }]}>
          <T style={s.label}>{r.label}</T>
          <T kind="strong" color={color(h.rows[i]!)} style={s.num}>{cell(h.rows[i]!)}</T>
          <T kind="strong" color={color(a.rows[i]!)} style={s.num}>{cell(a.rows[i]!)}</T>
        </View>
      ))}
      {([['Maç başı attığı', h.att, a.att], ['Maç başı yediği', h.con, a.con], ['İlk yarıda attığı', h.att1, a.att1], ['İlk yarıda yediği', h.con1, a.con1]] as const).map(([l, x, y]) => (
        <View key={l} style={[s.row, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }]}>
          <T style={s.label}>{l}</T>
          <T kind="strong" style={s.num}>{x == null ? '–' : num(x)}</T>
          <T kind="strong" style={s.num}>{y == null ? '–' : num(y)}</T>
        </View>
      ))}
      <T kind="sub">"7/10": son 10 maçın 7'sinde oldu. Geçmiş sayılardır; tahmin yüzdeleri yukarıdaki modelden gelir.</T>
    </Card>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 30, gap: 8, paddingTop: 4 },
  label: { flex: 1.4, fontSize: 14 }, num: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'], fontSize: 14 },
});
