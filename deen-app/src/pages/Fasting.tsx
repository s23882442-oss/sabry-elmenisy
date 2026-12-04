import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { db, getSetting, setSetting, type FastKind } from '../db/db';
import { arDate, arNum, parseYmd, ymd } from '../lib/date';

export const FAST_AR: Record<FastKind, string> = { ramadan: 'رمضان', qada: 'قضاء', nafl: 'تطوّع', other: 'أخرى' };
const FAST_COLOR: Record<FastKind, string> = {
  ramadan: 'bg-teal-700 text-white', qada: 'bg-amber-500 text-white', nafl: 'bg-sky-600 text-white', other: 'bg-violet-600 text-white',
};

function hijriDay(d: Date) {
  try { return d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', { day: 'numeric' }); } catch { return ''; }
}
function hijriMonth(d: Date) {
  try { return d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', { month: 'long', year: 'numeric' }); } catch { return ''; }
}

export default function Fasting() {
  const today = ymd();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const fasts = useLiveQuery(() => db.fasts.toArray(), [], []);
  const owed = useLiveQuery(() => getSetting<number>('qadaOwed', 0), [], 0);
  const byDate = new Map(fasts.map((f) => [f.date, f]));
  const year = String(new Date().getFullYear());
  const yearFasts = fasts.filter((f) => f.date.startsWith(year));
  const qadaDone = fasts.filter((f) => f.kind === 'qada').length;

  const first = month.getDay();
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => ymd(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const mid = new Date(month.getFullYear(), month.getMonth(), 15);

  async function mark(kind: FastKind | null) {
    if (!picked) return;
    if (kind) await db.fasts.put({ date: picked, kind, note: note.trim() || undefined }); else await db.fasts.delete(picked);
    setPicked(null);
  }

  return (
    <Page title="متابعة الصيام" back>
      <section className="card mb-4">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-ghost !px-3" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>السابق</button>
          <div className="text-center"><b>{arDate(month, { month: 'long', year: 'numeric' })}</b><p className="text-xs text-slate-500">{hijriMonth(mid)}</p></div>
          <button className="btn-ghost !px-3" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>التالي</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((d) => <span key={d} className="text-slate-500">{d}</span>)}
          {cells.map((c, i) => {
            if (!c) return <span key={`e${i}`} />;
            const f = byDate.get(c);
            const d = parseYmd(c);
            return (
              <button key={c} aria-label={`${arDate(d, { day: 'numeric', month: 'long' })}${f ? ` صيام ${FAST_AR[f.kind]}` : ''}`}
                onClick={() => { setPicked(c); setNote(f?.note ?? ''); }}
                className={`flex aspect-square flex-col items-center justify-center rounded-lg leading-tight ${f ? FAST_COLOR[f.kind] : 'bg-slate-100 dark:bg-slate-800'} ${c === today ? 'ring-2 ring-teal-600 ring-offset-1 dark:ring-offset-slate-900' : ''}`}>
                <span className="text-sm font-bold">{arNum(d.getDate())}</span>
                <span className="text-[0.65rem] opacity-75">{hijriDay(d)}</span>
              </button>
            );
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-3 text-xs">
          {(Object.keys(FAST_AR) as FastKind[]).map((k) => <li key={k} className="flex items-center gap-1"><span className={`h-3 w-3 rounded ${FAST_COLOR[k]}`} />{FAST_AR[k]}</li>)}
        </ul>
        <p className="mt-2 text-xs text-slate-500">التاريخ الهجري محسوب على الجهاز (أم القرى) وقد يختلف يومًا عن الرؤية في بلدك.</p>
      </section>

      {picked && (
        <section className="card mb-4 ring-2 ring-teal-600">
          <p className="mb-2 font-bold">{arDate(parseYmd(picked), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <div className="mb-2 grid grid-cols-2 gap-2">
            {(Object.keys(FAST_AR) as FastKind[]).map((k) => (
              <button key={k} className={`btn ${byDate.get(picked)?.kind === k ? FAST_COLOR[k] : 'btn-ghost'}`} onClick={() => mark(k)}>صيام {FAST_AR[k]}</button>
            ))}
          </div>
          <input className="input mb-2" placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="ملاحظة الصيام" />
          <div className="flex gap-2">
            {byDate.has(picked) && <button className="btn-danger flex-1" onClick={() => mark(null)}>إزالة</button>}
            <button className="btn-ghost flex-1" onClick={() => setPicked(null)}>إلغاء</button>
          </div>
        </section>
      )}

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">أيام القضاء</h2>
        <label className="label" htmlFor="owed">عدد الأيام التي عليك قضاؤها (تحدده أنت)</label>
        <input id="owed" type="number" min={0} className="input mb-2" value={owed || ''} placeholder="٠"
          onChange={(e) => setSetting('qadaOwed', Math.max(0, Number(e.target.value) || 0))} />
        {owed > 0 && (
          <>
            <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (qadaDone / owed) * 100)}%` }} /></div>
            <p className="mt-1 text-sm">قضيت <b>{arNum(Math.min(qadaDone, owed))}</b> من {arNum(owed)} · المتبقي <b>{arNum(Math.max(0, owed - qadaDone))}</b></p>
          </>
        )}
      </section>

      <section className="card">
        <h2 className="mb-2 font-bold">صيام سنة {Number(year).toLocaleString('ar-EG', { useGrouping: false })}</h2>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {(Object.keys(FAST_AR) as FastKind[]).map((k) => (
            <li key={k} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><span className="text-slate-500">{FAST_AR[k]}</span><br /><b className="text-lg">{arNum(yearFasts.filter((f) => f.kind === k).length)}</b> يوم</li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
