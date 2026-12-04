import { describe, expect, it } from 'vitest';
import { angleDiff, distanceToKaabaKm, qiblaBearing } from '../lib/qibla';
import { rasmKey, normalizeArabic, snippet } from '../lib/arabic';
import { dayPortion, khatmaStatus, unitStarts } from '../lib/khatma';
import { TOTAL_AYAHS, type QuranMeta } from '../lib/quran';

describe('qibla', () => {
  it('matches published bearings for known cities (±1°)', () => {
    expect(qiblaBearing(25.2048, 55.2708)).toBeCloseTo(258.2, 0); // دبي
    expect(qiblaBearing(30.0444, 31.2357)).toBeCloseTo(136.1, 0); // القاهرة
    expect(qiblaBearing(40.7128, -74.006)).toBeCloseTo(58.5, 0); // نيويورك
  });
  it('distance Dubai → Makkah ≈ 1,630 km', () => {
    expect(distanceToKaabaKm(25.2048, 55.2708)).toBeGreaterThan(1600);
    expect(distanceToKaabaKm(25.2048, 55.2708)).toBeLessThan(1660);
  });
  it('angleDiff takes the short way round', () => {
    expect(angleDiff(10, 350)).toBe(20);
    expect(angleDiff(350, 10)).toBe(-20);
    expect(angleDiff(180, 0)).toBe(180);
  });
});

describe('arabic normalisation (search only)', () => {
  it('ignores tashkeel, tatweel, alef/ya/ta-marbuta variants', () => {
    expect(normalizeArabic('الصَّلَاةُ')).toBe(normalizeArabic('الصلاه'));
    expect(normalizeArabic('إيمان')).toBe(normalizeArabic('ايمان'));
    expect(normalizeArabic('مُوسَىٰ')).toBe(normalizeArabic('موسي'));
    expect(normalizeArabic('صـــبر')).toBe('صبر');
  });
  it('snippet keeps context around the match', () => {
    const s = snippet('أ'.repeat(200) + ' الصَّبْرُ ' + 'ب'.repeat(200), 'الصبر', 20);
    expect(s).toContain('…');
    expect(s.length).toBeLessThan(80);
  });
});

describe('khatma', () => {
  const ayahStarts = unitStarts(null);
  it('portions cover every ayah exactly once, in order', () => {
    for (const days of [1, 7, 30, 60, 365]) {
      let next = 0;
      for (let n = 0; n < days; n++) {
        const p = dayPortion(ayahStarts, days, n);
        expect(p.from).toBe(next);
        next = p.to + 1;
      }
      expect(next).toBe(TOTAL_AYAHS);
    }
  });
  it('page-based portions start on page boundaries', () => {
    const counts = Array(114).fill(54); counts[0] = TOTAL_AYAHS - 54 * 113;
    let start = 0;
    const suras = counts.map((n, i) => { const s = { index: i + 1, ayas: n, start }; start += n; return s; });
    const pages: { sura: number; aya: number }[] = [];
    suras.forEach((s) => { for (let a = 1; a <= s.ayas; a += 10) pages.push({ sura: s.index, aya: a }); });
    const meta: QuranMeta = { suras, juzs: [], pages };
    const starts = unitStarts(meta);
    const p = dayPortion(starts, 30, 3);
    expect(starts).toContain(p.from);
    expect(starts).toContain(p.to + 1);
  });
  it('status reports today\'s portion and remaining ayahs', () => {
    const k = { startDate: '2026-12-01', days: 30, position: 0 };
    const st = khatmaStatus(k, ayahStarts, '2026-12-02');
    expect(st.day).toBe(1);
    expect(st.portion!.from).toBe(dayPortion(ayahStarts, 30, 1).from);
    expect(st.behind).toBe(st.expected);
    expect(khatmaStatus({ ...k, position: st.expected }, ayahStarts, '2026-12-02').behind).toBe(0);
    expect(khatmaStatus({ ...k, position: TOTAL_AYAHS }, ayahStarts, '2026-12-02').done).toBe(true);
    expect(khatmaStatus(k, ayahStarts, '2026-12-30').endDate).toBe('2026-12-30');
  });
});
