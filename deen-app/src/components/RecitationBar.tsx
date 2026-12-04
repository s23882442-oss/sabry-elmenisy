import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import { getSetting } from '../db/db';
import { arNum } from '../lib/date';
import type { QuranMeta } from '../lib/quran';
import { RECITERS, pause, resume, setLoop, skip, stop, updateRec } from '../lib/recitation';
import { useRecitation } from '../hooks/useRecitation';

/** شريط التلاوة: يظهر فوق الشريط السفلي ما دامت التلاوة تعمل، في أي صفحة */
export default function RecitationBar() {
  const st = useRecitation();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const meta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], null);
  const [open, setOpen] = useState(false);
  useEffect(() => { document.documentElement.classList.toggle('has-player', st.active); }, [st.active]);
  if (!st.active || !st.pos) return null;
  const p = st.pos;
  const name = meta?.suras[p.s - 1]?.name ?? arNum(p.s);
  const inQuran = pathname.startsWith('/quran/');

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 px-2 pb-1" role="region" aria-label="التلاوة">
      <div className="mx-auto max-w-2xl rounded-2xl bg-teal-800 p-2 text-white shadow-lg">
        <div className="flex items-center gap-1">
          <button className="flex-1 truncate px-2 text-right text-sm" onClick={() => !inQuran && nav(`/quran/page?s=${p.s}&a=${p.a}`)} aria-label="الذهاب للآية">
            <b>{st.basmala ? 'البسملة' : `سورة ${name} · آية ${arNum(p.a)}`}</b>
            <span className="block text-xs opacity-80">{RECITERS.find((r) => r.id === st.rec.reciter)?.name}{st.loop ? ' · تكرار مقطع' : ''}{st.rec.repeat > 1 ? ` · كل آية ×${arNum(st.rec.repeat)}` : ''}</span>
          </button>
          <button className="h-10 w-10 rounded-full text-xl" onClick={() => skip(-1)} aria-label="الآية السابقة">⏮</button>
          <button className="h-11 w-11 rounded-full bg-white text-xl text-teal-800" onClick={() => (st.playing ? pause() : resume())} aria-label={st.playing ? 'إيقاف مؤقت' : 'تشغيل'}>
            {st.loading ? '…' : st.playing ? '⏸' : '▶'}
          </button>
          <button className="h-10 w-10 rounded-full text-xl" onClick={() => skip(1)} aria-label="الآية التالية">⏭</button>
          <button className="h-10 w-10 rounded-full text-lg" onClick={() => setOpen(!open)} aria-label="إعدادات التلاوة" aria-expanded={open}>⚙</button>
          <button className="h-10 w-10 rounded-full text-lg" onClick={stop} aria-label="إغلاق التلاوة">✕</button>
        </div>
        {st.error && <p className="px-2 pt-1 text-xs text-amber-200" role="alert">{st.error}</p>}
        {open && (
          <div className="mt-2 grid gap-2 rounded-xl bg-white p-3 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <label className="text-sm">القارئ
              <select className="input mt-1" value={st.rec.reciter} onChange={(e) => updateRec({ reciter: e.target.value })} aria-label="القارئ">
                {RECITERS.map((r) => <option key={r.id} value={r.id}>{r.name}{r.note ? ` — ${r.note}` : ''}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">تكرار كل آية
                <select className="input mt-1" value={st.rec.repeat} onChange={(e) => updateRec({ repeat: Number(e.target.value) })} aria-label="تكرار كل آية">
                  {[1, 2, 3, 5, 7, 10, 20].map((n) => <option key={n} value={n}>{n === 1 ? 'بدون تكرار' : `${arNum(n)} مرات`}</option>)}
                </select>
              </label>
              <label className="text-sm">السرعة
                <select className="input mt-1" value={st.rec.rate} onChange={(e) => updateRec({ rate: Number(e.target.value) })} aria-label="سرعة التلاوة">
                  {[0.75, 1, 1.25, 1.5].map((n) => <option key={n} value={n}>{n === 1 ? 'عادية' : `×${n}`}</option>)}
                </select>
              </label>
            </div>
            <LoopEditor />
          </div>
        )}
      </div>
    </div>
  );
}

/** تكرار مقطع للحفظ: من الآية الحالية إلى آية تختارها */
function LoopEditor() {
  const st = useRecitation();
  const [to, setTo] = useState('');
  if (!st.pos) return null;
  if (st.loop) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="flex-1">يكرر من آية {arNum(st.loop.from.a)} إلى آية {arNum(st.loop.to.a)} (سورة {arNum(st.loop.from.s)})</span>
        <button className="btn-ghost !min-h-9 !px-3" onClick={() => setLoop(null)}>إلغاء التكرار</button>
      </div>
    );
  }
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(to); if (n >= st.pos!.a) setLoop({ from: { ...st.pos! }, to: { s: st.pos!.s, a: n } }); }}>
      <label className="flex-1 text-sm">تكرار مقطع للحفظ: من الآية {arNum(st.pos.a)} إلى
        <input className="input mt-1" type="number" inputMode="numeric" min={st.pos.a} value={to} onChange={(e) => setTo(e.target.value)} aria-label="إلى الآية" />
      </label>
      <button className="btn-primary !min-h-10">كرّر</button>
    </form>
  );
}
