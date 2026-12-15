// Günlük statik yayın: npm run yayinla  ->  yayin/v1/*.json
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildService } from '../src/config.ts';
import { PredictionStore } from '../src/store.ts';

if (!process.env.FOOTBALL_DATA_KEY) throw new Error('FOOTBALL_DATA_KEY gerekli; demo veri yayınlanmaz');
const root = path.join(import.meta.dirname, '../..');
const logFile = path.join(root, 'server/data/tahmin-gunlugu.json');
const store = new PredictionStore(':memory:');
if (existsSync(logFile)) store.importLive(JSON.parse(readFileSync(logFile, 'utf8')));

const service = await buildService(':memory:', new Date(), store);
const bulletin = service.getBulletin();
if (bulletin.demo) throw new Error('Demo veri yayınlanamaz');

const out = path.join(root, 'yayin');
rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'v1/mac'), { recursive: true });
cpSync(path.join(root, 'sayfalar'), out, { recursive: true }); // gizlilik ve destek
const write = (f: string, data: unknown) => writeFileSync(path.join(out, 'v1', f), JSON.stringify(data));
write('bulten.json', bulletin);
write('sonuclar.json', service.getResults());
write('puan.json', service.getStandings());
write('model.json', service.getReport());
for (const r of bulletin.rows) write(`mac/${r.id}.json`, service.getMatch(r.id));
writeFileSync(logFile, JSON.stringify(store.exportLive(), null, 0));

const unmatched = bulletin.rows.filter((r) => r.stats !== 'matched');
console.log(`${bulletin.rows.length} maç yayınlandı; ${unmatched.length} maç istatistiğe bağlanamadı`);
for (const r of unmatched) console.log(`  ${r.league}: ${r.home} – ${r.away}: ${service.getMatch(r.id)!.matching.reason}`);
