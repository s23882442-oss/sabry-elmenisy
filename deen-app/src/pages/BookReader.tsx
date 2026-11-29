import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import 'pdfjs-dist/web/pdf_viewer.css';
import Page from '../components/Page';
import QuoteForm from '../components/QuoteForm';
import Icon from '../components/Icon';
import { db } from '../db/db';
import { arNum } from '../lib/date';
import { openPdf, pdfjs } from '../lib/pdf';

type Doc = Awaited<ReturnType<typeof openPdf>>;

export default function BookReader() {
  const id = Number(useParams().id);
  const book = useLiveQuery(() => db.books.get(id), [id]);
  const bookmarks = useLiveQuery(() => db.bookmarks.where('bookId').equals(id).sortBy('page'), [id], []);
  const highlights = useLiveQuery(() => db.highlights.where('bookId').equals(id).toArray(), [id], []);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [selText, setSelText] = useState('');
  const [quote, setQuote] = useState<string | null>(null);
  const [panel, setPanel] = useState<'none' | 'marks'>('none');
  const [jump, setJump] = useState('');
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!book || doc) return;
    let d: Doc | null = null;
    openPdf(book.blob).then((x) => { d = x; setDoc(x); setPage(Math.min(book.lastPage || 1, x.numPages)); });
    return () => { d?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  useEffect(() => {
    if (!doc || !page) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const p = await doc.getPage(page);
      const base = p.getViewport({ scale: 1 });
      const width = (wrap.current?.clientWidth ?? 360);
      const scale = (width / base.width) * zoom;
      const vp = p.getViewport({ scale });
      const dpr = window.devicePixelRatio || 1;
      const c = canvas.current!;
      c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
      c.style.width = `${vp.width}px`; c.style.height = `${vp.height}px`;
      const rt = p.render({ canvasContext: c.getContext('2d')!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      task = rt;
      await rt.promise.catch(() => undefined);
      if (cancelled) return;
      const tl = textLayer.current!;
      tl.replaceChildren();
      tl.style.width = `${vp.width}px`; tl.style.height = `${vp.height}px`;
      tl.style.setProperty('--scale-factor', String(scale));
      tl.style.setProperty('--total-scale-factor', String(scale));
      const layer = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: tl, viewport: vp });
      await layer.render().catch(() => undefined);
      if (cancelled) return;
      markHighlights();
    })();
    db.books.update(id, { lastPage: page });
    return () => { cancelled = true; task?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page, zoom]);

  useEffect(() => { markHighlights(); });

  function markHighlights() {
    const tl = textLayer.current;
    if (!tl) return;
    const hs = highlights.filter((h) => h.page === page).map((h) => h.text.replace(/\s+/g, ' '));
    tl.querySelectorAll('span').forEach((s) => {
      const t = (s.textContent ?? '').trim();
      s.classList.toggle('hl', t.length > 1 && hs.some((h) => h.includes(t)));
    });
  }

  useEffect(() => {
    const onSel = () => {
      const s = window.getSelection();
      const t = s && textLayer.current?.contains(s.anchorNode) ? s.toString().trim() : '';
      setSelText(t);
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  if (!book) return null;
  const marked = bookmarks.find((b) => b.page === page);
  const go = (p: number) => doc && setPage(Math.min(doc.numPages, Math.max(1, p)));

  return (
    <Page title={book.title} back actions={
      <button className={`btn-ghost !min-h-10 !px-3 ${marked ? 'text-amber-500' : ''}`} aria-label={marked ? 'إزالة العلامة' : 'علامة على الصفحة'}
        onClick={() => marked ? db.bookmarks.delete(marked.id!) : db.bookmarks.add({ bookId: id, page, label: prompt('اسم العلامة (اختياري)') ?? undefined })}>
        <Icon name="pin" />
      </button>
    }>
      <div className="card mb-3 flex flex-wrap items-center gap-2 !p-2">
        <button className="btn-ghost !px-3" onClick={() => go(page + 1)} disabled={!doc || page >= doc.numPages}>التالية</button>
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); go(Number(jump)); setJump(''); }}>
          <input className="input !min-h-10 w-16 text-center" inputMode="numeric" placeholder={String(page)} value={jump} onChange={(e) => setJump(e.target.value)} aria-label="رقم الصفحة" />
          <span className="text-sm">/ {arNum(doc?.numPages ?? 0)}</span>
        </form>
        <button className="btn-ghost !px-3" onClick={() => go(page - 1)} disabled={page <= 1}>السابقة</button>
        <div className="flex items-center gap-1">
          <button className="btn-ghost !min-h-10 !px-3" aria-label="تصغير" onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}>−</button>
          <span className="w-12 text-center text-sm">{Math.round(zoom * 100)}٪</span>
          <button className="btn-ghost !min-h-10 !px-3" aria-label="تكبير" onClick={() => setZoom(Math.min(3, zoom + 0.25))}>+</button>
        </div>
        <button className={`chip ${panel === 'marks' ? 'chip-on' : ''}`} onClick={() => setPanel(panel === 'marks' ? 'none' : 'marks')}>العلامات ({arNum(bookmarks.length + highlights.length)})</button>
      </div>

      {panel === 'marks' && (
        <div className="card mb-3 grid gap-2 text-sm">
          <p className="font-bold">العلامات</p>
          {bookmarks.length === 0 && <p className="text-slate-500">لا توجد علامات. اضغط أيقونة الدبوس لتعليم الصفحة.</p>}
          {bookmarks.map((b) => <button key={b.id} className="chip justify-between" onClick={() => go(b.page)}><span>صفحة {arNum(b.page)}</span><span>{b.label}</span></button>)}
          <p className="mt-2 font-bold">التظليلات</p>
          {highlights.length === 0 && <p className="text-slate-500">حدّد نصًا في الصفحة ثم اضغط «تظليل».</p>}
          {highlights.map((h) => (
            <div key={h.id} className="flex items-start gap-2 rounded-lg bg-yellow-100 p-2 dark:bg-yellow-900/30">
              <button className="flex-1 text-right" onClick={() => go(h.page)}>ص {arNum(h.page)}: {h.text}</button>
              <button className="text-rose-600" aria-label="حذف التظليل" onClick={() => db.highlights.delete(h.id!)}><Icon name="trash" className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      {quote !== null && <div className="mb-3"><QuoteForm sourceType="book" sourceId={id} sourceLabel={book.title} locatorLabel="الصفحة" initialLocator={String(page)} initialText={quote} onDone={() => setQuote(null)} /></div>}

      <div ref={wrap} className="overflow-auto rounded-xl bg-white shadow ring-1 ring-slate-200 dark:ring-slate-800">
        {!doc && <p className="p-8 text-center text-slate-500">جارٍ فتح الكتاب...</p>}
        <div className="relative mx-auto w-fit" dir="ltr">
          <canvas ref={canvas} />
          <div ref={textLayer} className="textLayer" />
        </div>
      </div>

      {selText && (
        <div className="fixed inset-x-4 bottom-20 z-30 mx-auto flex max-w-md gap-2 rounded-2xl bg-slate-900 p-2 text-white shadow-xl">
          <button className="btn flex-1 bg-yellow-400 text-slate-900" onClick={async () => { await db.highlights.add({ bookId: id, page, text: selText, createdAt: Date.now() }); window.getSelection()?.removeAllRanges(); }}>تظليل</button>
          <button className="btn flex-1 bg-teal-600" onClick={() => { setQuote(selText); window.getSelection()?.removeAllRanges(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>حفظ كاقتباس</button>
        </div>
      )}
      <button className="btn-ghost mt-3 w-full" onClick={() => setQuote('')}>اقتباس يدوي من هذه الصفحة</button>
    </Page>
  );
}
