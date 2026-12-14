import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { marketProbabilities } from '../../../shared/odds';
import type { FormSummary, MarketAnalysis, MatchDetail, PlayedMatch, SelectionId, TeamForm } from '../../../shared/types';
import { AllPicks } from '../../components/AllPicks';
import { GoalCard } from '../../components/GoalCard';
import { Sources } from '../../components/Sources';
import { Card, Center, DemoTag, Notice, Segment, T } from '../../components/ui';
import { getMatch, useLoad } from '../../lib/api';
import { dateTime, dayKey, dayTitle, num, odds, pct, shortDate, time } from '../../lib/format';
import { useUserOdds } from '../../lib/oddsFile';
import { useTheme } from '../../lib/theme';
import { parseOdds, toOdds, type OddsText } from '../../lib/userOdds';

export default function Match() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { value, error, busy, reload } = useLoad(() => getMatch(id), id);
  if (!value) return <Center busy={busy} text={error ?? undefined} onRetry={busy ? undefined : reload} />;
  const d = value.data;
  const r = d.row;
  const hasOdds = d.sources.some((x) => x.role === 'Oran');
  const oddsDemo = d.sources.some((x) => x.role === 'Oran' && x.demo);
  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 24 }]} refreshControl={<RefreshControl refreshing={busy} onRefresh={reload} tintColor={c.accent} />}>
      <View style={s.hero}>
        <T kind="sub">{r.country} · {r.league}</T>
        <T accessibilityRole="header" style={s.team}>{r.home}</T>
        <T style={s.team}>{r.away}</T>
        <T kind="sub">{dayTitle(dayKey(r.kickoff))}, {r.timeConfirmed ? time(r.kickoff) : 'saat belli değil'}</T>
      </View>
      {value.offline ? <Notice>Kayıtlı veriler gösteriliyor; sonradan oynanan maçları içermez.</Notice> : null}
      {d.matching.status !== 'matched' ? <Notice>{d.matching.status === 'ambiguous' ? 'Eşleşme belirsiz' : 'İstatistik yok'}: {d.matching.reason}</Notice> : null}
      {d.warnings.map((w) => <Notice key={w}>{w}</Notice>)}

      <Card title={hasOdds ? 'Oranlar ve olasılıklar' : 'Tahminler ve oranlar'} right={oddsDemo ? <DemoTag /> : null}>
        {hasOdds ? <View style={s.legend}>
          <Legend color={c.model} label="Model" /><Legend color={c.market} label="Piyasa (orandan)" />
        </View> : null}
        {hasOdds ? d.markets.map((m, i) => <Market key={m.market} m={m} first={i === 0} hasOdds />) : <UserMarkets key={r.id} d={d} />}
        {hasOdds ? <T kind="sub">Oran güncellemesi: {dateTime(d.oddsUpdatedAt)}</T> : null}
      </Card>

      {r.picks ? <AllPicks row={r} /> : null}

      {d.form ? <GoalCard home={r.home} away={r.away} form={d.form} /> : null}

      <FormCard d={d} />

      <Card title="Aralarındaki son 5 maç">
        {!d.h2h ? <T kind="sub">Yeterli veri yok. {d.matching.reason}</T> : (
          <>
            {d.h2h.matches.length === 0 ? <T>Kayıtlı karşılaşma bulunamadı.</T> : d.h2h.matches.map((m) => <H2HRow key={m.id} m={m} />)}
            <T kind="sub">{d.h2h.coverage} İlk yazılan takım ev sahibidir.</T>
          </>)}
      </Card>

      <Sources sources={d.sources} footer={`Model ${d.modelVersion}. ${d.predictedAt ? `Tahmin: ${dateTime(d.predictedAt)}. Kullanılan son sonuç: ${d.dataCutoff ? shortDate(dayKey(d.dataCutoff)) : 'yok'}.` : 'Bu maç için tahmin üretilmedi.'}`} />
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <View style={s.legendItem}><View style={[s.dot, { backgroundColor: color }]} /><T kind="sub">{label}</T></View>;
}

