import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Score } from '../../shared/picks';
import { Card, Center, Chip, Notice, Segment, T } from '../components/ui';
import { getBulletin, getReport, getResults, useLoad } from '../lib/api';
import { buildCoupon, chance, couponState, couponText, legLabel, RANGES, STYLE, STYLES, type Coupon, type Leg, type Range, styleTitle, type StyleId } from '../lib/coupon';
import { useCoupons, useDraft } from '../lib/couponFile';
import { dayChip, dayKey, num, pct, time } from '../lib/format';
import { useTheme } from '../lib/theme';
import { parseOdds } from '../lib/userOdds';

const when = (l: Leg) => (l.noTime ? `${dayChip(dayKey(l.kickoff))}, gün ve saat kesin değil` : `${dayChip(dayKey(l.kickoff))} ${time(l.kickoff)}`);

export default function Kupon() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'yeni' | 'kendi' | 'kayitli'>(useLocalSearchParams<{ sekme?: string }>().sekme === 'kendi' ? 'kendi' : 'yeni');
  const bulletin = useLoad(getBulletin, 'kupon');
  const report = useLoad(getReport, 'model');
  const saved = useCoupons();
  const draft = useDraft();
  if (!bulletin.value) return <Center busy={bulletin.busy} text={bulletin.error ?? undefined} onRetry={bulletin.busy ? undefined : bulletin.reload} />;
  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 24 }]}>
      <Segment value={tab} onChange={setTab} options={[{ v: 'yeni', label: 'Hazır' }, { v: 'kendi', label: `Kendim (${draft.legs.length})` }, { v: 'kayitli', label: `Kayıtlı (${saved.list.length})` }]} />
      {saved.failed ? <Notice>Kupon kaydedilemedi; uygulama kapanınca silinir.</Notice> : null}
      {tab === 'yeni' ? <Builder rows={bulletin.value.data.rows} past={report.value?.data.coupons?.rows ?? []} onSave={saved.add} /> : tab === 'kendi' ? <Own onSave={(k) => { saved.add(k); setTab('kayitli'); }} /> : <SavedList list={saved.list} onRemove={saved.remove} />}
      <Notice>18 yaş altı bahis oynayamaz. Yalnızca yasal bahis sitelerini kullanın; kaçak sitede oynayana da para cezası var. Bunlar model tahminidir; kazanç garantisi yoktur. Kaybetmeyi göze alamayacağınız parayla oynamayın.</Notice>
    </ScrollView>
  );
}

