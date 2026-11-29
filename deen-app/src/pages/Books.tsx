import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db } from '../db/db';
import { arNum } from '../lib/date';

export default function Books() {
  const books = useLiveQuery(() => db.books.orderBy('addedAt').reverse().toArray(), [], []);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function importPdf(f: File) {
    setBusy(true);
    try {
      const { openPdf, makeCover } = await import('../lib/pdf');
      const doc = await openPdf(f);
      const cover = await makeCover(doc).catch(() => undefined);
      await db.books.add({ title: f.name.replace(/\.pdf$/i, ''), blob: f, cover, totalPages: doc.numPages, lastPage: 1, addedAt: Date.now() });
      doc.destroy();
    } catch (e) { alert(`تعذّر فتح الملف: ${e instanceof Error ? e.message : e}`); }
    setBusy(false);
  }

  return (
    <Page title="الكتب" back actions={<button className="btn-primary !min-h-10" onClick={() => ref.current?.click()} disabled={busy}><Icon name="plus" />{busy ? 'جارٍ...' : 'استيراد PDF'}</button>}>
      <input ref={ref} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importPdf(f); e.target.value = ''; }} />
      {books.length === 0 ? (
        <Empty title="مكتبتك فارغة" hint="استورد كتب PDF من جهازك، وستُحفظ داخل التطبيق للقراءة بدون إنترنت.">
          <button className="btn-primary mt-2" onClick={() => ref.current?.click()}>استيراد أول كتاب</button>
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {books.map((b) => {
            const pct = Math.round((b.lastPage / Math.max(1, b.totalPages)) * 100);
            return (
              <li key={b.id} className="card !p-2">
                <Link to={`/books/${b.id}`} className="block">
                  {b.cover ? <img src={b.cover} alt="" className="mb-2 aspect-[3/4] w-full rounded-lg object-cover object-top" /> : <div className="mb-2 flex aspect-[3/4] items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-800">📖</div>}
                  <p className="line-clamp-2 text-sm font-bold">{b.title}</p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800"><div className="h-full bg-teal-600" style={{ width: `${pct}%` }} /></div>
                  <p className="text-xs text-slate-500">{arNum(pct)}٪ · صفحة {arNum(b.lastPage)} من {arNum(b.totalPages)}</p>
                </Link>
                <div className="mt-1 flex justify-end gap-1">
                  <button className="p-1 text-slate-500" aria-label="إعادة تسمية" onClick={() => { const t = prompt('اسم الكتاب', b.title); if (t?.trim()) db.books.update(b.id!, { title: t.trim() }); }}><Icon name="edit" className="h-4 w-4" /></button>
                  <button className="p-1 text-rose-600" aria-label="حذف" onClick={async () => { if (confirm('حذف الكتاب وعلاماته؟')) { await db.bookmarks.where('bookId').equals(b.id!).delete(); await db.highlights.where('bookId').equals(b.id!).delete(); await db.books.delete(b.id!); } }}><Icon name="trash" className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
