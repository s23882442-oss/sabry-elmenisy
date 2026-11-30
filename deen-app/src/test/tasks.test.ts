import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { carryOverTasks, planCarryOver } from '../lib/tasks';

describe('task carry-over', () => {
  beforeEach(() => db.tasks.clear());
  it('moves only unfinished past tasks to today, after today\'s tasks, with the original date', () => {
    const { moved } = planCarryOver([
      { id: 1, title: 'a', date: '2026-01-01', done: false, sortOrder: 0 },
      { id: 2, title: 'b', date: '2026-01-01', done: true, sortOrder: 1 },
      { id: 3, title: 'c', date: '2026-01-02', done: false, sortOrder: 0 },
      { id: 4, title: 'today', date: '2026-01-03', done: false, sortOrder: 0 },
    ], '2026-01-03');
    expect(moved.map((t) => [t.id, t.date, t.carriedFrom, t.sortOrder])).toEqual([[1, '2026-01-03', '2026-01-01', 1], [3, '2026-01-03', '2026-01-02', 2]]);
  });
  it('keeps the first carriedFrom when carried twice', () => {
    const { moved } = planCarryOver([{ id: 1, title: 'a', date: '2026-01-02', carriedFrom: '2026-01-01', done: false, sortOrder: 0 }], '2026-01-03');
    expect(moved[0].carriedFrom).toBe('2026-01-01');
  });
  it('persists to IndexedDB and is idempotent', async () => {
    await db.tasks.bulkAdd([{ title: 'x', date: '2026-01-01', done: false, sortOrder: 0 }, { title: 'y', date: '2026-01-01', done: true, sortOrder: 1 }]);
    expect(await carryOverTasks('2026-01-02')).toBe(1);
    expect(await carryOverTasks('2026-01-02')).toBe(0);
    const t = await db.tasks.where('date').equals('2026-01-02').toArray();
    expect(t).toHaveLength(1);
    expect(t[0].carriedFrom).toBe('2026-01-01');
  });
});
