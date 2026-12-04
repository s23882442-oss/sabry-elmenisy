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

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const it = pick(await readSchedule(), Date.now()) || { title: 'ديني اليومي', body: 'لديك تذكير', tag: 'deen-reminder', kind: 'other' };
    const loud = it.kind === 'adhan' || it.kind === 'alarm' || it.kind === 'test';
    await self.registration.showNotification(it.title, {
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
