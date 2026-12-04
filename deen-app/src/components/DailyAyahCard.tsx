import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db, getSetting, type QuranAyah } from '../db/db';
import { arNum } from '../lib/date';
import { dayNumber } from '../lib/dailyHadith';
import type { QuranMeta } from '../lib/quran';
import { playFrom } from '../lib/recitation';
import { shareText } from '../lib/share';
import ImageShareButton from './ImageShare';

let pool: QuranAyah[] | null = null;
/** آيات متوسطة الطول (ليست قصيرة جدًا ولا طويلة جدًا) من المصحف المضمّن */
async function loadPool() {
  if (pool?.length) return pool;
  const all = await db.quran.toArray();
  pool = all.filter((a) => a.aya > 1 && a.text.length >= 60 && a.text.length <= 260);
  return pool;
}
/** ترتيب ثابت متقلّب: كل يوم آية مختلفة ولا تتكرر قبل مرور كل الآيات */
export function ayahIndexFor(day: number, n: number) { return n ? ((day * 7919) % n + n) % n : 0; }

export default function DailyAyahCard({ now }: { now: Date }) {
  const [list, setList] = useState<QuranAyah[] | null>(null);
  const [meta, setMeta] = useState<QuranMeta | null>(null);
  const [shift, setShift] = useState(0);
  const [msg, setMsg] = useState('');
  const day = dayNumber(now);
  // المصحف يُستورد عند أول تشغيل: نعيد المحاولة عند اكتماله
  const count = useLiveQuery(() => db.quran.count(), [], 0);
  useEffect(() => { if (count < 6236) return; loadPool().then(setList).catch(() => setList([])); getSetting<QuranMeta | null>('quranMeta', null).then(setMeta); }, [count]);
  useEffect(() => setShift(0), [day]);
  if (!list?.length) return null;
  const a = list[ayahIndexFor(day + shift, list.length)];
  const name = meta?.suras[a.sura - 1]?.name ?? arNum(a.sura);
  const ref = `سورة ${name}: ${arNum(a.aya)}`;
  return (
    <section className="card mb-4 border-r-4 border-teal-600" aria-labelledby="da-title">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="da-title" className="font-bold">📖 {shift === 0 ? 'آية اليوم' : 'آية أخرى'}</h2>
        <span className="text-xs text-slate-500">{ref}</span>
      </div>
      <p className="quran text-center text-[1.45rem]">﴿{a.text}﴾</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => playFrom(a.sura, a.aya)}>▶ استمع</button>
        <Link className="btn-ghost !min-h-9 !px-3 text-sm" to={`/quran/read?s=${a.sura}&a=${a.aya}`}>التفسير والسياق</Link>
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => { const r = await shareText(`﴿${a.text}﴾\n[${ref}]`); if (r === 'copied') { setMsg('نُسخت الآية ✓'); setTimeout(() => setMsg(''), 2000); } }}>مشاركة</button>
        <ImageShareButton content={{ kind: 'ayah', text: a.text, source: ref }} />
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => setShift(shift + 1)} aria-label="آية أخرى">التالية ←</button>
      </div>
      {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
    </section>
  );
}