function Builder({ rows, past, onSave }: { rows: Parameters<typeof buildCoupon>[0]; past: { style: string; legs: number; n: number; hit: number; expected: number }[]; onSave: (c: Coupon) => void }) {
  const c = useTheme();
  const [style, setStyle] = useState<StyleId>('guvenli');
  const [range, setRange] = useState<Range>(() => {
    // Hafta içi üç günde maç olmayabilir; ekran boş açılmasın.
    const now = Date.now();
    return buildCoupon(rows, STYLE.guvenli, { range: 'uc', legs: STYLE.guvenli.legs, seed: 0, now }).length >= STYLE.guvenli.legs ? 'uc' : 'hafta';
  });
  const [count, setCount] = useState(STYLE.guvenli.legs);
  const [seed, setSeed] = useState(0);
  const [savedKey, setSavedKey] = useState('');
  const st = STYLE[style];
  const tested = past.find((x) => x.style === style);
  const key = `${style}|${range}|${count}|${seed}`;
  const legs = useMemo(() => buildCoupon(rows, st, { range, legs: count, seed, now: Date.now() }), [rows, st, range, count, seed]);
  const pick = (id: StyleId) => { setStyle(id); setCount(STYLE[id].legs); setSeed(0); };
  return (
    <>
      <View style={s.chips}>{STYLES.map((x) => <Chip key={x.id} label={x.title} on={x.id === style} onPress={() => pick(x.id)} />)}</View>
      <Segment value={range} onChange={(v) => { setRange(v); setSeed(0); }} options={RANGES} />
      <Card title={`${st.title} kupon`} right={
        <View style={s.stepper}>
          <Step label="−" hint="Maç azalt" off={count <= 1} onPress={() => setCount((n) => n - 1)} />
          <T kind="strong" style={s.tab}>{count} maç</T>
          <Step label="+" hint="Maç ekle" off={count >= 8} onPress={() => setCount((n) => n + 1)} />
        </View>}>
        <T kind="sub">{st.about}</T>
        {tested ? <T kind="sub">Geçmiş maçlarda sınandı: {tested.legs} maçlık {tested.n} kuponun {tested.hit} tanesi tuttu ({pct(tested.hit / tested.n)}; model {pct(tested.expected)} demişti). Kupon ayarları da aynı maçlarla seçildi; yeni maçlarda sonuç daha düşük olabilir.</T> : null}
        {legs.map((l) => <LegRow key={l.matchId} l={l} />)}
        {legs.length === 0 ? <T>Bu aralıkta bu kupona uyan maç yok. Gün aralığını genişletin.</T>
          : legs.length < count ? <T kind="sub">Uygun maç az olduğu için {legs.length} maç seçildi.</T> : null}
        {legs.length ? <Summary key={legs.map((l) => l.matchId + l.pick + (l.player ?? '')).join()} legs={legs} /> : null}
        <View style={s.chips}>
          <Chip label="Başka kupon" on={false} onPress={() => setSeed((n) => n + 1)} />
          {legs.length ? <Chip label={savedKey === key ? 'Kaydedildi' : 'Kaydet'} on onPress={() => {
            if (savedKey === key) return;
            const now = new Date();
            onSave({ id: String(now.getTime()), style, createdAt: now.toISOString(), legs }); setSavedKey(key);
          }} /> : null}
          {legs.length ? <Chip label="Paylaş" on={false} onPress={() => void Share.share({ message: couponText({ style, legs }, when) })} /> : null}
        </View>
      </Card>
      <T kind="sub" color={c.sub}>Sonuçları eski kalan maçlar ve geçmiş testte zayıf çıkan seçimler (KG, 2.5 Alt) kupona alınmaz.</T>
    </>
  );
}

function Own({ onSave }: { onSave: (c: Coupon) => void }) {
  const { legs, toggle, clear } = useDraft();
  if (!legs.length) return <Card><T>Henüz seçim yok. Bir maça girip istediğiniz tahmine dokunun; burada toplanır. Her maçtan bir seçim alınır.</T></Card>;
  return (
    <Card title="Kendi kuponunuz">
      {legs.map((l) => <View key={l.matchId} style={s.line}><View style={s.flex}><LegRow l={l} /></View><Chip label="Çıkar" on={false} onPress={() => toggle(l)} /></View>)}
      <Summary key={legs.map((l) => l.matchId + l.pick + (l.player ?? '')).join()} legs={legs} />
      <View style={s.chips}>
        <Chip label="Kaydet" on onPress={() => { const now = new Date(); onSave({ id: String(now.getTime()), style: 'kendi', createdAt: now.toISOString(), legs }); clear(); }} />
        <Chip label="Paylaş" on={false} onPress={() => void Share.share({ message: couponText({ style: 'kendi', legs }, when) })} />
        <Chip label="Temizle" on={false} onPress={clear} />
      </View>
    </Card>
  );
}

function Summary({ legs }: { legs: Leg[] }) {
  const c = useTheme();
  const [text, setText] = useState('');
  const p = chance(legs), o = parseOdds(text);
  return (
    <View style={[s.sum, { backgroundColor: c.soft }]}>
      <View style={s.line}><T style={s.flex}>Hepsinin tutma ihtimali</T><T kind="title" color={c.model}>{p < 0.01 ? '%1’den az' : pct(p)}</T></View>
      <View style={s.line}><T style={s.flex}>Başabaş oran</T><T kind="strong" style={s.tab}>{num(1 / p, 2)}</T></View>
      <View style={s.line}>
        <T style={s.flex}>Bahis sitesindeki toplam oran</T>
        <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" maxLength={7} placeholder="Oran" placeholderTextColor={c.sub} accessibilityLabel="Toplam oran"
          style={[s.input, { color: c.ink, backgroundColor: c.card, borderColor: text && o == null ? c.loss : c.line }]} />
      </View>
      <T kind="sub">{o == null ? 'Sitedeki oran başabaş orandan düşükse, modele göre uzun vadede kaybettirir.'
        : o * p > 1 ? 'Oran, modelin başabaş oranından yüksek. Model yanılabilir; bahis siteleri genelde daha isabetlidir.' : 'Oran, başabaş orandan düşük; modele göre uzun vadede kaybettirir.'}</T>
    </View>
  );
}

