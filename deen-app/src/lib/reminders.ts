import { db, getSetting, type AdhanSettings, type Alarm, type DayTimes } from '../db/db';
import { addDays, parseYmd, ymd } from './date';
import { nextOccurrence } from './alarmRules';
import { PRAYER_AR, PRAYERS5, atTime, getDayTimes } from './prayerTimes';
import { DEFAULT_ADHAN, DEFAULT_REMINDERS, type Reminders } from './scheduler';
import { getQada, totals } from './qada';
import { getRamadan, suhoorItems } from './ramadan';
import { ayahForDate } from './dailyAyah';
import { hadithFor, loadDailyHadiths, sourceLabel } from './dailyHadith';

/** التذكير بذكر الله على فترات خلال اليوم */
export interface DhikrReminder { enabled: boolean; every: number; from: string; to: string; phrases: string[]; useMyDhikr: boolean; silent: boolean }
/** عبارات ذكر قصيرة مشهورة؛ يمكن للمستخدم تعديلها أو إضافة أذكاره */
export const DEFAULT_PHRASES = ['سبحان الله', 'الحمد لله', 'لا إله إلا الله', 'الله أكبر', 'أستغفر الله', 'لا حول ولا قوة إلا بالله'];
export const DEFAULT_DHIKR_REMINDER: DhikrReminder = { enabled: false, every: 60, from: '08:00', to: '22:00', phrases: DEFAULT_PHRASES, useMyDhikr: false, silent: false };
export const DHIKR_TITLE = 'تذكير: اذكر الله';

export type ItemKind = 'adhan' | 'pre' | 'adhkar' | 'dhikr' | 'alarm' | 'test' | 'sunnah' | 'backup' | 'qada' | 'ramadan' | 'daily';
export interface PushItem { at: number; title: string; body: string; tag: string; kind: ItemKind; url?: string; silent?: boolean }

/** تذكيرات السنن والمناسبات (بالتقويم الهجري أم القرى مع إمكانية تعديل يوم أو يومين حسب بلدك) */
export interface SunnahReminders {
  friday: { enabled: boolean; time: string };
  monThu: boolean;
  whiteDays: boolean;
  occasions: boolean;
  /** وقت تذكيرات «غدًا» */
  eveTime: string;
  hijriOffset: number;
}
export const DEFAULT_SUNNAH: SunnahReminders = { friday: { enabled: false, time: '10:00' }, monThu: false, whiteDays: false, occasions: false, eveTime: '21:00', hijriOffset: 0 };
export async function getSunnah(): Promise<SunnahReminders> { return { ...DEFAULT_SUNNAH, ...(await getSetting<Partial<SunnahReminders>>('sunnahReminders', {})) }; }

const HIJRI_FMT = (() => { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }); } catch { return null; } })();
const HIJRI_AR = (() => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { month: 'long' }); } catch { return null; } })();
/** اليوم والشهر الهجريان لتاريخ ميلادي (yyyy-mm-dd) مع تعديل بالأيام */
export function hijriOf(date: string, offset = 0): { d: number; m: number; y: number; monthAr: string } | null {
  if (!HIJRI_FMT) return null;
  const t = parseYmd(date); t.setHours(12); t.setDate(t.getDate() + offset);
  const parts = Object.fromEntries(HIJRI_FMT.formatToParts(t).map((p) => [p.type, p.value]));
  const d = parseInt(parts.day, 10), m = parseInt(parts.month, 10), y = parseInt(parts.year, 10);
  return Number.isFinite(d) && Number.isFinite(m) ? { d, m, y, monthAr: HIJRI_AR?.format(t) ?? '' } : null;
}

/** المناسبات الهجرية لليوم نفسه (للتقويم) */
export const HIJRI_EVENTS: Record<string, string> = {
  '1-1': 'رأس السنة الهجرية', '1-9': 'تاسوعاء', '1-10': 'عاشوراء',
  '9-1': 'أول رمضان', '10-1': 'عيد الفطر',
  '12-9': 'يوم عرفة', '12-10': 'عيد الأضحى', '12-11': 'أيام التشريق', '12-12': 'أيام التشريق', '12-13': 'أيام التشريق',
};
export const hijriEvent = (m: number, d: number) => HIJRI_EVENTS[`${m}-${d}`] ?? (m === 12 && d <= 8 ? 'العشر من ذي الحجة' : m === 9 ? 'رمضان' : '');

const OCCASIONS: Record<string, string> = {
  '9-1': 'غدًا أول أيام شهر رمضان حسب التقويم — تأكد من إعلان رؤية الهلال في بلدك',
  '10-1': 'غدًا عيد الفطر حسب التقويم — تأكد من الإعلان الرسمي في بلدك',
  '12-1': 'غدًا تبدأ العشر الأوائل من ذي الحجة',
  '12-9': 'غدًا يوم عرفة (٩ ذو الحجة)',
  '12-10': 'غدًا عيد الأضحى (١٠ ذو الحجة)',
  '1-1': 'غدًا أول أيام السنة الهجرية الجديدة (١ محرم)',
  '1-9': 'غدًا تاسوعاء (٩ محرم)',
  '1-10': 'غدًا يوم عاشوراء (١٠ محرم)',
};

