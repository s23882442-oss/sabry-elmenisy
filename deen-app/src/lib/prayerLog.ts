import { db, type PrayerName, type PrayerStatus, type PrayerLog } from '../db/db';
import { addDays } from './date';
import { PRAYERS5 } from './prayerTimes';

export const STATUS_AR: Record<PrayerStatus, string> = { ontime: 'في وقتها', late: 'متأخرة', missed: 'فاتت', none: 'لم تُحدد' };
export const STATUS_COLOR: Record<PrayerStatus, string> = {
  ontime: 'bg-emerald-600 text-white', late: 'bg-amber-500 text-white', missed: 'bg-rose-600 text-white', none: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export function setPrayer(date: string, prayer: PrayerName, status: PrayerStatus) {
  if (status === 'none') return db.prayerLogs.delete([date, prayer]);
  return db.prayerLogs.put({ date, prayer, status, updatedAt: Date.now() });
}

const prayed = (s?: PrayerStatus) => s === 'ontime' || s === 'late';

/** عدد الأيام المتتالية التي صُليت فيها الخمس كلها؛ اليوم الحالي لا يكسر السلسلة إن لم يكتمل بعد */
export function streak(logs: PrayerLog[], today: string): number {
  const by = new Map<string, number>();
  for (const l of logs) if (PRAYERS5.includes(l.prayer as never) && prayed(l.status)) by.set(l.date, (by.get(l.date) ?? 0) + 1);
  let d = (by.get(today) ?? 0) === 5 ? today : addDays(today, -1);
  let n = 0;
  while ((by.get(d) ?? 0) === 5) { n++; d = addDays(d, -1); }
  return n;
}
