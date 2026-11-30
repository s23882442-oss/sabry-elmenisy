import { describe, expect, it } from 'vitest';
import type { Alarm } from '../db/db';
import { dueKey, matchesDay, nextOccurrence } from '../lib/alarmRules';

const base: Alarm = { id: 1, label: 'x', time: '05:00', repeatRule: { kind: 'daily' }, enabled: true, sound: 'builtin:beep', volume: 80, snoozeMinutes: 5 };

describe('alarm rules', () => {
  it('fires within the 2-minute window only, once per occurrence', () => {
    expect(dueKey(base, new Date(2026, 0, 5, 4, 59))).toBeNull();
    const k = dueKey(base, new Date(2026, 0, 5, 5, 0, 30));
    expect(k).toBe('2026-01-05 05:00');
    expect(dueKey({ ...base, lastFired: k! }, new Date(2026, 0, 5, 5, 1))).toBeNull();
    expect(dueKey(base, new Date(2026, 0, 5, 5, 3))).toBeNull();
  });
  it('respects weekday and once rules', () => {
    expect(matchesDay({ kind: 'weekdays', days: [5] }, '2026-01-02')).toBe(true); // Friday
    expect(matchesDay({ kind: 'weekdays', days: [5] }, '2026-01-03')).toBe(false);
    expect(matchesDay({ kind: 'once', date: '2026-01-03' }, '2026-01-03')).toBe(true);
  });
  it('snooze fires at snoozeUntil', () => {
    const until = new Date(2026, 0, 5, 5, 5).getTime();
    expect(dueKey({ ...base, snoozeUntil: until }, new Date(until + 1000))).toBe(`snooze ${until}`);
  });
  it('disabled alarms never fire and have no next occurrence', () => {
    expect(dueKey({ ...base, enabled: false }, new Date(2026, 0, 5, 5, 0))).toBeNull();
    expect(nextOccurrence({ ...base, enabled: false }, new Date())).toBeNull();
  });
  it('next occurrence skips to the next matching weekday', () => {
    const n = nextOccurrence({ ...base, repeatRule: { kind: 'weekdays', days: [5] } }, new Date(2026, 0, 3, 12));
    expect(n?.getDate()).toBe(9);
  });
});
