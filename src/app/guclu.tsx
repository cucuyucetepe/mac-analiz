import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Center, Chip, Notice, T } from '../components/ui';
import { getBulletin, getReport, useLoad } from '../lib/api';
import { dayChip, dayKey, kickoffText, pct, shortDate } from '../lib/format';
import { KINDS, MIN_P, strongPicks, type Kind, type Strong } from '../lib/strong';
import { useTheme } from '../lib/theme';

export default function Guclu() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const bulletin = useLoad(getBulletin, 'bulten');
  const report = useLoad(getReport, 'model');
  const [kind, setKind] = useState<Kind>('hepsi');
  const hits = report.value?.data.hits;
  const list = useMemo(() => strongPicks(bulletin.value?.data.rows ?? [], hits?.hits, kind), [bulletin.value, hits, kind]);
  if (!bulletin.value) return <Center busy={bulletin.busy} text={bulletin.error ?? undefined} onRetry={bulletin.busy ? undefined : bulletin.reload} />;
  return (
    <FlatList
      data={list} keyExtractor={(x) => `${x.row.id}:${x.pick}`} initialNumToRender={12}
      contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 24 }]}
      refreshControl={<RefreshControl refreshing={bulletin.busy} onRefresh={() => { void bulletin.reload(); void report.reload(); }} tintColor={c.accent} />}
      ListHeaderComponent={
        <View style={s.head}>
          <T>Bültendeki maçların model olasılığı en az {pct(MIN_P)} olan tahminleri. Her maçtan en fazla iki farklı tür gösterilir.</T>
          {hits ? <T kind="sub">Yanındaki oran, {shortDate(hits.from)} – {shortDate(hits.to)} arasında modelin aynı olasılık aralığında verdiği tahminlerin gerçekte kaçının tuttuğudur. Sıralama ikisinden düşük olana göre yapılır.</T>
            : <T kind="sub">Geçmiş isabet bilgisi yüklenemedi; sıralama yalnızca model olasılığına göre.</T>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {KINDS.map((k) => <Chip key={k.v} label={k.label} on={kind === k.v} onPress={() => setKind(k.v)} />)}
          </ScrollView>
          {bulletin.value.offline ? <Notice>Kayıtlı veriler gösteriliyor; güncel olmayabilir.</Notice> : null}
        </View>}
      renderItem={({ item }) => <Item x={item} />}
      ListEmptyComponent={<T style={s.empty}>Bu türde {pct(MIN_P)} ve üstü tahmin yok.</T>}
      ListFooterComponent={<Notice>Yüksek olasılık da kaybedebilir: %80 diyen 10 tahminden 2'si tutmaz. Kazanç garantisi yoktur; 18 yaş altı bahis oynayamaz.</Notice>}
    />
  );
}

function Item({ x }: { x: Strong }) {
  const c = useTheme();
  const k = kickoffText(x.row);
  const rate = x.past ? x.past.hit / x.past.n : null;
  const past = x.past && rate != null ? `Geçmişte bu aralıkta ${x.past.n} tahminin ${x.past.hit} tanesi tuttu (${pct(rate)}).` : 'Bu aralıkta yeterli geçmiş örnek yok.';
  return (
    <Pressable onPress={() => router.push({ pathname: '/mac/[id]', params: { id: x.row.id } })} accessibilityRole="button"
      accessibilityLabel={`${x.row.home} – ${x.row.away}, ${x.label}, model ${pct(x.p)}. ${past}`}
      style={({ pressed }) => [s.item, { backgroundColor: pressed ? c.soft : c.card, borderColor: c.line }]}>
      <View style={s.fill}>
        <T kind="sub" numberOfLines={1}>{dayChip(dayKey(x.row.kickoff))} {k.short} · {x.row.league}</T>
        <T kind="strong" numberOfLines={1}>{x.row.home} – {x.row.away}</T>
        <T kind="title" color={c.accent}>{x.label}</T>
        <T kind="sub">{past}</T>
      </View>
      <View style={[s.badge, { backgroundColor: c.soft }]}>
        <T kind="title" color={c.model} style={s.num}>{pct(x.p)}</T>
        <T kind="sub">model</T>
        {rate != null ? <><T kind="strong" style={s.num}>{pct(rate)}</T><T kind="sub">geçmiş</T></> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10 }, head: { gap: 8, marginBottom: 4 }, chips: { gap: 8 }, fill: { flex: 1, gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  badge: { width: 64, alignItems: 'center', borderRadius: 10, paddingVertical: 6 }, num: { fontVariant: ['tabular-nums'] },
  empty: { textAlign: 'center', padding: 32 },
});
