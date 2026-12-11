import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import type { MarketId, SelectionId } from '../../shared/types';
import { prune, setOdds, type Saved } from './userOdds';

// Oranlar yalnızca telefonda durur; hiçbir yere gönderilmez.
let cache: Saved | null = null;
const file = () => new File(Paths.document, 'oranlar.json');

function read(): Saved {
  if (cache) return cache;
  try {
    const f = file();
    cache = f.exists ? prune(JSON.parse(f.textSync()) as Saved, Date.now()) : {};
  } catch { cache = {}; }
  return cache;
}

export function useUserOdds(id: string, kickoff: string) {
  const [saved, setSaved] = useState(read);
  const [failed, setFailed] = useState(false);
  const set = (market: MarketId, sel: SelectionId, text: string) => {
    cache = setOdds(read(), id, kickoff, market, sel, text);
    setSaved(cache);
    try { const f = file(); if (!f.exists) f.create(); f.write(JSON.stringify(cache)); setFailed(false); } catch { setFailed(true); }
  };
  return { odds: saved[id]?.markets ?? {}, set, failed };
}
