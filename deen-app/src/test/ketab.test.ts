import { afterEach, describe, expect, it, vi } from 'vitest';
import { bookIndex, readUrl, searchBooks, siteSearchUrl, saveRef, getRefs, removeRef } from '../lib/ketab';

// الشكل مأخوذ من أنواع ketab-online-sdk (ApiResponse / BookInfo / BookIndexEntry)
const books = { code: 200, status: true, data: [
  { id: 29423, title: '<em>رياض</em> الصالحين', authors: [{ id: 1, name: 'النووي' }], pages_count: 19, parts: [{ id: 5, name: 'الجزء 1' }], categories: [{ name: 'الحديث' }] },
  { id: 0, title: 'بلا رقم' },
], meta: { current_page: 1, last_page: 3, total: 41 } };
const index = { code: 200, status: true, data: [
  { id: 10, title: 'المقدمة', page: 1, title_level: 1, children: [{ id: 11, title: 'باب الإخلاص', page: 3, title_level: 2, children: [] }] },
] };

afterEach(() => vi.unstubAllGlobals());

describe('ketabonline', () => {
  it('يبحث في العناوين ويُنظّف الرد', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(books), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', f);
    const r = await searchBooks('رياض الصالحين');
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe('https://ketab-proxy.sabryelemenisy.workers.dev/api/v2/books?q=%D8%B1%D9%8A%D8%A7%D8%B6+%D8%A7%D9%84%D8%B5%D8%A7%D9%84%D8%AD%D9%8A%D9%86&page=1&limit=20');
    expect(r.books).toEqual([{ id: 29423, title: 'رياض الصالحين', authors: ['النووي'], pages: 19, parts: [{ id: 5, name: 'الجزء 1' }], category: 'الحديث' }]);
    expect(r.hasMore).toBe(true);
    expect(r.total).toBe(41);
  });
  it('يسطّح الفهرس ويبني روابط القراءة', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(index))));
    const x = await bookIndex(29423, 1);
    expect(x.map((e) => [e.title, e.level, e.page])).toEqual([['المقدمة', 1, 1], ['باب الإخلاص', 2, 3]]);
    expect(readUrl(29423, 1, 3, 11)).toBe('https://ketabonline.com/ar/books/29423/read?part=1&page=3&index=11');
    expect(siteSearchUrl('الصبر')).toBe('https://ketabonline.com/ar/search?q=%D8%A7%D9%84%D8%B5%D8%A8%D8%B1');
  });
  it('يميّز فشل الاتصال وأخطاء الموقع', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(searchBooks('x y')).rejects.toMatchObject({ kind: 'proxy' }) // الافتراضي يمر عبر الوسيط;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 500, status: false }))));
    await expect(searchBooks('x y')).rejects.toMatchObject({ kind: 'api' });
  });
  it('يحفظ المراجع دون تكرار', async () => {
    const r = { key: '1', bookId: 1, title: 'ك', url: 'https://ketabonline.com/ar/books/1' };
    expect(await saveRef(r)).toBe(true);
    expect(await saveRef(r)).toBe(false);
    expect((await getRefs()).length).toBe(1);
    await removeRef('1');
    expect(await getRefs()).toEqual([]);
  });
});
