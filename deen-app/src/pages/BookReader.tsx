import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import 'pdfjs-dist/web/pdf_viewer.css';
import QuoteForm from '../components/QuoteForm';
import Icon from '../components/Icon';
import OnlineBook from '../components/OnlineBook';
import { db, type Book, type Highlight, type HighlightColor } from '../db/db';
import { arNum } from '../lib/date';
import { normalizeArabic } from '../lib/arabic';
import { openPdf, pdfjs } from '../lib/pdf';
import { recordProgress, setStatus, statusOf } from '../lib/books';
import { copyText, download as saveFile, shareText } from '../lib/share';

type Doc = Awaited<ReturnType<typeof openPdf>>;
type Theme = 'light' | 'sepia' | 'dark';
type Panel = null | 'toc' | 'marks' | 'highlights' | 'search';
interface TocItem { title: string; page: number | null; level: number }

const COLORS: Record<HighlightColor, { bg: string; dot: string; ar: string }> = {
  yellow: { bg: 'rgba(250, 204, 21, 0.42)', dot: '#facc15', ar: 'أصفر' },
  green: { bg: 'rgba(74, 222, 128, 0.40)', dot: '#4ade80', ar: 'أخضر' },
  blue: { bg: 'rgba(96, 165, 250, 0.40)', dot: '#60a5fa', ar: 'أزرق' },
  pink: { bg: 'rgba(244, 114, 182, 0.40)', dot: '#f472b6', ar: 'وردي' },
};
const THEMES: Record<Theme, { ar: string; bg: string; filter: string }> = {
  light: { ar: 'فاتح', bg: 'bg-stone-200 dark:bg-slate-900', filter: 'none' },
  sepia: { ar: 'ورقي', bg: 'bg-[#e9dfc8]', filter: 'sepia(0.32) contrast(1.02) brightness(0.98)' },
  dark: { ar: 'ليلي', bg: 'bg-[#111418]', filter: 'invert(0.9) hue-rotate(180deg) contrast(0.95)' },
};
const MAX_CANVAS_PIXELS = 16_000_000;

const ls = {
  get: (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } },
};

export default function BookReader() {
  const id = Number(useParams().id);
  const book = useLiveQuery(() => db.books.get(id), [id]);
  if (book === undefined) return null;
  if (!book) return <p className="p-8 text-center">الكتاب غير موجود</p>;
  if (book.kind === 'online' || !book.blob) return <OnlineBook book={book} />;
  return <PdfReader book={book} />;
}

