import { beforeEach, describe, expect, it } from 'vitest';
import { db, setSetting, type DayTimes } from '../db/db';
import { computeZakat, toKarat21 } from '../lib/zakat';
import { addOwed, getQada, importMissed, markDone, missedNotImported, saveQada, totals, DEFAULT_QADA } from '../lib/qada';
import { nextRamadanEvent, ramadanDay, suhoorItems, DEFAULT_RAMADAN } from '../lib/ramadan';
import { hijriEvent, hijriOf, buildSchedule } from '../lib/reminders';
import { wrapLines } from '../lib/shareImage';
import { hijriMonthDays } from '../pages/HijriCalendar';
import { recKey, parseRecKey } from '../lib/recordings';

const day = (date: string): DayTimes => ({ date, fajr: '05:10', sunrise: '06:30', dhuhr: '12:20', asr: '15:40', maghrib: '18:05', isha: '19:25' });

describe('حاسبة الزكاة', () => {
  it('النصاب ٨٥ جرام عيار ٢١ وربع العشر', () => {
    const r = computeZakat({ gold21Price: 4000, cash: 400000, goldSavingsGrams21: 0, investments: 0, debts: 0 });
    expect(r.nisab).toBe(340000);
    expect(r.reached).toBe(true);
    expect(r.zakat).toBe(10000);
  });
  it('أقل من النصاب: لا زكاة، والديون تُخصم', () => {
    const r = computeZakat({ gold21Price: 4000, cash: 400000, goldSavingsGrams21: 0, investments: 0, debts: 100000 });
    expect(r.total).toBe(300000);
    expect(r.reached).toBe(false);
    expect(r.zakat).toBe(0);
  });
  it('الذهب المدخر يُحسب بقيمته، والقيم السالبة تُهمل', () => {
    const r = computeZakat({ gold21Price: 1000, cash: -5, goldSavingsGrams21: 100, investments: NaN, debts: 0 });
    expect(r.total).toBe(100000);
    expect(r.zakat).toBe(2500);
    expect(toKarat21(21, 24)).toBe(24);
    expect(toKarat21(28, 18)).toBe(24);
  });
  it('بدون سعر الذهب لا يُحسب شيء', () => {
    expect(computeZakat({ gold21Price: 0, cash: 1e9, goldSavingsGrams21: 0, investments: 0, debts: 0 }).reached).toBe(false);
  });
});

describe('قضاء الفوائت', () => {
  beforeEach(async () => { await saveQada(DEFAULT_QADA); await db.prayerLogs.clear(); });
  it('إضافة أيام كاملة والقضاء والتراجع', async () => {
    await addOwed({ fajr: 3, dhuhr: 3, asr: 3, maghrib: 3, isha: 3 });
    await markDone('fajr'); await markDone('fajr'); await markDone('isha');
    let q = await getQada();
    expect(totals(q)).toMatchObject({ owed: 15, done: 3, left: 12, pct: 20 });
    await markDone('fajr', -1);
    q = await getQada();
    expect(q.done.fajr).toBe(1);
    // لا يتجاوز العدد المطلوب
    for (let i = 0; i < 10; i++) await markDone('isha');
    expect((await getQada()).done.isha).toBe(3);
    // الإنقاص لا ينزل تحت الصفر ويقص المنجز
    await addOwed({ isha: -10 });
    q = await getQada();
    expect(q.owed.isha).toBe(0);
    expect(q.done.isha).toBe(0);
  });
  it('استيراد الصلوات المسجلة «فاتت» مرة واحدة فقط', async () => {
    await db.prayerLogs.bulkPut([
      { date: '2026-12-01', prayer: 'fajr', status: 'missed', updatedAt: 1 },
      { date: '2026-12-02', prayer: 'asr', status: 'missed', updatedAt: 1 },
      { date: '2026-12-02', prayer: 'qiyam', status: 'missed', updatedAt: 1 },
      { date: '2026-12-03', prayer: 'dhuhr', status: 'ontime', updatedAt: 1 },
    ]);
    expect((await missedNotImported()).length).toBe(2);
    expect(await importMissed()).toBe(2);
    expect(await importMissed()).toBe(0);
    const q = await getQada();
    expect(q.owed).toMatchObject({ fajr: 1, asr: 1, dhuhr: 0 });
  });
  it('التذكير اليومي يدخل جدول الإشعارات', async () => {
    await addOwed({ fajr: 2 });
    const q = await getQada(); q.remind = { enabled: true, time: '21:30' }; await saveQada(q);
    const items = await buildSchedule(new Date('2026-12-04T10:00:00+04:00'), 2);
    const qi = items.filter((i) => i.kind === 'qada');
    expect(qi.length).toBe(2);
    expect(qi[0].body).toContain('٢');
    await saveQada(DEFAULT_QADA);
  });
});

