import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { BulletinResponse, MatchDetail, ModelReport, Standing } from '../../shared/types';
import type { Score } from '../../shared/picks';
import snapshot from '../data/demo.json';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? (!__DEV__ ? 'https://cucuyucetepe.github.io/mac-analiz' : Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787');
const offline = snapshot as unknown as { bulletin: BulletinResponse; details: Record<string, MatchDetail>; report: ModelReport | null; standings: Standing[] };

export interface Loaded<T> { data: T; offline: boolean }

async function get<T>(path: string, fallback: () => T | null | undefined): Promise<Loaded<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  let res: Response;
  try {
    res = await fetch(BASE + path, { signal: ctrl.signal });
  } catch {
    const data = fallback();
    if (!data) throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.');
    return { data, offline: true };
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const data = fallback();
    if (data) return { data, offline: true };
  }
  if (res.status === 404) throw new Error('Bu maç artık bültende değil.');
  if (!res.ok) throw new Error('Sunucu şu anda yanıt veremiyor. Biraz sonra yeniden deneyin.');
  return { data: (await res.json()) as T, offline: false };
}

export const getBulletin = async (): Promise<Loaded<BulletinResponse>> => {
  const r = await get<BulletinResponse>('/v1/bulten.json', () => offline.bulletin);
  // Günlük yayın ve gömülü demo eskidikçe başlamış maçlar listeden düşer.
  return { ...r, data: { ...r.data, rows: r.data.rows.filter((x) => Date.parse(x.until ?? x.kickoff) > Date.now()) } };
};
export const getMatch = (id: string) => get<MatchDetail>(`/v1/mac/${encodeURIComponent(id)}.json`, () => offline.details[id]);
export const getResults = () => get<Record<string, Score>>('/v1/sonuclar.json', () => ({}));
export const getStandings = () => get<Standing[]>('/v1/puan.json', () => offline.standings);
export const getReport = () => get<ModelReport>('/v1/model.json', () => offline.report);

export function useLoad<T>(load: () => Promise<Loaded<T>>, key: string) {
  const [state, set] = useState<{ value: Loaded<T> | null; error: string | null; busy: boolean }>({ value: null, error: null, busy: true });
  const reload = useCallback(async () => {
    set((s) => ({ ...s, busy: true }));
    try { const value = await load(); set({ value, error: null, busy: false }); }
    catch (e) { set((s) => ({ value: s.value, error: (e as Error).message, busy: false })); }
    // load yalnızca key değişince farklıdır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...state, reload };
}
