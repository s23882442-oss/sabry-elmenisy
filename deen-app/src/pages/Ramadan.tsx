import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import RamadanCard, { toggleFast, toggleTaraweeh } from '../components/RamadanCard';
import { db } from '../db/db';
import { useNow } from '../hooks/useNow';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { getSunnah } from '../lib/reminders';
import { DEFAULT_RAMADAN, getRamadan, ramadanDay, updateRamadan } from '../lib/ramadan';
import { activeKhatma } from './Khatma';
import { requestSync } from '../lib/push';

/** أيام رمضان الحالي (أو القادم إن كان قريبًا): من ١ إلى آخره */
function ramadanDates(today: string, offset: number): string[] {
  let start = '';
  for (let i = 0; i <= 30 && !start; i++) { const d = addDays(today, -i); if (ramadanDay(d, offset) === 1) start = d; }
  if (!start) for (let i = 1; i <= 400 && !start; i++) { const d = addDays(today, i); if (ramadanDay(d, offset) === 1) start = d; }
  if (!start) return [];
  const out: string[] = [];
  for (let i = 0; i < 30; i++) { const d = addDays(start, i); if (ramadanDay(d, offset) === null) break; out.push(d); }
  return out;
}

export default function Ramadan() {
  const now = useNow();
  const today = ymd(now);
  const prefs = useLiveQuery(() => getRamadan(), [], DEFAULT_RAMADAN);
  const offset = useLiveQuery(async () => (await getSunnah()).hijriOffset, [], 0);
  const dates = useMemo(() => ramadanDates(today, offset), [today, offset]);
  const fasts = useLiveQuery(() => db.fasts.where('date').anyOf(dates).toArray(), [dates.join()], []);
  const khatma = useLiveQuery(() => activeKhatma(), []);
  const inRamadan = dates.includes(today);
  const left = inRamadan ? dates.length - dates.indexOf(today) : 30;
  const fastSet = new Set(fasts.map((f) => f.date));
  const taraweehCount = dates.filter((d) => prefs.taraweeh[d]).length;

  return (
    <Page title="رمضان" back>
      <RamadanCard now={now} />
      {!inRamadan && dates[0] && <p className="card mb-4 text-sm">رمضان القادم يبدأ حسب التقويم يوم <b>{arDate(parseYmd(dates[0]), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b> — تأكد من إعلان رؤية الهلال في بلدك. وضع رمضان يعمل تلقائيًا عند دخوله.</p>}

      {dates.length > 0 && (
        <section className="card mb-4">
          <h2 className="mb-1 font-bold">متابعة الشهر</h2>
          <p className="mb-3 text-sm text-slate-500">الصيام: {arNum(dates.filter((d) => fastSet.has(d)).length)} · التراويح: {arNum(taraweehCount)} من {arNum(dates.length)} يومًا</p>
          <div className="grid grid-cols-5 gap-1 text-center text-xs sm:grid-cols-6">
            {dates.map((d, i) => {
              const future = d > today;
              return (
                <div key={d} className={`rounded-lg p-1 ${d === today ? 'ring-2 ring-teal-600' : ''} ${future ? 'opacity-40' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
                  <p className="font-bold">{arNum(i + 1)}</p>
                  <button disabled={future} className={`mt-0.5 w-full rounded ${fastSet.has(d) ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900'}`} onClick={() => toggleFast(d)} aria-label={`صيام يوم ${i + 1}`}>{fastSet.has(d) ? 'صمت' : 'صيام'}</button>
                  <button disabled={future} className={`mt-0.5 w-full rounded ${prefs.taraweeh[d] ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900'}`} onClick={() => toggleTaraweeh(d)} aria-label={`تراويح ليلة ${i + 1}`}>{prefs.taraweeh[d] ? 'قمت' : 'تراويح'}</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">ختمة رمضان</h2>
        {khatma ? <p className="text-sm">لديك ختمة جارية ({arNum(khatma.days)} يومًا). <Link className="text-teal-700 underline dark:text-teal-400" to="/quran/khatma">تابع وردك</Link></p> : (
          <>
            <p className="mb-2 text-sm text-slate-500">خطة تختم بها القرآن في {arNum(left)} يومًا ({inRamadan ? 'ما تبقى من رمضان' : 'شهر كامل'}).</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={async () => { await db.khatmas.add({ startDate: today, days: left, position: 0, createdAt: Date.now() }); }}>ابدأ ختمة في {arNum(left)} يومًا</button>
              <button className="btn-ghost" onClick={async () => { await db.khatmas.add({ startDate: today, days: Math.max(1, Math.ceil(left / 2)), position: 0, createdAt: Date.now() }); }}>ختمتان (كل {arNum(Math.max(1, Math.ceil(left / 2)))} يومًا)</button>
            </div>
          </>
        )}
      </section>

      <section className="card mb-4 grid gap-3">
        <h2 className="font-bold">الإعدادات</h2>
        <label><span className="label">وضع رمضان</span>
          <select className="input" value={prefs.mode} onChange={(e) => updateRamadan({ mode: e.target.value as typeof prefs.mode }).then(requestSync)}>
            <option value="auto">تلقائي (يظهر في رمضان فقط)</option>
            <option value="on">مفعّل دائمًا</option>
            <option value="off">متوقف</option>
          </select></label>
        <label><span className="label">الإمساك</span>
          <select className="input" value={prefs.precaution} onChange={(e) => updateRamadan({ precaution: Number(e.target.value) })}>
            {[0, 5, 10, 15, 20].map((m) => <option key={m} value={m}>{m ? `قبل أذان الفجر بـ${arNum(m)} دقيقة (احتياط)` : 'عند أذان الفجر'}</option>)}
          </select>
          <span className="mt-1 block text-xs text-slate-500">مواعيد الإمساك والإفطار مبنية على مواقيت الصلاة وطريقة الحساب المختارة في الإعدادات.</span></label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.suhoor.enabled} onChange={(e) => updateRamadan({ suhoor: { ...prefs.suhoor, enabled: e.target.checked } }).then(requestSync)} /> تذكير بالسحور قبل الفجر بـ
          <select className="input !w-auto" value={prefs.suhoor.before} onChange={(e) => updateRamadan({ suhoor: { ...prefs.suhoor, before: Number(e.target.value) } }).then(requestSync)} aria-label="دقائق قبل الفجر">
            {[20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{arNum(m)} دقيقة</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500">لو بداية رمضان عندك تختلف عن التقويم، عدّل التاريخ الهجري من «الأذان والتذكير ← تذكيرات السنن».</p>
      </section>
    </Page>
  );
}