/** Oran kaynağı yokken: kullanıcı oranı kendisi yazar, yüzdesi modelle yan yana gösterilir. */
function UserMarkets({ d }: { d: MatchDetail }) {
  const c = useTheme();
  const { odds: mine, set, failed } = useUserOdds(d.row.id, d.row.kickoff);
  return (
    <>
      <T kind="sub">Gördüğünüz oranları sağdaki kutulara yazın; yüzdesi modelle yan yana çıkar. Oranlar yalnızca bu telefonda kalır.</T>
      <View style={s.legend}>
        <Legend color={c.model} label="Model" /><Legend color={c.market} label="Girdiğiniz oran" />
      </View>
      {failed ? <Notice>Oranlar kaydedilemedi; uygulama kapanınca silinir.</Notice> : null}
      {d.markets.map((m, i) => {
        const text = mine[m.market];
        return <Market key={m.market} first={i === 0} hasOdds={false} text={text} onOdds={(sel, t) => set(m.market, sel, t)}
          m={{ ...m, marketProbs: marketProbabilities(m.market, toOdds(text))?.probs ?? null }} />;
      })}
    </>
  );
}

function Market({ m, first, hasOdds, text, onOdds }: { m: MarketAnalysis; first: boolean; hasOdds: boolean; text?: OddsText; onOdds?: (sel: SelectionId, t: string) => void }) {
  const c = useTheme();
  const typed = Object.values(text ?? {});
  const bad = typed.some((t) => parseOdds(t) == null);
  return (
    <View style={[s.market, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingTop: 12 }]}>
      <T kind="strong">{m.title}</T>
      {m.selections.map((x) => {
        const mp = m.model?.[x.id], kp = m.marketProbs?.[x.id];
        return (
          <View key={x.id} style={s.sel} accessible={hasOdds}
            accessibilityLabel={`${x.label}. ${hasOdds ? `Oran ${x.odds ?? 'yok'}. ` : ''}${mp != null ? `Model ${pct(mp)}. ` : ''}${kp != null ? `Piyasa ${pct(kp)}.` : ''}`}>
            <T style={s.selLabel}>{x.label}</T>
            <View style={s.bars}><Bar p={mp} color={c.model} />{hasOdds || m.marketProbs ? <Bar p={kp} color={c.market} /> : null}</View>
            {onOdds ? <TextInput value={text?.[x.id] ?? ''} onChangeText={(t) => onOdds(x.id, t)} keyboardType="decimal-pad" maxLength={7}
              placeholder="Oran" placeholderTextColor={c.sub} accessibilityLabel={`${x.label} oranı`} selectTextOnFocus
              style={[s.odd, s.oddInput, { color: c.ink, backgroundColor: c.soft, borderColor: text?.[x.id] && parseOdds(text[x.id]) == null ? c.loss : c.line }]} /> : null}
            {hasOdds ? <View style={[s.odd, { backgroundColor: c.soft }]}><T kind="strong" style={s.tab}>{odds(x.odds)}</T></View> : null}
          </View>);
      })}
      {bad ? <T kind="sub" color={c.loss}>Oranı 1,85 gibi yazın; 1’den büyük olmalı.</T>
        : typed.length && !m.marketProbs ? <T kind="sub">Yüzde için bu bölümdeki tüm oranları yazın.</T> : null}
      {m.modelNote ? <T kind="sub">Model: {m.modelNote}</T> : null}
      {hasOdds && m.marketNote ? <T kind="sub">Piyasa: {m.marketNote}</T> : null}
      {m.reasons.map((t) => <T key={t} kind="sub" color={c.ink}>{t}</T>)}
    </View>
  );
}

function Bar({ p, color }: { p: number | undefined; color: string }) {
  const c = useTheme();
  return (
    <View style={s.barRow}>
      <View style={[s.track, { backgroundColor: c.track }]}>{p != null ? <View style={[s.fillBar, { width: `${p * 100}%`, backgroundColor: color }]} /> : null}</View>
      <T kind="strong" color={p != null ? color : c.sub} style={s.pct}>{p != null ? pct(p) : '–'}</T>
    </View>
  );
}

