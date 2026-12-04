/**
 * وسيط «ديني اليومي» (الإصدار 2)
 * Cloudflare Worker مجاني يضيف إذن CORS لموقع التطبيق وحده، ولا يخزّن شيئًا عن المستخدم:
 *  - جامع الكتب الإسلامية: البحث والفهرس فقط من backend.ketabonline.com (تخزين مؤقت ساعة)
 *  - أرشيف الإنترنت: البحث في الكتب، وقائمة ملفات العنصر، وتنزيل ملفات PDF مباشرة إلى التطبيق
 */
const ALLOWED_ORIGINS = ['https://s23882442-oss.github.io'];
const UPSTREAM = 'https://backend.ketabonline.com';
const PATH = /^\/api\/v2\/books(\/\d{1,9}(\/index)?)?$/;
const PARAMS = ['q', 'page', 'limit', 'is_recursive', 'part'];
const IA = 'https://archive.org';
const IA_ID = /^[A-Za-z0-9._-]{1,120}$/;
const IA_SEARCH_PARAMS = ['q', 'fl[]', 'sort[]', 'rows', 'page', 'output'];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = allowed ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept',
      'Access-Control-Expose-Headers': 'Content-Length',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : { Vary: 'Origin' };

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (!allowed) return new Response('Forbidden', { status: 403, headers: cors });

    const url = new URL(request.url);
    const p = url.pathname;
    if (p === '/' || p === '/health') return Response.json({ ok: true, service: 'ketab-proxy', version: 2, ia: true }, { headers: cors });

    // أرشيف الإنترنت: البحث
    if (p === '/ia/search') {
      const up = new URL(IA + '/advancedsearch.php');
      for (const k of IA_SEARCH_PARAMS) for (const v of url.searchParams.getAll(k)) up.searchParams.append(k, v.slice(0, 500));
      return pass(await safeFetch(up.toString()), cors, 'application/json');
    }
    // أرشيف الإنترنت: ملفات العنصر
    const meta = p.match(/^\/ia\/metadata\/([^/]+)$/);
    if (meta) {
      if (!IA_ID.test(meta[1])) return new Response('Bad id', { status: 400, headers: cors });
      return pass(await safeFetch(`${IA}/metadata/${meta[1]}`), cors, 'application/json');
    }
    // أرشيف الإنترنت: تنزيل PDF (يتبع التحويل إلى خادم الملفات ويمرّر الملف كما هو)
    const dl = p.match(/^\/ia\/download\/([^/]+)\/(.+)$/);
    if (dl) {
      if (!IA_ID.test(dl[1]) || !/\.pdf$/i.test(decodeURIComponent(dl[2])) || dl[2].includes('..')) return new Response('Only PDF files', { status: 400, headers: cors });
      return pass(await safeFetch(`${IA}/download/${dl[1]}/${dl[2]}`), cors, 'application/pdf', true);
    }

    // جامع الكتب الإسلامية
    if (!PATH.test(p)) return new Response('Not found', { status: 404, headers: cors });
    const up = new URL(UPSTREAM + p);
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

async function safeFetch(u) {
  try { return await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'deen-app-proxy' } }); } catch { return null; }
}

function pass(r, cors, type, file) {
  if (!r) return Response.json({ ok: false, message: 'upstream unreachable' }, { status: 502, headers: cors });
  const h = new Headers(cors);
  h.set('Content-Type', r.headers.get('Content-Type') || type);
  const len = r.headers.get('Content-Length');
  if (file && len) h.set('Content-Length', len);
  h.set('Cache-Control', file ? 'no-store' : 'public, max-age=600');
  return new Response(r.body, { status: r.status, headers: h });
}
