import { createServer } from 'node:http';
import type { AnalysisService } from './service.ts';

export function createApi(service: AnalysisService) {
  return createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method !== 'GET') return send(405, { error: 'Yalnızca GET' });
      // Uygulama hem bu sunucudan hem de statik yayından aynı yollarla (.json) okur.
      const pathname = new URL(req.url ?? '/', 'http://x').pathname.replace(/\.json$/, '');
      if (pathname === '/v1/saglik') return send(200, { ok: true });
      if (pathname === '/v1/bulten') return send(200, service.getBulletin());
      if (pathname === '/v1/sonuclar') return send(200, service.getResults());
      if (pathname === '/v1/puan') return send(200, service.getStandings());
      if (pathname === '/v1/model') { const r = service.getReport(); return r ? send(200, r) : send(404, { error: 'Model raporu yok' }); }
      const m = /^\/v1\/mac\/([\w-]{1,64})$/.exec(pathname);
      const d = m && service.getMatch(m[1]!);
      return d ? send(200, d) : send(404, { error: 'Bulunamadı' });
    } catch (e) {
      console.error(e); // ayrıntı istemciye sızmaz
      send(500, { error: 'Sunucu hatası' });
    }
  });
}
