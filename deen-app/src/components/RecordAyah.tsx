import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { playBlob, recordSupported, recordingsFor, saveRecording, startRecording, stopBlob, type Recorder } from '../lib/recordings';
import { playRange, stop as stopRec } from '../lib/recitation';
import { arDate } from '../lib/date';

/** سجّل تلاوتك لآية، واسمعها ثم اسمع القارئ للمقارنة */
export default function RecordAyah({ sura, aya, label }: { sura: number; aya: number; label: string }) {
  const [rec, setRec] = useState<Recorder | null>(null);
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState('');
  const timer = useRef(0);
  const list = useLiveQuery(() => recordingsFor(sura, aya), [sura, aya], []);
  useEffect(() => () => { clearInterval(timer.current); }, []);
  if (!recordSupported()) return null;

  async function start() {
    setErr('');
    try { stopRec(); stopBlob(); const r = await startRecording(); setRec(r); setSec(0); timer.current = window.setInterval(() => setSec((x) => x + 1), 1000); }
    catch { setErr('لم يُسمح باستخدام الميكروفون. فعّله من إعدادات المتصفح لهذا الموقع'); }
  }
  async function finish() {
    if (!rec) return;
    clearInterval(timer.current);
    const b = await rec.stop(); setRec(null);
    if (b.size > 0) await saveRecording(sura, aya, label, b);
  }
  async function compare(b: Blob) { stopRec(); await playBlob(b); await playRange({ s: sura, a: aya }, { s: sura, a: aya }); }

  return (
    <span className="mt-2 block rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
      <span className="flex flex-wrap items-center gap-2">
        {rec
          ? <button className="btn !min-h-9 bg-rose-600 !px-3 text-sm text-white" onClick={finish}>⏹ إيقاف وحفظ ({sec.toLocaleString('ar-EG')} ث)</button>
          : <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={start}>🎙 سجّل تلاوتك</button>}
        <span className="text-[11px] text-slate-500">التسجيل يبقى على جهازك فقط</span>
      </span>
      {err && <span className="mt-1 block text-sm text-rose-600">{err}</span>}
      {!!list.length && (
        <span className="mt-2 grid gap-1">
          {list.slice(0, 5).map((f) => (
            <span key={f.id} className="flex flex-wrap items-center gap-1 text-sm">
              <span className="text-xs text-slate-500">{arDate(new Date(f.addedAt), { day: 'numeric', month: 'short' })} {new Date(f.addedAt).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}</span>
              <button className="btn-ghost !min-h-8 !px-2 text-xs" onClick={() => { stopRec(); playBlob(f.blob); }}>▶ تسجيلي</button>
              <button className="btn-ghost !min-h-8 !px-2 text-xs" onClick={() => compare(f.blob)}>⇆ تسجيلي ثم القارئ</button>
              <button className="text-xs text-rose-600" onClick={() => db.files.delete(f.id!)} aria-label="حذف التسجيل">حذف</button>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
