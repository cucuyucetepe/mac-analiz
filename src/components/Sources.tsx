import { StyleSheet, View } from 'react-native';
import type { SourceInfo } from '../../shared/types';
import { dateTime } from '../lib/format';
import { useTheme } from '../lib/theme';
import { Card, DemoTag, T } from './ui';

export function Sources({ sources, footer }: { sources: SourceInfo[]; footer?: string }) {
  const c = useTheme();
  return (
    <Card title="Kaynaklar">
      {sources.map((x) => (
        <View key={x.role} style={[s.row, { borderColor: c.line }]}>
          <View style={s.head}><T kind="strong">{x.role}: {x.name}</T>{x.demo ? <DemoTag /> : null}</View>
          <T kind="sub">{x.note}. Son güncelleme: {dateTime(x.updatedAt)}</T>
        </View>
      ))}
      {footer ? <T kind="sub">{footer}</T> : null}
      <T kind="sub">Olasılıklar istatistiksel tahmindir, bahis tavsiyesi değildir. 18 yaş altı bahis oynayamaz.</T>
    </Card>
  );
}
const s = StyleSheet.create({ row: { gap: 2 }, head: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