type View_ = '5' | '10' | 'saha';
function FormCard({ d }: { d: MatchDetail }) {
  const [view, setView] = useState<View_>('5');
  if (!d.form) return <Card title="Form"><T kind="sub">Yeterli veri yok. {d.matching.reason}</T></Card>;
  return (
    <Card title="Form">
      <Segment value={view} onChange={setView} options={[{ v: '5', label: 'Son 5' }, { v: '10', label: 'Son 10' }, { v: 'saha', label: 'İç / dış saha' }]} />
      <TeamBlock name={d.row.home} f={d.form.home} view={view} venueLabel="iç saha" />
      <TeamBlock name={d.row.away} f={d.form.away} view={view} venueLabel="deplasman" />
    </Card>
  );
}

function TeamBlock({ name, f, view, venueLabel }: { name: string; f: TeamForm; view: View_; venueLabel: string }) {
  const c = useTheme();
  const list = view === '5' ? f.overall.slice(0, 5) : view === '10' ? f.overall : f.venue;
  const sum: FormSummary = view === '5' ? f.last5 : view === '10' ? f.last10 : f.venue10;
  return (
    <View style={[s.market, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingTop: 12 }]}>
      <T kind="strong">{name}{view === 'saha' ? `, ${venueLabel}` : ''}</T>
      {list.length === 0 ? <T kind="sub">Kaynakta maç bulunamadı.</T> : (
        <T kind="sub">{sum.played} maç: {sum.won} galibiyet, {sum.drawn} beraberlik, {sum.lost} mağlubiyet. Maç başı {num(sum.goalsFor / sum.played)} attı, {num(sum.goalsAgainst / sum.played)} yedi.</T>)}
      {list.map((m) => <FormRow key={m.id} m={m} />)}
    </View>
  );
}

function FormRow({ m }: { m: PlayedMatch }) {
  const c = useTheme();
  const diff = (m.hg - m.ag) * (m.isHome ? 1 : -1);
  const [letter, color] = diff > 0 ? ['G', c.win] : diff === 0 ? ['B', c.draw] : ['M', c.loss];
  return (
    <View style={s.formRow}>
      <View style={[s.badge, { backgroundColor: color }]}><T kind="strong" color="#FFFFFF" style={s.badgeText}>{letter}</T></View>
      <T kind="sub" style={s.date}>{shortDate(m.date)}</T>
      <T style={s.flex} numberOfLines={1}>{m.isHome ? m.away : m.home}<T kind="sub"> ({m.isHome ? 'iç' : 'dış'})</T></T>
      <T kind="strong" style={s.tab}>{m.hg}–{m.ag}</T>
    </View>
  );
}

function H2HRow({ m }: { m: PlayedMatch }) {
  const c = useTheme();
  return (
    <View style={[s.h2h, { borderColor: c.line }]}>
      <View style={s.flex}>
        <T kind="sub">{shortDate(m.date)} · {m.competition}</T>
        <T>{m.home} – {m.away}</T>
      </View>
      <T kind="title" style={s.tab}>{m.hg}–{m.ag}</T>
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 16, gap: 12 }, hero: { gap: 2, paddingBottom: 4 }, team: { fontSize: 25, lineHeight: 31, fontWeight: '800' }, flex: { flex: 1 },
  legend: { flexDirection: 'row', gap: 16 }, legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 }, dot: { width: 10, height: 10, borderRadius: 3 },
  market: { gap: 7 }, sel: { flexDirection: 'row', alignItems: 'center', gap: 10 }, selLabel: { width: 78, fontSize: 14 }, bars: { flex: 1, gap: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' }, fillBar: { height: 8, borderRadius: 4 },
  pct: { width: 38, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] }, odd: { width: 54, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, oddInput: { width: 64, borderWidth: 1, textAlign: 'center', fontSize: 15, fontWeight: '600' }, tab: { fontVariant: ['tabular-nums'] },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 28 }, badge: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }, badgeText: { fontSize: 12 }, date: { width: 76, fontVariant: ['tabular-nums'] },
  h2h: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 8 },
});
