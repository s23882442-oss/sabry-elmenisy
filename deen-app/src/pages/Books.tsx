import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db, type Book, type BookStatus } from '../db/db';
import { arNum } from '../lib/date';
import { STATUS_AR, STATUS_ICON, deleteBook, importPdfBlob, pct, setStatus, statusOf } from '../lib/books';
import { normalizeUrl } from '../lib/sites';

type Shelf = 'all' | BookStatus;
const SHELVES: Shelf[] = ['reading', 'unread', 'done', 'all'];
const SHELF_AR: Record<Shelf, string> = { all: 'الكل', reading: 'أقرأ الآن', unread: 'لم أبدأ بعد', done: 'قرأته' };

export default function Books() {
  const books = useLiveQuery(() => db.books.toArray(), [], [] as Book[]);
  const [params, setParams] = useSearchParams();
  const shelf = (params.get('shelf') as Shelf) || 'reading';
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');

  async function importFiles(files: FileList) {
    for (const f of Array.from(files)) {
      setBusy(`جارٍ استيراد «${f.name}»...`);
      try { await importPdfBlob(f, f.name.replace(/\.pdf$/i, '')); } catch (e) { alert(`تعذّر فتح «${f.name}»: ${e instanceof Error ? e.message : e}`); }
    }
    setBusy('');
    setParams({ shelf: 'unread' }, { replace: true });
  }

  const count = (s: Shelf) => (s === 'all' ? books.length : books.filter((b) => statusOf(b) === s).length);
  const effective: Shelf = shelf !== 'all' && count(shelf) === 0 && books.length > 0 && !params.get('shelf') ? (SHELVES.find((s) => s !== 'all' && count(s) > 0) ?? 'all') : shelf;
  const shown = books
    .filter((b) => effective === 'all' || statusOf(b) === effective)
    .filter((b) => !q.trim() || `${b.title} ${b.author ?? ''}`.includes(q.trim()))
    .sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt));

  return (
    <Page title="كتبي" back actions={<button className="btn-primary !min-h-10 !px-3 text-sm" onClick={() => setAdding((v) => !v)} aria-expanded={adding}><Icon name="plus" />إضافة كتاب</button>}>
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { if (e.target.files?.length) importFiles(e.target.files); e.target.value = ''; }} />

      {adding && <AddSources onFile={() => fileRef.current?.click()} onDone={() => { setAdding(false); setParams({ shelf: 'unread' }, { replace: true }); }} />}
      {busy && <p className="mb-3 rounded-xl bg-teal-50 p-3 text-sm dark:bg-teal-950/40" role="status">{busy}</p>}

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="رفوف الكتب">
        {SHELVES.map((s) => (
          <button key={s} role="tab" aria-selected={effective === s} className={`chip shrink-0 gap-1 ${effective === s ? 'chip-on' : ''}`} onClick={() => setParams({ shelf: s }, { replace: true })}>
            {s !== 'all' && <span aria-hidden>{STATUS_ICON[s]}</span>}{SHELF_AR[s]} <span className="opacity-70">({arNum(count(s))})</span>
          </button>
        ))}
      </div>
      {books.length > 6 && <input type="search" className="input mb-3" placeholder="ابحث في كتبك..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في الكتب" />}

      {books.length === 0 ? (
        <Empty title="مكتبتك فارغة" hint="استورد كتب PDF من جهازك أو من أرشيف الإنترنت لتُحفظ داخل التطبيق وتُقرأ بدون إنترنت، أو أضف كتابًا من جامع الكتب لتتابع قراءته.">
          <button className="btn-primary mt-2" onClick={() => setAdding(true)}>إضافة أول كتاب</button>
        </Empty>
      ) : shown.length === 0 ? (
        <Empty title={`لا كتب في «${SHELF_AR[effective]}»`} hint={effective === 'reading' ? 'افتح كتابًا من «لم أبدأ بعد» وسينتقل إلى هنا تلقائيًا.' : undefined} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((b) => <BookTile key={b.id} b={b} />)}
        </ul>
      )}
    </Page>
  );
}

