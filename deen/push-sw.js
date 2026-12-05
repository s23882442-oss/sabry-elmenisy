/*
 * «ديني اليومي»: إشعارات الأذان والتذكير والتطبيق مغلق.
 * الخادم يرسل رسالة فارغة في الموعد، وهنا نقرأ نص التنبيه من الجدول المحفوظ على الجهاز.
 */
function readSchedule() {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open('my-daily-deen'); } catch (e) { resolve([]); return; }
    req.onupgradeneeded = () => { req.transaction.abort(); resolve([]); };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      try {
        const q = req.result.transaction('settings').objectStore('settings').get('pushSchedule');
        q.onsuccess = () => resolve((q.result && q.result.value) || []);
        q.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    };
  });
}

/** التنبيه الذي حان موعده الآن (الإشعار قد يتأخر قليلًا إن كان الجهاز في وضع توفير الطاقة) */
function pick(items, now) {
  let best = null;
  for (const it of items) {
    if (it.at <= now + 90000 && it.at >= now - 30 * 60000 && (!best || it.at > best.at)) best = it;
  }
  return best;
}

/** كل التنبيهات المستحقة في هذه الدقيقة (قد يتوافق أكثر من تنبيه في نفس الدقيقة) */
function dueItems(items, now) {
  const due = items.filter((it) => it.at <= now + 90000 && it.at >= now - 75000).sort((a, b) => a.at - b.at);
  if (due.length) return due.slice(0, 4);
  const one = pick(items, now);
  return one ? [one] : [];
}

function show(it) {
  const loud = it.kind === 'adhan' || it.kind === 'alarm' || it.kind === 'test';
  return self.registration.showNotification(it.title, {
    body: it.body,
    tag: it.tag,
    renotify: false,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    lang: 'ar',
    dir: 'rtl',
    silent: !!it.silent,
    requireInteraction: it.kind === 'adhan' || it.kind === 'alarm',
    vibrate: loud ? [600, 200, 600, 200, 600] : [200, 100, 200],
    data: { url: it.url || './' },
  });
}

/** ما عُرض مؤخرًا حتى لا يتكرر الإشعار نفسه مع دفعة الدقيقة التالية */
const SHOWN = 'https://deen.local/push-shown';
async function shownKeys() {
  try { const r = await (await caches.open('push-meta')).match(SHOWN); return r ? await r.json() : {}; } catch (e) { return {}; }
}
async function saveShown(map) {
  try { await (await caches.open('push-meta')).put(SHOWN, new Response(JSON.stringify(map), { headers: { 'content-type': 'application/json' } })); } catch (e) { /* */ }
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const now = Date.now();
    const shown = await shownKeys();
    for (const k of Object.keys(shown)) if (shown[k] < now - 3 * 3600000) delete shown[k];
    const key = (it) => `${it.tag}@${it.at}`;
    let list = dueItems(await readSchedule(), now);
    const fresh = list.filter((it) => !shown[key(it)]);
    // لو كل المستحق عُرض من قبل نعرض الأحدث (الخادم لا يرسل إلا لسبب)
    list = fresh.length ? fresh : list.slice(-1);
    if (!list.length) list = [{ title: 'ديني اليومي', body: 'لديك تذكير', tag: 'deen-reminder', kind: 'other', at: now }];
    for (const it of list) { await show(it); shown[key(it)] = now; }
    await saveShown(shown);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      try { await w.focus(); await w.navigate(url); return; } catch (e) { /* نجرّب نافذة جديدة */ }
    }
    await self.clients.openWindow(url);
  })());
});
