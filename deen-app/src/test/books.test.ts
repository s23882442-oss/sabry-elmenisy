import { describe, expect, it, vi, afterEach } from 'vitest';
import { db } from '../db/db';
import { deleteBook, recordProgress, setStatus, statusOf } from '../lib/books';
import { searchArchive, pdfFiles, waybackAll, waybackLatest, fileUrl } from '../lib/archive';

afterEach(() => vi.unstubAllGlobals());

describe('رفوف الكتب', () => {
  it('تستنتج الحالة وتنتقل تلقائيًا إلى «أقرأ الآن»', async () => {
    const id = await db.books.add({ title: 'ت', totalPages: 10, lastPage: 1, addedAt: 1 });
    let b = (await db.books.get(id))!;
    expect(statusOf(b)).toBe('unread');
    await recordProgress(b, 3);
    b = (await db.books.get(id))!;
    expect(b.status).toBe('reading');
    expect(b.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await setStatus(b, 'done');
    b = (await db.books.get(id))!;
    expect(statusOf(b)).toBe('done');
    expect(b.finishedAt).toBeTruthy();
    await db.bookmarks.add({ bookId: id, page: 2 });
    await db.highlights.add({ bookId: id, page: 2, text: 'x', createdAt: 1, color: 'green', rects: [[0, 0, 0.1, 0.1]] });
    await deleteBook(id);
    expect(await db.bookmarks.where('bookId').equals(id).count()).toBe(0);
    expect(await db.highlights.where('bookId').equals(id).count()).toBe(0);
  });
  it('الكتب القديمة بلا حالة', () => {
    expect(statusOf({ title: '', totalPages: 5, lastPage: 5, addedAt: 0 })).toBe('done');
    expect(statusOf({ title: '', totalPages: 5, lastPage: 3, addedAt: 0 })).toBe('reading');
  });
});

describe('أرشيف الإنترنت', () => {
  it('يبني طلب البحث ويقرأ النتائج', async () => {
    const f = vi.fn(async (_u: string) => new Response(JSON.stringify({ response: { numFound: 30, docs: [{ identifier: 'abc', title: 'كتاب', creator: ['أ', 'ب'], downloads: 5 }] } })));
    vi.stubGlobal('fetch', f);
    const r = await searchArchive('رياض الصالحين', 1, true);
    const u = new URL(f.mock.calls.at(-1)![0]);
    expect(u.searchParams.get('q')).toContain('mediatype:texts');
    expect(u.searchParams.get('q')).toContain('language:ara');
    expect(r.items[0]).toMatchObject({ id: 'abc', title: 'كتاب', creator: 'أ، ب' });
    expect(r.hasMore).toBe(true);
  });
  it('يرتّب ملفات PDF: الأصلية أولًا', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ files: [
      { name: 'a_text.pdf', source: 'derivative', size: '900' }, { name: 'b.pdf', source: 'original', size: '100' }, { name: 'c.txt' },
    ] })));
    expect((await pdfFiles('x')).map((f) => f.name)).toEqual(['b.pdf', 'a_text.pdf']);
  });
  it('روابط Wayback والتنزيل', () => {
    expect(waybackLatest('https://dorar.net')).toBe('https://web.archive.org/web/https://dorar.net');
    expect(waybackAll('https://dorar.net')).toBe('https://web.archive.org/web/*/dorar.net*');
    expect(fileUrl('id 1', 'dir/ملف.pdf')).toBe('https://archive.org/download/id%201/dir/%D9%85%D9%84%D9%81.pdf');
  });
});
