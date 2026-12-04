import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import KetabProxySetup from '../components/KetabProxySetup';
import { db } from '../db/db';
import { arNum } from '../lib/date';
import { copyText } from '../lib/share';
import {
  KETAB_SITE, KetabError, bookIndex, getProxy, bookUrl, getRefs, readUrl, refText, removeRef, saveRef, searchBooks, siteSearchUrl, updateRef,
  type KetabBook, type KetabIndexEntry,
} from '../lib/ketab';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

function BookCard({ b, flash }: { b: KetabBook; flash: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState(1);
  const [idx, setIdx] = useState<KetabIndexEntry[] | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('');
  const author = b.authors.join('، ');

  useEffect(() => {
    if (!open) return;
    let live = true;
    setIdx(null); setErr('');
    bookIndex(b.id, part).then((x) => live && setIdx(x)).catch((e) => live && setErr(e instanceof KetabError ? e.message : 'تعذّر تحميل الفهرس'));
    return () => { live = false; };
  }, [open, part, b.id]);

  async function save(chapter?: KetabIndexEntry) {
    const ok = await saveRef({
      key: chapter ? `${b.id}:${chapter.id}` : String(b.id), bookId: b.id, title: b.title, author: author || undefined,
      chapter: chapter?.title, url: chapter ? readUrl(b.id, part, chapter.page, chapter.id) : bookUrl(b.id),
    });
    flash(ok ? 'حُفظ في مراجعك ✓' : 'محفوظ من قبل');
  }

  async function addToLibrary() {
    const exists = await db.books.filter((x) => x.source === 'ketab' && x.ketabId === b.id).first();
    if (exists) { flash('الكتاب في مكتبتك من قبل'); return; }
    await db.books.add({ title: b.title, author: author || undefined, totalPages: b.pages ?? 0, lastPage: 1, addedAt: Date.now(), kind: 'online', status: 'unread', source: 'ketab', ketabId: b.id, ketabPart: 1, sourceUrl: bookUrl(b.id) });
    flash('أُضيف إلى «كتبي» في رف «لم أبدأ بعد» ✓');
  }

  const shown = idx?.filter((e) => !filter || e.title.includes(filter)) ?? [];
  return (
    <li className="card !p-3">
      <p className="font-bold leading-7">{b.title}</p>
      <p className="text-sm text-slate-500">
        {author || 'مؤلف غير مذكور'}
        {b.pages ? ` · ${arNum(b.pages)} صفحة` : ''}{b.parts.length > 1 ? ` · ${arNum(b.parts.length)} أجزاء` : ''}{b.category ? ` · ${b.category}` : ''}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a className="btn-primary !min-h-10 text-sm" href={bookUrl(b.id)} {...ext}>فتح الكتاب ↗</a>
        <button className="btn-ghost !min-h-10 text-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'إخفاء الفهرس' : 'الفهرس'}</button>
        <button className="btn-ghost !min-h-10 text-sm" onClick={() => save()}>🔖 حفظ كمرجع</button>
        <button className="btn-ghost !min-h-10 text-sm" onClick={addToLibrary}>📚 أضف لكتبي</button>
      </div>
      {open && (
        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
          {b.parts.length > 1 && (
            <select className="input mb-2" aria-label="الجزء" value={part} onChange={(e) => setPart(Number(e.target.value))}>
              {b.parts.map((p, i) => <option key={i} value={i + 1}>{p.name || `الجزء ${arNum(i + 1)}`}</option>)}
            </select>
          )}
          {err && <p className="text-sm text-rose-600">{err}</p>}
          {!err && !idx && <p className="text-sm text-slate-500">جارٍ تحميل الفهرس...</p>}
          {idx && idx.length === 0 && <p className="text-sm text-slate-500">لا يوجد فهرس لهذا الجزء.</p>}
          {idx && idx.length > 12 && <input className="input mb-2" placeholder="ابحث في الفهرس" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="بحث في الفهرس" />}
          <ul className="grid max-h-96 gap-1 overflow-y-auto">
            {shown.map((e) => (
              <li key={e.id} className="flex items-center gap-2" style={{ paddingInlineStart: `${Math.min(4, e.level - 1) * 0.9}rem` }}>
                <a className="flex-1 rounded px-1 py-1.5 text-sm underline-offset-4 hover:underline" href={readUrl(b.id, part, e.page, e.id)} {...ext}>
                  {e.title} <span className="text-xs text-slate-400">ص {arNum(e.page)}</span>
                </a>
                <button className="shrink-0 p-2 text-slate-500" aria-label={`حفظ «${e.title}» كمرجع`} onClick={() => save(e)}>🔖</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export default function Ketab() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [page, setPage] = useState(1);
  const [books, setBooks] = useState<KetabBook[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<KetabError | null>(null);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<'search' | 'refs'>('search');
  const refs = useLiveQuery(() => getRefs(), [], []);
  const proxy = useLiveQuery(() => getProxy(), [], '');
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2200); };

  const lastRun = useRef('');
  async function run(p = 1, text = q) {
    const v = text.trim();
    if (v.length < 2) return;
    lastRun.current = v;
    setParams({ q: v }, { replace: true });
    setBusy(true); setErr(null);
    try {
      const r = await searchBooks(v, p);
      setBooks((prev) => (p === 1 ? r.books : [...(prev ?? []), ...r.books]));
      setHasMore(r.hasMore); setPage(p);
    } catch (e) {
      setErr(e instanceof KetabError ? e : new KetabError('network', 'تعذّر البحث'));
      if (p === 1) setBooks(null);
    } finally { setBusy(false); }
  }
  // البحث تلقائيًا عند فتح الصفحة برابط فيه ?q= (من البحث الشامل مثلًا)
  const urlQ = params.get('q') ?? '';
  useEffect(() => {
    if (urlQ.trim().length >= 2 && urlQ.trim() !== lastRun.current) { setQ(urlQ); run(1, urlQ); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ]);

  return (
    <Page title="جامع الكتب الإسلامية" back actions={<a className="btn-ghost !min-h-10 !px-3 text-sm" href={KETAB_SITE} {...ext}>الموقع ↗</a>}>
      {msg && <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow" role="status">{msg}</p>}
      <div className="mb-4 flex gap-2">
        <button className={`chip ${tab === 'search' ? 'chip-on' : ''}`} aria-pressed={tab === 'search'} onClick={() => setTab('search')}>البحث</button>
        <button className={`chip ${tab === 'refs' ? 'chip-on' : ''}`} aria-pressed={tab === 'refs'} onClick={() => setTab('refs')}>مراجعي ({arNum(refs.length)})</button>
      </div>

      {tab === 'search' ? (
        <>
          <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(1); }}>
            <input type="search" className="input" placeholder="اسم كتاب أو مؤلف أو موضوع..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في جامع الكتب" />
            <button className="btn-primary" disabled={busy || q.trim().length < 2}>بحث</button>
          </form>
          {q.trim().length >= 2 && (
            <a className="btn-ghost mb-2 w-full text-sm" href={siteSearchUrl(q.trim())} {...ext}>ابحث عن «{q.trim()}» داخل نصوص الكتب على الموقع ↗</a>
          )}
          <p className="mb-4 text-xs leading-6 text-slate-500">
            البحث في العناوين يتم هنا من مكتبة ketabonline.com، والبحث في نصوص الكتب يفتح الموقع نفسه. يحتاج إنترنت ويُرسَل نص البحث إلى الموقع.
            المحتوى ملك أصحابه؛ التطبيق يحفظ روابط المراجع فقط. تأكد من الطبعة ودرجة الأحاديث من الكتاب نفسه.
          </p>

          {err && (err.kind === 'network' || err.kind === 'proxy' || err.kind === 'api') && (
            <section className="card mb-4 ring-2 ring-amber-400">
              <h2 className="mb-2 font-bold">لتشغيل البحث داخل التطبيق</h2>
              <KetabProxySetup onReady={() => run(1)} />
              <a className="btn-ghost mt-3 w-full" href={q.trim() ? siteSearchUrl(q.trim()) : KETAB_SITE} {...ext}>أو ابحث على الموقع الآن ↗</a>
            </section>
          )}
          {err && !((err.kind === 'network' || err.kind === 'proxy' || err.kind === 'api')) && (
            <div className="card mb-4 text-center">
              <p className="font-bold">{err.kind === 'offline' ? 'لا يوجد اتصال بالإنترنت' : err.kind === 'proxy' ? 'الوسيط لا يرد' : 'تعذّر البحث من داخل التطبيق'}</p>
              <p className="mb-3 text-sm text-slate-500">{err.kind === 'offline' ? 'اتصل بالإنترنت ثم أعد المحاولة. مراجعك المحفوظة متاحة بدون إنترنت.' : err.kind === 'proxy' ? 'تأكد من رابط الوسيط في «إعداد وسيط البحث» أسفل الصفحة، أو ابحث على الموقع مباشرة.' : `${err.message}. يمكنك البحث على الموقع مباشرة.`}</p>
              <div className="flex gap-2">
                <button className="btn-ghost flex-1" onClick={() => run(1)}>إعادة المحاولة</button>
                <a className="btn-primary flex-1" href={q.trim() ? siteSearchUrl(q.trim()) : KETAB_SITE} {...ext}>فتح الموقع ↗</a>
              </div>
            </div>
          )}
          {busy && !books && <p className="text-center text-slate-500">جارٍ البحث...</p>}
          {books && books.length === 0 && <Empty title="لا كتب بهذا العنوان" hint="جرّب كلمة أخرى، أو ابحث في نصوص الكتب على الموقع" />}
          {books && books.length > 0 && (
            <>
              <ul className="grid gap-3">{books.map((b) => <BookCard key={b.id} b={b} flash={flash} />)}</ul>
              {hasMore && <button className="btn-ghost mt-3 w-full" disabled={busy} onClick={() => run(page + 1)}>{busy ? 'جارٍ التحميل...' : 'المزيد'}</button>}
            </>
          )}
          {!(err && (err.kind === 'network' || err.kind === 'proxy' || err.kind === 'api')) && (
            <details className="card mt-6 text-sm">
              <summary className="cursor-pointer font-bold">إعداد وسيط البحث {proxy ? '✓' : ''}</summary>
              <div className="mt-3"><KetabProxySetup onReady={() => q.trim().length >= 2 && run(1)} /></div>
            </details>
          )}
        </>
      ) : refs.length === 0 ? (
        <Empty title="لا مراجع محفوظة" hint="ابحث عن كتاب واضغط «حفظ كمرجع» على الكتاب أو على باب من فهرسه" />
      ) : (
        <ul className="grid gap-2">
          {refs.map((r) => (
            <li key={r.key} className="card !p-3">
              <a className="block" href={r.url} {...ext}>
                <p className="font-bold">{r.chapter ?? r.title} ↗</p>
                <p className="text-sm text-slate-500">{r.chapter ? `${r.title}${r.author ? ` — ${r.author}` : ''}` : r.author}</p>
              </a>
              <input className="input mt-2 text-sm" placeholder="ملاحظتك على هذا المرجع (اختياري)" defaultValue={r.note ?? ''}
                aria-label={`ملاحظة على ${r.chapter ?? r.title}`} onBlur={(e) => updateRef(r.key, { note: e.target.value.trim() || undefined })} />
              <div className="mt-2 flex gap-2">
                <button className="btn-ghost !min-h-10 flex-1 text-sm" onClick={async () => flash((await copyText(refText(r) + (r.note ? `\n${r.note}` : ''))) ? 'نُسخ المرجع' : 'تعذّر النسخ')}>نسخ المرجع</button>
                <button className="btn-ghost !min-h-10 flex-1 text-sm text-rose-600" onClick={() => removeRef(r.key)}>حذف</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
