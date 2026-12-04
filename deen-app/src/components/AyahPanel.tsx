import { useEffect, useState } from 'react';
import { db, getSetting } from '../db/db';
import type { QuranMeta } from '../lib/quran';
import ImageShareButton from './ImageShare';
import RecordAyah from './RecordAyah';
import { arNum } from '../lib/date';
import { TAFSIRS, getTafsirChoice, setTafsirChoice, tafsirFor, type TafsirId } from '../lib/tafsir';

/** لوحة تحت الآية: استماع منها + التفسير */
export default function AyahPanel({ sura, aya, onPlay, onClose, extra }: { sura: number; aya: number; onPlay: () => void; onClose: () => void; extra?: React.ReactNode }) {
  const [tid, setTid] = useState<TafsirId | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [ayahText, setAyahText] = useState('');
  const [suraName, setSuraName] = useState('');
  useEffect(() => { getTafsirChoice().then(setTid); }, []);
  useEffect(() => {
    db.quran.where('[sura+aya]').equals([sura, aya]).first().then((r) => setAyahText(r?.text ?? ''));
    getSetting<QuranMeta | null>('quranMeta', null).then((m) => setSuraName(m?.suras[sura - 1]?.name ?? String(sura)));
  }, [sura, aya]);
  const ref = `سورة ${suraName}: ${arNum(aya)}`;
  useEffect(() => {
    if (!tid) return;
    let on = true; setText(null); setErr('');
    (async () => {
      const row = await db.quran.where('[sura+aya]').equals([sura, aya]).first();
      if (!row) throw new Error('noayah');
      const t = await tafsirFor(tid, row.idx);
      if (on) setText(t);
    })().catch(() => on && setErr(navigator.onLine ? 'تعذّر تحميل التفسير' : 'التفسير يحتاج إنترنت أول مرة فقط، ثم يعمل بدونه'));
    return () => { on = false; };
  }, [tid, sura, aya]);
  const info = TAFSIRS.find((t) => t.id === tid);

  return (
    <span className="my-2 block rounded-xl border border-teal-600/40 bg-white p-3 font-ui text-base leading-relaxed text-slate-800 shadow-sm dark:bg-slate-900 dark:text-slate-100" role="group" aria-label={`الآية ${aya}`} style={{ fontSize: 16 }}>
      <span className="mb-2 flex flex-wrap items-center gap-2">
        <button className="btn-primary !min-h-9 !px-3 text-sm" onClick={onPlay}>▶ استمع من هنا</button>
        {extra}
        <select className="input !min-h-9 !w-auto !py-1 text-sm" value={tid ?? 'muyassar'} onChange={(e) => { const v = e.target.value as TafsirId; setTid(v); setTafsirChoice(v); }} aria-label="اختر التفسير">
          {TAFSIRS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button className="ms-auto text-sm text-slate-500" onClick={onClose} aria-label="إغلاق">✕</button>
      </span>
      <span className="block text-xs font-bold text-teal-700 dark:text-teal-400">{info?.name} · الآية {arNum(aya)}</span>
      {err ? <span className="block text-sm text-rose-600">{err}</span>
        : text === null ? <span className="block text-sm text-slate-500">جارٍ تحميل التفسير… (أول مرة فقط، حوالي {arNum(info?.mb ?? 2)} م.ب)</span>
          : <span className="block whitespace-pre-line" dir={info?.ltr ? 'ltr' : undefined} lang={info?.ltr ? 'en' : undefined}>{text}</span>}
      {info && <span className="mt-1 block text-[11px] text-slate-400">{info.by}</span>}
      {ayahText && <span className="mt-2 flex flex-wrap gap-2"><ImageShareButton content={{ kind: 'ayah', text: ayahText, source: ref }} /></span>}
      {suraName && <RecordAyah sura={sura} aya={aya} label={`تلاوتي — ${ref}`} />}
    </span>
  );
}
