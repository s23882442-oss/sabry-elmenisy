import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hadithFor, sourceLabel, type DailyHadith } from '../lib/dailyHadith';

const list: DailyHadith[] = JSON.parse(readFileSync(new URL('../../public/data/hadith-daily.json', import.meta.url), 'utf8'));

describe('daily hadith', () => {
  it('bundled data: 42 Nawawi + 40 Qudsi, no markup', () => {
    expect(list.filter((h) => h.c === 'nawawi')).toHaveLength(42);
    expect(list.filter((h) => h.c === 'qudsi')).toHaveLength(40);
    expect(list.every((h) => h.t.length > 50 && !/[<>]/.test(h.t))).toBe(true);
    expect(list[0].t).toContain('إنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ');
  });
  it('changes every day, same all day, cycles', () => {
    const a = hadithFor(list, new Date(2026, 11, 4, 0, 5))!, b = hadithFor(list, new Date(2026, 11, 4, 23, 55))!;
    const c = hadithFor(list, new Date(2026, 11, 5, 0, 1))!;
    expect(a).toBe(b); expect(c).not.toBe(a);
    const seen = new Set(Array.from({ length: list.length }, (_, i) => hadithFor(list, new Date(2026, 0, 1 + i))));
    expect(seen.size).toBe(list.length);
    expect(hadithFor(list, new Date(2026, 11, 4), 1)).toBe(c);
    expect(sourceLabel(list[1])).toBe('الأحاديث القدسية الأربعون، الحديث رقم 1');
  });
});

import { gradeAr, graderAr } from '../lib/hadithLib';
describe('hadith grades', () => {
  it('translates grade terms', () => {
    expect(gradeAr('Sahih')).toBe('صحيح');
    expect(gradeAr('Hasan Sahih')).toBe('حسن صحيح');
    expect(gradeAr('Isnaad Sahih')).toBe('إسناده صحيح');
    expect(gradeAr('Daif Isnaad')).toBe('إسناده ضعيف');
    expect(gradeAr('Sahih Lighairihi')).toBe('صحيح لغيره');
    expect(gradeAr('Very Daif')).toBe('ضعيف جدًا');
    expect(gradeAr('Sahih - Agreed Upon')).toBe('صحيح — متفق عليه');
    expect(gradeAr('Something Odd')).toBe('Something Odd');
    expect(graderAr('Al-Albani')).toBe('الألباني');
  });
});
