import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Center, Notice, T } from '../components/ui';
import { getReport, useLoad } from '../lib/api';
import { STYLE, type StyleId } from '../lib/coupon';
import { num, pct, shortDate } from '../lib/format';
import { useTheme } from '../lib/theme';

const REF = { MS: 'MS 1', AU25: '2.5 Üst', KG: 'KG Var' } as const;

export default function Model() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { value, error, busy, reload } = useLoad(getReport, 'model');
  if (!value) return <Center busy={busy} text={error ?? undefined} onRetry={busy ? undefined : reload} />;
  const r = value.data;
  const verdict = (b: number, base: number) => { const d = (base - b) / base; return d > 0.02 ? 'Lig ortalamasından iyi' : d < -0.02 ? 'Lig ortalamasından kötü' : 'Lig ortalamasıyla aynı düzeyde'; };
  return (
    <ScrollView contentContainerStyle={[s.page, { paddingBottom: insets.bottom + 24 }]}>
      <T>Model {r.modelVersion}, {shortDate(r.from)} – {shortDate(r.to)} arasındaki maçlarda sınandı. Her tahmin yalnızca o an bilinen sonuçlarla üretildi. Yeterli veri bulunan {r.evaluated} maç ölçüldü, {r.skipped} maç atlandı.</T>
      <Card title="Brier skoru">
        <T kind="sub">Düşük olması daha iyidir. Lig ortalaması, her maça o ligin geçmiş sıklığını yazan basit tahmindir.</T>
        {r.rows.map((x) => (
          <View key={x.market} style={[s.row, { borderColor: c.line }]}>
            <T kind="strong">{x.title}</T>
            <View style={s.nums}>
              <Num label="Model" v={num(x.brier, 3)} color={c.model} /><Num label="Lig ortalaması" v={num(x.baselineBrier, 3)} /><Num label="Örnek" v={String(x.n)} />
            </View>
            <T kind="sub">{verdict(x.brier, x.baselineBrier)}. Ölçek 0–{x.maxBrier}.</T>
          </View>))}
      </Card>
      <Card title="Olasılıklar ne kadar tuttu?">
        {(['MS', 'AU25', 'KG'] as const).map((k) => (
          <View key={k} style={s.cal}>
            <T kind="strong">{REF[k]}</T>
            {r.calibration.filter((x) => x.market === k && x.n >= 30).map((x) => (
              <T key={x.bucket} kind="sub" style={s.tab}>Model {pct(x.predicted)} dedi, gerçekleşen {pct(x.actual)} ({x.n} maç)</T>))}
          </View>))}
        <T kind="sub">30 maçtan az örneği olan aralıklar gösterilmez.</T>
      </Card>
      {r.coupons?.rows.length ? (
        <Card title="Hazır kuponlar ne kadar tuttu?">
          <T kind="sub">{shortDate(r.coupons.from)} – {shortDate(r.coupons.to)} arasındaki maçlarla, sonuçlar bilinmeden kurulmuş gibi sınandı.</T>
          {r.coupons.rows.map((x) => (
            <View key={x.style} style={[s.row, { borderColor: c.line }]}>
              <T kind="strong">{STYLE[x.style as StyleId]?.title ?? x.style} ({x.legs} maç)</T>
              <T kind="sub" style={s.tab}>{x.n} kuponun {x.hit} tanesi tuttu: {pct(x.hit / x.n)}. Model {pct(x.expected)} demişti.</T>
            </View>))}
          <T kind="sub">Oranlar bilinmediği için kâr ya da zarar hesaplanamaz. Oyuncu kuponu sınanmadı.</T>
        </Card>) : null}
      <Card title="Uygulamanın kendi tahminleri">
        <T kind="sub">Sonucu beklenen maç: {r.live.pending}</T>
        {r.live.rows.length ? r.live.rows.map((x) => <T key={x.market}>{r.rows.find((y) => y.market === x.market)?.title}: Brier {num(x.brier, 3)} ({x.n} maç)</T>) : <T kind="sub">Henüz sonuçlanan tahmin yok.</T>}
      </Card>
      <Notice>Geçmiş başarı gelecekteki sonuçları garanti etmez.</Notice>
    </ScrollView>
  );
}
function Num({ label, v, color }: { label: string; v: string; color?: string }) {
  return <View><T kind="title" color={color} style={s.tab}>{v}</T><T kind="sub">{label}</T></View>;
}
const s = StyleSheet.create({
  page: { padding: 16, gap: 12 }, row: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 }, nums: { flexDirection: 'row', gap: 26 }, cal: { gap: 3 }, tab: { fontVariant: ['tabular-nums'] },
});
