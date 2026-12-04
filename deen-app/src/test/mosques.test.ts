import { describe, expect, it } from 'vitest';
import { bearingDeg, directionAr, distanceM, fmtDist } from '../lib/mosques';
import { isDue } from '../lib/autoBackup';

describe('mosques geo', () => {
  it('distance & direction', () => {
    const a = { lat: 30.0444, lng: 31.2357 };
    expect(Math.round(distanceM(a, { lat: 30.0534, lng: 31.2357 }))).toBeGreaterThan(990);
    expect(directionAr(bearingDeg(a, { lat: 30.06, lng: 31.2357 }))).toBe('الشمال');
    expect(directionAr(bearingDeg(a, { lat: 30.0444, lng: 31.25 }))).toBe('الشرق');
    expect(fmtDist(432)).toBe('430 م'); expect(fmtDist(2345)).toBe('2.3 كم');
  });
  it('backup due', () => {
    expect(isDue(0, { remind: true, everyDays: 7 }, 8 * 86400000)).toBe(true);
    expect(isDue(Date.now() - 86400000, { remind: true, everyDays: 7 })).toBe(false);
  });
});
