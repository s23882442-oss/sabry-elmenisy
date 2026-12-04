import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { db } from '../db/db';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { getSunnah, hijriEvent, hijriOf } from '../lib/reminders';
import { FAST_AR } from './Fasting';

const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

/** أيام الشهر الهجري الذي يحوي التاريخ */
export function hijriMonthDays(anchor: string, offset: number): { date: string; d: number; m: number; y: number }[] {
  let start = anchor;
  for (let i = 0; i < 31; i++) { const h = hijriOf(start, offset); if (!h || h.d === 1) break; start = addDays(start, -1); }
  const first = hijriOf(start, offset);
  if (!first) return [];
  const out = [];
  for (let i = 0; i < 31; i++) {
    const date = addDays(start, i); const h = hijriOf(date, offset);
    if (!h || h.m !== first.m) break;
    out.push({ date, d: h.d, m: h.m, y: h.y });
  }
  return out;
}

export default function HijriCalendar() {
  const today = ymd();
  const [anchor, setAnchor] = useState(today);
  const [sel, setSel] = useState(today);
  const offset = useLiveQuery(async () => (await getSunnah()).hijriOffset, [], 0);
  const days = useMemo(() => hijriMonthDays(anchor, offset), [anchor, offset]);
  const fasts = useLiveQuery(() => db.fasts.where('date').between(days[0]?.date ?? today, days[days.length - 1]?.date ?? today, true, true).toArray(), [days[0]?.date, days.length], []);
  if (!days.length) return <Page title="التقويم الهجري" back><p className="card">متصفحك لا يدعم التقويم الهجري.</p></Page>;
  const fastMap = new Map(fasts.map((f) => [f.date, f]));
  const lead = (parseYmd(days[0].date).getDay() + 1) % 7; // السبت أول الأسبوع
  const { m, y } = days[0];
  const g0 = parseYmd(days[0].date), g1 = parseYmd(days[days.length - 1].date);
  const s = days.find((d) => d.date === sel);
  const sh = s ? hijriEvent(s.m, s.d) : '';
  const wd = s ? parseYmd(s.date).getDay() : -1;

  return (
    <Page title="التقويم الهجري" back>
      <div className="card mb-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button className="btn-ghost !px-3" onClick={() => setAnchor(addDays(days[0].date, -2))} aria-label="الشهر السابق">→</button>
          <div className="text-center">
            <p className="text-lg font-bold">{HIJRI_MONTHS[m - 1]} {arNum(y).replace(/٬/g, '')} هـ</p>
            <p className="text-xs text-slate-500">{arDate(g0, { day: 'numeric', month: 'short' })} – {arDate(g1, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
          </div>
          <button className="btn-ghost !px-3" onClick={() => setAnchor(addDays(days[days.length - 1].date, 2))} aria-label="الشهر التالي">←</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-500">{WEEK.map((w) => <span key={w}>{w.slice(0, 3)}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1 text-center">
          {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
          {days.map((d) => {
            const ev = hijriEvent(d.m, d.d);
            const white = d.d >= 13 && d.d <= 15;
            const w = parseYmd(d.date).getDay();
            const f = fastMap.get(d.date);
            return (
              <button key={d.date} onClick={() => setSel(d.date)} aria-label={`${arNum(d.d)} ${HIJRI_MONTHS[d.m - 1]}`}
                className={`relative min-h-12 rounded-lg p-0.5 ${f ? 'bg-emerald-600 text-white' : ev && ev !== 'رمضان' ? 'bg-amber-100 dark:bg-amber-900/40' : 'bg-slate-50 dark:bg-slate-800/60'} ${d.date === today ? 'ring-2 ring-teal-600' : ''} ${d.date === sel ? 'outline outline-2 outline-slate-400' : ''}`}>
                <span className="block text-base font-bold leading-tight">{arNum(d.d)}</span>
                <span className="block text-[10px] opacity-70">{parseYmd(d.date).getDate().toLocaleString('ar-EG')}</span>
                {white && <span className="absolute left-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-sky-500" aria-hidden />}
                {(w === 1 || w === 4) && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-violet-500" aria-hidden />}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
          <span><span className="inline-block h-2 w-2 rounded-full bg-sky-500" /> الأيام البيض</span>
          <span><span className="inline-block h-2 w-2 rounded-full bg-violet-500" /> الاثنين والخميس</span>
          <span><span className="inline-block h-2 w-2 rounded bg-emerald-600" /> صمته</span>
          <span><span className="inline-block h-2 w-2 rounded bg-amber-300" /> مناسبة</span>
        </p>
        {anchor !== today && <button className="btn-ghost mt-2 w-full" onClick={() => { setAnchor(today); setSel(today); }}>الشهر الحالي</button>}
      </div>

      {s && (
        <section className="card mb-3">
          <p className="font-bold">{arDate(parseYmd(s.date), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p className="text-sm text-slate-500">{arNum(s.d)} {HIJRI_MONTHS[s.m - 1]} {arNum(s.y).replace(/٬/g, '')} هـ</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {sh && <li>📅 {sh}</li>}
            {s.d >= 13 && s.d <= 15 && <li>⚪ من الأيام البيض</li>}
            {(wd === 1 || wd === 4) && <li>🗓 يوم {wd === 1 ? 'الاثنين' : 'الخميس'}</li>}
            {fastMap.get(s.date) && <li>✓ صمته ({FAST_AR[fastMap.get(s.date)!.kind]})</li>}
          </ul>
          <Link className="mt-2 inline-block text-sm text-teal-700 underline dark:text-teal-400" to="/fasting">سجّل صيامًا</Link>
        </section>
      )}
      <p className="text-xs text-slate-500">التقويم حسابي (أم القرى) وقد يختلف يومًا عن رؤية الهلال في بلدك؛ عدّله من «الأذان والتذكير ← تذكيرات السنن ← تعديل التاريخ الهجري».</p>
    </Page>
  );
}
