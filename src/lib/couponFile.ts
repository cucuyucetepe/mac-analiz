import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import type { Coupon } from './coupon';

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