function PdfReader({ book }: { book: Book }) {
  const id = book.id!;
  const nav = useNavigate();
  const bookmarks = useLiveQuery(() => db.bookmarks.where('bookId').equals(id).sortBy('page'), [id], []);
  const highlights = useLiveQuery(() => db.highlights.where('bookId').equals(id).toArray(), [id], [] as Highlight[]);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [err, setErr] = useState('');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<'width' | 'page'>(() => (ls.get('pdfFit', 'width') as 'width' | 'page'));
  const [theme, setTheme] = useState<Theme>(() => ls.get('pdfTheme', document.documentElement.classList.contains('dark') ? 'dark' : 'light') as Theme);
  const [rtl, setRtl] = useState(() => ls.get('pdfDir', 'rtl') === 'rtl');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [sel, setSel] = useState<{ text: string; rects: [number, number, number, number][]; x: number; y: number } | null>(null);
  const [active, setActive] = useState<Highlight | null>(null);
  const [quote, setQuote] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [toc, setToc] = useState<TocItem[] | null>(null);
  const [rendering, setRendering] = useState(false);
  const [askDone, setAskDone] = useState(false);
  const startPage = useRef(0);
  const askedDone = useRef(false);

  const area = useRef<HTMLDivElement>(null);
  const pageBox = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2000); };

  useEffect(() => { ls.set('pdfTheme', theme); }, [theme]);
  useEffect(() => { ls.set('pdfFit', fit); }, [fit]);
  useEffect(() => { ls.set('pdfDir', rtl ? 'rtl' : 'ltr'); }, [rtl]);

  // فتح الملف
  useEffect(() => {
    let d: Doc | null = null, live = true;
    openPdf(book.blob!).then((x) => {
      if (!live) { x.destroy(); return; }
      d = x; setDoc(x); setPage(Math.min(Math.max(1, book.lastPage || 1), x.numPages));
      if (x.numPages !== book.totalPages) db.books.update(id, { totalPages: x.numPages });
    }).catch((e) => setErr(e instanceof Error ? e.message : String(e)));
    db.books.update(id, { lastOpenedAt: Date.now() });
    return () => { live = false; d?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // حجم منطقة القراءة (يتغير مع تدوير الشاشة)
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // رسم الصفحة بدقة الشاشة الكاملة + طبقة النص للتحديد
  const [pageCss, setPageCss] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    if (!doc || !page || !size) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let layer: { cancel: () => void } | null = null;
    setRendering(true);
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const availW = Math.max(200, size.w - 16), availH = Math.max(200, size.h - 16);
      const fitScale = fit === 'width' ? availW / base.width : Math.min(availW / base.width, availH / base.height);
      const scale = fitScale * zoom;
      const vp = p.getViewport({ scale });
      let out = Math.min(window.devicePixelRatio || 1, 3) * (zoom <= 1 ? 1.15 : 1); // دقة أعلى قليلًا من الشاشة لحروف أوضح
      if (vp.width * vp.height * out * out > MAX_CANVAS_PIXELS) out = Math.sqrt(MAX_CANVAS_PIXELS / (vp.width * vp.height));
      const c = canvas.current!;
      const off = document.createElement('canvas'); // نرسم خارج الشاشة ثم ننقل لتفادي الوميض
      off.width = Math.floor(vp.width * out); off.height = Math.floor(vp.height * out);
      const ctx = off.getContext('2d', { alpha: false })!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, off.width, off.height);
      task = p.render({ canvasContext: ctx, viewport: vp, transform: out !== 1 ? [out, 0, 0, out, 0, 0] : undefined });
      try { await task.promise; } catch { return; }
      if (cancelled) return;
      c.width = off.width; c.height = off.height;
      c.style.width = `${vp.width}px`; c.style.height = `${vp.height}px`;
      c.getContext('2d')!.drawImage(off, 0, 0);
      setPageCss({ w: vp.width, h: vp.height });
      const tl = textLayer.current!;
      tl.replaceChildren();
      tl.style.width = `${vp.width}px`; tl.style.height = `${vp.height}px`;
      tl.style.setProperty('--scale-factor', String(scale));
      tl.style.setProperty('--total-scale-factor', String(scale));
      const t = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: tl, viewport: vp });
      layer = t;
      await t.render().catch(() => undefined);
      if (!cancelled) setRendering(false);
    })();
    return () => { cancelled = true; task?.cancel(); layer?.cancel(); };
  }, [doc, page, zoom, fit, size]);

  // حفظ التقدّم + اقتراح «قرأته» عند آخر صفحة
  useEffect(() => {
    if (!doc || !page) return;
    const t = setTimeout(() => recordProgress(book, page), 300);
    // نسأل مرة واحدة فقط، وعند الوصول لآخر صفحة بالتقليب (لا عند فتح الكتاب عليها)
    if (startPage.current === 0) startPage.current = page;
    else if (page === doc.numPages && page !== startPage.current && !askedDone.current && statusOf(book) !== 'done') { askedDone.current = true; setAskDone(true); }
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, doc]);

  const go = useCallback((p: number) => {
    if (!doc) return;
    const n = Math.min(doc.numPages, Math.max(1, p));
    if (n !== page) { setPage(n); setSel(null); setActive(null); window.getSelection()?.removeAllRanges(); area.current?.scrollTo({ top: 0 }); }
  }, [doc, page]);

  // لوحة المفاتيح
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') go(rtl ? page + 1 : page - 1);
      else if (e.key === 'ArrowRight') go(rtl ? page - 1 : page + 1);
      else if (e.key === 'PageDown' || e.key === ' ') go(page + 1);
      else if (e.key === 'PageUp') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page, rtl]);

  // التحديد → شريط التظليل
  useEffect(() => {
    const onSel = () => {
      const s = window.getSelection();
      const box = pageBox.current;
      if (!s || s.isCollapsed || !box || !textLayer.current?.contains(s.anchorNode)) { setSel(null); return; }
      const text = s.toString().replace(/\s+/g, ' ').trim();
      if (!text) { setSel(null); return; }
      const b = box.getBoundingClientRect();
      const rects: [number, number, number, number][] = [];
      for (let i = 0; i < s.rangeCount; i++) {
        for (const r of Array.from(s.getRangeAt(i).getClientRects())) {
          if (r.width < 2 || r.height < 2) continue;
          rects.push([(r.left - b.left) / b.width, (r.top - b.top) / b.height, r.width / b.width, r.height / b.height]);
        }
      }
      const last = s.getRangeAt(s.rangeCount - 1).getBoundingClientRect();
      setSel({ text, rects: mergeRects(rects), x: last.left + last.width / 2, y: last.top });
      setActive(null);
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  // السحب لتقليب الصفحات (عندما لا يوجد تحديد أو تكبير يحتاج تمريرًا أفقيًا)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastTap = useRef(0);
  function onTouchStart(e: React.TouchEvent) { if (e.touches.length === 1) touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }; }
  function onTouchEnd(e: React.TouchEvent) {
    const t = touch.current; touch.current = null;
    if (!t || window.getSelection()?.toString()) return;
    const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
    const el = area.current!;
    const canScrollX = el.scrollWidth > el.clientWidth + 4;
    if (!canScrollX && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - t.t < 700) {
      go(dx > 0 === rtl ? page + 1 : page - 1);
      return;
    }
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      const now = Date.now();
      if (now - lastTap.current < 300) { setZoom((z) => (z > 1 ? 1 : 2)); lastTap.current = 0; } // نقرتان = تكبير
      else { lastTap.current = now; setTimeout(() => { if (lastTap.current === now && !window.getSelection()?.toString()) setChrome((c) => !c); }, 310); }
    }
  }

  async function addHighlight(color: HighlightColor) {
    if (!sel) return;
    await db.highlights.add({ bookId: id, page, text: sel.text, createdAt: Date.now(), color, rects: sel.rects });
    window.getSelection()?.removeAllRanges(); setSel(null);
    ls.set('pdfColor', color);
    flash('ظُلّل وحُفظ ✓');
  }

  const marked = bookmarks.find((b) => b.page === page);
  async function toggleBookmark() {
    if (marked) { await db.bookmarks.delete(marked.id!); flash('أُزيلت العلامة'); return; }
    const label = prompt('اسم العلامة (اختياري)', '');
    if (label === null) return;
    await db.bookmarks.add({ bookId: id, page, label: label.trim() || undefined });
    flash('وُضعت علامة على الصفحة ✓');
  }

  // الفهرس من داخل ملف PDF
  useEffect(() => {
    if (panel !== 'toc' || !doc || toc) return;
    (async () => {
      const out: TocItem[] = [];
      const walk = async (items: Awaited<ReturnType<Doc['getOutline']>>, level: number) => {
        for (const it of items ?? []) {
          let pg: number | null = null;
          try {
            const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
            if (Array.isArray(dest) && dest[0]) pg = (await doc.getPageIndex(dest[0] as never)) + 1;
          } catch { /* وجهة غير صالحة */ }
          out.push({ title: it.title, page: pg, level });
          if (it.items?.length) await walk(it.items, level + 1);
        }
      };
      await walk(await doc.getOutline(), 0).catch(() => undefined);
      setToc(out);
    })();
  }, [panel, doc, toc]);

  const pageHl = highlights.filter((h) => h.page === page);
  const t = THEMES[theme];
  const total = doc?.numPages ?? book.totalPages;

  if (err) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mb-2 text-lg font-bold">تعذّر فتح الكتاب</p>
        <p className="mb-4 text-sm text-slate-500">{err}</p>
        <button className="btn-ghost" onClick={() => nav(-1)}>رجوع</button>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${t.bg}`}>
      {/* الشريط العلوي */}
      <header className={`z-10 flex items-center gap-1 border-b border-black/5 bg-white/95 px-2 pb-1 pt-[max(env(safe-area-inset-top),0.4rem)] shadow-sm backdrop-blur transition-transform dark:border-white/5 dark:bg-slate-950/95 ${chrome ? '' : '-translate-y-full'}`}>
        <button className="btn-ghost !min-h-10 !px-2" onClick={() => nav(-1)} aria-label="رجوع"><Icon name="back" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{book.title}</h1>
          <p className="text-xs text-slate-500">صفحة {arNum(page)} من {arNum(total)} · {arNum(Math.round((page / Math.max(1, total)) * 100))}٪</p>
        </div>
        <button className="btn-ghost !min-h-10 !px-2" onClick={() => setPanel(panel === 'search' ? null : 'search')} aria-label="بحث في الكتاب"><Icon name="search" /></button>
        <button className={`btn-ghost !min-h-10 !px-2 ${marked ? '!text-rose-600' : ''}`} onClick={toggleBookmark} aria-label={marked ? 'إزالة العلامة' : 'علامة على الصفحة'} aria-pressed={!!marked}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill={marked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        </button>
      </header>

      {/* منطقة القراءة */}
      <div ref={area} className="relative flex-1 overflow-auto overscroll-contain" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        onClick={(e) => { if (e.target === e.currentTarget) setChrome((c) => !c); }}>
        {!doc && <p className="p-10 text-center text-slate-500">جارٍ فتح الكتاب...</p>}
        <div className="flex min-h-full min-w-fit items-start justify-center p-2">
          <div ref={pageBox} className="relative bg-white shadow-[0_2px_16px_rgba(0,0,0,0.18)]" dir="ltr" data-testid="pdf-page"
            style={pageCss ? { width: pageCss.w, height: pageCss.h } : undefined}>
            <canvas ref={canvas} className="block" style={{ filter: t.filter }} aria-label={`صفحة ${page}`} />
            {pageCss && pageHl.map((h) => (h.rects ?? []).map((r, i) => (
              <button key={`${h.id}-${i}`} type="button" aria-label={i === 0 ? `تظليل: ${h.text.slice(0, 40)}` : undefined} tabIndex={i === 0 ? 0 : -1}
                className="absolute z-[3] rounded-[2px] mix-blend-multiply" data-hl={h.id}
                style={{ left: r[0] * pageCss.w, top: r[1] * pageCss.h, width: r[2] * pageCss.w, height: r[3] * pageCss.h, background: COLORS[h.color ?? 'yellow'].bg, outline: h.note ? `1px dashed ${COLORS[h.color ?? 'yellow'].dot}` : undefined }}
                onClick={(e) => { e.stopPropagation(); setActive(h); setSel(null); }} />
            )))}
            <div ref={textLayer} className="textLayer z-[2]" />
            {marked && <div className="pointer-events-none absolute right-3 top-0 z-[4] h-10 w-6 bg-rose-600 shadow [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" aria-hidden />}
            {rendering && pageCss && <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 animate-pulse bg-teal-500" aria-hidden />}
          </div>
        </div>
      </div>

      {/* الشريط السفلي */}
      <footer className={`z-10 border-t border-black/5 bg-white/95 px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur transition-transform dark:border-white/5 dark:bg-slate-950/95 ${chrome ? '' : 'translate-y-full'}`}>
        <div className="flex items-center gap-2" dir={rtl ? 'rtl' : 'ltr'}>
          <button className="btn-ghost !min-h-10 !px-3" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="الصفحة السابقة">{rtl ? '→' : '←'}</button>
          <input type="range" min={1} max={Math.max(1, total)} value={page || 1} onChange={(e) => go(Number(e.target.value))} className="flex-1 accent-teal-700" aria-label="الانتقال إلى صفحة" />
          <button className="btn-ghost !min-h-10 !px-3" onClick={() => go(page + 1)} disabled={!doc || page >= total} aria-label="الصفحة التالية">{rtl ? '←' : '→'}</button>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1 text-xs">
          <ToolBtn label="الفهرس" icon="☰" on={panel === 'toc'} onClick={() => setPanel(panel === 'toc' ? null : 'toc')} />
          <ToolBtn label={`العلامات ${bookmarks.length ? arNum(bookmarks.length) : ''}`} icon="🔖" on={panel === 'marks'} onClick={() => setPanel(panel === 'marks' ? null : 'marks')} />
          <ToolBtn label={`التظليل ${highlights.length ? arNum(highlights.length) : ''}`} icon="🖍️" on={panel === 'highlights'} onClick={() => setPanel(panel === 'highlights' ? null : 'highlights')} />
          <ToolBtn label={t.ar} aria={`الخلفية: ${t.ar}`} icon={theme === 'dark' ? '🌙' : theme === 'sepia' ? '📜' : '☀️'} onClick={() => setTheme(theme === 'light' ? 'sepia' : theme === 'sepia' ? 'dark' : 'light')} />
          <ToolBtn label={fit === 'width' ? 'ملء العرض' : 'الصفحة كاملة'} icon={fit === 'width' ? '↔' : '⤢'} onClick={() => { setFit(fit === 'width' ? 'page' : 'width'); setZoom(1); }} />
        </div>
        <div className="mt-1 flex items-center justify-center gap-2 text-xs">
          <button className="btn-ghost !min-h-9 !px-3" aria-label="تصغير" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>−</button>
          <span className="w-12 text-center tabular-nums">{arNum(Math.round(zoom * 100))}٪</span>
          <button className="btn-ghost !min-h-9 !px-3" aria-label="تكبير" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}>+</button>
          <button className="btn-ghost !min-h-9 !px-3" onClick={() => setRtl(!rtl)} aria-label="اتجاه التقليب">{rtl ? 'تقليب عربي' : 'تقليب إنجليزي'}</button>
        </div>
      </footer>

      {/* شريط التحديد: ألوان التظليل */}
      {sel && (
        <div role="toolbar" aria-label="تظليل النص المحدد" className="fixed inset-x-3 bottom-[9.5rem] z-40 mx-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-900/95 p-2 text-white shadow-2xl">
          {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
            <button key={c} className="h-10 w-10 rounded-full ring-2 ring-white/70" style={{ background: COLORS[c].dot }} aria-label={`تظليل ${COLORS[c].ar}`} onClick={() => addHighlight(c)} />
          ))}
          <button className="btn !min-h-10 bg-teal-600 !px-3 text-sm" onClick={() => { setQuote(sel.text); window.getSelection()?.removeAllRanges(); setSel(null); }}>اقتباس</button>
          <button className="btn !min-h-10 bg-white/10 !px-3 text-sm" onClick={async () => { flash((await copyText(sel.text)) ? 'نُسخ' : 'تعذّر النسخ'); }}>نسخ</button>
        </div>
      )}

      {/* تظليل محدد: تعديل */}
      {active && (
        <Sheet title={`تظليل · صفحة ${arNum(active.page)}`} onClose={() => setActive(null)}>
          <p className="mb-3 rounded-lg p-2 text-sm leading-7" style={{ background: COLORS[active.color ?? 'yellow'].bg }}>{active.text}</p>
          <div className="mb-3 flex gap-2">
            {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
              <button key={c} className={`h-9 w-9 rounded-full ${active.color === c || (!active.color && c === 'yellow') ? 'ring-4 ring-teal-600' : 'ring-1 ring-slate-300'}`} style={{ background: COLORS[c].dot }}
                aria-label={`لون ${COLORS[c].ar}`} onClick={async () => { await db.highlights.update(active.id!, { color: c }); setActive({ ...active, color: c }); }} />
            ))}
          </div>
          <label className="label" htmlFor="hlnote">ملاحظتك</label>
          <textarea id="hlnote" className="input mb-2 min-h-20" defaultValue={active.note ?? ''} onBlur={(e) => db.highlights.update(active.id!, { note: e.target.value.trim() || undefined })} />
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-ghost" onClick={async () => flash((await copyText(active.text)) ? 'نُسخ' : 'تعذّر النسخ')}>نسخ</button>
            <button className="btn-ghost" onClick={() => { setQuote(active.text); setActive(null); }}>اقتباس</button>
            <button className="btn-danger" onClick={async () => { await db.highlights.delete(active.id!); setActive(null); flash('حُذف التظليل'); }}>حذف</button>
          </div>
        </Sheet>
      )}

      {/* اللوحات */}
      {panel === 'toc' && (
        <Sheet title="فهرس الكتاب" onClose={() => setPanel(null)}>
          {!toc && <p className="text-sm text-slate-500">جارٍ قراءة الفهرس...</p>}
          {toc && toc.length === 0 && <p className="text-sm text-slate-500">هذا الملف لا يحتوي فهرسًا. استخدم «العلامات» لتعليم الأبواب المهمة، أو ابحث في الكتاب.</p>}
          <ul className="grid gap-1">
            {toc?.map((it, i) => (
              <li key={i}>
                <button disabled={!it.page} className={`flex w-full justify-between gap-2 rounded-lg px-2 py-2 text-right text-sm hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800 ${it.page && it.page <= page && (toc[i + 1]?.page ?? Infinity) > page ? 'bg-teal-50 font-bold dark:bg-teal-950/40' : ''}`}
                  style={{ paddingInlineStart: `${0.5 + it.level * 1}rem` }} onClick={() => { if (it.page) { go(it.page); setPanel(null); } }}>
                  <span>{it.title}</span>{it.page && <span className="text-xs text-slate-500">{arNum(it.page)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {panel === 'marks' && (
        <Sheet title="العلامات" onClose={() => setPanel(null)}>
          <button className="btn-primary mb-3 w-full" onClick={toggleBookmark}>{marked ? 'إزالة علامة هذه الصفحة' : `علامة على صفحة ${arNum(page)}`}</button>
          {bookmarks.length === 0 && <p className="text-sm text-slate-500">لا توجد علامات بعد.</p>}
          <ul className="grid gap-2">
            {bookmarks.map((b) => (
              <li key={b.id} className="flex items-center gap-2">
                <button className={`chip flex-1 justify-between ${b.page === page ? 'chip-on' : ''}`} onClick={() => { go(b.page); setPanel(null); }}>
                  <span>🔖 صفحة {arNum(b.page)}</span><span className="truncate">{b.label}</span>
                </button>
                <button className="p-2 text-slate-500" aria-label={`إعادة تسمية علامة صفحة ${b.page}`} onClick={() => { const l = prompt('اسم العلامة', b.label ?? ''); if (l !== null) db.bookmarks.update(b.id!, { label: l.trim() || undefined }); }}><Icon name="edit" className="h-4 w-4" /></button>
                <button className="p-2 text-rose-600" aria-label={`حذف علامة صفحة ${b.page}`} onClick={() => db.bookmarks.delete(b.id!)}><Icon name="trash" className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {panel === 'highlights' && <HighlightsPanel book={book} highlights={highlights} bookmarks={bookmarks} onGo={(p) => { go(p); setPanel(null); }} onClose={() => setPanel(null)} flash={flash} />}
      {panel === 'search' && doc && <SearchPanel doc={doc} onGo={(p) => { go(p); setPanel(null); }} onClose={() => setPanel(null)} />}

      {quote !== null && (
        <Sheet title="حفظ كاقتباس" onClose={() => setQuote(null)}>
          <QuoteForm sourceType="book" sourceId={id} sourceLabel={book.title} locatorLabel="الصفحة" initialLocator={String(page)} initialText={quote} onDone={() => { setQuote(null); flash('حُفظ الاقتباس ✓'); }} />
        </Sheet>
      )}

      {askDone && (
        <div className="fixed inset-x-3 top-20 z-30 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-emerald-600 p-3 text-white shadow-xl" role="dialog" aria-label="إنهاء الكتاب">
          <span className="flex-1 text-sm font-bold">وصلت لآخر صفحة. أنهيت الكتاب؟</span>
          <button className="btn !min-h-9 bg-white !px-3 text-sm text-emerald-700" onClick={async () => { await setStatus(book, 'done'); setAskDone(false); flash('نُقل إلى «قرأته» ✓'); }}>نعم، قرأته</button>
          <button className="btn !min-h-9 bg-white/15 !px-3 text-sm" onClick={() => setAskDone(false)}>لاحقًا</button>
        </div>
      )}
      {toast && <p className="pointer-events-none fixed inset-x-6 bottom-44 z-50 mx-auto max-w-sm rounded-xl bg-slate-900 p-3 text-center text-sm text-white shadow-xl" role="status">{toast}</p>}
    </div>
  );
}

function ToolBtn({ label, icon, on, onClick, aria }: { label: string; icon: string; on?: boolean; onClick: () => void; aria?: string }) {
  return (
    <button className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 leading-tight ${on ? 'bg-teal-700 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`} onClick={onClick} aria-pressed={on} aria-label={aria}>
      <span className="text-base" aria-hidden>{icon}</span><span className="line-clamp-1">{label}</span>
    </button>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <section role="dialog" aria-label={title} className="max-h-[75vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(env(safe-area-inset-bottom),1rem)] shadow-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-ghost !min-h-9 !px-3" onClick={onClose}>إغلاق</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function HighlightsPanel({ book, highlights, bookmarks, onGo, onClose, flash }: {
  book: Book; highlights: Highlight[]; bookmarks: { page: number; label?: string }[]; onGo: (p: number) => void; onClose: () => void; flash: (t: string) => void;
}) {
  const [color, setColor] = useState<HighlightColor | 'all'>('all');
  const list = useMemo(() => highlights.filter((h) => color === 'all' || (h.color ?? 'yellow') === color).sort((a, b) => a.page - b.page || a.createdAt - b.createdAt), [highlights, color]);
  const md = () => [
    `# ${book.title}${book.author ? ` — ${book.author}` : ''}`, '',
    ...(bookmarks.length ? ['## العلامات', ...bookmarks.map((b) => `- صفحة ${b.page}${b.label ? `: ${b.label}` : ''}`), ''] : []),
    '## التظليلات', ...list.flatMap((h) => [`> ${h.text}`, `— صفحة ${h.page}${h.note ? `\n\nملاحظة: ${h.note}` : ''}`, '']),
  ].join('\n');
  return (
    <Sheet title={`التظليلات (${arNum(highlights.length)})`} onClose={onClose}>
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={`chip ${color === 'all' ? 'chip-on' : ''}`} onClick={() => setColor('all')}>الكل</button>
        {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
          <button key={c} className={`chip ${color === c ? 'chip-on' : ''}`} onClick={() => setColor(c)} aria-label={`تظليلات ${COLORS[c].ar}`}><span className="h-3 w-3 rounded-full" style={{ background: COLORS[c].dot }} />{COLORS[c].ar}</button>
        ))}
      </div>
      {highlights.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={async () => { const r = await shareText(md()); flash(r === 'shared' ? 'تمت المشاركة' : r === 'copied' ? 'نُسخت التظليلات' : 'تعذّر'); }}>مشاركة / نسخ</button>
          <button className="btn-ghost" onClick={() => saveFile(`${book.title} - تظليلات.md`, md(), 'text/markdown')}>حفظ كملف</button>
        </div>
      )}
      {list.length === 0 && <p className="text-sm text-slate-500">حدّد نصًا في الصفحة (اضغط مطولًا واسحب) ثم اختر لونًا للتظليل.</p>}
      <ul className="grid gap-2">
        {list.map((h) => (
          <li key={h.id} className="rounded-xl p-3 text-sm leading-7" style={{ background: COLORS[h.color ?? 'yellow'].bg }}>
            <button className="block w-full text-right" onClick={() => onGo(h.page)}>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">صفحة {arNum(h.page)}</span><br />{h.text}
            </button>
            {h.note && <p className="mt-1 border-t border-black/10 pt-1 text-xs">📝 {h.note}</p>}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function SearchPanel({ doc, onGo, onClose }: { doc: Doc; onGo: (p: number) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ page: number; text: string }[] | null>(null);
  const [prog, setProg] = useState(0);
  const cache = useRef<Map<number, string>>(new Map());
  const run = useRef(0);
  async function search() {
    const nq = normalizeArabic(q.trim()).toLowerCase();
    if (nq.length < 2) return;
    const my = ++run.current;
    const out: { page: number; text: string }[] = [];
    setRes([]);
    for (let i = 1; i <= doc.numPages; i++) {
      if (run.current !== my) return;
      let txt = cache.current.get(i);
      if (txt === undefined) {
        const tc = await (await doc.getPage(i)).getTextContent();
        txt = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ');
        cache.current.set(i, txt);
      }
      const nt = normalizeArabic(txt).toLowerCase();
      const at = nt.indexOf(nq);
      if (at >= 0) { const r = txt.length / Math.max(1, nt.length); const s = Math.max(0, Math.floor(at * r) - 40); out.push({ page: i, text: (s ? '…' : '') + txt.slice(s, s + 120) + '…' }); }
      if (i % 10 === 0 || i === doc.numPages) { setProg(i); setRes([...out]); }
      if (out.length >= 200) break;
    }
    setProg(doc.numPages); setRes([...out]);
  }
  useEffect(() => () => { run.current++; }, []);
  return (
    <Sheet title="بحث في الكتاب" onClose={onClose}>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input autoFocus className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="كلمة أو عبارة..." aria-label="نص البحث في الكتاب" />
        <button className="btn-primary">بحث</button>
      </form>
      <p className="mb-2 text-xs text-slate-500">يعمل في الكتب التي تحتوي نصًا (وليست صورًا ممسوحة ضوئيًا)، ويتجاهل التشكيل.</p>
      {res && prog < doc.numPages && <p className="mb-2 text-sm text-slate-500">جارٍ البحث... صفحة {arNum(prog)} من {arNum(doc.numPages)}</p>}
      {res && prog >= doc.numPages && <p className="mb-2 text-sm font-bold">{res.length ? `${arNum(res.length)} نتيجة` : 'لا نتائج (قد يكون الكتاب صورًا بدون نص)'}</p>}
      <ul className="grid gap-2">
        {res?.map((r) => (
          <li key={r.page}><button className="card block w-full !p-3 text-right text-sm leading-7" onClick={() => onGo(r.page)}><b>صفحة {arNum(r.page)}</b><br />{r.text}</button></li>
        ))}
      </ul>
    </Sheet>
  );
}

/** دمج مستطيلات السطر الواحد المتجاورة حتى يبدو التظليل متصلًا */
function mergeRects(rs: [number, number, number, number][]) {
  const out: [number, number, number, number][] = [];
  for (const r of [...rs].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const l = out[out.length - 1];
    if (l && Math.abs(l[1] - r[1]) < l[3] * 0.5 && r[0] <= l[0] + l[2] + 0.01) {
      const x1 = Math.min(l[0], r[0]), x2 = Math.max(l[0] + l[2], r[0] + r[2]);
      const y1 = Math.min(l[1], r[1]), y2 = Math.max(l[1] + l[3], r[1] + r[3]);
      out[out.length - 1] = [x1, y1, x2 - x1, y2 - y1];
    } else out.push(r);
  }
  return out;
}
