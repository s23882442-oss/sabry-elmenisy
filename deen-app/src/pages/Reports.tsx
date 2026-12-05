import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import BarChart from '../components/BarChart';
import { db } from '../db/db';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { PRAYERS5 } from '../lib/prayerTimes';
import { getQada } from '../lib/qada';
import { getRamadan } from '../lib/ramadan';


const C = { ontime: '#059669', late: '#d97706', missed: '#e11d48', main: '#0f766e' };
const is5 = (p: string) => (PRAYERS5 as readonly string[]).includes(p);

async function collect(from: string, to: string) {
  const inRange = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date >= from && x.date <= to);
  const [prayers, reads, dhikr, tasks, journal, fasts, mem] = await Promise.all([
    db.prayerLogs.where('date').between(from, to, true, true).toArray(),
    db.readingLogs.where('date').between(from, to, true, true).toArray(),
    db.dhikrLogs.where('date').between(from, to, true, true).toArray(),
    db.tasks.where('date').between(from, to, true, true).toArray(),
    db.journal.where('date').between(from, to, true, true).toArray(),
    db.fasts.toArray().then(inRange),
    db.memItems.toArray(),
  ]);
  const [qada, ram] = await Promise.all([getQada(), getRamadan()]);
  const t0 = parseYmd(from).getTime(), t1 = parseYmd(to).getTime() + 86400000;
  const qadaDone = qada.log.filter((l) => l.at >= t0 && l.at < t1).reduce((a, l) => a + l.n, 0);
  const taraweeh = Object.keys(ram.taraweeh).filter((d) => d >= from && d <= to && ram.taraweeh[d]).length;
  const p5 = prayers.filter((p) => is5(p.prayer));
  return {
    prayers, reads, dhikr, tasks, fasts,
    journalDays: journal.filter((j) => j.body.trim()).length,
    ontime: p5.filter((p) => p.status === 'ontime').length,
    prayed: p5.filter((p) => p.status === 'ontime' || p.status === 'late').length,
    qiyam: prayers.filter((p) => p.prayer === 'qiyam' && p.status !== 'missed').length,
    pages: reads.reduce((a, r) => a + r.pages, 0),
    dhikrTotal: dhikr.reduce((a, r) => a + r.count, 0),
    tasksDone: tasks.filter((t) => t.done).length,
    tasksTotal: tasks.length,
    memorized: mem.filter((m) => m.repetitions > 0).length,
    qadaDone: Math.max(0, qadaDone), taraweeh,
  };
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (now === prev) return <span className="text-xs text-slate-500">= مثل الفترة السابقة</span>;
  const up = now > prev;
  return <span className="text-xs text-slate-600 dark:text-slate-300">{up ? '▲' : '▼'} {arNum(Math.abs(now - prev))} عن الفترة السابقة</span>;
}

