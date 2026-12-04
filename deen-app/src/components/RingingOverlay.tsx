import { useSyncExternalStore } from 'react';
import { getRinging, snooze, stopRinging, subscribe } from '../lib/scheduler';

export default function RingingOverlay() {
  const r = useSyncExternalStore(subscribe, getRinging);
  if (!r) return null;
  return (
    <div role="alertdialog" aria-label={r.title} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-teal-900/95 p-6 text-center text-white">
      <p className="animate-pulse text-6xl">{r.kind === 'adhan' ? '🕌' : '⏰'}</p>
      <p className="text-3xl font-bold">{r.title}</p>
      <p className="font-mono text-2xl" dir="ltr">{r.body}</p>
      <div className="grid w-full max-w-xs gap-3">
        <button className="btn min-h-14 bg-white text-lg text-teal-900" onClick={stopRinging}>إيقاف</button>
        {r.replay && <button className="btn min-h-11 bg-white/15" onClick={r.replay}>🔊 لم أسمع الصوت؟ شغّله</button>}
        {r.kind === 'alarm' && <button className="btn min-h-14 bg-white/20 text-lg" onClick={snooze}>غفوة {r.alarm?.snoozeMinutes} دقائق</button>}
      </div>
    </div>
  );
}
