import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CALC_METHODS, DEFAULT_CALC, DUBAI, getCalc, getLocation, setCalc, suggestCalc, type CalcId } from '../lib/prayerTimes';
import { requestSync } from '../lib/push';

/** اختيار طريقة حساب المواقيت ومذهب العصر */
export default function CalcPicker() {
  const calc = useLiveQuery(() => getCalc(), [], DEFAULT_CALC);
  const loc = useLiveQuery(() => getLocation(), [], DUBAI);
  const [msg, setMsg] = useState('');
  const sug = suggestCalc(loc.lat, loc.lng);
  const change = async (p: Parameters<typeof setCalc>[0]) => { setMsg('جارٍ تحديث المواقيت…'); await setCalc(p); requestSync(); setMsg('تم تحديث المواقيت ✓'); setTimeout(() => setMsg(''), 2500); };
  return (
    <div className="grid gap-2">
      <label className="label" htmlFor="calcm">طريقة حساب المواقيت</label>
      <select id="calcm" className="input" value={calc.method} onChange={(e) => change({ method: e.target.value as CalcId })}>
        {CALC_METHODS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      {sug && sug !== calc.method && (
        <button className="btn-ghost !min-h-9 text-sm" onClick={() => change({ method: sug })}>
          المقترح لموقعك: {CALC_METHODS.find((m) => m.id === sug)?.name} — اختره
        </button>
      )}
      <label className="label" htmlFor="calcs">وقت العصر</label>
      <select id="calcs" className="input" value={calc.school} onChange={(e) => change({ school: e.target.value as 'shafi' | 'hanafi' })}>
        <option value="shafi">الجمهور (ظل الشيء مثله)</option>
        <option value="hanafi">الحنفية (ظل الشيء مثلاه)</option>
      </select>
      {msg && <p className="text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
    </div>
  );
}