describe('رمضان والتقويم الهجري', () => {
  it('يوم رمضان حسب أم القرى (١٤٤٨ يبدأ في فبراير ٢٠٢٧)', () => {
    // نبحث عن أول رمضان حول هذا التاريخ بدل تثبيته
    let first = '';
    for (let i = 0; i < 40 && !first; i++) { const d = `2027-02-${String(1 + i).padStart(2, '0')}`; if (i < 28 && ramadanDay(d, 0) === 1) first = d; }
    expect(first).not.toBe('');
    expect(hijriOf(first, 0)).toMatchObject({ m: 9, d: 1 });
    expect(ramadanDay('2026-12-04', 0)).toBeNull();
  });
  it('الإمساك والإفطار', () => {
    const t = day('2026-12-04'), tm = day('2026-12-05');
    const at = (hm: string) => new Date(`2026-12-04T${hm}:00`);
    expect(nextRamadanEvent(t, tm, at('03:00'), 0)?.kind).toBe('imsak');
    expect(nextRamadanEvent(t, tm, at('05:05'), 10)?.kind).toBe('iftar'); // بعد الإمساك بالاحتياط
    expect(nextRamadanEvent(t, tm, at('12:00'), 0)).toMatchObject({ kind: 'iftar' });
    const e = nextRamadanEvent(t, tm, at('20:00'), 0)!;
    expect(e.kind).toBe('imsak');
    expect(e.at.getDate()).toBe(5);
  });
  it('تذكير السحور في وضع «مفعّل دائمًا» فقط عند تفعيله', () => {
    expect(suhoorItems([day('2026-12-04')], DEFAULT_RAMADAN, 0)).toEqual([]);
    const it1 = suhoorItems([day('2026-12-04')], { ...DEFAULT_RAMADAN, mode: 'on', suhoor: { enabled: true, before: 45 } }, 0);
    expect(it1.length).toBe(1);
    expect(new Date(it1[0].at).getHours() * 60 + new Date(it1[0].at).getMinutes()).toBe(5 * 60 + 10 - 45);
    expect(suhoorItems([day('2026-12-04')], { ...DEFAULT_RAMADAN, mode: 'auto', suhoor: { enabled: true, before: 45 } }, 0)).toEqual([]);
  });
  it('أيام الشهر الهجري متتابعة وتبدأ بيوم ١', () => {
    const days = hijriMonthDays('2026-12-04', 0);
    expect(days[0].d).toBe(1);
    expect(days.length === 29 || days.length === 30).toBe(true);
    expect(days.every((d, i) => d.d === i + 1 && d.m === days[0].m)).toBe(true);
    expect(days.some((d) => d.date === '2026-12-04')).toBe(true);
    const shifted = hijriMonthDays('2026-12-04', 1);
    expect(shifted[0].date).not.toBe(days[0].date);
  });
  it('المناسبات', () => {
    expect(hijriEvent(12, 9)).toBe('يوم عرفة');
    expect(hijriEvent(12, 3)).toBe('العشر من ذي الحجة');
    expect(hijriEvent(9, 15)).toBe('رمضان');
    expect(hijriEvent(5, 5)).toBe('');
  });
});

describe('أدوات', () => {
  it('تقسيم النص لأسطر', () => {
    const m = (s: string) => s.length * 10;
    expect(wrapLines(m, 'أ ب ج د', 30)).toEqual(['أ ب', 'ج د']);
    expect(wrapLines(m, 'كلمةطويلةجدا قصير', 50)).toEqual(['كلمةطويلةجدا', 'قصير']);
    expect(wrapLines(m, 'سطر\nثان', 1000)).toEqual(['سطر', 'ثان']);
  });
  it('مفتاح تسجيل الآية', () => {
    expect(parseRecKey(recKey(2, 255))).toEqual({ s: 2, a: 255 });
    expect(parseRecKey('x')).toBeNull();
  });
  it('الإعداد يُحفظ', async () => { await setSetting('x', 1); });
});

describe('رسالة الصباح', () => {
  it('آية اليوم كإشعار يومي بنفس اختيار الرئيسية', async () => {
    const { dailyMsgItems } = await import('../lib/reminders');
    const { ayahForDate } = await import('../lib/dailyAyah');
    await setSetting('dailyMsg', { ayah: false, hadith: false, time: '07:30' });
    expect(await dailyMsgItems(['2026-12-05'])).toEqual([]);
    const txt = 'ا'.repeat(80);
    await db.quran.bulkPut([1, 2, 3, 4].map((i) => ({ idx: 900 + i, sura: 2, aya: i + 1, text: `${txt}${i}` })));
    await setSetting('dailyMsg', { ayah: true, hadith: false, time: '07:30' });
    const items = await dailyMsgItems(['2026-12-05', '2026-12-06']);
    expect(items.length).toBe(2);
    expect(new Date(items[0].at).getHours()).toBe(7);
    const x = await ayahForDate(new Date(2026, 11, 5));
    expect(items[0].body).toContain(x!.a.text.slice(0, 20));
    expect(items[0].url).toBe(`./#/quran/read?s=2&a=${x!.a.aya}`);
    await setSetting('dailyMsg', { ayah: false, hadith: false, time: '07:30' });
  });
});
