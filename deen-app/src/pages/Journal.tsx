import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { db } from '../db/db';
import { arDate, arNum, parseYmd, ymd } from '../lib/date';

const MOODS = ['😊 سعيد', '😌 مطمئن', '😐 عادي', '😔 حزين', '😤 متوتر', '🤲 ممتن'];

export default function Journal() {
  const today = ymd();
  const [params] = useSearchParams();
  const initial = params.get('date');
  const [date, setDate] = useState(initial && initial <= today ? initial : today);
  const [month, setMonth] = useState(() => { const d = initial ? parseYmd(initial) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<string | undefined>();
  const [saved, setSaved] = useState(true);
  const entries = useLiveQuery(() => db.journal.toArray(), [], []);
  const has = new Set(entries.filter((e) => e.body.trim()).map((e) => e.date));

  useEffect(() => { db.journal.get(date).then((e) => { setBody(e?.body ?? ''); setMood(e?.mood); setSaved(true); }); }, [date]);
  async function persist() {
    if (body.trim() || mood) await db.journal.put({ date, body, mood, updatedAt: Date.now() }); else await db.journal.delete(date);
    setSaved(true);
  }
  useEffect(() => {
    if (saved) return;
    const t = setTimeout(persist, 600);
    return () => clearTimeout(t);
  });
  async function pick(d: string) { if (!saved) await persist(); setDate(d); }

  const first = month.getDay();
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => ymd(new Date(month.getFullYear(), month.getMonth(), i + 1)))];

  return (
    <Page title="اليوميات" back>
      <section className="card mb-4">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-ghost !px-3" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>السابق</button>
          <b>{arDate(month, { month: 'long', year: 'numeric' })}</b>
          <button className="btn-ghost !px-3" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>التالي</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((d) => <span key={d} className="text-slate-500">{d}</span>)}
          {cells.map((c, i) => c ? (
            <button key={c} onClick={() => pick(c)} disabled={c > today}
              className={`aspect-square rounded-lg text-sm disabled:opacity-30 ${c === date ? 'bg-teal-700 text-white' : has.has(c) ? 'bg-emerald-100 font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {arNum(parseYmd(c).getDate())}
            </button>
          ) : <span key={`e${i}`} />)}
        </div>
      </section>
      <section className="card">
        <p className="mb-2 font-bold">{date === today ? 'اليوم' : arDate(parseYmd(date), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <div className="mb-2 flex flex-wrap gap-1">
          {MOODS.map((m) => <button key={m} className={`chip ${mood === m ? 'chip-on' : ''}`} onClick={() => { setMood(mood === m ? undefined : m); setSaved(false); }}>{m}</button>)}
        </div>
        <textarea className="input min-h-60 leading-relaxed" value={body} placeholder="ماذا تريد أن تكتب عن يومك؟" aria-label="نص اليومية"
          onChange={(e) => { setBody(e.target.value); setSaved(false); }} />
        <p className="mt-1 text-xs text-slate-500">{saved ? 'محفوظ تلقائيًا ✓' : 'جارٍ الحفظ...'}</p>
      </section>
    </Page>
  );
}
