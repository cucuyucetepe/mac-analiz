import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type TextProps } from 'react-native';
import { useTheme } from '../lib/theme';

type Kind = 'title' | 'body' | 'sub' | 'strong';
export function T({ kind = 'body', color, style, ...p }: TextProps & { kind?: Kind; color?: string }) {
  const c = useTheme();
  return <Text {...p} style={[s[kind], { color: color ?? (kind === 'sub' ? c.sub : c.ink) }, style]} />;
}
export function Card({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }]}>
      {title ? <View style={s.cardHead}><T kind="title" accessibilityRole="header" style={s.flex}>{title}</T>{right}</View> : null}
      {children}
    </View>
  );
}
export function Chip({ label, on, onPress, hint }: { label: string; on: boolean; onPress: () => void; hint?: string }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={hint ?? label} hitSlop={6}
      style={({ pressed }) => [s.chip, { backgroundColor: on ? c.accent : c.card, borderColor: on ? c.accent : c.line, opacity: pressed ? 0.7 : 1 }]}>
      <T kind="strong" color={on ? c.onAccent : c.ink} style={s.chipText}>{label}</T>
    </Pressable>
  );
}
export function Segment<V extends string>({ value, options, onChange }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useTheme();
  return (
    <View style={[s.segment, { backgroundColor: c.track }]}>
      {options.map((o) => (
        <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="button" accessibilityState={{ selected: value === o.v }}
          style={[s.segItem, value === o.v && { backgroundColor: c.card }]}>
          <T kind="strong" color={value === o.v ? c.ink : c.sub} style={s.chipText}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  const c = useTheme();
  return <View style={[s.notice, { backgroundColor: c.warnBg }]}><T color={c.warnInk} style={s.small}>{children}</T></View>;
}
export function DemoTag() {
  const c = useTheme();
  return <View style={[s.demo, { backgroundColor: c.warnBg, borderColor: c.market }]}><T kind="strong" color={c.warnInk} style={s.demoText}>DEMO</T></View>;
}
export function Center({ text, onRetry, busy }: { text?: string; onRetry?: () => void; busy?: boolean }) {
  const c = useTheme();
  return (
    <View style={s.center}>
      {busy ? <ActivityIndicator color={c.accent} size="large" /> : null}
      {text ? <T style={s.centerText}>{text}</T> : null}
      {onRetry ? <Chip label="Yeniden dene" on onPress={onRetry} /> : null}
    </View>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '700' }, body: { fontSize: 15, lineHeight: 21 }, sub: { fontSize: 13, lineHeight: 18 }, strong: { fontSize: 15, fontWeight: '600' },
  flex: { flex: 1 }, small: { fontSize: 13, lineHeight: 18 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 }, cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { paddingHorizontal: 13, minHeight: 36, justifyContent: 'center', borderRadius: 18, borderWidth: 1 }, chipText: { fontSize: 14 },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3 }, segItem: { flex: 1, minHeight: 36, paddingHorizontal: 6, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  notice: { borderRadius: 10, padding: 10 }, demo: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 }, demoText: { fontSize: 11, letterSpacing: 0.6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }, centerText: { textAlign: 'center' },
});
