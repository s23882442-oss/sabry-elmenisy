import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import 'pdfjs-dist/web/pdf_viewer.css';
import QuoteForm from '../components/QuoteForm';
import Icon from '../components/Icon';
import OnlineBook from '../components/OnlineBook';
import { db, type Book, type Bookmark, type Highlight, type HighlightColor } from '../db/db';
import { arNum } from '../lib/date';
import { normalizeArabic } from '../lib/arabic';
import { openPdf, pdfjs } from '../lib/pdf';
import { recordProgress, setStatus, statusOf } from '../lib/books';
import { copyText, download as saveFile, shareText } from '../lib/share';

type Doc = Awaited<ReturnType<typeof openPdf>>;
type Theme = 'light' | 'sepia' | 'dark';
type Mode = 'scroll' | 'paged';
type Panel = null | 'thumbs' | 'toc' | 'marks' | 'highlights' | 'search' | 'view';
type Rect = [number, number, number, number];
interface TocItem { title: string; page: number | null; level: number }
interface Hit { page: number; text: string }

const COLORS: Record<HighlightColor, { bg: string; dark: string; dot: string; ar: string }> = {
  yellow: { bg: 'rgba(250, 204, 21, 0.45)', dark: 'rgba(250, 204, 21, 0.30)', dot: '#facc15', ar: 'أصفر' },
  green: { bg: 'rgba(74, 222, 128, 0.42)', dark: 'rgba(74, 222, 128, 0.28)', dot: '#4ade80', ar: 'أخضر' },
  blue: { bg: 'rgba(96, 165, 250, 0.42)', dark: 'rgba(96, 165, 250, 0.30)', dot: '#60a5fa', ar: 'أزرق' },
  pink: { bg: 'rgba(244, 114, 182, 0.42)', dark: 'rgba(244, 114, 182, 0.30)', dot: '#f472b6', ar: 'وردي' },
};
const THEMES: Record<Theme, { ar: string; icon: string; bg: string; paper: string; filter: string }> = {
  light: { ar: 'فاتح', icon: '☀️', bg: '#e7e5e4', paper: '#ffffff', filter: 'none' },
  sepia: { ar: 'ورقي', icon: '📜', bg: '#d9ceb4', paper: '#f4ecd8', filter: 'sepia(0.35) saturate(0.9) brightness(0.97)' },
  dark: { ar: 'ليلي', icon: '🌙', bg: '#0b0d10', paper: '#1a1a1a', filter: 'invert(0.88) hue-rotate(180deg) contrast(0.95)' },
};
const PAD = 8, GAP = 10, MIN_Z = 0.5, MAX_Z = 5;
const MAX_PIXELS = 12_000_000; // حد آمن لذاكرة الموبايل لكل صفحة

