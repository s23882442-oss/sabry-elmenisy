/** وضع رمضان: يعمل تلقائيًا في شهر رمضان (حسب التقويم مع تعديل التاريخ الهجري) أو يدويًا */
import { getSetting, setSetting, type DayTimes } from '../db/db';
import { atTime } from './prayerTimes';
import { getSunnah, hijriOf, type PushItem } from './reminders';

export interface RamadanPrefs {
  mode: 'auto' | 'on' | 'off';
  /** دقائق احتياط تُعرض كـ«إمساك» قبل الفجر (٠ = الإمساك عند أذان الفجر) */
  precaution: number;
  suhoor: { enabled: boolean; before: number };
  /** سجل التراويح: التاريخ ← عدد الركعات (٠ = لم تُصلَّ) */
  taraweeh: Record<string, number>;
}
export const DEFAULT_RAMADAN: RamadanPrefs = { mode: 'auto', precaution: 0, suhoor: { enabled: false, before: 45 }, taraweeh: {} };
export async function getRamadan(): Promise<RamadanPrefs> {
  const v = await getSetting<Partial<RamadanPrefs>>('ramadan', {});
  return { ...DEFAULT_RAMADAN, ...v, suhoor: { ...DEFAULT_RAMADAN.suhoor, ...v.suhoor }, taraweeh: { ...v.taraweeh } };
}
export async function updateRamadan(p: Partial<RamadanPrefs>) { await setSetting('ramadan', { ...(await getRamadan()), ...p }); }

/** يوم رمضان (١..٣٠) أو null لو ليس رمضان */
export function ramadanDay(date: string, offset: number): number | null {
  const h = hijriOf(date, offset);
  return h && h.m === 9 ? h.d : null;
}

export async function ramadanStatus(date: string): Promise<{ active: boolean; day: number | null; prefs: RamadanPrefs }> {
  const [prefs, s] = await Promise.all([getRamadan(), getSunnah()]);
  const day = ramadanDay(date, s.hijriOffset);
  const active = prefs.mode === 'on' || (prefs.mode === 'auto' && day !== null);
  return { active, day, prefs };
}

/** الحدث القادم: الإمساك أو الإفطار */
export function nextRamadanEvent(t: DayTimes, tomorrow: DayTimes | undefined, now: Date, precaution: number): { kind: 'imsak' | 'iftar'; at: Date } | null {
  const imsak = (d: DayTimes) => new Date(atTime(d.date, d.fajr).getTime() - precaution * 60000);
  const iftar = atTime(t.date, t.maghrib);
  const todayImsak = imsak(t);
  if (now < todayImsak) return { kind: 'imsak', at: todayImsak };
  if (now < iftar) return { kind: 'iftar', at: iftar };
  return tomorrow ? { kind: 'imsak', at: imsak(tomorrow) } : null;
}

/** تذكير السحور لأيام رمضان */
export function suhoorItems(days: DayTimes[], prefs: RamadanPrefs, offset: number): PushItem[] {
  if (!prefs.suhoor.enabled || prefs.mode === 'off') return [];
  return days.filter((d) => prefs.mode === 'on' || ramadanDay(d.date, offset) !== null).map((d) => {
    const at = atTime(d.date, d.fajr).getTime() - prefs.suhoor.before * 60000;
    return { at, kind: 'ramadan' as const, tag: `suhoor-${d.date}`, title: 'وقت السحور', body: `يؤذّن الفجر بعد ${prefs.suhoor.before} دقيقة (${d.fajr})`, url: './#/ramadan' };
  });
}
