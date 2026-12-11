import { File, Paths } from 'expo-file-system';
import { useState, useSyncExternalStore } from 'react';
import type { Coupon, Leg } from './coupon';

let cache: Coupon[] | null = null;
const file = () => new File(Paths.document, 'kuponlar.json');
function read(): Coupon[] {
  if (cache) return cache;
  try { const f = file(); cache = f.exists ? (JSON.parse(f.textSync()) as Coupon[]) : []; } catch { cache = []; }
  return cache;
}
export function useCoupons() {
  const [list, setList] = useState(read);
  const [failed, setFailed] = useState(false);
  const put = (next: Coupon[]) => {
    cache = next; setList(next);
    try { const f = file(); if (!f.exists) f.create(); f.write(JSON.stringify(next)); setFailed(false); } catch { setFailed(true); }
  };
  return { list, failed, add: (c: Coupon) => put([c, ...read()].slice(0, 100)), remove: (id: string) => put(read().filter((x) => x.id !== id)) };
}

// Kullanıcının maç ekranlarından topladığı seçimler; maç başına tek seçim.
let draft: Leg[] = [];
const listeners = new Set<() => void>();
const change = (next: Leg[]) => { draft = next; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const same = (a: Leg, b: Leg) => a.matchId === b.matchId && a.pick === b.pick && a.player === b.player;
export function useDraft() {
  const legs = useSyncExternalStore(subscribe, () => draft);
  return { legs, has: (l: Leg) => legs.some((x) => same(x, l)), clear: () => change([]),
    toggle: (l: Leg) => change(draft.some((x) => same(x, l)) ? draft.filter((x) => !same(x, l)) : [...draft.filter((x) => x.matchId !== l.matchId), l]) };
}
