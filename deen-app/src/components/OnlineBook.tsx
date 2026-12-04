import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Icon from './Icon';
import { db, type Book, type BookStatus } from '../db/db';
import { arNum } from '../lib/date';
import { STATUS_AR, STATUS_ICON, deleteBook, pct, recordProgress, setStatus, statusOf } from '../lib/books';
import { readUrl } from '../lib/ketab';
import { itemUrl } from '../lib/archive';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
const SRC_AR = { ketab: 'جامع الكتب الإسلامية', archive: 'أرشيف الإنترنت', link: 'رابط', file: 'ملف' } as const;

/** متابعة قراءة كتاب على موقع خارجي: الصفحة الحالية، رابط المتابعة، والحالة */
export default function OnlineBook({ book }: { book: Book }) {
  const nav = useNavigate();
  const bookmarks = useLiveQuery(() => db.bookmarks.where('bookId').equals(book.id!).sortBy('page'), [book.id], []);
  const [p, setP] = useState(String(book.lastPage || 1));
  const status = statusOf(book);
  const page = Math.max(1, Number(p) || 1);

  const link = book.source === 'ketab' && book.ketabId ? readUrl(book.ketabId, book.ketabPart || 1, book.lastPage || 1)
    : book.source === 'archive' && book.sourceUrl && !/^https?:/.test(book.sourceUrl) ? `${itemUrl(book.sourceUrl)}/page/n${Math.max(0, (book.lastPage || 1) - 1)}`
    : book.sourceUrl;

  async function save(n = page) {
    await recordProgress(book, n);
    if (book.totalPages && n > book.totalPages) await db.books.update(book.id!, { totalPages: n });
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-[max(env(safe-area-inset-top),1rem)]">
      <div className="mb-4 flex items-center gap-2">
        <button className="btn-ghost !min-h-10 !px-2" onClick={() => nav(-1)} aria-label="رجوع"><Icon name="back" /></button>
        <h1 className="flex-1 truncate text-xl font-bold">{book.title}</h1>
      </div>

      <section className="card mb-3 grid gap-3">
        <div className="flex items-start gap-3">
          {book.cover ? <img src={book.cover} alt="" className="h-28 w-20 rounded-lg object-cover" /> : <div className="flex h-28 w-20 items-center justify-center rounded-lg bg-teal-50 text-3xl dark:bg-teal-950/40">🌐</div>}
          <div className="min-w-0 flex-1 text-sm leading-7">
            {book.author && <p>المؤلف: <b>{book.author}</b></p>}
            <p className="text-slate-500">المصدر: {SRC_AR[book.source ?? 'link']}{book.ketabPart ? ` · الجزء ${arNum(book.ketabPart)}` : ''}</p>
            <p>{STATUS_ICON[status]} {STATUS_AR[status]}{book.totalPages ? ` · ${arNum(pct(book))}٪` : ''}</p>
            {book.startedAt && <p className="text-xs text-slate-500">بدأت: {book.startedAt}{book.finishedAt ? ` · أنهيت: ${book.finishedAt}` : ''}</p>}
          </div>
        </div>
        {link && <a className="btn-primary w-full" href={link} {...ext}>{status === 'unread' ? 'ابدأ القراءة على الموقع ↗' : `تابع القراءة من صفحة ${arNum(book.lastPage || 1)} ↗`}</a>}
        <p className="text-xs leading-6 text-slate-500">الكتاب يُقرأ على موقعه (يحتاج إنترنت). سجّل هنا الصفحة التي وصلت إليها ليحفظ التطبيق تقدّمك.</p>
      </section>

      <section className="card mb-3">
        <h2 className="mb-2 font-bold">وصلت إلى صفحة</h2>
        <div className="flex items-center gap-2">
          <button className="btn-ghost !px-4" aria-label="أنقص صفحة" onClick={() => setP(String(Math.max(1, page - 1)))}>−</button>
          <input className="input text-center" inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))} aria-label="رقم الصفحة" />
          <button className="btn-ghost !px-4" aria-label="زد صفحة" onClick={() => setP(String(page + 1))}>+</button>
          <button className="btn-primary" onClick={() => save()}>حفظ</button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">عدد صفحات الكتاب (اختياري)
          <input className="input !w-28 text-center" inputMode="numeric" defaultValue={book.totalPages || ''} onBlur={(e) => db.books.update(book.id!, { totalPages: Number(e.target.value) || 0 })} aria-label="عدد صفحات الكتاب" />
        </label>
        <button className="btn-ghost mt-3 w-full" onClick={async () => { await db.bookmarks.add({ bookId: book.id!, page, label: prompt('اسم العلامة (اختياري)', '')?.trim() || undefined }); }}>🔖 علامة على صفحة {arNum(page)}</button>
        {bookmarks.length > 0 && (
          <ul className="mt-2 grid gap-1 text-sm">
            {bookmarks.map((b) => (
              <li key={b.id} className="flex items-center gap-2">
                <button className="chip flex-1 justify-between" onClick={() => setP(String(b.page))}><span>🔖 صفحة {arNum(b.page)}</span><span className="truncate">{b.label}</span></button>
                <button className="p-2 text-rose-600" aria-label={`حذف علامة صفحة ${b.page}`} onClick={() => db.bookmarks.delete(b.id!)}><Icon name="trash" className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StatusPicker book={book} />
      <button className="btn-danger mt-3 w-full" onClick={async () => { if (confirm('إزالة الكتاب من مكتبتك؟')) { await deleteBook(book.id!); nav('/books', { replace: true }); } }}>إزالة من المكتبة</button>
    </div>
  );
}

export function StatusPicker({ book, compact }: { book: Book; compact?: boolean }) {
  const s = statusOf(book);
  return (
    <div className={compact ? 'flex gap-1' : 'card grid grid-cols-3 gap-2'} role="radiogroup" aria-label="حالة القراءة">
      {(['unread', 'reading', 'done'] as BookStatus[]).map((k) => (
        <button key={k} role="radio" aria-checked={s === k} className={`chip justify-center ${s === k ? 'chip-on' : ''}`} onClick={() => setStatus(book, k)}>
          {STATUS_ICON[k]} {STATUS_AR[k]}
        </button>
      ))}
    </div>
  );
}
