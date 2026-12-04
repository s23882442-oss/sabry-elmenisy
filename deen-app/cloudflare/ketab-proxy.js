/**
 * وسيط «ديني اليومي» للبحث في جامع الكتب الإسلامية (ketabonline.com)
 * Cloudflare Worker مجاني: يمرّر طلبات البحث والفهرس فقط إلى backend.ketabonline.com
 * ويضيف إذن CORS لموقع التطبيق وحده. لا يخزّن شيئًا عن المستخدم (فقط تخزين مؤقت للردود ساعة).
 */
const ALLOWED_ORIGINS = ['https://s23882442-oss.github.io'];
const UPSTREAM = 'https://backend.ketabonline.com';
const PATH = /^\/api\/v2\/books(\/\d{1,9}(\/index)?)?$/;
const PARAMS = ['q', 'page', 'limit', 'is_recursive', 'part'];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = allowed ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : { Vary: 'Origin' };

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (!allowed) return new Response('Forbidden', { status: 403, headers: cors });

    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') return Response.json({ ok: true, service: 'ketab-proxy' }, { headers: cors });
    if (!PATH.test(url.pathname)) return new Response('Not found', { status: 404, headers: cors });

    const up = new URL(UPSTREAM + url.pathname);
    for (const k of PARAMS) {
      const v = url.searchParams.get(k);
      if (v !== null) up.searchParams.set(k, v.slice(0, 200));
    }

    const cache = caches.default;
    const key = new Request(up.toString());
    let res = await cache.match(key);
    if (!res) {
      let r;
      try {
        r = await fetch(up.toString(), { headers: { Accept: 'application/json' } });
      } catch {
        return Response.json({ code: 502, status: false, message: 'upstream unreachable' }, { status: 502, headers: cors });
      }
      res = new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'public, max-age=3600' } });
      if (r.ok) ctx.waitUntil(cache.put(key, res.clone()));
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};
