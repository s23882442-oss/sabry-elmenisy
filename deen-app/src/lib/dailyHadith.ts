/**
 * حديث اليوم: من ملف مضمّن (public/data/hadith-daily.json) مصدره مشروع fawazahmed0/hadith-api (ملكية عامة)
 * الأربعون النووية + الأحاديث القدسية الأربعون، بالتناوب، حديث جديد كل يوم. النص كما هو في المصدر مع تخريجه.
 */
export interface DailyHadith { c: 'nawawi' | 'qudsi'; n: number; t: string }

export const COLLECTION_AR: Record<DailyHadith['c'], string> = { nawawi: 'الأربعون النووية', qudsi: 'الأحاديث القدسية الأربعون' };

let cache: DailyHadith[] | null = null;
export async function loadDailyHadiths(): Promise<DailyHadith[]> {
  if (cache) return cache;
  const r = await fetch('./data/hadith-daily.json');
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  cache = Array.isArray(j) ? j.filter((x) => x && typeof x.t === 'string' && x.t.trim()) : [];
  return cache;
}

/** رقم اليوم (بالتقويم المحلي) ليتغير الحديث عند منتصف الليل */
export const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

export function hadithFor(list: DailyHadith[], d: Date, shift = 0): DailyHadith | null {
  if (!list.length) return null;
  const i = (((dayNumber(d) + shift) % list.length) + list.length) % list.length;
  return list[i];
}

export const sourceLabel = (h: DailyHadith) => `${COLLECTION_AR[h.c]}، الحديث رقم ${h.n}`;
