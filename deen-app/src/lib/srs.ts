import type { Rating, SrsState } from '../db/db';
import { addDays } from './date';

const Q: Record<Rating, number> = { hard: 3, good: 4, easy: 5 };

/** خوارزمية SM-2 للمراجعة المتباعدة. الصعب = 3، جيد = 4، سهل = 5 */
export function review(s: SrsState, rating: Rating, today: string): SrsState {
  const q = Q[rating];
  let { ease, interval, repetitions } = s;
  if (rating === 'hard' && repetitions === 0) {
    interval = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = rating === 'hard' ? 3 : 6;
    else interval = Math.max(1, Math.round(interval * (rating === 'hard' ? 1.2 : ease)));
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  if (rating === 'easy') interval = Math.max(interval, s.interval + 1);
  return { ease: Math.round(ease * 100) / 100, interval, repetitions, dueDate: addDays(today, interval), lastRating: rating };
}

export function newSrs(dueDate: string): SrsState {
  return { dueDate, ease: 2.5, interval: 0, repetitions: 0 };
}

/** تقسيم مدى من الآيات إلى أجزاء يومية متساوية تقريبًا */
export function splitRange(start: number, end: number, days: number): [number, number][] {
  const total = end - start + 1;
  const n = Math.max(1, Math.min(days, total));
  const out: [number, number][] = [];
  let from = start;
  for (let i = 0; i < n; i++) {
    const size = Math.floor(total / n) + (i < total % n ? 1 : 0);
    out.push([from, from + size - 1]);
    from += size;
  }
  return out;
}
