import { db, type Book, type BookStatus } from '../db/db';
import { ymd } from './date';

export const STATUS_AR: Record<BookStatus, string> = { reading: 'أقرأ الآن', unread: 'لم أبدأ بعد', done: 'قرأته' };
export const STATUS_ICON: Record<BookStatus, string> = { reading: '📖', unread: '📚', done: '✅' };

/** الحالة الفعلية: الكتب القديمة بلا حالة تُستنتج من آخر صفحة */
export function statusOf(b: Book): BookStatus {
  if (b.status) return b.status;
  if (b.totalPages > 0 && b.lastPage >= b.totalPages) return 'done';
  return b.lastPage > 1 ? 'reading' : 'unread';
}

export function setStatus(b: Book, status: BookStatus) {
  const today = ymd();
  const patch: Partial<Book> = { status };
  if (status === 'reading' && !b.startedAt) patch.startedAt = today;
  if (status === 'done') { patch.finishedAt = today; if (!b.startedAt) patch.startedAt = today; }
  if (status !== 'done') patch.finishedAt = undefined;
  if (status === 'unread') patch.startedAt = undefined;
  return db.books.update(b.id!, patch);
}

/** عند تقليب الصفحات: يبدأ «أقرأ الآن» تلقائيًا */
export async function recordProgress(b: Book, page: number) {
  const patch: Partial<Book> = { lastPage: page, lastOpenedAt: Date.now() };
  if (statusOf(b) === 'unread' && page > 1) { patch.status = 'reading'; patch.startedAt = b.startedAt ?? ymd(); }
  await db.books.update(b.id!, patch);
}

export async function deleteBook(id: number) {
  await db.transaction('rw', db.books, db.bookmarks, db.highlights, async () => {
    await db.bookmarks.where('bookId').equals(id).delete();
    await db.highlights.where('bookId').equals(id).delete();
    await db.books.delete(id);
  });
}

/** استيراد ملف PDF (من الجهاز أو من أرشيف الإنترنت) */
export async function importPdfBlob(blob: Blob, title: string, extra: Partial<Book> = {}) {
  const { openPdf, makeCover } = await import('./pdf');
  const doc = await openPdf(blob);
  try {
    const cover = await makeCover(doc).catch(() => undefined);
    return await db.books.add({ title, blob, cover, totalPages: doc.numPages, lastPage: 1, addedAt: Date.now(), kind: 'pdf', status: 'unread', source: 'file', ...extra });
  } finally { doc.destroy(); }
}

export const pct = (b: Book) => Math.round((Math.min(b.lastPage, b.totalPages || b.lastPage) / Math.max(1, b.totalPages || 1)) * 100);