const ls = {
  get: (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } },
};
const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z));
const norm = (s: string) => normalizeArabic(s).toLowerCase();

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
  const bookmarks = useLiveQuery(() => db.bookmarks.where('bookId').equals(id).sortBy('page'), [id], [] as Bookmark[]);
  const highlights = useLiveQuery(() => db.highlights.where('bookId').equals(id).toArray(), [id], [] as Highlight[]);

  const [doc, setDoc] = useState<Doc | null>(null);
  const [err, setErr] = useState('');
  const [ratios, setRatios] = useState<number[] | null>(null);
  const [page, setPage] = useState(Math.max(1, book.lastPage || 1));
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<Mode>(() => ls.get('pdfMode', 'scroll') as Mode);
  const [fit, setFit] = useState<'width' | 'page'>(() => ls.get('pdfFit', 'width') as 'width' | 'page');
  const [theme, setTheme] = useState<Theme>(() => ls.get('pdfTheme', document.documentElement.classList.contains('dark') ? 'dark' : 'light') as Theme);
  const [rtl, setRtl] = useState(() => ls.get('pdfDir', 'rtl') === 'rtl');
  const [awake, setAwake] = useState(() => ls.get('pdfAwake', '1') === '1');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [sel, setSel] = useState<{ text: string; page: number; rects: Rect[]; x: number; y: number } | null>(null);
  const [active, setActive] = useState<Highlight | null>(null);
  const [quote, setQuote] = useState<{ text: string; page: number } | null>(null);
  const [toast, setToast] = useState('');
  const [near, setNear] = useState<Set<number>>(new Set());
  const [indicator, setIndicator] = useState(false);
  const [askDone, setAskDone] = useState(false);
  const [term, setTerm] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [hitIdx, setHitIdx] = useState(-1);

  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<null | { kind: 'page'; page: number; frac: number } | { kind: 'point'; x: number; y: number; mx: number; my: number; f: number }>(null);
  const flash = useCallback((t: string) => { setToast(t); setTimeout(() => setToast(''), 1800); }, []);
  const startPage = useRef(0);
  const askedDone = useRef(false);
  const total = doc?.numPages ?? book.totalPages;

  useEffect(() => { ls.set('pdfTheme', theme); }, [theme]);
  useEffect(() => { ls.set('pdfFit', fit); }, [fit]);
  useEffect(() => { ls.set('pdfMode', mode); }, [mode]);
  useEffect(() => { ls.set('pdfDir', rtl ? 'rtl' : 'ltr'); }, [rtl]);
  useEffect(() => { ls.set('pdfAwake', awake ? '1' : '0'); }, [awake]);

  // إبقاء الشاشة مضاءة أثناء القراءة
  useEffect(() => {
    if (!awake || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const get = () => { (navigator as unknown as { wakeLock: { request: (t: string) => Promise<typeof lock> } }).wakeLock.request('screen').then((l) => { lock = l; }).catch(() => undefined); };
    get();
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => undefined); };
  }, [awake]);

  // فتح الملف وقراءة مقاسات الصفحات
  useEffect(() => {
    let d: Doc | null = null, live = true;
    (async () => {
      try {
        const x = await openPdf(book.blob!);
        if (!live) { x.destroy(); return; }
        d = x;
        const p1 = (await x.getPage(1)).getViewport({ scale: 1 });
        const r0 = p1.height / p1.width;
        const arr = new Array<number>(x.numPages).fill(r0);
        setDoc(x); setRatios([...arr]);
        setPage((p) => Math.min(p, x.numPages));
        anchor.current = { kind: 'page', page: Math.min(Math.max(1, book.lastPage || 1), x.numPages), frac: 0 };
        if (x.numPages !== book.totalPages) db.books.update(id, { totalPages: x.numPages });
        // باقي الصفحات في الخلفية (بعض الكتب فيها صفحات بمقاسات مختلفة)
        let diff = false;
        for (let i = 2; i <= x.numPages && live; i++) {
          const v = (await x.getPage(i)).getViewport({ scale: 1 });
          const r = v.height / v.width;
          if (Math.abs(r - r0) > 0.01) { arr[i - 1] = r; diff = true; }
          if (i % 50 === 0) await new Promise((res) => setTimeout(res, 0));
        }
        if (diff && live) setRatios([...arr]);
      } catch (e) { if (live) setErr(e instanceof Error ? e.message : String(e)); }
    })();
    db.books.update(id, { lastOpenedAt: Date.now() });
    return () => { live = false; d?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // التخطيط: عرض وارتفاع كل صفحة وموضعها
  const layout = useMemo(() => {
    if (!ratios || !size) return null;
    const aw = Math.max(160, size.w - PAD * 2), ah = Math.max(160, size.h - PAD * 2);
    const ws: number[] = [], hs: number[] = [], tops: number[] = [];
    let y = PAD;
    for (const r of ratios) {
      const base = mode === 'paged' || fit === 'page' ? Math.min(aw, ah / r) : aw;
      const w = Math.round(base * zoom), h = Math.round(w * r);
      ws.push(w); hs.push(h); tops.push(y); y += h + GAP;
    }
    return { ws, hs, tops, height: y - GAP + PAD, width: Math.max(...ws) + PAD * 2 };
  }, [ratios, size, zoom, mode, fit]);

  // تطبيق المرساة بعد أي تغيير في التخطيط (تكبير/تدوير/تغيير الوضع)
  useLayoutEffect(() => {
    const el = scroller.current, a = anchor.current;
    if (!el || !layout || !size || !a) return;
    anchor.current = null;
    if (mode === 'paged') {
      const p = a.kind === 'page' ? a.page : pageRef.current;
      el.scrollLeft = (rtl ? -1 : 1) * (p - 1) * size.w;
      setPage(p);
      return;
    }
    if (a.kind === 'page') {
      el.scrollTop = layout.tops[a.page - 1] + a.frac * layout.hs[a.page - 1] - (a.frac ? 0 : 4);
      setPage(a.page);
    } else {
      el.scrollLeft = (a.x + a.mx) * a.f - a.mx;
      el.scrollTop = (a.y + a.my) * a.f - a.my;
    }
  }, [layout, mode, rtl, size]);

  const pageAnchor = useCallback(() => {
    const el = scroller.current;
    if (!el || !layout || mode === 'paged') return { kind: 'page' as const, page, frac: 0 };
    const i = page - 1;
    return { kind: 'page' as const, page, frac: Math.max(0, Math.min(1, (el.scrollTop - layout.tops[i]) / Math.max(1, layout.hs[i]))) };
  }, [layout, mode, page]);

  // تغيّر حجم الشاشة أو وضع العرض: نحافظ على الصفحة الحالية
  const prevKey = useRef('');
  const pageRef = useRef(page);
  pageRef.current = page;
  const goRef = useRef<(p: number) => void>(() => undefined);
  useEffect(() => {
    const k = `${size?.w}x${size?.h}|${mode}|${fit}|${rtl}`;
    if (prevKey.current && prevKey.current !== k && layout) goRef.current(pageRef.current);
    prevKey.current = k;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, mode, fit, rtl]);

  const zoomTo = useCallback((z: number, mx?: number, my?: number) => {
    const el = scroller.current;
    const nz = clampZ(z);
    if (!el || nz === zoom) return;
    if (mode === 'scroll') {
      const cx = mx ?? el.clientWidth / 2, cy = my ?? el.clientHeight / 2;
      anchor.current = { kind: 'point', x: el.scrollLeft, y: el.scrollTop, mx: cx, my: cy, f: nz / zoom };
    }
    setZoom(nz);
  }, [zoom, mode]);

  const go = useCallback((p: number) => {
    const el = scroller.current;
    if (!el || !layout || !size) return;
    const n = Math.min(layout.tops.length, Math.max(1, p));
    if (mode === 'paged') el.scrollLeft = (rtl ? -1 : 1) * (n - 1) * size.w;
    else el.scrollTop = layout.tops[n - 1] - 4;
    setPage(n); setSel(null); window.getSelection()?.removeAllRanges();
  }, [layout, size, mode, rtl]);

  goRef.current = go;
  // الصفحة الحالية من موضع التمرير
  const hideInd = useRef(0);
  const raf = useRef(0);
  const onScroll = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = scroller.current;
      if (!el || !layout || !size) return;
      let p: number;
      if (mode === 'paged') p = Math.round(Math.abs(el.scrollLeft) / size.w) + 1;
      else {
        const y = el.scrollTop + el.clientHeight * 0.4;
        let lo = 0, hi = layout.tops.length - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (layout.tops[m] <= y) lo = m; else hi = m - 1; }
        p = lo + 1;
        // آخر الكتاب وأوله: الصفحة الأخيرة قد لا تصل لأعلى الشاشة
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) p = layout.tops.length;
        else if (el.scrollTop <= 2) p = 1;
      }
      p = Math.min(layout.tops.length, Math.max(1, p));
      setPage((old) => (old === p ? old : p));
      setIndicator(true);
      clearTimeout(hideInd.current);
      hideInd.current = window.setTimeout(() => setIndicator(false), 1200);
    });
  }, [layout, size, mode]);

  // الصفحات القريبة من الشاشة فقط تُرسم (توفير الذاكرة)
  useEffect(() => {
    const el = scroller.current;
    if (!el || !layout) return;
    const io = new IntersectionObserver((ents) => {
      setNear((old) => {
        const n = new Set(old);
        for (const e of ents) { const i = Number((e.target as HTMLElement).dataset.i); if (e.isIntersecting) n.add(i); else n.delete(i); }
        return n;
      });
    }, { root: el, rootMargin: mode === 'paged' ? '0px 100%' : '120% 0px' });
    el.querySelectorAll<HTMLElement>('[data-slot]').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [layout, mode]);

  // حفظ التقدّم + «أنهيت الكتاب؟»
  useEffect(() => {
    if (!doc) return;
    const t = setTimeout(() => recordProgress(book, page), 500);
    if (startPage.current === 0) startPage.current = page;
    else if (page === doc.numPages && page !== startPage.current && !askedDone.current && statusOf(book) !== 'done') { askedDone.current = true; setAskDone(true); }
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, doc]);

  const hasLayout = !!layout;
  // التكبير بإصبعين (ناعم بالـ CSS ثم إعادة رسم حادة) + Ctrl/عجلة الفأرة
  useEffect(() => {
    const el = scroller.current, c = content.current;
    if (!el || !c) return;
    let st: null | { d: number; mx: number; my: number; x: number; y: number; s: number } = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const r = el.getBoundingClientRect();
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
      st = { d: dist(e.touches), mx, my, x: el.scrollLeft, y: el.scrollTop, s: 1 };
      c.style.transformOrigin = `${el.scrollLeft + mx - c.offsetLeft}px ${el.scrollTop + my - c.offsetTop}px`;
      c.style.willChange = 'transform';
    };
    const move = (e: TouchEvent) => {
      if (!st || e.touches.length !== 2) return;
      e.preventDefault();
      st.s = clampZ(zoom * (dist(e.touches) / st.d)) / zoom;
      c.style.transform = `scale(${st.s})`;
    };
    const end = (e: TouchEvent) => {
      if (!st || e.touches.length > 1) return;
      const s = st.s, { mx, my, x, y } = st;
      st = null;
      c.style.transform = ''; c.style.willChange = '';
      if (Math.abs(s - 1) < 0.02) return;
      const nz = clampZ(zoom * s);
      if (mode === 'scroll') anchor.current = { kind: 'point', x, y, mx, my, f: nz / zoom };
      setZoom(nz);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); el.removeEventListener('wheel', wheel);
    };
  }, [zoom, mode, zoomTo, hasLayout]);

  // نقرة: إظهار/إخفاء الأدوات · نقرتان: تكبير عند موضع النقر
  const lastClick = useRef<{ t: number; x: number; y: number }>({ t: 0, x: 0, y: 0 });
  const clickTimer = useRef(0);
  function onContentClick(e: React.MouseEvent) {
    if (window.getSelection()?.toString()) return;
    const r = scroller.current!.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = Date.now(), l = lastClick.current;
    if (now - l.t < 320 && Math.hypot(x - l.x, y - l.y) < 40) {
      clearTimeout(clickTimer.current); lastClick.current = { t: 0, x: 0, y: 0 };
      zoomTo(zoom > 1.05 ? 1 : 2.2, x, y);
      return;
    }
    lastClick.current = { t: now, x, y };
    clickTimer.current = window.setTimeout(() => { setChrome((c) => !c); setSel(null); }, 320);
  }

  // لوحة المفاتيح
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select') || panel) return;
      const next = () => go(page + 1), prev = () => go(page - 1);
      if (e.key === 'ArrowLeft' && mode === 'paged') (rtl ? next : prev)();
      else if (e.key === 'ArrowRight' && mode === 'paged') (rtl ? prev : next)();
      else if (e.key === 'PageDown') next();
      else if (e.key === 'PageUp') prev();
      else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomTo(zoom * 1.25); }
      else if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); zoomTo(zoom / 1.25); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); setPanel('search'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page, rtl, mode, zoom, zoomTo, panel]);

  // تحديد النص → شريط التظليل العائم
  useEffect(() => {
    let clear = 0;
    // على الموبايل يُلغى التحديد لحظة لمس الزر، فنؤخر إخفاء الشريط قليلًا حتى يصل الضغط
    const drop = () => { clearTimeout(clear); clear = window.setTimeout(() => setSel(null), 450); };
    const onSel = () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || s.rangeCount === 0) { drop(); return; }
      clearTimeout(clear);
      const node = s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement;
      const box = node?.closest<HTMLElement>('[data-page]');
      if (!box || !scroller.current?.contains(box)) { drop(); return; }
      const text = s.toString().replace(/\s+/g, ' ').trim();
      if (!text) { drop(); return; }
      const b = box.getBoundingClientRect();
      const rects: Rect[] = [];
      for (let i = 0; i < s.rangeCount; i++) {
        for (const r of Array.from(s.getRangeAt(i).getClientRects())) {
          if (r.width < 2 || r.height < 2 || r.bottom < b.top || r.top > b.bottom) continue;
          rects.push([(r.left - b.left) / b.width, (r.top - b.top) / b.height, r.width / b.width, r.height / b.height]);
        }
      }
      const all = s.getRangeAt(0).getBoundingClientRect();
      setSel({ text, page: Number(box.dataset.page), rects: mergeRects(rects), x: all.left + all.width / 2, y: all.bottom });
      setActive(null);
    };
    document.addEventListener('selectionchange', onSel);
    return () => { clearTimeout(clear); document.removeEventListener('selectionchange', onSel); };
  }, []);

  async function addHighlight(color: HighlightColor, note?: string) {
    if (!sel) return;
    await db.highlights.add({ bookId: id, page: sel.page, text: sel.text, createdAt: Date.now(), color, rects: sel.rects, note });
    window.getSelection()?.removeAllRanges(); setSel(null);
    flash('ظُلّل وحُفظ ✓');
  }

  const marked = bookmarks.find((b) => b.page === page);
  async function toggleBookmark() {
    if (marked) { await db.bookmarks.delete(marked.id!); flash('أُزيلت العلامة'); return; }
    const label = prompt('اسم العلامة (اختياري)', '');
    if (label === null) return;
    await db.bookmarks.add({ bookId: id, page, label: label.trim() || undefined });
    flash('وُضعت علامة ✓');
  }

  const hlByPage = useMemo(() => {
    const m = new Map<number, Highlight[]>();
    for (const h of highlights) if (h.rects?.length) m.set(h.page, [...(m.get(h.page) ?? []), h]);
    return m;
  }, [highlights]);
  const markedPages = useMemo(() => new Set(bookmarks.map((b) => b.page)), [bookmarks]);
  const onHl = useCallback((h: Highlight) => { clearTimeout(clickTimer.current); setActive(h); setSel(null); }, []);
  const t = THEMES[theme];

  function changeView(fn: () => void) { anchor.current = pageAnchor(); fn(); }

  if (err) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center dark:bg-slate-950">
        <p className="text-lg font-bold">تعذّر فتح الكتاب</p>
        <p className="text-sm text-slate-500">{err}</p>
        <button className="btn-ghost" onClick={() => nav(-1)}>رجوع</button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: t.bg }}>
      {/* الشريط العلوي */}
      <header className={`absolute inset-x-0 top-0 z-20 flex items-center gap-1 bg-white/95 px-2 pb-1 pt-[max(env(safe-area-inset-top),0.35rem)] shadow-md backdrop-blur transition-transform duration-200 dark:bg-slate-950/95 ${chrome ? '' : '-translate-y-full'}`}>
        <button className="btn-ghost !min-h-11 !px-2" onClick={() => nav(-1)} aria-label="رجوع"><Icon name="back" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-bold leading-6">{book.title}</h1>
          <p className="text-xs text-slate-500">صفحة {arNum(page)} من {arNum(total)}</p>
        </div>
        <button className="btn-ghost !min-h-11 !px-2" onClick={() => setPanel('search')} aria-label="بحث في الكتاب"><Icon name="search" /></button>
        <button className={`btn-ghost !min-h-11 !px-2 ${marked ? '!text-rose-600' : ''}`} onClick={toggleBookmark} aria-label={marked ? 'إزالة العلامة' : 'علامة على الصفحة'} aria-pressed={!!marked}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill={marked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        </button>
      </header>

      {/* منطقة القراءة */}
      <div ref={scroller} onScroll={onScroll} dir={mode === 'paged' && rtl ? 'rtl' : 'ltr'} data-testid="pdf-scroller"
        className={`pdf-scroller relative flex-1 ${mode === 'paged' ? `${zoom > 1.01 ? 'overflow-x-hidden' : 'snap-x snap-mandatory overflow-x-auto'} overflow-y-hidden` : 'overflow-auto'}`}>
        {!layout && <p className="p-10 text-center text-slate-500">جارٍ فتح الكتاب...</p>}
        {layout && doc && size && (
          <div ref={content} onClick={onContentClick}
            className={mode === 'paged' ? 'flex h-full' : 'relative mx-auto'}
            style={mode === 'paged' ? { width: size.w * layout.ws.length } : { width: Math.max(size.w, layout.width), height: layout.height }}>
            {layout.ws.map((w, i) => {
              const h = layout.hs[i];
              const pv = (
                <PageView doc={doc} index={i} w={w} h={h} near={near.has(i)} theme={theme} highlights={hlByPage.get(i + 1)} marked={markedPages.has(i + 1)} term={term} onHl={onHl} />
              );
              return mode === 'paged' ? (
                <div key={i} data-slot data-i={i} className="flex h-full shrink-0 snap-center snap-always overflow-auto" style={{ width: size.w }} dir="ltr">
                  <div className="m-auto p-2">{pv}</div>
                </div>
              ) : (
                <div key={i} data-slot data-i={i} className="absolute" style={{ top: layout.tops[i], left: Math.max(PAD, (Math.max(size.w, layout.width) - w) / 2), width: w, height: h }}>{pv}</div>
              );
            })}
          </div>
        )}
      </div>

      {/* مؤشر الصفحة أثناء التمرير */}
      <div className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-900/80 px-3 py-1 text-sm font-bold text-white shadow transition-opacity duration-300 ${chrome ? 'bottom-36' : 'bottom-6'} ${indicator || !chrome ? 'opacity-100' : 'opacity-0'}`} aria-hidden>
        {arNum(page)} / {arNum(total)}
      </div>

      {/* نتائج البحث: السابق / التالي */}
      {hits && hits.length > 0 && panel !== 'search' && (
        <div className="absolute inset-x-3 top-[4.25rem] z-20 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-white/95 p-1.5 text-sm shadow-lg dark:bg-slate-900/95" role="toolbar" aria-label="نتائج البحث">
          <button className="btn-ghost !min-h-9 !px-3" aria-label="النتيجة السابقة" onClick={() => { const n = (hitIdx - 1 + hits.length) % hits.length; setHitIdx(n); go(hits[n].page); }}>‹</button>
          <button className="flex-1 truncate text-center" onClick={() => setPanel('search')}>«{term}» · {arNum(Math.max(1, hitIdx + 1))} من {arNum(hits.length)}</button>
          <button className="btn-ghost !min-h-9 !px-3" aria-label="النتيجة التالية" onClick={() => { const n = (hitIdx + 1) % hits.length; setHitIdx(n); go(hits[n].page); }}>›</button>
          <button className="btn-ghost !min-h-9 !px-2" aria-label="إغلاق البحث" onClick={() => { setHits(null); setTerm(''); setHitIdx(-1); }}>✕</button>
        </div>
      )}

      {/* الشريط السفلي */}
      <footer className={`absolute inset-x-0 bottom-0 z-20 bg-white/95 px-3 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-2 shadow-[0_-2px_12px_rgba(0,0,0,0.12)] backdrop-blur transition-transform duration-200 dark:bg-slate-950/95 ${chrome ? '' : 'translate-y-full'}`}>
        <div className="flex items-center gap-2" dir={mode === 'paged' && rtl ? 'rtl' : 'ltr'}>
          <button className="btn-ghost !min-h-9 !px-3" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="الصفحة السابقة">{mode === 'paged' ? (rtl ? '→' : '←') : <Icon name="up" className="h-5 w-5" />}</button>
          <input type="range" min={1} max={Math.max(1, total)} value={page} onChange={(e) => go(Number(e.target.value))} className="h-2 flex-1 accent-teal-700" aria-label="الانتقال إلى صفحة" />
          <button className="btn-ghost !min-h-9 !px-3" onClick={() => go(page + 1)} disabled={page >= total} aria-label="الصفحة التالية">{mode === 'paged' ? (rtl ? '←' : '→') : <Icon name="down" className="h-5 w-5" />}</button>
          <button className="min-w-14 rounded-lg bg-slate-100 px-2 py-1 text-xs tabular-nums dark:bg-slate-800" aria-label="اذهب إلى صفحة" onClick={() => { const v = prompt(`اذهب إلى صفحة (١ - ${arNum(total)})`, String(page)); const n = Number(String(v ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))); if (n) go(n); }}>
            {arNum(page)}/{arNum(total)}
          </button>
        </div>
        <nav className="mt-1.5 grid grid-cols-5 gap-1 text-[11px]">
          <ToolBtn label="الصفحات" icon="▦" on={panel === 'thumbs'} onClick={() => setPanel('thumbs')} />
          <ToolBtn label="الفهرس" icon="☰" on={panel === 'toc'} onClick={() => setPanel('toc')} />
          <ToolBtn label={`التظليل${highlights.length ? ` ${arNum(highlights.length)}` : ''}`} icon="🖍️" on={panel === 'highlights'} onClick={() => setPanel('highlights')} />
          <ToolBtn label={`العلامات${bookmarks.length ? ` ${arNum(bookmarks.length)}` : ''}`} icon="🔖" on={panel === 'marks'} onClick={() => setPanel('marks')} />
          <ToolBtn label="العرض" icon="Aa" on={panel === 'view'} onClick={() => setPanel('view')} />
        </nav>
      </footer>

      {/* شريط التحديد العائم */}
      {sel && (
        <div role="toolbar" aria-label="تظليل النص المحدد"
          className="fixed z-40 flex items-center gap-1.5 rounded-2xl bg-slate-900 p-1.5 text-white shadow-2xl"
          style={{ top: Math.min(window.innerHeight - 190, Math.max(64, sel.y + 14)), left: Math.min(Math.max(8, sel.x - 160), window.innerWidth - 328), width: 320 }}>
          {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
            <button key={c} className="h-9 w-9 shrink-0 rounded-full ring-2 ring-white/60" style={{ background: COLORS[c].dot }} aria-label={`تظليل ${COLORS[c].ar}`} onMouseDown={(e) => e.preventDefault()} onClick={() => addHighlight(c)} />
          ))}
          <span className="mx-0.5 h-6 w-px bg-white/25" aria-hidden />
          <button className="rounded-lg px-1.5 py-1 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={() => { const n = prompt('ملاحظة على النص المحدد'); if (n !== null) addHighlight('yellow', n.trim() || undefined); }}>ملاحظة</button>
          <button className="rounded-lg px-1.5 py-1 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuote({ text: sel.text, page: sel.page }); window.getSelection()?.removeAllRanges(); setSel(null); }}>اقتباس</button>
          <button className="rounded-lg px-1.5 py-1 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={async () => { flash((await copyText(sel.text)) ? 'نُسخ' : 'تعذّر النسخ'); }}>نسخ</button>
        </div>
      )}

      {active && (
        <Sheet title={`تظليل · صفحة ${arNum(active.page)}`} onClose={() => setActive(null)}>
          <p className="mb-3 rounded-lg p-2 text-sm leading-7" style={{ background: COLORS[active.color ?? 'yellow'].bg }}>{active.text}</p>
          <div className="mb-3 flex gap-2">
            {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
              <button key={c} className={`h-9 w-9 rounded-full ${(active.color ?? 'yellow') === c ? 'ring-4 ring-teal-600' : 'ring-1 ring-slate-300'}`} style={{ background: COLORS[c].dot }}
                aria-label={`لون ${COLORS[c].ar}`} onClick={async () => { await db.highlights.update(active.id!, { color: c }); setActive({ ...active, color: c }); }} />
            ))}
          </div>
          <label className="label" htmlFor="hlnote">ملاحظتك</label>
          <textarea id="hlnote" className="input mb-2 min-h-20" defaultValue={active.note ?? ''} onBlur={(e) => db.highlights.update(active.id!, { note: e.target.value.trim() || undefined })} />
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-ghost" onClick={async () => flash((await copyText(active.text)) ? 'نُسخ' : 'تعذّر النسخ')}>نسخ</button>
            <button className="btn-ghost" onClick={() => { setQuote({ text: active.text, page: active.page }); setActive(null); }}>اقتباس</button>
            <button className="btn-danger" onClick={async () => { await db.highlights.delete(active.id!); setActive(null); flash('حُذف التظليل'); }}>حذف</button>
          </div>
        </Sheet>
      )}

      {panel === 'thumbs' && doc && <Thumbs doc={doc} current={page} marked={markedPages} onGo={(p) => { go(p); setPanel(null); }} onClose={() => setPanel(null)} />}
      {panel === 'toc' && doc && <TocPanel doc={doc} page={page} onGo={(p) => { go(p); setPanel(null); }} onClose={() => setPanel(null)} />}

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

      {panel === 'search' && doc && (
        <SearchPanel doc={doc} initial={term} initialHits={hits} onClose={() => setPanel(null)}
          onResults={(q, r) => { setTerm(q); setHits(r); setHitIdx(-1); }}
          onGo={(i) => { if (!hits) return; setHitIdx(i); go(hits[i].page); setPanel(null); }} />
      )}

      {panel === 'view' && (
        <Sheet title="إعدادات العرض" onClose={() => setPanel(null)}>
          <Seg label="طريقة القراءة" value={mode} onChange={(v) => changeView(() => { setMode(v as Mode); setZoom(1); })} options={[['scroll', '↕ تمرير متصل'], ['paged', '↔ صفحة صفحة']]} />
          {mode === 'paged' && <Seg label="اتجاه التقليب" value={rtl ? 'rtl' : 'ltr'} onChange={(v) => setRtl(v === 'rtl')} options={[['rtl', 'كتاب عربي (من اليمين)'], ['ltr', 'كتاب إنجليزي']]} />}
          {mode === 'scroll' && <Seg label="الملاءمة" value={fit} onChange={(v) => changeView(() => { setFit(v as 'width' | 'page'); setZoom(1); })} options={[['width', 'ملء العرض'], ['page', 'الصفحة كاملة']]} />}
          <Seg label="الخلفية" value={theme} onChange={(v) => setTheme(v as Theme)} options={(Object.keys(THEMES) as Theme[]).map((k) => [k, `${THEMES[k].icon} ${THEMES[k].ar}`])} />
          <p className="label mt-3">التكبير</p>
          <div className="flex items-center gap-2">
            <button className="btn-ghost !px-4" aria-label="تصغير" onClick={() => zoomTo(zoom / 1.25)}>−</button>
            <span className="w-16 text-center tabular-nums">{arNum(Math.round(zoom * 100))}٪</span>
            <button className="btn-ghost !px-4" aria-label="تكبير" onClick={() => zoomTo(zoom * 1.25)}>+</button>
            <button className="btn-ghost flex-1" onClick={() => zoomTo(1)}>ملاءمة</button>
          </div>
          <p className="mt-1 text-xs text-slate-500">تقدر تكبّر بإصبعين أو بالنقر مرتين على أي جزء من الصفحة.</p>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={awake} onChange={(e) => setAwake(e.target.checked)} />إبقاء الشاشة مضاءة أثناء القراءة</label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {statusOf(book) !== 'done'
              ? <button className="btn-ghost" onClick={async () => { await setStatus(book, 'done'); flash('نُقل إلى «قرأته» ✓'); }}>✅ أنهيت الكتاب</button>
              : <button className="btn-ghost" onClick={async () => { await setStatus(book, 'reading'); flash('أُعيد إلى «أقرأ الآن»'); }}>📖 أعِده لـ«أقرأ الآن»</button>}
            <button className="btn-ghost" onClick={() => saveFile(`${book.title}.pdf`, book.blob!, 'application/pdf')}>⬇ حفظ نسخة PDF</button>
          </div>
        </Sheet>
      )}

      {quote && (
        <Sheet title="حفظ كاقتباس" onClose={() => setQuote(null)}>
          <QuoteForm sourceType="book" sourceId={id} sourceLabel={book.title} locatorLabel="الصفحة" initialLocator={String(quote.page)} initialText={quote.text} onDone={() => { setQuote(null); flash('حُفظ الاقتباس ✓'); }} />
        </Sheet>
      )}

      {askDone && (
        <div className="absolute inset-x-3 top-20 z-30 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-emerald-600 p-3 text-white shadow-xl" role="dialog" aria-label="إنهاء الكتاب">
          <span className="flex-1 text-sm font-bold">وصلت لآخر صفحة. أنهيت الكتاب؟</span>
          <button className="btn !min-h-9 bg-white !px-3 text-sm text-emerald-700" onClick={async () => { await setStatus(book, 'done'); setAskDone(false); flash('نُقل إلى «قرأته» ✓'); }}>نعم، قرأته</button>
          <button className="btn !min-h-9 bg-white/15 !px-3 text-sm" onClick={() => setAskDone(false)}>لاحقًا</button>
        </div>
      )}
      {toast && <p className="pointer-events-none absolute inset-x-6 bottom-52 z-50 mx-auto max-w-xs rounded-xl bg-slate-900/90 p-2.5 text-center text-sm text-white shadow-xl" role="status">{toast}</p>}
    </div>
  );
}

/** صفحة واحدة: صورة حادة بدقة الشاشة + طبقة نص للتحديد + التظليلات */
const PageView = memo(function PageView({ doc, index, w, h, near, theme, highlights, marked, term, onHl }: {
  doc: Doc; index: number; w: number; h: number; near: boolean; theme: Theme; highlights?: Highlight[]; marked: boolean; term: string; onHl: (h: Highlight) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [textReady, setTextReady] = useState(0);

  useEffect(() => {
    if (!near) { const c = canvas.current; if (c) { c.width = 0; c.height = 0; } textLayer.current?.replaceChildren(); setDrawn(false); return; }
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let layer: { cancel: () => void } | null = null;
    const timer = setTimeout(async () => {
      try {
        const p = await doc.getPage(index + 1);
        if (cancelled) return;
        const base = p.getViewport({ scale: 1 });
        const scale = w / base.width;
        const vp = p.getViewport({ scale });
        let out = Math.min(window.devicePixelRatio || 1, 3);
        if (vp.width * vp.height * out * out > MAX_PIXELS) out = Math.sqrt(MAX_PIXELS / (vp.width * vp.height));
        const off = document.createElement('canvas');
        off.width = Math.floor(vp.width * out); off.height = Math.floor(vp.height * out);
        const ctx = off.getContext('2d', { alpha: false })!;
        task = p.render({ canvasContext: ctx, viewport: vp, transform: out !== 1 ? [out, 0, 0, out, 0, 0] : undefined, background: '#ffffff' } as Parameters<typeof p.render>[0]);
        await task.promise;
        if (cancelled || !canvas.current) return;
        const c = canvas.current;
        c.width = off.width; c.height = off.height;
        c.getContext('2d')!.drawImage(off, 0, 0);
        off.width = 0; off.height = 0;
        setDrawn(true);
        const tl = textLayer.current!;
        tl.replaceChildren();
        tl.style.setProperty('--scale-factor', String(scale));
        tl.style.setProperty('--total-scale-factor', String(scale));
        const t = new pdfjs.TextLayer({ textContentSource: p.streamTextContent(), container: tl, viewport: vp });
        layer = t;
        await t.render();
        if (!cancelled) setTextReady((n) => n + 1);
      } catch { /* أُلغي الرسم */ }
    }, 60);
    return () => { cancelled = true; clearTimeout(timer); task?.cancel(); layer?.cancel(); };
  }, [near, w, doc, index]);

  // تمييز نتائج البحث داخل الصفحة
  useEffect(() => {
    const tl = textLayer.current;
    if (!tl) return;
    tl.querySelectorAll('.sr-hit').forEach((s) => s.classList.remove('sr-hit'));
    const q = norm(term.trim());
    if (q.length < 2) return;
    tl.querySelectorAll('span').forEach((s) => { if (!s.children.length && norm(s.textContent ?? '').includes(q)) s.classList.add('sr-hit'); });
  }, [term, textReady]);

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!highlights?.length || window.getSelection()?.toString()) return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
    const hit = highlights.find((hl) => hl.rects?.some((r) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] - 0.004 && y <= r[1] + r[3] + 0.004));
    if (hit) { e.stopPropagation(); onHl(hit); }
  }

  const t = THEMES[theme];
  return (
    <div data-page={index + 1} data-testid="pdf-page" dir="ltr" onClick={onClick}
      className="relative overflow-hidden shadow-[0_1px_8px_rgba(0,0,0,0.22)]" style={{ width: w, height: h, background: t.paper }}>
      <canvas ref={canvas} className="absolute inset-0 block h-full w-full" style={{ filter: t.filter, opacity: drawn ? 1 : 0, transition: 'opacity .15s' }} aria-label={`صفحة ${index + 1}`} />
      {!drawn && <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-slate-300" aria-hidden>{arNum(index + 1)}</span>}
      {highlights?.map((hl) => (hl.rects ?? []).map((r, i) => (
        <div key={`${hl.id}-${i}`} data-hl={hl.id} className="pointer-events-none absolute rounded-[2px]"
          style={{ left: `${r[0] * 100}%`, top: `${r[1] * 100}%`, width: `${r[2] * 100}%`, height: `${r[3] * 100}%`, background: theme === 'dark' ? COLORS[hl.color ?? 'yellow'].dark : COLORS[hl.color ?? 'yellow'].bg, mixBlendMode: theme === 'dark' ? 'screen' : 'multiply', borderBottom: hl.note ? `2px solid ${COLORS[hl.color ?? 'yellow'].dot}` : undefined }} />
      )))}
      <div ref={textLayer} className="textLayer" />
      {marked && <div className="pointer-events-none absolute right-3 top-0 h-9 w-5 bg-rose-600 shadow [clip-path:polygon(0_0,100%_0,100%_100%,50%_76%,0_100%)]" aria-hidden />}
    </div>
  );
});

function ToolBtn({ label, icon, on, onClick }: { label: string; icon: string; on?: boolean; onClick: () => void }) {
  return (
    <button className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 leading-tight ${on ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`} onClick={onClick} aria-pressed={on}>
      <span className="text-base font-bold leading-5" aria-hidden>{icon}</span><span className="line-clamp-1">{label}</span>
    </button>
  );
}

