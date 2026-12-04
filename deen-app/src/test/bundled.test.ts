import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseTanzilText, TOTAL_AYAHS } from '../lib/quran';
import { normalizeArabic, rasmKey } from '../lib/arabic';

const read = (p: string) => readFileSync(new URL(`../../public/${p}`, import.meta.url));

describe('الملفات المضمّنة مع التطبيق', () => {
  it('نص تنزيل العثماني سليم ولم يُعدَّل', () => {
    const buf = read('data/quran-uthmani.txt');
    expect(createHash('sha256').update(buf).digest('hex')).toBe('6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f');
    const ayahs = parseTanzilText(buf.toString('utf8'));
    expect(ayahs).toHaveLength(TOTAL_AYAHS);
    expect(ayahs[0]).toMatchObject({ sura: 1, aya: 1 });
    expect(ayahs.at(-1)).toMatchObject({ sura: 114, aya: 6 });
  });
  it('بيانات السور تطابق النص', () => {
    // محلل XML الكامل يعمل في المتصفح (DOMParser) ويُختبر في e2e؛ هنا نطابق الأعداد مباشرة
    const xml = read('data/quran-data.xml').toString('utf8');
    const ayahs = parseTanzilText(read('data/quran-uthmani.txt').toString('utf8'));
    const suras = [...xml.matchAll(/<sura index="(\d+)" ayas="(\d+)"[^>]*? name="([^"]+)"/g)];
    expect(suras).toHaveLength(114);
    expect(xml.match(/<juz index=/g)).toHaveLength(30);
    expect(xml.match(/<page index=/g)).toHaveLength(604);
    for (const [, i, n] of suras) expect(ayahs.filter((a) => a.sura === +i)).toHaveLength(+n);
    expect(suras[0][3]).toBe('الفاتحة');
  });
  it('كل صوت أذان مسجّل موجود وله رخصة ومصدر', () => {
    const voices = JSON.parse(read('audio/voices.json').toString('utf8'));
    expect(voices.length).toBeGreaterThanOrEqual(3);
    for (const v of voices) {
      expect(v.license).toMatch(/CC|public/i);
      expect(v.source).toMatch(/^https:\/\//);
      expect(read(`audio/${v.file}`).length).toBeGreaterThan(100_000);
    }
  });

  it('البحث بالإملاء المعتاد يجد الآيات في الرسم العثماني', () => {
    const ayahs = parseTanzilText(read('data/quran-uthmani.txt').toString('utf8'));
    const find = (q: string) => ayahs.filter((a) => normalizeArabic(a.text).includes(normalizeArabic(q)) || rasmKey(a.text).includes(rasmKey(q))).map((a) => `${a.sura}:${a.aya}`);
    expect(find('الحمد لله رب العالمين')).toContain('1:2');
    expect(find('الرحمن الرحيم')).toContain('1:3');
    expect(find('اهدنا الصراط المستقيم')).toContain('1:6');
    expect(find('ذلك الكتاب لا ريب فيه')).toContain('2:2');
    expect(find('واقيموا الصلاة واتوا الزكاة').length).toBeGreaterThan(5);
    expect(find('الله لا اله الا هو الحي القيوم')).toContain('2:255');
    expect(find('قل هو الله احد')).toContain('112:1');
    expect(find('يا ايها الذين امنوا').length).toBeGreaterThan(80);
    expect(find('ابراهيم').length).toBeGreaterThan(60);
  });
});
