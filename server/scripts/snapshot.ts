// Sunucuya ulaşılamadığında gösterilecek kayıtlı veriyi uygulamaya gömer.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildService } from '../src/config.ts';

const service = await buildService(':memory:');
const bulletin = service.getBulletin();
if (process.env.BULTEN_URL) throw new Error('Lisanslı bülten uygulamaya gömülemez');
const details = Object.fromEntries(bulletin.rows.map((r) => [r.id, service.getMatch(r.id)]));
const dir = path.join(import.meta.dirname, '../../src/data');
mkdirSync(dir, { recursive: true });
const out = JSON.stringify({ bulletin, details, report: service.getReport(), standings: service.getStandings() });
writeFileSync(path.join(dir, 'demo.json'), out);
console.log(`${bulletin.rows.length} maç, ${(out.length / 1024).toFixed(0)} KB`);