function LegRow({ l, ok }: { l: Leg; ok?: boolean | null }) {
  const c = useTheme();
  return (
    <Pressable onPress={() => router.push({ pathname: '/mac/[id]', params: { id: l.matchId } })} accessibilityRole="button" style={[s.leg, { borderColor: c.line }]}>
      <View style={s.flex}>
        <T kind="sub" numberOfLines={1}>{when(l)} · {l.league}</T>
        <T numberOfLines={2}>{l.home} – {l.away}</T>
        <T kind="strong" color={c.accent}>{legLabel(l)}</T>
      </View>
      <View style={s.right}>
        <T kind="title" color={c.model} style={s.tab}>{pct(l.p)}</T>
        {ok != null ? <T kind="strong" color={ok ? c.win : c.loss}>{ok ? 'Tuttu' : 'Yattı'}</T> : null}
      </View>
    </Pressable>
  );
}

function SavedList({ list, onRemove }: { list: Coupon[]; onRemove: (id: string) => void }) {
  const c = useTheme();
  const load = useCallback(() => getResults(), []);
  const { value } = useLoad(load, 'sonuclar');
  const results: Record<string, Score> = value?.data ?? {};
  if (!list.length) return <Card><T>Henüz kayıtlı kupon yok. Bir kupon oluşturup Kaydet’e basın; maçlar bitince sonucu burada görünür.</T></Card>;
  const states = list.map((k) => couponState(k.legs, results));
  const won = states.filter((x) => x.state === 'tuttu').length, lost = states.filter((x) => x.state === 'yatti').length;
  return (
    <>
      {won + lost ? <T kind="strong">{won + lost} kupon sonuçlandı: {won} tuttu, {lost} yattı.</T> : null}
      {list.map((k, n) => {
        const st = states[n]!;
        const label = { bekliyor: 'Bekliyor', tuttu: 'Tuttu', yatti: 'Yattı' }[st.state];
        return (
          <Card key={k.id} title={`${styleTitle(k.style)} kupon`} right={<T kind="strong" color={st.state === 'tuttu' ? c.win : st.state === 'yatti' ? c.loss : c.sub}>{label}</T>}>
            {k.legs.map((l, i) => <LegRow key={l.matchId} l={l} ok={st.legs[i]} />)}
            <T kind="sub">Tutma ihtimali {pct(chance(k.legs))}, başabaş oran {num(1 / chance(k.legs), 2)}</T>
            <View style={s.chips}>
              <Chip label="Paylaş" on={false} onPress={() => void Share.share({ message: couponText(k, when) })} />
              <Chip label="Sil" on={false} onPress={() => Alert.alert('Kupon silinsin mi?', undefined, [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: () => onRemove(k.id) }])} />
            </View>
          </Card>);
      })}
      <T kind="sub">Sonuçlar günde bir kez güncellenir. Oyuncu seçimlerinin sonucu otomatik gelmez.</T>
    </>
  );
}

function Step({ label, hint, off, onPress }: { label: string; hint: string; off: boolean; onPress: () => void }) {
  const c = useTheme();
  return <Pressable disabled={off} onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={hint} style={[s.step, { backgroundColor: c.soft, opacity: off ? 0.4 : 1 }]}><T kind="title">{label}</T></Pressable>;
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 12 }, flex: { flex: 1 }, tab: { fontVariant: ['tabular-nums'] }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 }, step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 }, right: { alignItems: 'flex-end', gap: 2 },
  sum: { borderRadius: 10, padding: 12, gap: 8 }, line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { width: 76, height: 40, borderRadius: 8, borderWidth: 1, textAlign: 'center', fontSize: 15, fontWeight: '600' },
});
