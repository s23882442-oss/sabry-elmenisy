import type { Alarm, RepeatRule } from '../db/db';
import { addDays, parseYmd, ymd } from './date';

export const FIRE_WINDOW_MS = 2 * 60 * 1000;
export const WEEKDAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function matchesDay(rule: RepeatRule, date: string): boolean {
  if (rule.kind === 'daily') return true;
  if (rule.kind === 'once') return rule.date === date;
  return rule.days.includes(parseYmd(date).getDay());
}

export function at(date: string, hm: string): Date {
  const d = parseYmd(date); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d;
}

/** هل يجب أن يرن المنبه الآن؟ يرجع مفتاح الإطلاق أو null */
export function dueKey(a: Alarm, now: Date): string | null {
  if (!a.enabled) return null;
  const t = now.getTime();
  if (a.snoozeUntil && t >= a.snoozeUntil && t - a.snoozeUntil < FIRE_WINDOW_MS) {
    const k = `snooze ${a.snoozeUntil}`;
    return a.lastFired === k ? null : k;
  }
  const date = ymd(now);
  if (!matchesDay(a.repeatRule, date)) return null;
  const fireAt = at(date, a.time).getTime();
  if (t < fireAt || t - fireAt >= FIRE_WINDOW_MS) return null;
  const k = `${date} ${a.time}`;
  return a.lastFired === k ? null : k;
}

/** الموعد القادم للمنبه خلال أسبوعين */
export function nextOccurrence(a: Alarm, now: Date): Date | null {
  if (!a.enabled) return null;
  if (a.snoozeUntil && a.snoozeUntil > now.getTime()) return new Date(a.snoozeUntil);
  for (let i = 0; i < 15; i++) {
    const d = addDays(ymd(now), i);
    if (matchesDay(a.repeatRule, d)) { const x = at(d, a.time); if (x > now) return x; }
  }
  return null;
}

export function describeRule(r: RepeatRule): string {
  if (r.kind === 'daily') return 'يوميًا';
  if (r.kind === 'once') return `مرة واحدة (${r.date})`;
  return r.days.length === 7 ? 'يوميًا' : r.days.map((d) => WEEKDAYS_AR[d]).join('، ');
}