function BookTile({ b }: { b: Book }) {
  const s = statusOf(b);
  const p = pct(b);
  const online = b.kind === 'online' || !b.blob;
  return (
    <li className="card flex flex-col !p-2">
      <Link to={`/books/${b.id}`} className="block">
        <div className="relative mb-2">
          {b.cover ? <img src={b.cover} alt="" className="aspect-[3/4] w-full rounded-lg object-cover object-top shadow-sm" />
            : <div className="flex aspect-[3/4] w-full items-center justify-center rounded-lg bg-gradient-to-b from-teal-600 to-teal-800 p-2 text-center text-sm font-bold leading-6 text-white">{b.title}</div>}
          {online && <span className="absolute left-1 top-1 rounded-full bg-white/90 px-2 text-xs text-slate-700 shadow">🌐 على الموقع</span>}
          {s === 'done' && <span className="absolute right-1 top-1 rounded-full bg-emerald-600 px-2 text-xs text-white shadow">✓ قرأته</span>}
        </div>
        <p className="line-clamp-2 text-sm font-bold leading-6">{b.title}</p>
        {b.author && <p className="line-clamp-1 text-xs text-slate-500">{b.author}</p>}
        {s !== 'unread' && b.totalPages > 0 && (
          <>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800"><div className={`h-full ${s === 'done' ? 'bg-emerald-600' : 'bg-teal-600'}`} style={{ width: `${s === 'done' ? 100 : p}%` }} /></div>
            <p className="text-xs text-slate-500">{s === 'done' ? (b.finishedAt ? `أنهيته ${b.finishedAt}` : 'مكتمل') : `${arNum(p)}٪ · ص ${arNum(b.lastPage)} من ${arNum(b.totalPages)}`}</p>
          </>
        )}
      </Link>
      <div className="mt-auto flex items-center gap-1 pt-1">
        <select className="min-w-0 flex-1 rounded-lg bg-slate-100 px-1 py-1 text-xs dark:bg-slate-800" value={s} onChange={(e) => setStatus(b, e.target.value as BookStatus)} aria-label={`حالة «${b.title}»`}>
          {(['unread', 'reading', 'done'] as BookStatus[]).map((k) => <option key={k} value={k}>{STATUS_ICON[k]} {STATUS_AR[k]}</option>)}
        </select>
        <button className="p-1 text-slate-500" aria-label={`تعديل «${b.title}»`} onClick={() => {
          const t = prompt('اسم الكتاب', b.title); if (t === null) return;
          const a = prompt('المؤلف (اختياري)', b.author ?? ''); db.books.update(b.id!, { title: t.trim() || b.title, author: a?.trim() || undefined });
        }}><Icon name="edit" className="h-4 w-4" /></button>
        <button className="p-1 text-rose-600" aria-label={`حذف «${b.title}»`} onClick={() => { if (confirm(`حذف «${b.title}» مع علاماته وتظليلاته؟`)) deleteBook(b.id!); }}><Icon name="trash" className="h-4 w-4" /></button>
      </div>
    </li>
  );
}

function AddSources({ onFile, onDone }: { onFile: () => void; onDone: () => void }) {
  const [link, setLink] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  async function addLink() {
    const u = normalizeUrl(url);
    if (!title.trim()) { setErr('اكتب اسم الكتاب'); return; }
    if (u === null) { setErr('الرابط غير صحيح'); return; }
    await db.books.add({ title: title.trim(), totalPages: 0, lastPage: 1, addedAt: Date.now(), kind: 'online', status: 'unread', source: 'link', sourceUrl: u || undefined });
    onDone();
  }
  return (
    <section className="card mb-4 grid gap-2 ring-2 ring-teal-600" aria-label="مصادر إضافة الكتب">
      <h2 className="font-bold">من أين تضيف الكتاب؟</h2>
      <button className="btn-primary justify-start" onClick={onFile}>📄 ملف PDF من جهازي</button>
      <Link className="btn-ghost justify-start" to="/archive">🏛️ أرشيف الإنترنت (تنزيل PDF إلى التطبيق)</Link>
      <Link className="btn-ghost justify-start" to="/ketab">📚 جامع الكتب الإسلامية (متابعة القراءة على الموقع)</Link>
      <Link className="btn-ghost justify-start" to="/sites">🌐 المواقع المرجعية (نزّل الـPDF ثم استورده)</Link>
      <button className="btn-ghost justify-start" aria-expanded={link} onClick={() => setLink((v) => !v)}>🔗 كتاب على موقع آخر (برابط)</button>
      {link && (
        <div className="grid gap-2">
          <input className="input" placeholder="اسم الكتاب" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="اسم الكتاب" />
          <input className="input" dir="ltr" placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} aria-label="رابط الكتاب" />
          {err && <p className="text-sm text-rose-600" role="alert">{err}</p>}
          <button className="btn-primary" onClick={addLink}>إضافة إلى «لم أبدأ بعد»</button>
        </div>
      )}
      <p className="text-xs leading-6 text-slate-500">ملفات PDF تُحفظ داخل التطبيق وتُقرأ بدون إنترنت مع التظليل والعلامات. كتب المواقع تُقرأ على موقعها ويحفظ التطبيق الصفحة التي وصلت إليها.</p>
    </section>
  );
}
