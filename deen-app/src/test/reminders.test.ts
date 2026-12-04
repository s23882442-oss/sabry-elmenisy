import { describe, expect, it } from 'vitest';
import { DEFAULT_DHIKR_REMINDER, DEFAULT_PHRASES, computeItems, dhikrSlots, phraseFor } from '../lib/reminders';
import { DEFAULT_ADHAN, DEFAULT_REMINDERS } from '../lib/scheduler';
import type { DayTimes } from '../db/db';

const day = (date: string): DayTimes => ({ date, fajr: '05:10', sunrise: '06:30', dhuhr: '12:20', asr: '15:40', maghrib: '18:05', isha: '19:25' });

describe('التذكير بذكر الله', () => {
  it('أوقات التذكير خلال الفترة', () => {
    expect(dhikrSlots({ every: 60, from: '08:00', to: '11:00' })).toEqual(['08:00', '09:00', '10:00', '11:00']);
    expect(dhikrSlots({ every: 90, from: '09:00', to: '12:00' })).toEqual(['09:00', '10:30', '12:00']);
    expect(dhikrSlots({ every: 60, from: '22:00', to: '08:00' })).toEqual([]);
    expect(dhikrSlots({ every: 1, from: '00:00', to: '23:59' }).length).toBe(96); // حد أدنى ١٥ دقيقة
  });
  it('العبارات تتناوب', () => {
    const a = [0, 1, 2, 3, 4, 5].map((i) => phraseFor('2026-12-04', i, DEFAULT_PHRASES));
    expect(new Set(a).size).toBe(6);
    expect(phraseFor('2026-12-04', 0, [])).toBe(DEFAULT_PHRASES[0]);
  });
});

describe('جدول الإشعارات', () => {
  const now = new Date(2026, 11, 4, 12, 0);
  it('الأذان والتذكيرات والمنبهات بترتيب زمني ومن المستقبل فقط', () => {
    const items = computeItems({
      now, days: [day('2026-12-04'), day('2026-12-05')],
      adhan: { ...DEFAULT_ADHAN, perPrayer: { ...DEFAULT_ADHAN.perPrayer, asr: false } },
      rem: { ...DEFAULT_REMINDERS, prayerBefore: { enabled: true, minutes: 10 }, morning: { enabled: true, time: '06:45' } },
      dhikr: { ...DEFAULT_DHIKR_REMINDER, enabled: true, every: 120, from: '13:00', to: '17:00', silent: true },
      phrases: ['سبحان الله', 'الحمد لله'],
      alarms: [{ id: 7, label: 'قيام', time: '03:30', repeatRule: { kind: 'daily' }, enabled: true, sound: 'builtin:chime', volume: 80, snoozeMinutes: 5 }],
    });
    expect(items.every((i, k) => k === 0 || items[k - 1].at <= i.at)).toBe(true);
    expect(items[0].at).toBeGreaterThan(now.getTime() - 60000);
    const today = items.filter((i) => new Date(i.at).getDate() === 4);
    expect(today.filter((i) => i.kind === 'adhan').map((i) => i.tag)).toEqual(['adhan-dhuhr', 'adhan-maghrib', 'adhan-isha']);
    expect(today.find((i) => i.tag === 'pre-dhuhr')!.at).toBe(new Date(2026, 11, 4, 12, 10).getTime());
    const dh = today.filter((i) => i.kind === 'dhikr');
    expect(dh.map((i) => new Date(i.at).getHours())).toEqual([13, 15, 17]);
    expect(dh.every((i) => i.silent && i.title.includes('اذكر الله'))).toBe(true);
    expect(items.filter((i) => i.kind === 'adhan' && i.tag === 'adhan-fajr')).toHaveLength(1); // فجر الغد فقط
    expect(items.filter((i) => i.kind === 'alarm').length).toBeGreaterThanOrEqual(1);
    expect(items.find((i) => i.tag === 'adhan-fajr')!.url).toMatch(/ring=adhan&p=fajr&at=\d+/);
    expect(items.filter((i) => i.tag === 'morning')).toHaveLength(1);
  });
});
