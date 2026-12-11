import { existsSync } from 'node:fs';
import path from 'node:path';
const envFile = path.join(import.meta.dirname, '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const { buildService } = await import('./config.ts');
const { createApi } = await import('./http.ts');

const service = await buildService();
const guard = (name: string, fn: () => Promise<void>) => () => { fn().catch((e) => console.error(`${name} yenilenemedi, eski veri sürüyor:`, e.message)); };
setInterval(guard('Bülten', () => service.refreshBulletin()), 10 * 60_000);
setInterval(guard('İstatistik', () => service.refreshStats()), 6 * 3600_000);

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
createApi(service).listen(port, host, () => console.log(`Maç Analiz sunucusu: http://${host}:${port}`));
