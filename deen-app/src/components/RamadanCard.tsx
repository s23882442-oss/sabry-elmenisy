import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { arNum, ymd } from '../lib/date';
import { useTimes } from '../hooks/useTimes';
import { nextRamadanEvent, ramadanStatus, updateRamadan, getRamadan } from '../lib/ramadan';

export const countdown = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
};

export async function toggleTaraweeh(date: string) {
  const p = await getRamadan();
  const t = { ...p.taraweeh };
  if (t[date]) delete t[date]; else t[date] = 1;
  await updateRamadan({ taraweeh: t });
}
export async function toggleFast(date: string) {
  if (await db.fasts.get(date)) await db.fasts.delete(date); else await db.fasts.put({ date, kind: 'ramadan' });
}

/** بطاقة رمضان في الرئيسية: تظهر في رمضان فقط (أو عند تفعيلها يدويًا) */
export default function RamadanCard({ now }: { now: Date }) {
  const today = ymd(now);
  const st = useLiveQuery(() => ramadanStatus(today), [today]);
  const fast = useLiveQuery(() => db.fasts.get(today), [today]);
  const { today: t, tomorrow } = useTimes();
  if (!st?.active || !t) return null;
  const ev = nextRamadanEvent(t, tomorrow, now, st.prefs.precaution);
  const prayed = !!st.prefs.taraweeh[today];
  return (
    <section className="mb-4 rounded-2xl bg-gradient-to-br from-indigo-800 to-slate-900 p-4 text-white shadow" aria-labelledby="rm-title">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="rm-title" className="text-lg font-bold">🌙 {st.day ? `اليوم ${arNum(st.day)} من رمضان` : 'وضع رمضان'}</h2>
        <Link to="/ramadan" className="text-sm underline opacity-90">المزيد</Link>
      </div>
      {ev && (
        <div className="mb-3 rounded-xl bg-white/10 p-3">
          <p className="text-sm opacity-90">{ev.kind === 'iftar' ? 'الوقت المتبقي على الإفطار (المغرب)' : st.prefs.precaution ? `الوقت المتبقي على الإمساك (قبل الفجر بـ${arNum(st.prefs.precaution)} د)` : 'الوقت المتبقي على الإمساك (أذان الفجر)'}</p>
          <p className="flex items-baseline justify-between">
            <span className="text-lg font-bold">{ev.at.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}</span>
            <span className="font-mono text-2xl tabular-nums" dir="ltr">{countdown(ev.at.getTime() - now.getTime())}</span>
          </p>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 text-sm">
        <button className={`rounded-xl p-2 font-bold ${fast ? 'bg-emerald-500' : 'bg-white/15'}`} onClick={() => toggleFast(today)}>{fast ? '✓ صائم' : 'سجّل صيامي'}</button>
        <button className={`rounded-xl p-2 font-bold ${prayed ? 'bg-emerald-500' : 'bg-white/15'}`} onClick={() => toggleTaraweeh(today)}>{prayed ? '✓ التراويح' : 'صليت التراويح'}</button>
        <Link to="/ramadan" className="rounded-xl bg-white/15 p-2 text-center font-bold">ختمة رمضان</Link>
      </div>
    </section>
  );
}
