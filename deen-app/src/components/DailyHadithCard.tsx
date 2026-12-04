import { useEffect, useState } from 'react';
import { db } from '../db/db';
import { arNum } from '../lib/date';
import { hadithFor, loadDailyHadiths, sourceLabel, COLLECTION_AR, type DailyHadith } from '../lib/dailyHadith';
import { shareText } from '../lib/share';
import ImageShareButton from './ImageShare';

/** بطاقة «حديث اليوم» في الصفحة الرئيسية */
export default function DailyHadithCard({ now }: { now: Date }) {
  const [list, setList] = useState<DailyHadith[] | null>(null);
  const [shift, setShift] = useState(0);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const day = now.toDateString();
  useEffect(() => { loadDailyHadiths().then(setList).catch(() => setList([])); }, []);
  useEffect(() => { setShift(0); setOpen(false); }, [day]);
  if (!list?.length) return null;
  const h = hadithFor(list, now, shift)!;
  const long = h.t.length > 380;
  const src = sourceLabel(h);
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2500); };

  async function save() {
    const exists = await db.hadith.where('source').equals(src).count();
    if (!exists) await db.hadith.add({ text: h.t, source: src, grading: 'other', gradedBy: 'التخريج مذكور في نص الحديث', tags: ['حديث اليوم'], memorize: false, createdAt: Date.now() });
    flash(exists ? 'محفوظ من قبل في أحاديثي' : 'حُفظ في أحاديثي ✓');
  }

  return (
    <section className="card mb-4 border-r-4 border-amber-500" aria-labelledby="dh-title">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="dh-title" className="font-bold">📜 {shift === 0 ? 'حديث اليوم' : 'حديث آخر'}</h2>
        <span className="text-xs text-slate-500">{COLLECTION_AR[h.c]} · {arNum(h.n)}</span>
      </div>
      <p className={`whitespace-pre-line text-[1.05rem] leading-loose ${long && !open ? 'line-clamp-6' : ''}`}>{h.t}</p>
      {long && <button className="mt-1 text-sm text-teal-700 underline dark:text-teal-400" onClick={() => setOpen(!open)}>{open ? 'عرض أقل' : 'اقرأ الحديث كاملًا'}</button>}
      <p className="mt-2 text-xs text-slate-500">المصدر: {src}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => { const r = await shareText(`${h.t}\n\n— ${src}`); if (r === 'copied') flash('نُسخ الحديث ✓'); }}>مشاركة</button>
        <ImageShareButton content={{ kind: 'hadith', text: h.t, source: src }} />
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={save}>حفظ في أحاديثي</button>
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => { setShift(shift + 1); setOpen(false); }} aria-label="حديث آخر">التالي ←</button>
        {shift !== 0 && <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => { setShift(0); setOpen(false); }}>حديث اليوم</button>}
      </div>
      {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
    </section>
  );
}
