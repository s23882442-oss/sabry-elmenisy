import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getQada, totals } from '../lib/qada';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { db, getSetting, type PrayerName, type PrayerStatus } from '../db/db';
import { useTimes } from '../hooks/useTimes';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { PRAYER_AR, PRAYERS5 } from '../lib/prayerTimes';
import { STATUS_AR, STATUS_COLOR, setPrayer, streak } from '../lib/prayerLog';

const STATUSES: PrayerStatus[] = ['ontime', 'late', 'missed', 'none'];

export default function Prayers() {
  const today = ymd();
  const [date, setDate] = useState(today);
  const [view, setView] = useState<'week' | 'month'>('week');
  const { today: t } = useTimes();
  const trackDuha = useLiveQuery(() => getSetting('trackDuha', true), [], true);
  const list: PrayerName[] = ['fajr', ...(trackDuha ? (['duha'] as PrayerName[]) : []), 'dhuhr', 'asr', 'maghrib', 'isha', 'qiyam'];
  const span = view === 'week' ? 7 : 30;
  const from = addDays(today, -(span - 1));

  const logs = useLiveQuery(() => db.prayerLogs.where('date').between(addDays(today, -400), today, true, true).toArray(), [today], []);
  const dayLogs = logs.filter((l) => l.date === date);
  const st = (p: PrayerName): PrayerStatus => dayLogs.find((l) => l.prayer === p)?.status ?? 'none';
  const ranged = logs.filter((l) => l.date >= from);
  const counts = STATUSES.slice(0, 3).map((s) => [s, ranged.filter((l) => PRAYERS5.includes(l.prayer as never) && l.status === s).length] as const);
  const days = Array.from({ length: span }, (_, i) => addDays(from, i));

  const qada = useLiveQuery(async () => totals(await getQada()), []);
  return (
    <Page title="الصلاة">
      <Link to="/qada" className="card mb-4 flex items-center gap-3 !p-3">
        <span className="text-2xl" aria-hidden>🕋</span>
        <span className="flex-1 text-sm"><b>قضاء الفوائت</b><br /><span className="text-slate-500">{qada?.owed ? `باقي ${arNum(qada.left)} صلاة · ${arNum(qada.pct)}٪` : 'سجّل صلواتك الفائتة وتابع قضاءها'}</span></span>
        <span aria-hidden>←</span>
      </Link>
      <div className="card mb-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button className="btn-ghost !px-3" onClick={() => setDate(addDays(date, -1))}>السابق</button>
          <div className="text-center">
            <p className="font-bold">{date === today ? 'اليوم' : arDate(parseYmd(date), { weekday: 'long' })}</p>
            <p className="text-sm text-slate-500">{arDate(parseYmd(date), { day: 'numeric', month: 'long' })}</p>
          </div>
          <button className="btn-ghost !px-3" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>التالي</button>
        </div>
        <ul className="grid gap-3">
          {list.map((p) => (
            <li key={p} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-lg font-bold">{PRAYER_AR[p]}</span>
                {date === today && t && p in t && <span className="font-mono text-sm text-slate-500" dir="ltr">{(t as unknown as Record<string, string>)[p]}</span>}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {STATUSES.map((s) => (
                  <button key={s} onClick={() => setPrayer(date, p, s)}
                    className={`min-h-11 rounded-lg text-sm font-semibold ${st(p) === s ? STATUS_COLOR[s] : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'}`}>
                    {STATUS_AR[s]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">الإحصائيات</h2>
          <div className="flex gap-1">
            <button className={`chip ${view === 'week' ? 'chip-on' : ''}`} onClick={() => setView('week')}>أسبوع</button>
            <button className={`chip ${view === 'month' ? 'chip-on' : ''}`} onClick={() => setView('month')}>شهر</button>
          </div>
        </div>
        <p className="mb-3">🔥 سلسلة الصلوات الخمس: <b>{arNum(streak(logs, today))}</b> يوم</p>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-sm">
          {counts.map(([s, n]) => <div key={s} className={`rounded-xl p-2 ${STATUS_COLOR[s]}`}>{STATUS_AR[s]}<br /><b className="text-lg">{arNum(n)}</b></div>)}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead><tr><th></th>{PRAYERS5.map((p) => <th key={p} className="p-1">{PRAYER_AR[p]}</th>)}<th className="p-1">قيام</th></tr></thead>
            <tbody>
              {days.slice().reverse().map((d) => (
                <tr key={d}>
                  <td className="whitespace-nowrap p-1 text-slate-500">{arDate(parseYmd(d), { day: 'numeric', month: 'short' })}</td>
                  {[...PRAYERS5, 'qiyam' as const].map((p) => {
                    const s = logs.find((l) => l.date === d && l.prayer === p)?.status ?? 'none';
                    return <td key={p} className="p-0.5"><button aria-label={`${PRAYER_AR[p]} ${STATUS_AR[s]}`} onClick={() => setDate(d)} className={`h-6 w-full rounded ${STATUS_COLOR[s]}`} /></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Page>
  );
}
