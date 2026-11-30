import { describe, expect, it } from 'vitest';
import { newSrs, review, splitRange } from '../lib/srs';

describe('SM-2', () => {
  const today = '2026-01-10';
  it('first good review → 1 day, second → 6 days, then × ease', () => {
    let s = review(newSrs(today), 'good', today);
    expect(s).toMatchObject({ interval: 1, repetitions: 1, dueDate: '2026-01-11' });
    s = review(s, 'good', '2026-01-11');
    expect(s).toMatchObject({ interval: 6, repetitions: 2, dueDate: '2026-01-17' });
    s = review(s, 'good', '2026-01-17');
    expect(s.interval).toBe(15); // 6 × 2.5
    expect(s.dueDate).toBe('2026-02-01');
  });
  it('easy grows faster and raises ease; hard lowers ease', () => {
    const e = review(review(newSrs(today), 'easy', today), 'easy', today);
    const g = review(review(newSrs(today), 'good', today), 'good', today);
    expect(e.ease).toBeGreaterThan(g.ease);
    const h = review(review(newSrs(today), 'good', today), 'hard', today);
    expect(h.ease).toBeLessThan(2.5);
    expect(h.interval).toBe(3);
  });
  it('hard on a new item keeps it for tomorrow without counting a repetition', () => {
    expect(review(newSrs(today), 'hard', today)).toMatchObject({ interval: 1, repetitions: 0, dueDate: '2026-01-11' });
  });
  it('ease never drops below 1.3', () => {
    let s = review(newSrs(today), 'good', today);
    for (let i = 0; i < 20; i++) s = review(s, 'hard', today);
    expect(s.ease).toBeGreaterThanOrEqual(1.3);
  });
  it('splits ranges into even daily portions', () => {
    expect(splitRange(1, 30, 10)).toHaveLength(10);
    expect(splitRange(1, 30, 4)).toEqual([[1, 8], [9, 16], [17, 23], [24, 30]]);
    expect(splitRange(1, 3, 10)).toEqual([[1, 1], [2, 2], [3, 3]]);
  });
});
