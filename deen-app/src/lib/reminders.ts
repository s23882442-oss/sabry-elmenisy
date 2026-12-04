import { db, getSetting, type AdhanSettings, type Alarm, type DayTimes } from '../db/db';
import { addDays, parseYmd, ymd } from './date';
import { nextOccurrence } from './alarmRules';
import { PRAYER_AR, PRAYERS5, atTime, getDayTimes } from './prayerTimes';
import { DEFAULT_ADHAN, DEFAULT_REMINDERS, type Reminders } from './scheduler';

/** التذكير بذكر الله على فترات خلال اليوم */
export interface DhikrReminder { enabled: boolean; every: number; from: string; to: string; phrases: string[]; useMyDhikr: boolean; silent: boolean }
/** عبارات ذكر قصيرة مشهورة؛ يمكن للمستخدم تعديلها أو إضافة أذكاره */
export const DEFAULT_PHRASES = ['سبحان الله', 'الحمد لله', 'لا إله إلا الله', 'الله أكبر', 'أستغفر الله', 'لا حول ولا قوة إلا بالله'];
export const DEFAULT_DHIKR_REMINDER: DhikrReminder = { enabled: false, every: 60, from: '08:00', to: '22:00', phrases: DEFAULT_PHRASES, useMyDhikr: false, silent: false };
export const DHIKR_TITLE = 'تذكير: اذكر الله';

export type ItemKind = 'adhan' | 'pre' | 'adhkar' | 'dhikr' | 'alarm' | 'test';
export interface PushItem { at: number; title: string; body: string; tag: string; kind: ItemKind; url?: string; silent?: boolean }

const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const toHm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/** أوقات التذكير بالذكر في اليوم (من ... إلى ... كل ... دقيقة) */
export function dhikrSlots(r: Pick<DhikrReminder, 'every' | 'from' | 'to'>): string[] {
  const a = toMin(r.from), b = toMin(r.to), step = Math.max(15, Math.round(r.every));
  const out: string[] = [];
  for (let t = a; t <= b && out.length < 96; t += step) out.push(toHm(t));
  return out;
}

/** عبارة الذكر لموعد معيّن: تتغير بالتناوب ولا تتكرر بنفس الترتيب كل يوم */
export function phraseFor(date: string, slot: number, list: string[]): string {
  if (!list.length) return DEFAULT_PHRASES[0];
  const day = Math.floor(parseYmd(date).getTime() / 86400000);
  return list[(((day * 5 + slot) % list.length) + list.length) % list.length];
}

export async function dhikrPhrases(r: DhikrReminder): Promise<string[]> {
  const own = r.useMyDhikr ? (await db.dhikr.orderBy('sortOrder').toArray()).map((d) => d.text.trim()).filter(Boolean) : [];
  const list = [...r.phrases.map((p) => p.trim()).filter(Boolean), ...own];
  return list.length ? list : DEFAULT_PHRASES;
}

const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** يبني كل التنبيهات للأيام القادمة (تُستخدم للإشعارات والتطبيق مغلق) */
export function computeItems(o: {
  now: Date; days: DayTimes[]; adhan: AdhanSettings; rem: Reminders; dhikr: DhikrReminder; phrases: string[]; alarms: Alarm[];
}): PushItem[] {
  const out: PushItem[] = [];
  const nowMs = o.now.getTime();
  for (const d of o.days) {
    for (const p of PRAYERS5) {
      const t = atTime(d.date, d[p]).getTime();
      if (o.adhan.perPrayer[p]) out.push({ at: t, kind: 'adhan', tag: `adhan-${p}`, title: `حان الآن موعد أذان ${PRAYER_AR[p]}`, body: `${d[p]} · اضغط لسماع الأذان`, url: `./#/?ring=adhan&p=${p}&at=${t}` });
      if (o.rem.prayerBefore.enabled) out.push({ at: t - o.rem.prayerBefore.minutes * 60000, kind: 'pre', tag: `pre-${p}`, title: `اقترب موعد ${PRAYER_AR[p]}`, body: `بعد ${o.rem.prayerBefore.minutes} دقيقة (${d[p]})` });
    }
    if (o.rem.morning.enabled) out.push({ at: atTime(d.date, o.rem.morning.time).getTime(), kind: 'adhkar', tag: 'morning', title: 'أذكار الصباح', body: 'حان وقت أذكار الصباح', url: './#/dhikr' });
    if (o.rem.evening.enabled) out.push({ at: atTime(d.date, o.rem.evening.time).getTime(), kind: 'adhkar', tag: 'evening', title: 'أذكار المساء', body: 'حان وقت أذكار المساء', url: './#/dhikr' });
    if (o.dhikr.enabled) {
      dhikrSlots(o.dhikr).forEach((hm, i) => {
        const at = atTime(d.date, hm).getTime();
        out.push({ at, kind: 'dhikr', tag: `dhikr-${at}`, title: DHIKR_TITLE, body: clip(phraseFor(d.date, i, o.phrases)), silent: o.dhikr.silent, url: './#/dhikr' });
      });
    }
  }
  // المنبهات: إشعار في موعدها (الرنين الكامل يحتاج فتح التطبيق)
  const horizon = nowMs + o.days.length * 86400000;
  for (const a of o.alarms) {
    let from = o.now;
    for (let k = 0; k < 20; k++) {
      const n = nextOccurrence(a, from);
      if (!n || n.getTime() > horizon) break;
      out.push({ at: n.getTime(), kind: 'alarm', tag: `alarm-${a.id}`, title: a.label || 'منبّه', body: `الساعة ${a.time}`, url: './#/alarms' });
      from = new Date(n.getTime() + 60000);
    }
  }
  return out.filter((i) => i.at > nowMs - 60000).sort((a, b) => a.at - b.at).slice(0, 2500);
}

export async function getDhikrReminder() { return { ...DEFAULT_DHIKR_REMINDER, ...(await getSetting<Partial<DhikrReminder>>('dhikrReminder', {})) }; }
export async function getReminders() { return { ...DEFAULT_REMINDERS, ...(await getSetting<Partial<Reminders>>('reminders', {})) } as Reminders; }

export async function buildSchedule(now = new Date(), nDays = 14): Promise<PushItem[]> {
  const days: DayTimes[] = [];
  for (let i = 0; i < nDays; i++) {
    try { days.push(await getDayTimes(parseYmd(addDays(ymd(now), i)))); } catch { /* يوم بدون مواقيت */ }
  }
  const dhikr = await getDhikrReminder();
  return computeItems({
    now, days, dhikr,
    adhan: await getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN),
    rem: await getReminders(),
    phrases: dhikr.enabled ? await dhikrPhrases(dhikr) : [],
    alarms: (await db.alarms.toArray()).filter((a) => a.enabled),
  });
}
