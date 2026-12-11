import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Center, Chip, Notice, T } from '../components/ui';
import { getStandings, useLoad } from '../lib/api';
import { useTheme } from '../lib/theme';

const COLS = ['O', 'G', 'B', 'M', 'Av', 'P'];

export default function Puan() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { lig } = useLocalSearchParams<{ lig?: string }>();
  const [picked, setPicked] = useState(lig ?? 'tr.1');
  const { value, error, busy, reload } = useLoad(getStandings, 'puan');
  if (!value) return <Center busy={busy} text={error ?? undefined} onRetry={busy ? undefined : reload} />;
  const all = value.data;
  const t = all.find((x) => x.leagueId === picked) ?? all[0];
  if (!t) return <Center busy={false} text="Puan durumu yok." />;
  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 24 }]}>
      {value.offline ? <Notice>Kayıtlı veriler gösteriliyor; güncel olmayabilir.</Notice> : null}
      <View style={s.chips}>{all.map((x) => <Chip key={x.leagueId} label={x.league} on={x.leagueId === t.leagueId} onPress={() => setPicked(x.leagueId)} />)}</View>
      <Card title={`${t.league} ${t.season}`}>
        <View style={s.row}><T kind="sub" style={s.no}>#</T><T kind="sub" style={s.flex}>Takım</T>{COLS.map((x) => <T key={x} kind="sub" style={s.cell}>{x}</T>)}</View>
        {t.rows.map((r, n) => (
          <View key={r.team} accessible accessibilityLabel={`${n + 1}. ${r.team}, ${r.pts} puan, ${r.p} maç`} style={[s.row, s.line, { borderColor: c.line }]}>
            <T kind="sub" style={s.no}>{n + 1}</T>
            <T numberOfLines={1} style={[s.flex, s.small]}>{r.team}</T>
            {[r.p, r.w, r.d, r.l, r.gf - r.ga].map((v, i) => <T key={i} kind="sub" style={s.cell}>{v}</T>)}
            <T kind="strong" style={s.cell}>{r.pts}</T>
          </View>))}
        <T kind="sub">Sonuçlardan hesaplanır; eşitlikte averaja bakılır. Puan silme ve ikili averaj hesaba katılmaz.</T>
      </Card>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { padding: 16, gap: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, flex: { flex: 1 }, small: { fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center' }, line: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 9 },
  no: { width: 24 }, cell: { width: 31, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
