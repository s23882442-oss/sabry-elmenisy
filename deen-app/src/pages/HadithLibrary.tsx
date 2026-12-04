import ImageShareButton from '../components/ImageShare';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import { db, type LibHadith } from '../db/db';
import { arNum } from '../lib/date';
import { LIB_BOOKS, bookName, citation, deleteBook, downloadBook, getBooksInfo, gradeAr, graderAr, searchLib } from '../lib/hadithLib';
import { shareText } from '../lib/share';

/** بطاقة حديث من المكتبة */
export function LibHadithCard({ h, flash }: { h: LibHadith; flash: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const long = h.t.length > 420;
  async function save() {
    const src = citation(h);
    if (await db.hadith.where('source').equals(src).count()) return flash('محفوظ من قبل في أحاديثي');
    const g = h.g?.find((x) => x.name === 'Al-Albani') ?? h.g?.[0];
    await db.hadith.add({ text: h.t, source: src, grading: 'other', gradedBy: g ? `${graderAr(g.name)}: ${gradeAr(g.grade)}` : (h.book === 'bukhari' || h.book === 'muslim' ? bookName(h.book) : undefined), tags: ['مكتبة الحديث'], memorize: false, createdAt: Date.now() });
    flash('حُفظ في أحاديثي ✓');
  }
  return (
    <li className="card !p-3">
      <p className="mb-1 text-xs font-bold text-teal-700 dark:text-teal-400">{bookName(h.book)} · {arNum(h.n)}</p>
      <p className={`whitespace-pre-line leading-loose ${long && !open ? 'line-clamp-6' : ''}`}>{h.t}</p>
      {long && <button className="text-sm text-teal-700 underline dark:text-teal-400" onClick={() => setOpen(!open)}>{open ? 'عرض أقل' : 'اقرأ كاملًا'}</button>}
      {!!h.g?.length && (
        <p className="mt-2 flex flex-wrap gap-1 text-xs">
          {h.g.map((g, i) => <span key={i} className="rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{graderAr(g.name)}: <b>{gradeAr(g.grade)}</b></span>)}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => { const r = await shareText(`${h.t}\n\n— ${citation(h)}`); if (r === 'copied') flash('نُسخ ✓'); }}>مشاركة</button>
        <ImageShareButton content={{ kind: 'hadith', text: h.t, source: citation(h) }} />
        <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={save}>حفظ في أحاديثي</button>
      </div>
    </li>
  );
}

function useFlash() {
  const [msg, setMsg] = useState('');
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2200); };
  const node = msg ? <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow" role="status">{msg}</p> : null;
  return { flash, node };
}

export default function HadithLibrary() {
  const info = useLiveQuery(() => getBooksInfo(), [], {} as Awaited<ReturnType<typeof getBooksInfo>>);
  const [prog, setProg] = useState<Record<string, number | null>>({});
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [res, setRes] = useState<LibHadith[] | null>(null);
  const { flash, node } = useFlash();
  const have = Object.keys(info);

  async function dl(id: string) {
    setErr(''); setProg((p) => ({ ...p, [id]: 0 }));
    try { const n = await downloadBook(id, (f) => setProg((p) => ({ ...p, [id]: f }))); flash(`تم تنزيل ${bookName(id)} (${arNum(n)} حديث) ✓`); }
    catch { setErr(navigator.onLine ? `تعذّر تنزيل ${bookName(id)}، حاول مرة أخرى` : 'التنزيل يحتاج إنترنت'); }
    setProg((p) => { const x = { ...p }; delete x[id]; return x; });
  }

  return (
    <Page title="مكتبة الحديث" back>
      {node}
      <p className="mb-3 text-sm text-slate-500">نزّل الكتاب مرة واحدة ثم تصفّحه وابحث فيه بدون إنترنت. النصوص والأحكام كما في المصدر (مشروع hadith-api المفتوح)، والأحكام في السنن الأربع لعلماء الحديث المذكورين بأسمائهم.</p>
      {have.length > 0 && (
        <form className="mb-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); setRes(await searchLib(q, have)); }}>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في كل الكتب المنزّلة (مثل: إنما الأعمال)" aria-label="بحث في الأحاديث" />
          <button className="btn-primary">بحث</button>
        </form>
      )}
      {res && (
        <section className="mb-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">نتائج البحث ({arNum(res.length)}{res.length >= 60 ? '+' : ''})</h2><button className="text-sm underline" onClick={() => setRes(null)}>إغلاق</button></div>
          {res.length ? <ul className="grid gap-2">{res.map((h) => <LibHadithCard key={`${h.book}-${h.n}`} h={h} flash={flash} />)}</ul> : <p className="text-sm text-slate-500">لا نتائج.</p>}
        </section>
      )}
      {err && <p className="mb-2 text-sm text-rose-600" role="alert">{err}</p>}
      <ul className="grid gap-2">
        {LIB_BOOKS.map((b) => {
          const i = info[b.id]; const p = prog[b.id];
          return (
            <li key={b.id} className="card flex items-center gap-3 !p-3">
              {i ? <Link to={`/hadith/lib/${b.id}`} className="flex-1"><p className="font-bold">{b.name}</p><p className="text-xs text-slate-500">{b.author} · {arNum(i.count)} حديث · محفوظ ✓</p></Link>
                : <div className="flex-1"><p className="font-bold">{b.name}</p><p className="text-xs text-slate-500">{b.author} · حوالي {arNum(b.mb < 1 ? 0.1 : b.mb)} م.ب</p></div>}
              {p !== undefined ? <span className="text-sm text-slate-500">{p === null ? 'جارٍ…' : `${arNum(Math.round(p * 100))}٪`}</span>
                : i ? <button className="btn-ghost !min-h-9 !px-2 text-xs" onClick={async () => { if (confirm(`حذف ${b.name} من الجهاز؟`)) await deleteBook(b.id); }} aria-label={`حذف ${b.name}`}>حذف</button>
                  : <button className="btn-primary !min-h-9 !px-3 text-sm" onClick={() => dl(b.id)} aria-label={`تنزيل ${b.name}`}>⬇ تنزيل</button>}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

const PAGE = 30;
export function HadithBook() {
  const id = useParams().book!;
  const [sp, setSp] = useSearchParams();
  const sec = sp.get('sec');
  const info = useLiveQuery(async () => (await getBooksInfo())[id], [id]);
  const counts = useLiveQuery(async () => {
    const m = new Map<number, number>();
    await db.hadithLib.where('book').equals(id).each((h) => m.set(h.sec, (m.get(h.sec) ?? 0) + 1));
    return m;
  }, [id], new Map<number, number>());
  const [limit, setLimit] = useState(PAGE);
  const list = useLiveQuery(async () => (sec === null ? [] : db.hadithLib.where('[book+sec]').equals([id, Number(sec)]).limit(limit).toArray()), [id, sec, limit], []);
  const [q, setQ] = useState(''); const [res, setRes] = useState<LibHadith[] | null>(null);
  const [num, setNum] = useState('');
  const { flash, node } = useFlash();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setLimit(PAGE); top.current?.scrollIntoView(); }, [sec]);
  if (info === undefined) return null;
  if (!info) return <Page title={bookName(id)} back><Empty title="الكتاب غير منزّل" hint="نزّله من مكتبة الحديث أولًا."><Link className="btn-primary mt-2" to="/hadith/lib">مكتبة الحديث</Link></Empty></Page>;
  const secName = (k: string | number) => info.sections[String(k)] || '';

  return (
    <Page title={bookName(id)} back>
      {node}
      <div ref={top} />
      <form className="mb-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); setRes(await searchLib(q, [id], 100)); }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`ابحث في ${bookName(id)}`} aria-label="بحث في الكتاب" />
        <button className="btn-primary">بحث</button>
      </form>
      <form className="mb-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const h = await db.hadithLib.get([id, Number(num)]); setRes(h ? [h] : []); }}>
        <input className="input" type="number" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} placeholder="رقم الحديث" aria-label="رقم الحديث" />
        <button className="btn-ghost">اذهب</button>
      </form>
      {res && (
        <section className="mb-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">النتائج ({arNum(res.length)})</h2><button className="text-sm underline" onClick={() => setRes(null)}>إغلاق</button></div>
          {res.length ? <ul className="grid gap-2">{res.map((h) => <LibHadithCard key={h.n} h={h} flash={flash} />)}</ul> : <p className="text-sm text-slate-500">لا نتائج.</p>}
        </section>
      )}
      {sec === null ? (
        <>
          <h2 className="mb-2 font-bold">الأبواب</h2>
          <ul className="grid gap-1">
            {[...counts.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => (
              <li key={k}><button className="card flex w-full items-center gap-2 !p-3 text-right" onClick={() => setSp({ sec: String(k) })}>
                <span className="w-8 text-center text-sm text-slate-500">{arNum(k)}</span>
                <span className="flex-1" dir="auto">{secName(k) || `القسم ${arNum(k)}`}</span>
                <span className="text-xs text-slate-500">{arNum(n)}</span>
              </button></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-400">أسماء الأبواب كما في المصدر (بالإنجليزية).</p>
        </>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-bold" dir="auto">{arNum(Number(sec))}. {secName(sec)}</h2>
            <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => setSp({})}>كل الأبواب</button>
          </div>
          <ul className="grid gap-2">{list.map((h) => <LibHadithCard key={h.n} h={h} flash={flash} />)}</ul>
          {list.length >= limit && <button className="btn-ghost mt-3 w-full" onClick={() => setLimit(limit + PAGE)}>المزيد</button>}
        </>
      )}
    </Page>
  );
}
