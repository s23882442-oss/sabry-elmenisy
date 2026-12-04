import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import { db, getSetting, setSetting, type QuranAyah } from '../db/db';
import { arNum, ymd } from '../lib/date';
import { pageOf, type QuranMeta } from '../lib/quran';
import { shareText } from '../lib/share';
import { advanceKhatma } from './Khatma';
import AyahPanel from '../components/AyahPanel';
import SuraAudio from '../components/SuraAudio';
import { playFrom } from '../lib/recitation';
import { useRecitation } from '../hooks/useRecitation';

export const MUSHAF_PAGES = 604;

function readFont() { try { return Number(localStorage.getItem('mushafFont')) || 22; } catch { return 22; } }

/** رقم الآية التسلسلي (0..6235) من بيانات السور */
function idxOf(meta: QuranMeta, sura: number, aya: number) { return meta.suras[sura - 1].start + aya - 1; }

/** حدود الصفحة بأرقام الآيات التسلسلية حسب بيانات صفحات مصحف المدينة في ملف Tanzil */
export function pageRange(meta: QuranMeta, p: number): [number, number] {
  const a = meta.pages[p - 1], b = meta.pages[p];
  return [idxOf(meta, a.sura, a.aya), b ? idxOf(meta, b.sura, b.aya) - 1 : 6235];
}

function juzOf(meta: QuranMeta, sura: number, aya: number) {
  let j = 1;
  meta.juzs.forEach((x, i) => { if (x.sura < sura || (x.sura === sura && x.aya <= aya)) j = i + 1; });
  return j;
}