/** تذكيرات يوم واحد */
export function sunnahItems(date: string, s: SunnahReminders): PushItem[] {
  const out: PushItem[] = [];
  const wd = parseYmd(date).getDay();
  if (s.friday.enabled && wd === 5) out.push({ at: atTime(date, s.friday.time).getTime(), kind: 'sunnah', tag: `friday-${date}`, title: 'يوم الجمعة', body: 'تذكير بقراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ', url: './#/quran/read?s=18&a=1' });
  const eve = atTime(date, s.eveTime).getTime();
  if (s.monThu && (wd === 0 || wd === 3)) out.push({ at: eve, kind: 'sunnah', tag: `fast-${date}`, title: 'تذكير بالصيام', body: `غدًا ${wd === 0 ? 'الاثنين' : 'الخميس'}: تذكير بصيام التطوع لمن أراد`, url: './#/fasting' });
  const tomorrow = hijriOf(addDays(date, 1), s.hijriOffset);
  if (tomorrow) {
    if (s.whiteDays && tomorrow.d === 13) out.push({ at: eve + 1000, kind: 'sunnah', tag: `white-${date}`, title: 'الأيام البيض', body: `تبدأ الأيام البيض غدًا (١٣–١٥ ${tomorrow.monthAr})`, url: './#/fasting' });
    const occ = OCCASIONS[`${tomorrow.m}-${tomorrow.d}`];
    if (s.occasions && occ) out.push({ at: eve + 2000, kind: 'sunnah', tag: `occ-${date}`, title: 'تذكير بمناسبة', body: occ });
  }
  return out;
}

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
  now: Date; days: DayTimes[]; adhan: AdhanSettings; rem: Reminders; dhikr: DhikrReminder; phrases: string[]; alarms: Alarm[]; sunnah?: SunnahReminders;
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
    if (o.sunnah) out.push(...sunnahItems(d.date, o.sunnah));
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
    sunnah: await getSunnah(),
  }).concat(await backupItem(now), await dailyMsgItems(days.map((d) => d.date)), await qadaItems(days.map((d) => d.date)), suhoorItems(days, await getRamadan(), (await getSunnah()).hijriOffset)).filter((i) => i.at > now.getTime() - 60000).sort((a, b) => a.at - b.at);
}

/** تذكير يومي بقضاء الفوائت */
export async function qadaItems(dates: string[]): Promise<PushItem[]> {
  const q = await getQada();
  const left = totals(q).left;
  if (!q.remind.enabled || !left) return [];
  return dates.map((d) => ({ at: atTime(d, q.remind.time).getTime(), kind: 'qada' as const, tag: `qada-${d}`, title: 'قضاء الفوائت', body: `باقي ${left.toLocaleString('ar-EG')} صلاة. قضاء صلاة واحدة اليوم خطوة`, url: './#/qada' }));
}

/** تذكير بالنسخ الاحتياطي في موعده (الساعة ٨ مساءً) */
async function backupItem(now: Date): Promise<PushItem[]> {
  const p = { remind: true, everyDays: 7, ...(await getSetting<Partial<{ remind: boolean; everyDays: number }>>('backupPrefs', {})) };
  if (!p.remind) return [];
  const last = (await getSetting<number>('lastBackupAt', 0)) || (await getSetting<number>('installedAt', now.getTime()));
  const due = new Date(Math.max(last + p.everyDays * 86400000, now.getTime() + 60000));
  due.setHours(20, 0, 0, 0);
  if (due.getTime() <= now.getTime()) due.setDate(due.getDate() + 1);
  return [{ at: due.getTime(), kind: 'backup', tag: 'backup', title: 'النسخة الاحتياطية', body: 'حان وقت حفظ نسخة احتياطية من بياناتك', url: './#/settings#backup' }];
}

/** رسالة الصباح: آية اليوم وحديث اليوم كإشعار */
export interface DailyMsg { ayah: boolean; hadith: boolean; time: string }
export const DEFAULT_DAILY_MSG: DailyMsg = { ayah: false, hadith: false, time: '07:30' };
export async function getDailyMsg(): Promise<DailyMsg> { return { ...DEFAULT_DAILY_MSG, ...(await getSetting<Partial<DailyMsg>>('dailyMsg', {})) }; }

export async function dailyMsgItems(dates: string[]): Promise<PushItem[]> {
  const m = await getDailyMsg();
  const out: PushItem[] = [];
  if (!m.ayah && !m.hadith) return out;
  const hadiths = m.hadith ? await loadDailyHadiths().catch(() => []) : [];
  for (const d of dates) {
    const at = atTime(d, m.time).getTime();
    if (m.ayah) {
      const x = await ayahForDate(parseYmd(d)).catch(() => null);
      if (x) out.push({ at, kind: 'daily', tag: `ayah-${d}`, title: `آية اليوم · ${x.ref}`, body: clip(`﴿${x.a.text}﴾`, 220), url: `./#/quran/read?s=${x.a.sura}&a=${x.a.aya}` });
    }
    const h = m.hadith ? hadithFor(hadiths, parseYmd(d)) : null;
    if (h) out.push({ at: at + 1000, kind: 'daily', tag: `hadith-${d}`, title: `حديث اليوم · ${sourceLabel(h)}`, body: clip(h.t, 220), url: './#/' });
  }
  return out;
}
