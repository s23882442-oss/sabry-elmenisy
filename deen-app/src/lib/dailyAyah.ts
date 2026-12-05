/** آية اليوم: من المصحف المضمّن، آية متوسطة الطول مختلفة كل يوم (نفس الاختيار في الرئيسية والإشعار) */
import { db, getSetting, type QuranAyah } from '../db/db';
import { dayNumber } from './dailyHadith';
import type { QuranMeta } from './quran';

let pool: QuranAyah[] | null = null;
export async function loadAyahPool() {
  if (pool?.length) return pool;
  const all = await db.quran.toArray();
  pool = all.filter((a) => a.aya > 1 && a.text.length >= 60 && a.text.length <= 260);
  return pool;
}
/** ترتيب ثابت متقلّب: كل يوم آية مختلفة ولا تتكرر قبل مرور كل الآيات */
export function ayahIndexFor(day: number, n: number) { return n ? ((day * 7919) % n + n) % n : 0; }

export async function ayahForDate(d: Date): Promise<{ a: QuranAyah; ref: string } | null> {
  const list = await loadAyahPool();
  if (!list.length) return null;
  const a = list[ayahIndexFor(dayNumber(d), list.length)];
  const meta = await getSetting<QuranMeta | null>('quranMeta', null);
  return { a, ref: `سورة ${meta?.suras[a.sura - 1]?.name ?? a.sura.toLocaleString('ar-EG')}: ${a.aya.toLocaleString('ar-EG')}` };
}
