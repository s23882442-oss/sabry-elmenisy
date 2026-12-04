/**
 * وسيط «ديني اليومي» (الإصدار 3)
 * Cloudflare Worker مجاني يضيف إذن CORS لموقع التطبيق وحده:
 *  - جامع الكتب الإسلامية: البحث والفهرس فقط من backend.ketabonline.com (تخزين مؤقت ساعة)
 *  - أرشيف الإنترنت: البحث في الكتب، وقائمة ملفات العنصر، وتنزيل ملفات PDF مباشرة إلى التطبيق
 *  - الأذان والتذكيرات والتطبيق مغلق (Web Push): يحفظ عنوان إشعارات جهازك وأوقات التنبيه فقط
 *    (بدون أي نص أو اسم)، ويرسل كل دقيقة إشعارًا فارغًا للأجهزة التي حان موعدها؛ الجهاز يعرض النص من جدوله المحفوظ عليه.
 *    يحتاج: مخزن KV مربوط باسم PUSH، ومؤقت Cron كل دقيقة (* * * * *).
 */
const ALLOWED_ORIGINS = ['https://s23882442-oss.github.io'];
const UPSTREAM = 'https://backend.ketabonline.com';
const PATH = /^\/api\/v2\/books(\/\d{1,9}(\/index)?)?$/;
const PARAMS = ['q', 'page', 'limit', 'is_recursive', 'part'];
const IA = 'https://archive.org';
const IA_ID = /^[A-Za-z0-9._-]{1,120}$/;
const IA_SEARCH_PARAMS = ['q', 'fl[]', 'sort[]', 'rows', 'page', 'output'];
const APP_URL = 'https://s23882442-oss.github.io/sabry-elmenisy/deen/';
// خوادم الإشعارات المعروفة فقط (حتى لا يُستخدم الوسيط لإرسال طلبات لأي مكان)
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const MAX_DEVICES = 10;

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = allowed ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept, Content-Type',
      'Access-Control-Expose-Headers': 'Content-Length',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : { Vary: 'Origin' };

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (!allowed) return new Response('Forbidden', { status: 403, headers: cors });
    const url = new URL(request.url);
    const p = url.pathname;
    if (p.startsWith('/push/')) return handlePush(request, env, p, cors);
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (p === '/' || p === '/health') return Response.json({ ok: true, service: 'ketab-proxy', version: 3, ia: true, push: !!env.PUSH }, { headers: cors });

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

  // كل دقيقة: إشعار للأجهزة التي لها موعد في هذه الدقيقة
  async scheduled(event, env) {
    const kv = env.PUSH;
    if (!kv) return;
    const state = await loadState(kv);
    const now = event.scheduledTime, from = now - 60000;
    let dirty = false;
    await Promise.all(Object.entries(state.subs).map(async ([id, s]) => {
      if (!s.times.some((t) => t > from && t <= now + 5000)) return;
      const r = await sendPush(kv, s.endpoint);
      if (r.status === 404 || r.status === 410) { delete state.subs[id]; dirty = true; }
      else state.lastSend = { at: now, status: r.status };
    }));
    // نسجّل أن المؤقت يعمل (مرة كل ساعة تقريبًا حتى لا نتجاوز حدود الكتابة المجانية)
    if (dirty || !state.lastCron || now - state.lastCron > 3600000) { state.lastCron = now; await kv.put('state', JSON.stringify(state)); }
  },
};

const J = (o, cors, status = 200) => Response.json(o, { status, headers: cors });

async function handlePush(request, env, p, cors) {
  const kv = env.PUSH;
  if (!kv) return J({ ok: false, error: 'nokv' }, cors, 503);
  if (p === '/push/key' && request.method === 'GET') return J({ ok: true, publicKey: (await vapid(kv)).publicKey }, cors);
  if (request.method !== 'POST') return J({ ok: false, error: 'method' }, cors, 405);
  let body;
  try { const t = await request.text(); if (t.length > 100000) throw 0; body = JSON.parse(t); } catch { return J({ ok: false, error: 'body' }, cors, 400); }
  const id = String(body.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return J({ ok: false, error: 'id' }, cors, 400);
  const state = await loadState(kv);
  const mine = state.subs[id];
  if (p === '/push/sync') {
    let ep;
    try { ep = new URL(body.subscription.endpoint); } catch { return J({ ok: false, error: 'sub' }, cors, 400); }
    if (ep.protocol !== 'https:' || !PUSH_HOSTS.test(ep.hostname)) return J({ ok: false, error: 'host' }, cors, 400);
    const now = Date.now();
    const times = [...new Set((Array.isArray(body.times) ? body.times : []).map(Number).filter((t) => Number.isFinite(t) && t > now - 60000))].sort((a, b) => a - b).slice(0, 3000);
    state.subs[id] = { endpoint: ep.href, times, updated: now };
    const ids = Object.keys(state.subs).sort((a, b) => state.subs[b].updated - state.subs[a].updated);
    for (const old of ids.slice(MAX_DEVICES)) delete state.subs[old];
    await kv.put('state', JSON.stringify(state));
    return J({ ok: true, count: times.length, next: times[0] ?? null, lastCron: state.lastCron ?? null }, cors);
  }
  if (p === '/push/status') return J({ ok: true, registered: !!mine, count: mine?.times.length ?? 0, next: mine?.times.find((t) => t > Date.now()) ?? null, lastCron: state.lastCron ?? null, lastSend: state.lastSend ?? null }, cors);
  if (p === '/push/test') {
    if (!mine) return J({ ok: false, error: 'notregistered' }, cors, 404);
    const r = await sendPush(kv, mine.endpoint);
    return J({ ok: r.ok, status: r.status }, cors);
  }
  if (p === '/push/remove') {
    if (mine) { delete state.subs[id]; await kv.put('state', JSON.stringify(state)); }
    return J({ ok: true }, cors);
  }
  return J({ ok: false, error: 'notfound' }, cors, 404);
}

async function loadState(kv) {
  const s = await kv.get('state', 'json');
  return s && typeof s === 'object' && s.subs ? s : { subs: {} };
}

// مفاتيح VAPID تُنشأ تلقائيًا أول مرة وتُحفظ في KV (لا تحتاج إعدادًا يدويًا)
let VAPID = null;
async function vapid(kv) {
  if (VAPID) return VAPID;
  let v = await kv.get('vapid', 'json');
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { publicKey: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))), privateJwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
    await kv.put('vapid', JSON.stringify(v));
  }
  VAPID = { publicKey: v.publicKey, key: await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
  return VAPID;
}

async function sendPush(kv, endpoint) {
  const v = await vapid(kv);
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP_URL })}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, new TextEncoder().encode(unsigned)));
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { TTL: '900', Urgency: 'high', Authorization: `vapid t=${unsigned}.${b64u(sig)}, k=${v.publicKey}` } });
    return { ok: r.ok, status: r.status };
  } catch { return { ok: false, status: 0 }; }
}

function b64u(a) {
  let s = '';
  for (const b of a) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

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
