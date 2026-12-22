import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ApiFootballProvider } from './providers/apiFootball.ts';
import { DemoBulletinProvider, DemoOddsProvider } from './providers/demo.ts';
import { FootballDataProvider } from './providers/footballData.ts';
import { FixtureListProvider, noOdds } from './providers/fixtures.ts';
import { LicensedBulletinProvider, LicensedOddsProvider } from './providers/licensedFeed.ts';
import { OpenFootballProvider } from './providers/openfootball.ts';
import { WithSuperLig } from './providers/wikipedia.ts';
import { AnalysisService, type Providers } from './service.ts';
import { PredictionStore } from './store.ts';

export const DATA = path.join(import.meta.dirname, '../data');

/** Anahtarlar yalnızca sunucu ortam değişkenlerinden okunur (server/.env). */
export function buildProviders(env: Record<string, string | undefined> = process.env): Providers {
  const list = (v?: string) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const mappingFile = env.ESLESTIRME_DOSYASI || path.join(DATA, 'eslestirme.json');
  const open = new OpenFootballProvider(path.join(DATA, 'openfootball'));
  // Ücretsiz yol: gerçek maç programı, oran yok.
  const free = Boolean(env.FOOTBALL_DATA_KEY) && !env.BULTEN_URL;
  return {
    stats: env.API_FOOTBALL_KEY
      ? new ApiFootballProvider(env.API_FOOTBALL_KEY, list(env.API_FOOTBALL_LEAGUES), list(env.API_FOOTBALL_SEASONS))
      : env.FOOTBALL_DATA_KEY ? new WithSuperLig(new FootballDataProvider(env.FOOTBALL_DATA_KEY, open)) : open,
    bulletin: (stats) => free ? new FixtureListProvider(stats, Number(env.GUN ?? 14)) : env.BULTEN_URL && env.BULTEN_KEY
      ? new LicensedBulletinProvider({ name: env.BULTEN_AD ?? 'İddaa bülteni', url: env.BULTEN_URL, key: env.BULTEN_KEY, mappingFile })
      : new DemoBulletinProvider(stats),
    odds: free ? noOdds : env.ORAN_URL && env.ORAN_KEY && env.BULTEN_URL
      ? new LicensedOddsProvider({ name: env.ORAN_AD ?? 'İddaa oranları', url: env.ORAN_URL, key: env.ORAN_KEY })
      // Gerçek bültene asla örnek oran yazılmaz.
      : env.BULTEN_URL ? { load: async () => { throw new Error('oran kaynağı tanımlı değil'); } } : new DemoOddsProvider(),
  };
}

export async function buildService(dbFile = path.join(DATA, 'tahminler.sqlite'), now = new Date(), store = new PredictionStore(dbFile)) {
  mkdirSync(DATA, { recursive: true });
  const reportFile = path.join(DATA, 'backtest-report.json');
  const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : null;
  const couponFile = path.join(DATA, 'kupon-karnesi.json');
  if (report && existsSync(couponFile)) report.coupons = JSON.parse(readFileSync(couponFile, 'utf8'));
  const hitFile = path.join(DATA, 'isabet.json');
  if (report && existsSync(hitFile)) report.hits = JSON.parse(readFileSync(hitFile, 'utf8'));
  const service = new AnalysisService(buildProviders(), store, report);
  await service.refreshStats(now);
  await service.refreshBulletin(now);
  return service;
}
