import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import { computeMonthLocal, DUBAI, getMonthTimes, nextPrayer, parseAladhan } from '../lib/prayerTimes';

const day = (d: number) => ({
  timings: { Fajr: '05:20 (+04)', Sunrise: '06:40 (+04)', Dhuhr: '12:15 (+04)', Asr: '15:20 (+04)', Maghrib: '17:40 (+04)', Isha: '18:58 (+04)' },
  date: { gregorian: { date: `${String(d).padStart(2, '0')}-01-2026` }, hijri: { day: '10', year: '1447', month: { ar: 'رجب' } } },
});
const okFetch = () => vi.fn(async () => new Response(JSON.stringify({ data: Array.from({ length: 31 }, (_, i) => day(i + 1)) })));
const failFetch = () => vi.fn(async () => { throw new TypeError('offline'); });

describe('prayer times caching', () => {
  beforeEach(async () => { await db.prayerTimes.clear(); await db.settings.clear(); });
  it('parses Aladhan responses (strips timezone suffix)', () => {
    const [d] = parseAladhan([day(5)]);
    expect(d).toMatchObject({ date: '2026-01-05', fajr: '05:20', isha: '18:58' });
  });
  it('fetches once then serves the month from cache', async () => {
    const f = okFetch();
    const a = await getMonthTimes(new Date(2026, 0, 15), f as unknown as typeof fetch);
    expect(a.source).toBe('aladhan');
    const b = await getMonthTimes(new Date(2026, 0, 20), f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect(b.days).toHaveLength(31);
  });
  it('offline with no cache → computes locally with the adhan library', async () => {
    const c = await getMonthTimes(new Date(2026, 0, 15), failFetch() as unknown as typeof fetch);
    expect(c.source).toBe('local');
    expect(c.days).toHaveLength(31);
    expect(c.days[0].fajr).toMatch(/^\d\d:\d\d$/);
  });
  it('local Dubai times are in a sane range', () => {
    const d = computeMonthLocal(2026, 5, DUBAI)[20]; // 21 June
    const h = (s: string) => Number(s.slice(0, 2));
    expect(h(d.fajr)).toBeGreaterThanOrEqual(3);
    expect(h(d.fajr)).toBeLessThanOrEqual(4);
    expect(h(d.dhuhr)).toBe(12);
    expect(h(d.maghrib)).toBe(19);
  });
  it('next prayer rolls over to tomorrow\'s Fajr after Isha', () => {
    const [t, tm] = parseAladhan([day(5), day(6)]);
    expect(nextPrayer(t, tm, new Date(2026, 0, 5, 13, 0))?.name).toBe('asr');
    const n = nextPrayer(t, tm, new Date(2026, 0, 5, 20, 0))!;
    expect(n.name).toBe('fajr');
    expect(n.at.getDate()).toBe(6);
  });
});

import { calcCode, suggestCalc } from '../lib/prayerTimes';
describe('calculation methods', () => {
  it('Egypt method gives earlier fajr than Dubai-ish and differs; hanafi asr later', () => {
    const cairo = { lat: 30.0444, lng: 31.2357, label: 'القاهرة' };
    const d = computeMonthLocal(2026, 5, cairo, { method: 'egypt', school: 'shafi' })[20];
    const u = computeMonthLocal(2026, 5, cairo, { method: 'ummalqura', school: 'shafi' })[20];
    const h = computeMonthLocal(2026, 5, cairo, { method: 'egypt', school: 'hanafi' })[20];
    expect(d.fajr).not.toBe(u.fajr);
    expect(h.asr > d.asr).toBe(true);
    expect(d.dhuhr).toBe(h.dhuhr);
  });
  it('codes and suggestions', () => {
    expect(calcCode({ method: 'dubai', school: 'shafi' })).toBe(160);
    expect(calcCode({ method: 'egypt', school: 'hanafi' })).toBe(51);
    expect(suggestCalc(30.04, 31.23)).toBe('egypt');
    expect(suggestCalc(25.2, 55.27)).toBe('dubai');
    expect(suggestCalc(21.42, 39.82)).toBe('ummalqura');
    expect(suggestCalc(51.5, -0.1)).toBeNull();
  });
});
