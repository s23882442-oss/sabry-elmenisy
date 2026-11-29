import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db } from '../db/db';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { getSuras, suraLabel } from '../lib/quran';
import { newSrs, splitRange } from '../lib/srs';

export async function createPlan(surah: number, startAyah: number, endAyah: number, days: number, today: string) {
  return db.transaction('rw', db.memPlans, db.memItems, async () => {
    const planId = await db.memPlans.add({ surah, startAyah, endAyah, days, createdAt: Date.now() });
    const parts = splitRange(startAyah, endAyah, days);
    await db.memItems.bulkAdd(parts.map(([fromAyah, toAyah], i) => ({ planId, portion: i + 1, fromAyah, toAyah, ...newSrs(addDays(today, i)) })));
    return planId;
  });
}

export default function MemPlans() {
  const today = ymd();
  const suras = useLiveQuery(() => getSuras(), [], []);
  const plans = useLiveQuery(() => db.memPlans.toArray(), [], []);
  const items = useLiveQuery(() => db.memItems.toArray(), [], []);
  const [surah, setSurah] = useState(67);
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(0);
  const [days, setDays] = useState(10);
  const info = suras.find((s) => s.index === surah);
  const max = info?.ayas ?? 1;
  const endVal = end || max;

  return (
    <Page title="خطط الحفظ" back actions={<Link to="/review" className="btn-primary !min-h-10 !px-3 text-sm">المراجعة</Link>}>
      {suras.length === 0 ? <Empty title="أضف نص المصحف أولًا" hint="من الإعدادات ← الملفات والتطوير"><Link className="btn-primary mt-2" to="/settings#files">رفع الملف</Link></Empty> : (
        <form className="card mb-4 grid gap-3" onSubmit={async (e) => { e.preventDefault(); await createPlan(surah, start, Math.min(endVal, max), days, today); }}>
          <h2 className="font-bold">خطة جديدة</h2>
          <div>
            <label className="label" htmlFor="sura">السورة</label>
            <select id="sura" className="input" value={surah} onChange={(e) => { setSurah(Number(e.target.value)); setStart(1); setEnd(0); }}>
              {suras.map((s) => <option key={s.index} value={s.index}>{arNum(s.index)}. {s.name ?? `سورة ${arNum(s.index)}`} ({arNum(s.ayas)})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label" htmlFor="st">من آية</label><input id="st" className="input" type="number" min={1} max={max} value={start} onChange={(e) => setStart(Number(e.target.value))} /></div>
            <div><label className="label" htmlFor="en">إلى آية</label><input id="en" className="input" type="number" min={start} max={max} value={endVal} onChange={(e) => setEnd(Number(e.target.value))} /></div>
            <div><label className="label" htmlFor="dy">عدد الأيام</label><input id="dy" className="input" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} /></div>
          </div>
          <button className="btn-primary" disabled={start < 1 || start > endVal}>إنشاء الخطة</button>
        </form>
      )}
      {plans.length === 0 ? <Empty title="لا توجد خطط بعد" hint="مثال: سورة الملك في ١٠ أيام" /> : (
        <ul className="grid gap-3">
          {plans.map((p) => {
            const its = items.filter((i) => i.planId === p.id).sort((a, b) => a.portion - b.portion);
            const learned = its.filter((i) => i.repetitions > 0).length;
            return (
              <li key={p.id} className="card">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold">{suraLabel(suras.find((s) => s.index === p.surah), p.surah)}</p>
                    <p className="text-sm text-slate-500">الآيات {arNum(p.startAyah)}–{arNum(p.endAyah)} في {arNum(p.days)} يوم · تم {arNum(learned)} من {arNum(its.length)}</p>
                  </div>
                  <button className="p-2 text-rose-600" aria-label="حذف الخطة" onClick={async () => { if (confirm('حذف الخطة؟')) { await db.memItems.where('planId').equals(p.id!).delete(); await db.memPlans.delete(p.id!); } }}><Icon name="trash" className="h-5 w-5" /></button>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-800"><div className="h-full bg-teal-600" style={{ width: `${(learned / Math.max(1, its.length)) * 100}%` }} /></div>
                <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
                  {its.map((i) => (
                    <li key={i.id} className={`rounded p-1 ${i.dueDate <= today ? 'bg-amber-100 dark:bg-amber-900/40' : 'bg-slate-100 dark:bg-slate-800'}`}>
                      جزء {arNum(i.portion)} ({arNum(i.fromAyah)}–{arNum(i.toAyah)}): {i.dueDate <= today ? 'مستحق' : arDate(parseYmd(i.dueDate), { day: 'numeric', month: 'short' })}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
