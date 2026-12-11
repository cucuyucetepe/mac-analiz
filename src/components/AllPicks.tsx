import { StyleSheet, View } from 'react-native';
import { PICKS, type Group } from '../../shared/picks';
import { pct } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Card, T } from './ui';

// Maç sonucu, 2.5 ve KG üstteki kartta zaten var.
const SHOWN: Group[] = ['İlk yarı', 'Gol sayısı', 'Takım golleri', 'Çifte şans', 'Yarılar', 'İlk yarı / maç sonucu'];

export function AllPicks({ picks }: { picks: Record<string, number> }) {
  const c = useTheme();
  return (
    <Card title="Diğer tahminler">
      {SHOWN.map((g) => {
        const list = PICKS.filter((p) => p.group === g && picks[p.id] != null && p.id !== 'u25' && p.id !== 'a25');
        if (g === 'İlk yarı / maç sonucu') list.sort((a, b) => picks[b.id]! - picks[a.id]!);
        if (!list.length) return null;
        return (
          <View key={g} style={[s.group, { borderColor: c.line }]}>
            <T kind="strong">{g}</T>
            <View style={s.grid}>
              {list.map((p) => (
                <View key={p.id} style={[s.cell, { backgroundColor: c.soft }]} accessible>
                  <T kind="sub" color={c.ink} style={s.flex}>{p.label}</T><T kind="strong" color={c.model}>{pct(picks[p.id]!)}</T>
                </View>))}
            </View>
          </View>);
      })}
    </Card>
  );
}
const s = StyleSheet.create({
  group: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, flex: { flex: 1 },
  cell: { flexBasis: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
});
