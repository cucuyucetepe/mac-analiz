import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BulletinRow } from '../../shared/types';
import { Center, Chip, DemoTag, Notice, T } from '../components/ui';
import { getBulletin, useLoad } from '../lib/api';
import { applyFilter, EMPTY_FILTER, type Filter } from '../lib/filter';
import { dateTime, dayChip, dayKey, dayTitle, kickoffText, odds, pct, time } from '../lib/format';
import { useTheme } from '../lib/theme';

export default function Bulletin() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { value, error, busy, reload } = useLoad(getBulletin, 'bulten');
  const [filter, setFilter] = useState<Filter>(EMPTY_FILTER);
  const [picker, setPicker] = useState(false);

  const hasOdds = value?.data.sources.some((x) => x.role === 'Oran') ?? true;
  const rows = useMemo(() => value?.data.rows ?? [], [value]);
  const days = useMemo(() => [...new Set(rows.map((r) => dayKey(r.kickoff)))], [rows]);
  const leagues = useMemo(() => {
    const m = new Map<string, { id: string; label: string; n: number }>();
    for (const r of rows) { const x = m.get(r.leagueId); if (x) x.n++; else m.set(r.leagueId, { id: r.leagueId, label: `${r.country} · ${r.league}`, n: 1 }); }
    return [...m.values()].sort((a, b) => a.label.localeCompare(b.label, 'tr'));
  }, [rows]);
  const shown = useMemo(() => applyFilter(rows, filter), [rows, filter]);
  const sections = useMemo(() => {
    const m = new Map<string, BulletinRow[]>();
    for (const r of shown) { const k = dayKey(r.kickoff); if (m.has(k)) m.get(k)!.push(r); else m.set(k, [r]); }
    return [...m].map(([day, data]) => ({ day, data }));
  }, [shown]);

  if (!value) return <SafeAreaView style={[s.fill, { backgroundColor: c.bg }]}><Center busy={busy} text={error ?? undefined} onRetry={busy ? undefined : reload} /></SafeAreaView>;

  const toggleLeague = (id: string) => setFilter((f) => ({ ...f, leagues: f.leagues.includes(id) ? f.leagues.filter((x) => x !== id) : [...f.leagues, id] }));
  const active = filter !== EMPTY_FILTER && (filter.day || filter.leagues.length || filter.query);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[s.fill, { backgroundColor: c.bg }]}>
      <View style={s.header}>
        <T accessibilityRole="header" style={s.h1}>{hasOdds ? 'Bülten' : 'Maçlar'}</T>
        {value.data.demo ? <DemoTag /> : null}
        <View style={s.fill} />
        <Chip label="Kupon" on onPress={() => router.push('/kupon')} />
        <Link href="/puan" asChild><Pressable hitSlop={6} accessibilityRole="link" style={s.linkTap}><T kind="strong" color={c.accent}>Puan</T></Pressable></Link>
        <Link href="/model" asChild><Pressable hitSlop={10} accessibilityRole="link" style={s.linkTap}><T kind="strong" color={c.accent}>Karne</T></Pressable></Link>
      </View>
      <View style={s.searchRow}>
        <TextInput value={filter.query} onChangeText={(query) => setFilter((f) => ({ ...f, query }))} placeholder="Takım ara" placeholderTextColor={c.sub}
          autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" accessibilityLabel="Takım ara" testID="arama"
          style={[s.input, { color: c.ink, backgroundColor: c.card, borderColor: c.line }]} />
        <Chip label={filter.leagues.length ? `Lig (${filter.leagues.length})` : 'Lig'} on={filter.leagues.length > 0} onPress={() => setPicker(true)} hint="Lig filtresi" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.days} contentContainerStyle={s.daysIn}>
        <Chip label="Tüm günler" on={!filter.day} onPress={() => setFilter((f) => ({ ...f, day: null }))} />
        {days.map((d) => <Chip key={d} label={dayChip(d)} hint={dayTitle(d)} on={filter.day === d} onPress={() => setFilter((f) => ({ ...f, day: f.day === d ? null : d }))} />)}
      </ScrollView>

      <SectionList
        sections={sections} keyExtractor={(r) => r.id} stickySectionHeadersEnabled keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
        initialNumToRender={14} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={reload} tintColor={c.accent} />}
        ListHeaderComponent={
          <View style={s.listHead}>
            {value.offline || value.data.notice ? <Notice>{value.offline ? `${dateTime(value.data.generatedAt)} tarihli kayıtlı ${value.data.demo ? 'demo' : 'veriler'} gösteriliyor. ` : ''}{value.data.notice}</Notice> : null}
            <Pressable onPress={() => router.push('/guclu')} accessibilityRole="link" style={({ pressed }) => [s.strong, { backgroundColor: pressed ? c.soft : c.card, borderColor: c.accent }]}>
              <View style={s.fill}><T kind="strong" color={c.accent}>En güçlü tahminler</T><T kind="sub">Olasılığı en yüksek seçimler ve geçmişte ne kadar tuttukları</T></View>
              <T kind="title" color={c.accent}>›</T>
            </Pressable>
            <T kind="sub">{shown.length === rows.length ? `${rows.length} maç` : `${rows.length} maçtan ${shown.length} tanesi`} · Güncelleme: {dateTime(value.data.generatedAt)}</T>
          </View>}
        renderSectionHeader={({ section }) => (
          <View style={[s.sec, { backgroundColor: c.bg, borderColor: c.line }]}>
            <T kind="strong" style={s.fill}>{dayTitle(section.day)}</T>
            {['1', 'X', '2'].map((x) => <T key={x} kind="sub" style={s.oddHead}>{x}</T>)}
          </View>)}
        renderItem={({ item }) => <Row r={item} hasOdds={hasOdds} />}
        ListEmptyComponent={
          <View style={s.empty}>
            <T style={s.emptyText}>{rows.length ? 'Bu filtreye uyan maç yok.' : 'Şu anda gösterilecek maç yok.'}</T>
            {active ? <Chip label="Filtreleri temizle" on onPress={() => setFilter(EMPTY_FILTER)} /> : null}
          </View>}
      />

      <Modal visible={picker} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicker(false)}>
        <View style={[s.fill, { backgroundColor: c.bg, paddingTop: 18, paddingBottom: insets.bottom }]}>
          <View style={s.header}>
            <T kind="title" style={s.fill}>Ligler</T>
            {filter.leagues.length ? <Chip label="Temizle" on={false} onPress={() => setFilter((f) => ({ ...f, leagues: [] }))} /> : null}
            <Chip label="Bitti" on onPress={() => setPicker(false)} />
          </View>
          <FlatList data={leagues} keyExtractor={(l) => l.id} extraData={filter.leagues} renderItem={({ item }) => {
            const on = filter.leagues.includes(item.id);
            return (
              <Pressable onPress={() => toggleLeague(item.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={[s.league, { borderColor: c.line }]}>
                <T kind={on ? 'strong' : 'body'} color={on ? c.accent : c.ink} style={s.fill}>{on ? '✓  ' : ''}{item.label}</T>
                <T kind="sub">{item.n} maç</T>
              </Pressable>);
          }} />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const STATUS = { matched: 'Yeterli veri yok', none: 'İstatistik yok', ambiguous: 'Eşleşme belirsiz' } as const;

function Row({ r, hasOdds }: { r: BulletinRow; hasOdds: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={() => router.push({ pathname: '/mac/[id]', params: { id: r.id } })} accessibilityRole="button"
      accessibilityLabel={`${r.home} – ${r.away}, ${r.league}, ${kickoffText(r).long}`}
      style={({ pressed }) => [s.row, { backgroundColor: pressed ? c.soft : c.card, borderColor: c.line }]}>
      <View style={s.fill}>
        <T kind="sub" numberOfLines={1}>
          <T kind="strong" color={c.ink} style={s.time}>{kickoffText(r).short}</T>  {r.league}
        </T>
        <T kind="strong" numberOfLines={1}>{r.home}</T>
        <T kind="strong" numberOfLines={1}>{r.away}</T>
        <T kind="sub" numberOfLines={1} color={r.hasPrediction && !r.stale ? c.model : c.sub} style={s.status}>{r.hasPrediction ? r.stale ? 'Eski veriyle tahmin' : 'Model tahmini var' : STATUS[r.stats]}</T>
      </View>
      {(['1', 'X', '2'] as const).map((k) => (
        <View key={k} style={[s.odd, { backgroundColor: c.soft }]}><T kind="strong" color={hasOdds ? undefined : c.model} style={s.oddText}>{hasOdds ? odds(r.msOdds?.[k]) : r.msProbs?.[k] != null ? pct(r.msProbs[k]!) : '–'}</T></View>
      ))}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, h1: { fontSize: 30, lineHeight: 38, fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 }, linkTap: { minHeight: 36, justifyContent: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  input: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  days: { flexGrow: 0, flexShrink: 0 }, daysIn: { gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  strong: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  listHead: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 6, gap: 8 },
  sec: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 16, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  oddHead: { width: 50, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  time: { fontSize: 13, fontVariant: ['tabular-nums'] }, status: { fontSize: 12 },
  odd: { width: 50, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, oddText: { fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', gap: 14, padding: 48 }, emptyText: { textAlign: 'center' },
  league: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth },
});
