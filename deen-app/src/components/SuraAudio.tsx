import { useEffect, useRef, useState } from 'react';
import { arNum } from '../lib/date';
import { RECITERS, downloadSura, getRec, isSuraCached, playFrom } from '../lib/recitation';
import { useRecitation } from '../hooks/useRecitation';

/** أزرار الاستماع للسورة وتنزيلها للاستماع بدون إنترنت */
export default function SuraAudio({ sura, ayas, from = 1 }: { sura: number; ayas: number; from?: number }) {
  const st = useRecitation();
  const [cached, setCached] = useState<boolean | null>(null);
  const [prog, setProg] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => { let on = true; (async () => { const r = await getRec(); if (on) setCached(ayas ? await isSuraCached(r.reciter, sura, ayas) : null); })(); return () => { on = false; }; }, [sura, ayas, st.rec.reciter]);
  useEffect(() => () => ctl.current?.abort(), []);
  const playingHere = st.active && st.pos?.s === sura;

  async function dl() {
    setErr(''); setProg(0); ctl.current = new AbortController();
    try { await downloadSura((await getRec()).reciter, sura, ayas, setProg, ctl.current.signal); setCached(true); }
    catch (e) { if ((e as Error).message !== 'aborted') setErr(navigator.onLine ? 'تعذّر التنزيل، حاول مرة أخرى' : 'التنزيل يحتاج إنترنت'); }
    setProg(null);
  }
  const rname = RECITERS.find((r) => r.id === st.rec.reciter)?.name;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!playingHere && <button className="btn-primary !min-h-10 !px-3 text-sm" onClick={() => playFrom(sura, from)}>▶ استمع{from > 1 ? ` من آية ${arNum(from)}` : ' للسورة'}</button>}
      {prog !== null
        ? <button className="btn-ghost !min-h-10 !px-3 text-sm" onClick={() => ctl.current?.abort()}>جارٍ التنزيل {arNum(Math.round(prog * 100))}٪ · إلغاء</button>
        : cached
          ? <span className="text-xs text-teal-700 dark:text-teal-400">✓ السورة محفوظة للاستماع بدون إنترنت{rname ? ` (${rname})` : ''}</span>
          : ayas > 0 && <button className="btn-ghost !min-h-10 !px-3 text-sm" onClick={dl}>⬇ تنزيل السورة للاستماع بدون إنترنت</button>}
      {err && <span className="text-xs text-rose-600" role="alert">{err}</span>}
    </div>
  );
}
