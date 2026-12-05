import { db, getSetting, type AdhanSettings, type Alarm } from '../db/db';
import { playSound, type Playing } from './audio';
import { dueKey, nextOccurrence } from './alarmRules';
import { ymd } from './date';
import { getDayTimes, PRAYER_AR, PRAYERS5, atTime, type Prayer5 } from './prayerTimes';
import { DHIKR_TITLE, dhikrPhrases, dhikrSlots, getDhikrReminder, getSunnah, phraseFor, qadaItems, sunnahItems, dailyMsgItems } from './reminders';
import { getRamadan, suhoorItems } from './ramadan';
import { syncPush } from './push';

export interface Reminders {
  prayerBefore: { enabled: boolean; minutes: number };
  morning: { enabled: boolean; time: string };
  evening: { enabled: boolean; time: string };
  review: { enabled: boolean; time: string };
  journal: { enabled: boolean; time: string };
}
export const DEFAULT_REMINDERS: Reminders = {
  prayerBefore: { enabled: false, minutes: 10 },
  morning: { enabled: false, time: '06:30' },
  evening: { enabled: false, time: '17:00' },
  review: { enabled: false, time: '20:00' },
  journal: { enabled: false, time: '22:00' },
};
export const DEFAULT_ADHAN: AdhanSettings = { perPrayer: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true }, muezzinVoice: 'bundled:adhan-makkah.mp3', fajrVoice: 'bundled:adhan-fajr-malmo.mp3', volume: 80 };

export interface Ringing { kind: 'alarm' | 'adhan'; title: string; body: string; alarm?: Alarm; playing: Playing; replay?: () => void }

// متجر بسيط لحالة الرنين الحالية
let ringing: Ringing | null = null;
const subs = new Set<() => void>();
export const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
export const getRinging = () => ringing;
function setRinging(r: Ringing | null) { ringing?.playing.stop(); ringing = r; subs.forEach((f) => f()); }

/** يعرض شاشة الرنين فورًا ثم يبدأ الصوت؛ لو أُوقف قبل بدء الصوت يُوقف الصوت فور بدئه */
function ring(r: Omit<Ringing, 'playing' | 'replay'>, start: () => Promise<Playing>) {
  let sound: Playing | null = null, stopped = false;
  const go = () => { sound?.stop(); start().then((s) => { sound = s; if (stopped) s.stop(); }).catch(() => undefined); };
  // «إعادة تشغيل الصوت»: إن منع المتصفح التشغيل التلقائي (مثلًا عند الفتح من الإشعار)
  const entry: Ringing = { ...r, playing: { stop: () => { stopped = true; sound?.stop(); } }, replay: () => { stopped = false; go(); } };
  setRinging(entry);
  go();
}

/** تشغيل الأذان الآن (من الإشعار أو للتجربة) */
export async function ringAdhan(p: Prayer5, body = '') {
  const adhan = await getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN);
  firedOnce(`adhan ${ymd()} ${p}`);
  ring({ kind: 'adhan', title: `أذان ${PRAYER_AR[p]}`, body }, () => playSound((p === 'fajr' && adhan.fajrVoice) || adhan.muezzinVoice, adhan.volume, false));
}

/** تنبيه لطيف داخل التطبيق (يظهر أعلى الشاشة) */
export function toast(text: string, title?: string) {
  window.dispatchEvent(new CustomEvent('deen-toast', { detail: { text, title } }));
}

export function stopRinging() { setRinging(null); }
export async function snooze() {
  const r = ringing;
  if (r?.alarm?.id) await db.alarms.update(r.alarm.id, { snoozeUntil: Date.now() + r.alarm.snoozeMinutes * 60000 });
  setRinging(null);
}

function firedOnce(key: string): boolean {
  try {
    const map: Record<string, number> = JSON.parse(localStorage.getItem('fired') || '{}');
    if (map[key]) return true;
    const cutoff = Date.now() - 3 * 86400000;
    for (const k of Object.keys(map)) if (map[k] < cutoff) delete map[k];
    map[key] = Date.now();
    localStorage.setItem('fired', JSON.stringify(map));
    return false;
  } catch { return false; }
}

export async function notify(title: string, body: string, tag: string, o: { gentle?: boolean; silent?: boolean } = {}) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png', lang: 'ar', dir: 'rtl' as const, requireInteraction: !o.gentle, silent: !!o.silent, vibrate: o.gentle ? [200, 100, 200] : [300, 100, 300] };
    if (reg) await reg.showNotification(title, opts); else new Notification(title, opts);
  } catch { /* الإشعارات غير متاحة */ }
}

