import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { arNum } from '../lib/date';
import { PRAYERS5, PRAYER_AR, type Prayer5 } from '../lib/prayerTimes';
import { addOwed, DEFAULT_QADA, getQada, importMissed, markDone, missedNotImported, remaining, saveQada, totals } from '../lib/qada';
import { requestSync } from '../lib/push';

export default function Qada() {
  const q = useLiveQuery(() => getQada(), [], DEFAULT_QADA);
  const missed = useLiveQuery(() => missedNotImported(), [q.imported.length], []);
  const [days, setDays] = useState('');
  const [one, setOne] = useState<{ p: Prayer5; n: string }>({ p: 'fajr', n: '' });
  const [msg, setMsg] = useState('');
  const t = totals(q);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };

  return (
    <Page title="قضاء الصلوات الفائتة" back>
      <section className="card mb-4 text-center">
        {t.owed ? (
          <>
            <p className="text-sm text-slate-500">المتبقي</p>
            <p className="text-4xl font-bold text-teal-700 dark:text-teal-400">{arNum(t.left)}</p>
            <p className="text-sm text-slate-500">صلاة من {arNum(t.owed)} · قضيت {arNum(t.done)}</p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-valuenow={t.pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-teal-600" style={{ width: `${t.pct}%` }} />
            </div>
            <p className="mt-1 text-sm font-bold">{arNum(t.pct)}٪</p>
            {t.left === 0 && <p className="mt-2 font-bold text-emerald-700">🎉 أتممت قضاء كل ما سجّلته، تقبّل الله</p>}
          </>
        ) : <p className="py-4 text-slate-500">لم تسجّل فوائت بعد. أضفها من الأسفل.</p>}
      </section>

      {t.owed > 0 && (
        <ul className="mb-4 grid gap-2">
          {PRAYERS5.map((p) => q.owed[p] > 0 && (
            <li key={p} className="card flex items-center gap-2 !p-3">
              <div className="flex-1">
                <p className="font-bold">{PRAYER_AR[p]}</p>
                <p className="text-sm text-slate-500">باقي {arNum(remaining(q, p))} من {arNum(q.owed[p])}</p>
              </div>
              <button className="btn-ghost !min-h-10 !px-3" onClick={() => markDone(p, -1)} aria-label={`تراجع ${PRAYER_AR[p]}`} disabled={!q.done[p]}>↶</button>
              <button className="btn-primary !min-h-10 !px-3" onClick={async () => { await markDone(p); flash(`سُجّل قضاء ${PRAYER_AR[p]} ✓`); }} disabled={!remaining(q, p)}>+١ قضيت</button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="mb-3 text-center text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}

      {missed.length > 0 && (
        <section className="card mb-4 ring-2 ring-amber-400">
          <p className="mb-2 text-sm">في سجل الصلاة <b>{arNum(missed.length)}</b> صلاة مسجّلة «فاتت» لم تُضف للقضاء.</p>
          <button className="btn-primary" onClick={async () => flash(`أُضيفت ${arNum(await importMissed())} صلاة`)}>أضفها لقائمة القضاء</button>
        </section>
      )}

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">إضافة فوائت</h2>
        <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const n = parseInt(days, 10); if (!(n > 0)) return; await addOwed(Object.fromEntries(PRAYERS5.map((p) => [p, n]))); setDays(''); flash(`أُضيفت ${arNum(n * 5)} صلاة`); }}>
          <label className="flex-1"><span className="label">عدد أيام كاملة (الصلوات الخمس)</span>
            <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} placeholder="مثلًا ٣٠" aria-label="عدد الأيام" /></label>
          <button className="btn-primary">إضافة</button>
        </form>
        <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); const n = parseInt(one.n, 10); if (!n) return; await addOwed({ [one.p]: n }); setOne({ ...one, n: '' }); flash('تم ✓'); }}>
          <label><span className="label">صلاة بعينها</span>
            <select className="input" value={one.p} onChange={(e) => setOne({ ...one, p: e.target.value as Prayer5 })} aria-label="الصلاة">{PRAYERS5.map((p) => <option key={p} value={p}>{PRAYER_AR[p]}</option>)}</select></label>
          <label className="flex-1"><span className="label">العدد (بالسالب للإنقاص)</span>
            <input className="input" inputMode="numeric" value={one.n} onChange={(e) => setOne({ ...one, n: e.target.value.replace(/[^\d-]/g, '') })} aria-label="العدد" /></label>
          <button className="btn-ghost">حفظ</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">التطبيق يحسب العدد فقط. لأحكام القضاء وترتيبه اسأل أهل العلم.</p>
      </section>

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">تذكير يومي بالقضاء</h2>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={q.remind.enabled} onChange={async (e) => { const on = e.target.checked; const v = await getQada(); v.remind.enabled = on; await saveQada(v); requestSync(); }} /> ذكّرني كل يوم
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm">الساعة
          <input type="time" className="input !w-auto" value={q.remind.time} onChange={async (e) => { const tm = e.target.value; const v = await getQada(); v.remind.time = tm; await saveQada(v); requestSync(); }} aria-label="وقت التذكير" />
        </label>
      </section>

      {q.log.length > 0 && (
        <details className="card mb-4">
          <summary className="cursor-pointer font-bold">آخر ما سجّلته</summary>
          <ul className="mt-2 grid gap-1 text-sm">
            {q.log.slice(0, 30).map((l, i) => <li key={i} className="flex justify-between"><span>{l.n > 0 ? '✓' : '↶'} {PRAYER_AR[l.p]}</span><span className="text-slate-500">{new Date(l.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></li>)}
          </ul>
        </details>
      )}
      {t.owed > 0 && <button className="btn-ghost w-full text-rose-600" onClick={async () => { if (confirm('مسح كل بيانات القضاء؟')) await saveQada({ ...DEFAULT_QADA, remind: q.remind }); }}>مسح الكل</button>}
    </Page>
  );
}
