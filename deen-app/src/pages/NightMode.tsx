import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useNow } from '../hooks/useNow';
import { useTimes } from '../hooks/useTimes';
import { nextOccurrence } from '../lib/alarmRules';
import { PRAYER_AR, nextPrayer } from '../lib/prayerTimes';
import { unlockAudio } from '../lib/audio';

/** شاشة ليلية تبقي الجهاز مستيقظًا (Wake Lock) لضمان رنين المنبه والأذان */
export default function NightMode() {
  const nav = useNavigate();
  const now = useNow();
  const { today, tomorrow } = useTimes();
  const [lock, setLock] = useState<'on' | 'off' | 'na'>('off');
  const alarms = useLiveQuery(() => db.alarms.toArray(), [], []);
  const nextAlarm = alarms.map((a) => ({ a, at: nextOccurrence(a, now) })).filter((x) => x.at).sort((x, y) => x.at!.getTime() - y.at!.getTime())[0];
  const np = today ? nextPrayer(today, tomorrow, now) : null;

  useEffect(() => {
    unlockAudio();
    let sentinel: WakeLockSentinel | null = null;
    const req = async () => {
      try { sentinel = await navigator.wakeLock.request('screen'); setLock('on'); sentinel.addEventListener('release', () => setLock('off')); }
      catch { setLock('na'); }
    };
    req();
    const vis = () => { if (!document.hidden) req(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); sentinel?.release(); };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black p-6 text-center text-slate-500">
      <p className="font-mono text-7xl tabular-nums text-slate-400" dir="ltr">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
      {np && <p>الصلاة القادمة: {PRAYER_AR[np.name]} {np.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>}
      {nextAlarm && <p>المنبّه القادم: {nextAlarm.a.label} {nextAlarm.a.time}</p>}
      <p className="text-xs">{lock === 'on' ? 'الشاشة ستبقى مستيقظة. اترك الموبايل على الشاحن.' : lock === 'na' ? 'جهازك لا يسمح بإبقاء الشاشة مستيقظة؛ عطّل القفل التلقائي من إعدادات الموبايل.' : '...'}</p>
      <button className="btn mt-6 bg-slate-900 text-slate-400" onClick={() => nav(-1)}>خروج</button>
    </div>
  );
}