function Seg({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="mb-3">
      <p className="label">{label}</p>
      <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} role="radio" aria-checked={value === v} className={`flex-1 rounded-lg px-2 py-2 text-sm ${value === v ? 'bg-white font-bold shadow dark:bg-slate-950' : ''}`} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: React.ReactNode; tall?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/35" onClick={onClose}>
      <section role="dialog" aria-label={title} className={`${tall ? 'h-[85vh]' : 'max-h-[78vh]'} flex w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900`} onClick={(e) => e.stopPropagation()}>
        <div className="px-4 pt-2">
          <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden />
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold">{title}</h2>
            <button className="btn-ghost !min-h-9 !px-3" onClick={onClose}>إغلاق</button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">{children}</div>
      </section>
    </div>
  );
}

/** شبكة مصغّرات الصفحات */
const thumbCache = new WeakMap<object, Map<number, string>>();
function Thumbs({ doc, current, marked, onGo, onClose }: { doc: Doc; current: number; marked: Set<number>; onGo: (p: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector(`[data-tp="${current}"]`)?.scrollIntoView({ block: 'center' }); }, [current]);
  return (
    <Sheet title={`الصفحات (${arNum(doc.numPages)})`} onClose={onClose} tall>
      <div ref={box} className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {Array.from({ length: doc.numPages }, (_, i) => <Thumb key={i} doc={doc} n={i + 1} on={i + 1 === current} marked={marked.has(i + 1)} onGo={onGo} />)}
      </div>
    </Sheet>
  );
}
function Thumb({ doc, n, on, marked, onGo }: { doc: Doc; n: number; on: boolean; marked: boolean; onGo: (p: number) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const cache = thumbCache.get(doc) ?? (thumbCache.set(doc, new Map()), thumbCache.get(doc)!);
  const [src, setSrc] = useState(cache.get(n));
  useEffect(() => {
    if (src || !ref.current) return;
    let live = true;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        const p = await doc.getPage(n);
        const v = p.getViewport({ scale: 1 });
        const vp = p.getViewport({ scale: (150 * Math.min(2, window.devicePixelRatio || 1)) / v.width });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        await p.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        const u = c.toDataURL('image/jpeg', 0.75);
        cache.set(n, u);
        if (live) setSrc(u);
      } catch { /* */ }
    }, { rootMargin: '200px' });
    io.observe(ref.current);
    return () => { live = false; io.disconnect(); };
  }, [doc, n, src, cache]);
  return (
    <button ref={ref} data-tp={n} onClick={() => onGo(n)} className={`relative flex flex-col items-center gap-1 rounded-xl p-1 ${on ? 'bg-teal-100 ring-2 ring-teal-600 dark:bg-teal-950' : ''}`} aria-label={`صفحة ${n}`} aria-current={on ? 'page' : undefined}>
      {src ? <img src={src} alt="" className="w-full rounded bg-white shadow" /> : <div className="aspect-[3/4] w-full rounded bg-slate-200 dark:bg-slate-800" />}
      {marked && <span className="absolute right-2 top-1 text-sm" aria-hidden>🔖</span>}
      <span className="text-xs tabular-nums">{arNum(n)}</span>
    </button>
  );
}

