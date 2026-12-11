// Açık (CC0) openfootball verisinin güncel sezonunu indirir: npm run veri
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseTxt } from '../src/providers/openfootball.ts';

const dir = path.join(import.meta.dirname, '../data/openfootball');
const SEASON = '2026-27';
const B = 'https://raw.githubusercontent.com/openfootball';
const SOURCES: Record<string, string> = {
  'en.1': `${B}/england/master/${SEASON}/1-premierleague.txt`, 'en.2': `${B}/england/master/${SEASON}/2-championship.txt`,
  'es.1': `${B}/espana/master/${SEASON}/1-liga.txt`, 'de.1': `${B}/deutschland/master/${SEASON}/1-bundesliga.txt`,
  'it.1': `${B}/italy/master/${SEASON}/1-seriea.txt`, 'fr.1': `${B}/europe/master/france/${SEASON}_fr1.txt`,
  'nl.1': `${B}/europe/master/netherlands/${SEASON}_nl1.txt`, 'pt.1': `${B}/europe/master/portugal/${SEASON}_pt1.txt`,
  'tr.1': `${B}/europe/master/turkey/${SEASON}_tr1.txt`,
};
let failed = 0;
for (const [id, url] of Object.entries(SOURCES)) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const rows = parseTxt(text, SEASON);
    const file = path.join(dir, `${SEASON}.${id}.txt`);
    const old = parseTxt(await readFile(file, 'utf8').catch(() => ''), SEASON);
    // Bozuk ya da yarım gelen dosya iyi verinin üzerine yazılmasın.
    if (rows.length < old.length * 0.9 || !rows.length) throw new Error(`beklenenden az maç (${rows.length})`);
    await writeFile(file, text);
    console.log(`${id}: ${rows.filter((r) => r.score).length} sonuç / ${rows.length} maç`);
  } catch (e) { failed++; console.error(`${id}: alınamadı, eski veri korunuyor (${(e as Error).message})`); }
}
if (!failed) await writeFile(path.join(dir, 'meta.json'), JSON.stringify({ fetchedAt: new Date().toISOString() }));
else process.exitCode = 1;
