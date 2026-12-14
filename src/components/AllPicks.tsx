import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PICKS, type Group } from '../../shared/picks';
import type { BulletinRow } from '../../shared/types';
import type { Leg } from '../lib/coupon';
import { useDraft } from '../lib/couponFile';
import { pct } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Card, Chip, T } from './ui';

type Tab = Group | 'Oyuncu golü';
const TABS: Tab[] = ['İlk yarı', 'İlk yarı / maç sonucu', 'Kombo', 'Gol sayısı', 'Maç sonucu', 'Çifte şans', 'Karşılıklı gol', 'Takım golleri', 'Yarılar', 'Gol aralığı', 'Skor', 'Oyuncu golü'];
const SORTED: Tab[] = ['İlk yarı / maç sonucu', 'Kombo', 'Skor'];

/** Düşük ihtimalli seçim: oranı yüksek görünse de çoğu zaman yatar. */
const hard = (p: number) => (p < 0.1 ? 'Çok zor' : p < 0.2 ? 'Zor' : undefined);

/** Bütün tahminler; dokunulan seçim kullanıcının kuponuna eklenir. */
export function AllPicks({ row }: { row: BulletinRow }) {
  const c = useTheme();
  const { legs, has, toggle } = useDraft();
  const [tab, setTab] = useState<Tab>('İlk yarı');
  const picks = row.picks ?? {}, players = row.players ?? [];
  const base = { matchId: row.id, kickoff: row.kickoff, home: row.home, away: row.away, league: row.league, ...(row.timeConfirmed ? {} : { noTime: true }) };
  const tabs = TABS.filter((t) => (t === 'Oyuncu golü' ? players.length : PICKS.some((p) => p.group === t && picks[p.id] != null)));
  const items: { label: string; sub?: string; leg: Leg }[] = tab === 'Oyuncu golü'
    ? [...players].sort((a, b) => b.p - a.p).map((x) => ({ label: x.name, sub: `${x.team}, ${x.goals} gol`, leg: { ...base, pick: 'oyuncu', p: x.p, player: x.name } }))
    : PICKS.filter((p) => p.group === tab && picks[p.id] != null).map((p) => ({ label: p.label, sub: hard(picks[p.id]!), leg: { ...base, pick: p.id, p: picks[p.id]! } }));
  if (SORTED.includes(tab)) items.sort((a, b) => b.leg.p - a.leg.p);
  return (
    <Card title="Tüm tahminler" right={legs.length ? <Chip label={`Kuponum (${legs.length})`} on onPress={() => router.push({ pathname: '/kupon', params: { sekme: 'kendi' } })} /> : null}>
      <T kind="sub">{row.stale ? 'Veri eski olduğu için bu yüzdelere güvenmeyin.' : 'Yüzdeler geçmiş sonuçlarla düzeltildi: %70 denen tahminler 10 maçın yaklaşık 7’sinde tuttu. Zor: 5 maçta 1’den az, çok zor: 10 maçta 1’den az tutar. Dokunduğunuz tahmin kuponunuza eklenir.'}</T>
      <View style={s.tabs}>{tabs.map((t) => <Chip key={t} label={t} on={t === tab} onPress={() => setTab(t)} />)}</View>
      <View style={s.grid}>
        {items.slice(0, 24).map(({ label, sub, leg }) => {
          const on = has(leg);
          return (
            <Pressable key={label} onPress={() => toggle(leg)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${label}, ${pct(leg.p)}`}
              style={[s.cell, { backgroundColor: on ? c.accent : c.soft }]}>
              <View style={s.flex}><T kind="strong" color={on ? c.onAccent : c.ink} style={s.label}>{label}</T>{sub ? <T kind="sub" color={on ? c.onAccent : c.sub} numberOfLines={1}>{sub}</T> : null}</View>
              <T kind="strong" color={on ? c.onAccent : c.model}>{leg.p < 0.01 ? '<%1' : pct(leg.p)}</T>
            </Pressable>);
        })}
      </View>
      {tab === 'Oyuncu golü' ? <T kind="sub">Bu sezonki gollere göre. Kadro ve sakatlık bilinmez; bu yüzdeler geçmiş maçlarda sınanmadı.</T> : null}
    </Card>
  );
}
const s = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, flex: { flex: 1 }, label: { fontSize: 14 },
  cell: { flexBasis: '48%', flexGrow: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
});