export default function MushafPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const meta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], undefined);
  const basmala = useLiveQuery(() => db.quran.get(0), [], undefined);
  const [font, setFont] = useState(readFont);
  const [showTools, setShowTools] = useState(false);
  const [sel, setSel] = useState<QuranAyah | null>(null);
  const [msg, setMsg] = useState('');
  const [jump, setJump] = useState('');

  // الصفحة المطلوبة: ?p=رقم أو ?s=سورة&a=آية
  const p = (() => {
    const n = Number(params.get('p'));
    if (n) return Math.min(MUSHAF_PAGES, Math.max(1, Math.round(n)));
    if (meta && params.get('s')) return pageOf(meta, Number(params.get('s')), Number(params.get('a') ?? 1)) ?? 1;
    return 1;
  })();
  const sessionStart = useRef<number | null>(null);
  if (sessionStart.current == null && meta) sessionStart.current = p;

  const ayahs = useLiveQuery(async () => {
    if (!meta?.pages.length) return [];
    const [a, b] = pageRange(meta, p);
    return db.quran.where('idx').between(a, b, true, true).toArray();
  }, [meta, p], []);

  useEffect(() => { try { localStorage.setItem('mushafFont', String(font)); } catch { /* */ } }, [font]);
  const rec = useRecitation();
  // متابعة التلاوة: الانتقال لصفحة الآية التي تُتلى
  useEffect(() => {
    if (!rec.active || !rec.pos || !meta?.pages.length) return;
    const pp = pageOf(meta, rec.pos.s, rec.pos.a);
    if (pp && pp !== p) nav(`/quran/page?p=${pp}`, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.pos?.s, rec.pos?.a]);
  useEffect(() => {
    setSel(null);
    if (!ayahs.length) return;
    setSetting('lastMushafPage', p);
    setSetting('lastRead', { sura: ayahs[0].sura, aya: ayahs[0].aya });
    window.scrollTo({ top: 0 });
  }, [ayahs, p]);

  const go = (n: number) => { if (n >= 1 && n <= MUSHAF_PAGES) nav(`/quran/page?p=${n}`, { replace: true }); };
  useEffect(() => {
    // في المصحف العربي الصفحة التالية على اليسار
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') go(p + 1); else if (e.key === 'ArrowRight') go(p - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current; touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx > 0 ? p + 1 : p - 1); // السحب لليمين = الصفحة التالية كتقليب المصحف
  };

  async function logReading() {
    if (!meta) return;
    const from = Math.min(sessionStart.current ?? p, p), to = p;
    const pages = to - from + 1;
    const [a] = pageRange(meta, from), [, b] = pageRange(meta, to);
    await db.readingLogs.add({ date: ymd(), fromAyah: a, toAyah: b, pages });
    await advanceKhatma(b);
    sessionStart.current = Math.min(MUSHAF_PAGES, p + 1);
    flash(`سُجّلت ${arNum(pages)} صفحة ✓`);
  }
  function flash(t: string) { setMsg(t); setTimeout(() => setMsg(''), 2500); }

  if (meta === undefined) return null;
  if (!meta?.pages.length) {
    return (
      <Page title="المصحف" back>
        <Empty title="عرض الصفحات يحتاج ملف بيانات المصحف" hint="ملف quran-data.xml من Tanzil يحدد بداية كل صفحة من صفحات مصحف المدينة.">
          <Link to="/settings#files" className="btn-primary mt-2">رفع quran-data.xml</Link>
        </Empty>
      </Page>
    );
  }

  const first = ayahs[0];
  const suraName = (n: number) => meta.suras[n - 1]?.name ?? `سورة ${arNum(n)}`;
  const bText = basmala?.sura === 1 && basmala.aya === 1 ? basmala.text : null;
  const centered = p <= 2;

  return (
    <Page title={first ? `سورة ${suraName(first.sura)}` : 'المصحف'} back
      actions={<>
        <button className="btn-ghost !min-h-10 !px-3 text-sm" onClick={() => setShowTools((v) => !v)} aria-expanded={showTools}>أدوات</button>
        <button className="btn-primary !min-h-10 !px-3 text-sm" onClick={logReading}>سجّل ما قرأته</button>
      </>}>
      {msg && <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow" role="status">{msg}</p>}

      {showTools && (
        <section className="card mb-3 grid gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm">حجم الخط</span>
            <input type="range" min={16} max={40} value={font} onChange={(e) => setFont(Number(e.target.value))} className="flex-1 accent-teal-700" aria-label="حجم خط المصحف" />
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(Number(jump)); setJump(''); setShowTools(false); }}>
            <input className="input" type="number" min={1} max={MUSHAF_PAGES} inputMode="numeric" placeholder={`رقم الصفحة (١–${arNum(MUSHAF_PAGES)})`} value={jump} onChange={(e) => setJump(e.target.value)} aria-label="رقم الصفحة" />
            <button className="btn-primary">اذهب</button>
          </form>
          <div className="grid grid-cols-2 gap-2">
            <select className="input" aria-label="اذهب إلى سورة" value="" onChange={(e) => { const s = Number(e.target.value); if (s) { go(pageOf(meta, s, 1) ?? 1); setShowTools(false); } }}>
              <option value="">اذهب إلى سورة…</option>
              {meta.suras.map((s) => <option key={s.index} value={s.index}>{arNum(s.index)}. {s.name}</option>)}
            </select>
            <select className="input" aria-label="اذهب إلى جزء" value="" onChange={(e) => { const j = meta.juzs[Number(e.target.value) - 1]; if (j) { go(pageOf(meta, j.sura, j.aya) ?? 1); setShowTools(false); } }}>
              <option value="">اذهب إلى جزء…</option>
              {meta.juzs.map((_, i) => <option key={i} value={i + 1}>الجزء {arNum(i + 1)}</option>)}
            </select>
          </div>
          {first && <Link className="btn-ghost" to={`/quran/read?s=${first.sura}&a=${first.aya}`}>عرض السورة متصلة</Link>}
          {first && <SuraAudio sura={first.sura} ayas={meta.suras[first.sura - 1]?.ayas ?? 0} from={first.aya} />}
        </section>
      )}

      <article
        className="rounded-2xl border-[6px] border-double border-amber-700/40 bg-[#fffdf6] p-1 shadow-sm dark:border-teal-700/50 dark:bg-slate-900"
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={onTouchEnd}
        aria-label={`صفحة ${p}`}>
        <div className="rounded-xl border border-amber-700/30 px-3 pb-2 pt-1 dark:border-teal-700/40">
          {first && (
            <header className="mb-1 flex justify-between border-b border-amber-700/20 pb-1 text-xs text-slate-500 dark:border-teal-700/30">
              <span>سورة {suraName(first.sura)}</span>
              <span>الجزء {arNum(juzOf(meta, first.sura, first.aya))}</span>
            </header>
          )}
          <div className={`quran min-h-[60vh] ${centered ? 'text-center' : 'text-justify'}`} style={{ fontSize: font }} data-testid="mushaf-text">
            {ayahs.map((a) => {
              let text = a.text;
              const head = a.aya === 1;
              const showB = head && a.sura !== 1 && a.sura !== 9 && !!bText && text.startsWith(bText + ' ');
              if (showB) text = text.slice(bText!.length + 1);
              return (
                <span key={a.idx}>
                  {head && (
                    <span className="my-2 block rounded-lg border-2 border-double border-amber-700/50 bg-amber-50 py-1 text-center font-ui text-base font-bold text-amber-900 dark:border-teal-600/60 dark:bg-teal-950/40 dark:text-teal-200">
                      سورة {suraName(a.sura)}
                    </span>
                  )}
                  {showB && <span className="block text-center">{bText}</span>}
                  <span role="button" tabIndex={0} data-aya={`${a.sura}:${a.aya}`}
                    onClick={() => setSel(sel?.idx === a.idx ? null : a)}
                    onKeyDown={(e) => { if (e.key === 'Enter') setSel(sel?.idx === a.idx ? null : a); }}
                    className={`cursor-pointer rounded ${sel?.idx === a.idx ? 'bg-amber-200/70 dark:bg-teal-800/60' : rec.active && !rec.basmala && rec.pos?.s === a.sura && rec.pos.a === a.aya ? 'bg-teal-200/70 dark:bg-teal-700/60' : ''}`}>
                    {text}{' '}
                    <span className="inline-flex h-[1.35em] min-w-[1.35em] items-center justify-center rounded-full border border-amber-700/60 px-0.5 align-middle font-ui text-[0.5em] text-amber-800 dark:border-teal-500 dark:text-teal-300">{arNum(a.aya)}</span>
                  </span>{' '}
                </span>
              );
            })}
          </div>
          <footer className="mt-2 text-center font-ui text-sm text-slate-500">{arNum(p)}</footer>
        </div>
      </article>

      {sel && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-bold">سورة {suraName(sel.sura)} · آية {arNum(sel.aya)}</p>
          <AyahPanel sura={sel.sura} aya={sel.aya} onPlay={() => { playFrom(sel.sura, sel.aya); setSel(null); }} onClose={() => setSel(null)}
            extra={<>
              <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => {
                const r = await shareText(`${sel.text}\n[سورة ${suraName(sel.sura)}: ${sel.aya}]`);
                flash(r === 'shared' ? 'تمت المشاركة' : r === 'copied' ? 'نُسخت الآية' : 'تعذّر النسخ');
              }}>نسخ / مشاركة</button>
              <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => { await setSetting('mushafBookmark', p); flash(`عُلّمت صفحة ${arNum(p)}`); setSel(null); }}>علامة هنا</button>
            </>} />
        </div>
      )}

      {!rec.active && first && !sel && (
        <button className="btn-ghost mt-3 w-full" onClick={() => playFrom(first.sura, first.aya)}>▶ استمع لهذه الصفحة</button>
      )}
      <nav className="mt-3 flex items-center justify-between gap-2" aria-label="التنقل بين الصفحات">
        <button className="btn-ghost flex-1" disabled={p <= 1} onClick={() => go(p - 1)}>→ السابقة</button>
        <span className="min-w-20 text-center text-sm text-slate-500">{arNum(p)} / {arNum(MUSHAF_PAGES)}</span>
        <button className="btn-ghost flex-1" disabled={p >= MUSHAF_PAGES} onClick={() => go(p + 1)}>التالية ←</button>
      </nav>
      <p className="mt-2 text-center text-xs text-slate-400">اسحب لليمين للصفحة التالية ولليسار للسابقة · اضغط على آية للاستماع منها أو قراءة تفسيرها أو نسخها</p>
    </Page>
  );
}
