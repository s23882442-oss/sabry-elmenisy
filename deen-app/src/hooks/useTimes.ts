import { useEffect, useState } from 'react';
import type { DayTimes } from '../db/db';
import { getDayTimes } from '../lib/prayerTimes';
import { ymd } from '../lib/date';

/** مواقيت اليوم والغد، تتحدّث عند تغيّر اليوم أو عند طلب إعادة التحميل */
export function useTimes(reloadKey = 0) {
  const [state, set] = useState<{ today?: DayTimes & { source: string }; tomorrow?: DayTimes; error?: string }>({});
  const day = ymd();
  useEffect(() => {
    let alive = true;
    const tm = new Date(); tm.setDate(tm.getDate() + 1);
    Promise.all([getDayTimes(new Date()), getDayTimes(tm)])
      .then(([today, tomorrow]) => alive && set({ today, tomorrow }))
      .catch((e) => alive && set({ error: String(e) }));
    return () => { alive = false; };
  }, [day, reloadKey]);
  return state;
}