function TocPanel({ doc, page, onGo, onClose }: { doc: Doc; page: number; onGo: (p: number) => void; onClose: () => void }) {
  const [toc, setToc] = useState<TocItem[] | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const out: TocItem[] = [];
      const walk = async (items: Awaited<ReturnType<Doc['getOutline']>>, level: number) => {
        for (const it of items ?? []) {
          let pg: number | null = null;
          try {
            const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
            if (Array.isArray(dest) && dest[0]) pg = typeof dest[0] === 'number' ? dest[0] + 1 : (await doc.getPageIndex(dest[0] as never)) + 1;
          } catch { /* وجهة غير صالحة */ }
          out.push({ title: it.title, page: pg, level });
          if (it.items?.length) await walk(it.items, level + 1);
        }
      };
      await walk(await doc.getOutline(), 0).catch(() => undefined);
      if (live) setToc(out);
    })();
    return () => { live = false; };
  }, [doc]);
  const cur = toc ? toc.reduce((best, it, i) => (it.page && it.page <= page ? i : best), -1) : -1;
  return (
    <Sheet title="فهرس الكتاب" onClose={onClose} tall>
      {!toc && <p className="text-sm text-slate-500">جارٍ قراءة الفهرس...</p>}
      {toc && toc.length === 0 && <p className="text-sm leading-7 text-slate-500">هذا الملف لا يحتوي فهرسًا. استخدم «الصفحات» لتصفح المصغّرات، أو «العلامات» لتعليم الأبواب المهمة، أو ابحث في الكتاب.</p>}
      <ul className="grid gap-0.5">
        {toc?.map((it, i) => (
          <li key={i}>
            <button disabled={!it.page} className={`flex w-full justify-between gap-2 rounded-lg px-2 py-2.5 text-right text-sm hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800 ${i === cur ? 'bg-teal-50 font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-300' : ''}`}
              style={{ paddingInlineStart: `${0.5 + it.level}rem` }} onClick={() => it.page && onGo(it.page)}>
              <span>{it.title}</span>{it.page && <span className="shrink-0 text-xs text-slate-500">{arNum(it.page)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function HighlightsPanel({ book, highlights, bookmarks, onGo, onClose, flash }: {
  book: Book; highlights: Highlight[]; bookmarks: Bookmark[]; onGo: (p: number) => void; onClose: () => void; flash: (t: string) => void;
}) {
  const [color, setColor] = useState<HighlightColor | 'all'>('all');
  const list = useMemo(() => highlights.filter((h) => color === 'all' || (h.color ?? 'yellow') === color).sort((a, b) => a.page - b.page || a.createdAt - b.createdAt), [highlights, color]);
  const md = () => [
    `# ${book.title}${book.author ? ` — ${book.author}` : ''}`, '',
    ...(bookmarks.length ? ['## العلامات', ...bookmarks.map((b) => `- صفحة ${b.page}${b.label ? `: ${b.label}` : ''}`), ''] : []),
    '## التظليلات', ...list.flatMap((h) => [`> ${h.text}`, `— صفحة ${h.page}${h.note ? `\n\nملاحظة: ${h.note}` : ''}`, '']),
  ].join('\n');
  return (
    <Sheet title={`التظليلات (${arNum(highlights.length)})`} onClose={onClose} tall>
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={`chip ${color === 'all' ? 'chip-on' : ''}`} onClick={() => setColor('all')}>الكل</button>
        {(Object.keys(COLORS) as HighlightColor[]).map((c) => (
          <button key={c} className={`chip gap-1 ${color === c ? 'chip-on' : ''}`} onClick={() => setColor(c)} aria-label={`تظليلات ${COLORS[c].ar}`}><span className="h-3 w-3 rounded-full" style={{ background: COLORS[c].dot }} />{COLORS[c].ar}</button>
        ))}
      </div>
      {highlights.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={async () => { const r = await shareText(md()); flash(r === 'shared' ? 'تمت المشاركة' : r === 'copied' ? 'نُسخت التظليلات' : 'تعذّر'); }}>مشاركة / نسخ</button>
          <button className="btn-ghost" onClick={() => saveFile(`${book.title} - تظليلات.md`, md(), 'text/markdown')}>حفظ كملف</button>
        </div>
      )}
      {list.length === 0 && <p className="text-sm leading-7 text-slate-500">اضغط مطولًا على كلمة في الصفحة واسحب لتحديد النص، ثم اختر لونًا من الشريط الذي يظهر.</p>}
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

function SearchPanel({ doc, initial, initialHits, onResults, onGo, onClose }: {
  doc: Doc; initial: string; initialHits: Hit[] | null; onResults: (q: string, r: Hit[]) => void; onGo: (i: number) => void; onClose: () => void;
}) {
  const [q, setQ] = useState(initial);
  const [res, setRes] = useState<Hit[] | null>(initialHits);
  const [prog, setProg] = useState(initialHits ? doc.numPages : 0);
  const run = useRef(0);
  async function search() {
    const nq = norm(q.trim());
    if (nq.length < 2) return;
    const my = ++run.current;
    const out: Hit[] = [];
    setRes([]); setProg(0);
    for (let i = 1; i <= doc.numPages; i++) {
      if (run.current !== my) return;
      const tc = await (await doc.getPage(i)).getTextContent();
      const txt = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ');
      const nt = norm(txt);
      const at = nt.indexOf(nq);
      if (at >= 0) { const r = txt.length / Math.max(1, nt.length); const s = Math.max(0, Math.floor(at * r) - 40); out.push({ page: i, text: (s ? '…' : '') + txt.slice(s, s + 120) + '…' }); }
      if (i % 10 === 0 || i === doc.numPages) { setProg(i); setRes([...out]); }
      if (out.length >= 300) break;
    }
    setProg(doc.numPages); setRes([...out]);
    onResults(q.trim(), out);
  }
  useEffect(() => () => { run.current++; }, []);
  return (
    <Sheet title="بحث في الكتاب" onClose={onClose} tall>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input autoFocus className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="كلمة أو عبارة..." aria-label="نص البحث في الكتاب" />
        <button className="btn-primary">بحث</button>
      </form>
      <p className="mb-2 text-xs text-slate-500">يعمل في الكتب التي تحتوي نصًا (وليست صورًا ممسوحة ضوئيًا)، ويتجاهل التشكيل.</p>
      {res && prog < doc.numPages && <p className="mb-2 text-sm text-slate-500">جارٍ البحث... صفحة {arNum(prog)} من {arNum(doc.numPages)}</p>}
      {res && prog >= doc.numPages && <p className="mb-2 text-sm font-bold">{res.length ? `${arNum(res.length)} نتيجة` : 'لا نتائج (قد يكون الكتاب صورًا بدون نص)'}</p>}
      <ul className="grid gap-2">
        {res?.map((r, i) => (
          <li key={r.page}><button className="card block w-full !p-3 text-right text-sm leading-7" data-result onClick={() => onGo(i)}><b>صفحة {arNum(r.page)}</b><br />{r.text}</button></li>
        ))}
      </ul>
    </Sheet>
  );
}

/** دمج مستطيلات السطر الواحد المتجاورة حتى يبدو التظليل متصلًا */
function mergeRects(rs: Rect[]) {
  const out: Rect[] = [];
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