/** إشعارات مجدولة مسبقًا: تعمل فقط في المتصفحات التي تدعم Notification Triggers */
export const supportsTriggers = () => typeof window !== 'undefined' && 'TimestampTrigger' in window;
async function scheduleTriggers(items: { at: Date; title: string; body: string; tag: string }[]) {
  if (!supportsTriggers() || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return;
  const TT = (window as unknown as { TimestampTrigger: new (t: number) => unknown }).TimestampTrigger;
  for (const i of items) {
    if (i.at.getTime() <= Date.now()) continue;
    try { await reg.showNotification(i.title, { body: i.body, tag: i.tag, icon: './icons/icon-192.png', showTrigger: new TT(i.at.getTime()) } as NotificationOptions); } catch { /* */ }
  }
}

async function tick() {
  const now = new Date();
  const today = ymd(now);

  // المنبهات
  for (const a of await db.alarms.toArray()) {
    const k = dueKey(a, now);
    if (!k) continue;
    await db.alarms.update(a.id!, { lastFired: k, ...(a.repeatRule.kind === 'once' && !k.startsWith('snooze') ? { enabled: false } : {}), ...(k.startsWith('snooze') ? { snoozeUntil: undefined } : {}) });
    notify(a.label || 'منبّه', `الساعة ${a.time}`, `alarm-${a.id}`);
    ring({ kind: 'alarm', title: a.label || 'منبّه', body: a.time, alarm: a }, () => playSound(a.sound, a.volume, true));
  }

  // الأذان والتذكيرات المرتبطة بالصلاة
  const times = await getDayTimes(now);
  const adhan = await getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN);
  const rem = { ...DEFAULT_REMINDERS, ...(await getSetting<Partial<Reminders>>('reminders', {})) };
  for (const p of PRAYERS5) {
    const t = atTime(today, times[p]).getTime();
    const diff = now.getTime() - t;
    if (adhan.perPrayer[p] && diff >= 0 && diff < 120000 && !firedOnce(`adhan ${today} ${p}`)) {
      notify(`حان الآن موعد أذان ${PRAYER_AR[p]}`, times[p], `adhan-${p}`);
      if (!ringing) ring({ kind: 'adhan', title: `أذان ${PRAYER_AR[p]}`, body: times[p] }, () => playSound((p === 'fajr' && adhan.fajrVoice) || adhan.muezzinVoice, adhan.volume, false));
    }
    if (rem.prayerBefore.enabled) {
      const before = t - rem.prayerBefore.minutes * 60000;
      const d2 = now.getTime() - before;
      if (d2 >= 0 && d2 < 120000 && !firedOnce(`pre ${today} ${p}`)) notify(`اقترب موعد ${PRAYER_AR[p]}`, `بعد ${rem.prayerBefore.minutes} دقيقة`, `pre-${p}`);
    }
  }


  const inWindow = (time: string) => { const d = now.getTime() - atTime(today, time).getTime(); return d >= 0 && d < 120000; };
  if (rem.morning.enabled && inWindow(rem.morning.time) && !firedOnce(`morning ${today}`)) { notify('أذكار الصباح', 'حان وقت أذكار الصباح', 'morning', { gentle: true }); toast('حان وقت أذكار الصباح', 'أذكار الصباح'); }
  if (rem.evening.enabled && inWindow(rem.evening.time) && !firedOnce(`evening ${today}`)) { notify('أذكار المساء', 'حان وقت أذكار المساء', 'evening', { gentle: true }); toast('حان وقت أذكار المساء', 'أذكار المساء'); }

  // التذكير بذكر الله
  const dr = await getDhikrReminder();
  if (dr.enabled) {
    const slots = dhikrSlots(dr);
    const i = slots.findIndex((hm) => inWindow(hm));
    if (i >= 0 && !firedOnce(`dhikr ${today} ${slots[i]}`)) {
      const phrase = phraseFor(today, i, await dhikrPhrases(dr));
      notify(DHIKR_TITLE, phrase, `dhikr-${atTime(today, slots[i]).getTime()}`, { gentle: true, silent: dr.silent });
      toast(phrase, DHIKR_TITLE);
    }
  }
  // تذكيرات السنن والمناسبات
  const sn = await getSunnah();
  for (const it of [...sunnahItems(today, sn), ...(await qadaItems([today])), ...(await dailyMsgItems([today])), ...suhoorItems([times], await getRamadan(), sn.hijriOffset)]) {
    const d = now.getTime() - it.at;
    if (d >= 0 && d < 120000 && !firedOnce(`sunnah ${it.tag}`)) { notify(it.title, it.body, it.tag, { gentle: true }); toast(it.body, it.title); }
  }
  if (rem.review.enabled && inWindow(rem.review.time) && !firedOnce(`review ${today}`)) {
    const n = await db.memItems.where('dueDate').belowOrEqual(today).count();
    if (n) notify('مراجعة الحفظ', `لديك ${n} مراجعة اليوم`, 'review');
  }
  if (rem.journal.enabled && inWindow(rem.journal.time) && !firedOnce(`journal ${today}`)) {
    const j = await db.journal.get(today);
    if (!j?.body.trim()) notify('اليوميات', 'لم تكتب يومياتك اليوم بعد', 'journal');
  }

}

async function planTriggers() {
  if (!supportsTriggers()) return;
  const now = new Date();
  const items: { at: Date; title: string; body: string; tag: string }[] = [];
  for (const a of await db.alarms.toArray()) { const n = nextOccurrence(a, now); if (n) items.push({ at: n, title: a.label || 'منبّه', body: a.time, tag: `alarm-${a.id}` }); }
  const adhan = await getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN);
  const t = await getDayTimes(now);
  for (const p of PRAYERS5) if (adhan.perPrayer[p]) items.push({ at: atTime(t.date, t[p]), title: `حان موعد أذان ${PRAYER_AR[p]}`, body: t[p], tag: `adhan-${p}` });
  await scheduleTriggers(items);
}

let started = false;
export function startScheduler() {
  if (started) return;
  started = true;
  const run = () => tick().catch((e) => console.warn('scheduler', e));
  run();
  setInterval(run, 15000);
  planTriggers();
  setInterval(planTriggers, 3600_000);
  // جدول الإشعارات والتطبيق مغلق (يُحدَّث عند الفتح وكل ساعة)
  const sync = () => syncPush().catch((e) => console.warn('push', e));
  setTimeout(sync, 3000);
  setInterval(sync, 3600_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { run(); sync(); } });

}
