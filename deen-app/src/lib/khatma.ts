import type { QuranMeta } from './quran';
import { TOTAL_AYAHS } from './quran';
import { addDays, parseYmd } from './date';

/**
 * حدود الختمة بفهرس الآية العام (0..6235).
 * إن وُجدت بيانات الصفحات نقسّم بالصفحات ليكون الورد اليومي صفحات كاملة، وإلا نقسّم بالآيات.
 */
export function unitStarts(meta: QuranMeta | null): number[] {
  if (meta?.pages.length && meta.suras.length) {
    const start = new Map(meta.suras.map((s) => [s.index, s.start]));
    return meta.pages.map((p) => (start.get(p.sura) ?? 0) + p.aya - 1);
  }
  return Array.from({ length: TOTAL_AYAHS }, (_, i) => i);
}

/** ورد اليوم رقم n (يبدأ من 0): من فهرس إلى فهرس (شامل) */
export function dayPortion(starts: number[], days: number, n: number): { from: number; to: number } {
  const units = starts.length;
  const a = Math.floor((units * n) / days), b = Math.floor((units * (n + 1)) / days);
  const from = starts[Math.min(a, units - 1)];
  const to = b >= units ? TOTAL_AYAHS - 1 : starts[b] - 1;
  return { from, to: Math.max(from, to) };
}

export function dayIndex(startDate: string, today: string): number {
  return Math.round((parseYmd(today).getTime() - parseYmd(startDate).getTime()) / 86400000);
}

export interface KhatmaStatus { day: number; portion: { from: number; to: number } | null; expected: number; behind: number; pct: number; done: boolean; endDate: string }

/** حالة الختمة اليوم: الورد المطلوب، والمتوقع الوصول إليه، والتأخر بالآيات */
export function khatmaStatus(k: { startDate: string; days: number; position: number }, starts: number[], today: string): KhatmaStatus {
  const day = dayIndex(k.startDate, today);
  const done = k.position >= TOTAL_AYAHS;
  const inRange = day >= 0 && day < k.days;
  const portion = inRange ? dayPortion(starts, k.days, day) : null;
  const expected = day < 0 ? 0 : day >= k.days ? TOTAL_AYAHS : dayPortion(starts, k.days, day).to + 1;
  return { day, portion, expected, behind: Math.max(0, expected - k.position), pct: Math.min(100, Math.round((k.position / TOTAL_AYAHS) * 100)), done, endDate: addDays(k.startDate, k.days - 1) };
}