export default function Reports() {
  const today = ymd();
  const [span, setSpan] = useState<7 | 30>(7);
  const from = addDays(today, -(span - 1));
  const pFrom = addDays(from, -span), pTo = addDays(from, -1);
  const data = useLiveQuery(async () => ({ cur: await collect(from, today), prev: await collect(pFrom, pTo) }), [from, today, span]);
  if (!data) return null;
  const { cur, prev } = data;
  const days = Array.from({ length: span }, (_, i) => addDays(from, i));
  const lbl = (d: string) => span === 7 ? arDate(parseYmd(d), { weekday: 'short' }) : arNum(parseYmd(d).getDate());
  const full = (d: string) => arDate(parseYmd(d), { weekday: 'long', day: 'numeric', month: 'long' });
  const per = <T extends { date: string }>(xs: T[], f: (x: T) => number) => (d: string) => xs.filter((x) => x.date === d).reduce((a, x) => a + f(x), 0);

  const tiles: [string, number, number, string][] = [
    ['صلوات أُدّيت', cur.prayed, prev.prayed, `من ${arNum(span * 5)}`],
    ['في وقتها', cur.ontime, prev.ontime, cur.prayed ? `${arNum(Math.round((cur.ontime / Math.max(1, cur.prayed)) * 100))}٪ من المؤدّاة` : ''],
    ['قيام الليل', cur.qiyam, prev.qiyam, 'ليلة'],
    ['صفحات القرآن', cur.pages, prev.pages, 'صفحة'],
    ['الأذكار', cur.dhikrTotal, prev.dhikrTotal, 'مرة'],
    ['المهام المنجزة', cur.tasksDone, prev.tasksDone, `من ${arNum(cur.tasksTotal)}`],
    ['أيام اليوميات', cur.journalDays, prev.journalDays, `من ${arNum(span)}`],
    ['أيام الصيام', cur.fasts.length, prev.fasts.length, 'يوم'],
    ...(cur.qadaDone || prev.qadaDone ? [['صلوات قضيتها', cur.qadaDone, prev.qadaDone, 'صلاة'] as [string, number, number, string]] : []),
    ...(cur.taraweeh || prev.taraweeh ? [['ليالي التراويح', cur.taraweeh, prev.taraweeh, 'ليلة'] as [string, number, number, string]] : []),
  ];

  return (
    <Page title="التقارير" back>
      <div className="mb-4 flex gap-2">
        <button className={`chip flex-1 justify-center ${span === 7 ? 'chip-on' : ''}`} onClick={() => setSpan(7)}>آخر ٧ أيام</button>
        <button className={`chip flex-1 justify-center ${span === 30 ? 'chip-on' : ''}`} onClick={() => setSpan(30)}>آخر ٣٠ يومًا</button>
      </div>
      <p className="mb-3 text-sm text-slate-500">من {arDate(parseYmd(from), { day: 'numeric', month: 'long' })} إلى اليوم، مقارنةً بالفترة التي قبلها.</p>
      <ul className="mb-4 grid grid-cols-2 gap-2">
        {tiles.map(([l, n, p, sub]) => (
          <li key={l} className="card !p-3">
            <p className="text-sm text-slate-500">{l}</p>
            <p className="text-2xl font-bold tabular-nums">{arNum(n)} <span className="text-xs font-normal text-slate-500">{sub}</span></p>
            <Delta now={n} prev={p} />
          </li>
        ))}
      </ul>

      <BarChart title="الصلوات الخمس يوميًا" max={5}
        series={[{ key: 'ontime', label: 'في وقتها', color: C.ontime }, { key: 'late', label: 'متأخرة', color: C.late }, { key: 'missed', label: 'فاتت', color: C.missed }]}
        data={days.map((d) => ({ label: lbl(d), full: full(d), values: Object.fromEntries((['ontime', 'late', 'missed'] as const).map((s) => [s, cur.prayers.filter((p) => p.date === d && is5(p.prayer) && p.status === s).length])) }))} />
      <BarChart title="صفحات القرآن" unit=" صفحة" series={[{ key: 'v', label: 'الصفحات', color: C.main }]}
        data={days.map((d) => ({ label: lbl(d), full: full(d), values: { v: per(cur.reads, (r) => r.pages)(d) } }))} />
      <BarChart title="الأذكار" unit=" مرة" series={[{ key: 'v', label: 'الأذكار', color: C.main }]}
        data={days.map((d) => ({ label: lbl(d), full: full(d), values: { v: per(cur.dhikr, (r) => r.count)(d) } }))} />
      <BarChart title="المهام المنجزة" unit=" مهمة" series={[{ key: 'v', label: 'المنجزة', color: C.main }]}
        data={days.map((d) => ({ label: lbl(d), full: full(d), values: { v: cur.tasks.filter((t) => t.date === d && t.done).length } }))} />
      <p className="text-center text-xs text-slate-500">إجمالي المقاطع المحفوظة في خطط الحفظ: {arNum(cur.memorized)}</p>
    </Page>
  );
}
