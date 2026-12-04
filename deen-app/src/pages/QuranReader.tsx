import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { db, getSetting, setSetting } from '../db/db';
import { arNum, ymd } from '../lib/date';
import { getSuras, pageOf, suraLabel, type QuranMeta } from '../lib/quran';
import { advanceKhatma } from './Khatma';

function readFont() { try { return Number(localStorage.getItem('quranFont')) || 26; } catch { return 26; } }

export default function QuranReader() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const sura = Number(params.get('s') ?? 1);
  const startAya = Number(params.get('a') ?? 1);
  const [font, setFont] = useState(readFont);
  const [msg, setMsg] = useState('');
  const current = useRef({ sura, aya: startAya });
  const sessionStart = useRef({ sura, aya: startAya });
  const suras = useLiveQuery(() => getSuras(), [], []);
  const meta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], null);
  const ayahs = useLiveQuery(() => db.quran.where('sura').equals(sura).sortBy('aya'), [sura], []);
  const info = suras.find((s) => s.index === sura);

  useEffect(() => { try { localStorage.setItem('quranFont', String(font)); } catch { /* */ } }, [font]);
  useEffect(() => {
    if (!ayahs.length) return;
    document.getElementById(`a-${startAya}`)?.scrollIntoView({ block: 'start' });
    const obs = new IntersectionObserver((ents) => {
      const vis = ents.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.aya));
      if (vis.length) {
        current.current = { sura, aya: Math.min(...vis) };
        setSetting('lastRead', current.current);
      }
    }, { rootMargin: '-80px 0px -60% 0px' });
    document.querySelectorAll('[data-aya]').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [ayahs, sura, startAya]);

  async function logReading() {
    const a = sessionStart.current, b = current.current;
    const from = await db.quran.where('[sura+aya]').equals([a.sura, a.aya]).first();
    const to = await db.quran.where('[sura+aya]').equals([b.sura, b.aya]).first();
    if (!from || !to) return;
    const p1 = pageOf(meta, a.sura, a.aya), p2 = pageOf(meta, b.sura, b.aya);
    let pages = p1 && p2 ? Math.max(1, p2 - p1 + 1) : 0;
    if (!pages) {
      const v = prompt('كم صفحة قرأت؟');
      pages = Number(v);
      if (!(pages > 0)) return;
    }
    await db.readingLogs.add({ date: ymd(), fromAyah: from.idx, toAyah: Math.max(from.idx, to.idx), pages });
    await advanceKhatma(Math.max(from.idx, to.idx));
    sessionStart.current = b;
    setMsg(`سُجّلت ${arNum(pages)} صفحة ✓`);
    setTimeout(() => setMsg(''), 2500);
  }

  const go = (s: number) => nav(`/quran/read?s=${s}&a=1`, { replace: true });
  return (
    <Page title={suraLabel(info, sura)} back actions={<button className="btn-primary !min-h-10 !px-3 text-sm" onClick={logReading}>سجّل ما قرأته</button>}>
      {msg && <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow">{msg}</p>}
      <div className="card mb-4 flex items-center gap-3">
        <span className="text-sm">حجم الخط</span>
        <input type="range" min={18} max={44} value={font} onChange={(e) => setFont(Number(e.target.value))} className="flex-1 accent-teal-700" aria-label="حجم خط المصحف" />
      </div>
      <article className="card quran text-justify" style={{ fontSize: font }}>
        {ayahs.map((a) => {
          const p = pageOf(meta, a.sura, a.aya);
          const newPage = meta && p && (meta.pages[p - 1]?.sura === a.sura && meta.pages[p - 1]?.aya === a.aya);
          return (
            <span key={a.idx} id={`a-${a.aya}`} data-aya={a.aya} className="scroll-mt-24">
              {newPage && <span className="my-2 block border-t border-dashed border-slate-300 pt-1 text-center font-ui text-xs text-slate-400">صفحة {arNum(p!)}</span>}
              {a.text} <span className="font-ui text-[0.6em] text-teal-700 dark:text-teal-400">﴿{arNum(a.aya)}﴾</span>{' '}
            </span>
          );
        })}
      </article>
      <div className="mt-4 flex justify-between gap-2">
        <button className="btn-ghost" disabled={sura <= 1} onClick={() => go(sura - 1)}>السورة السابقة</button>
        <button className="btn-ghost" disabled={sura >= 114} onClick={() => go(sura + 1)}>السورة التالية</button>
      </div>
    </Page>
  );
}
