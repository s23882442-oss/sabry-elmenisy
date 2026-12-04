/**
 * «جامع الكتب الإسلامية» (ketabonline.com) كمرجع:
 * - البحث في عناوين الكتب يتم داخل التطبيق عبر واجهة الموقع العامة (backend.ketabonline.com/api/v2)
 * - البحث في نصوص الكتب يفتح صفحة البحث على الموقع نفسه
 * التطبيق لا ينسخ محتوى الكتب ولا يخزّنه؛ يحفظ فقط روابط المراجع التي تختارها.
 * يحتاج إنترنت، ويُرسل نص البحث إلى الموقع.
 */
import { getSetting, setSetting } from '../db/db';

export const KETAB_SITE = 'https://ketabonline.com/ar';
const API = 'https://backend.ketabonline.com/api/v2';

export interface KetabBook { id: number; title: string; authors: string[]; pages?: number; parts: { id?: number; name: string }[]; category?: string }
export interface KetabIndexEntry { id: number; title: string; page: number; level: number; partName?: string }
export interface KetabRef { key: string; bookId: number; title: string; author?: string; chapter?: string; url: string; note?: string; savedAt: number }

export const bookUrl = (id: number) => `${KETAB_SITE}/books/${id}`;
export const readUrl = (id: number, part: number, page: number, index?: number) =>
  `${KETAB_SITE}/books/${id}/read?part=${part}&page=${page}${index ? `&index=${index}` : ''}`;
export const siteSearchUrl = (q: string) => `${KETAB_SITE}/search?q=${encodeURIComponent(q)}`;

const strip = (s: unknown) => String(s ?? '').replace(/<[^>]*>/g, '').trim();

export class KetabError extends Error {
  constructor(public kind: 'offline' | 'network' | 'api', msg: string) { super(msg); }
}

async function get(path: string, params: Record<string, string | number>) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new KetabError('offline', 'لا يوجد اتصال بالإنترنت');
  const u = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  let r: Response;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15000);
    r = await fetch(u, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    clearTimeout(t);
  } catch {
    throw new KetabError('network', 'تعذّر الاتصال بموقع جامع الكتب الإسلامية');
  }
  let j: { code?: number; data?: unknown; meta?: { last_page?: number; current_page?: number; total?: number } };
  try { j = await r.json(); } catch { throw new KetabError('api', 'رد غير متوقع من الموقع'); }
  if (!r.ok || (j.code && j.code !== 200)) throw new KetabError('api', `رد الموقع برمز ${j.code ?? r.status}`);
  return j;
}

export function parseBook(b: Record<string, unknown>): KetabBook {
  const authors = Array.isArray(b.authors) ? (b.authors as Record<string, unknown>[]).map((a) => strip(a.name ?? a.long_name)).filter(Boolean) : [];
  const parts = Array.isArray(b.parts) ? (b.parts as Record<string, unknown>[]).map((p) => ({ id: Number(p.id) || undefined, name: strip(p.name) })) : [];
  const cats = Array.isArray(b.categories) ? (b.categories as Record<string, unknown>[]).map((c) => strip(c.name)).filter(Boolean) : [];
  return { id: Number(b.id), title: strip(b.title), authors, pages: Number(b.pages_count) || undefined, parts, category: cats[0] };
}

/** بحث في عناوين الكتب */
export async function searchBooks(q: string, page = 1, limit = 20) {
  const j = await get('books', { q, page, limit });
  const books = (Array.isArray(j.data) ? j.data : []).map((b) => parseBook(b as Record<string, unknown>)).filter((b) => b.id && b.title);
  const last = j.meta?.last_page;
  return { books, total: j.meta?.total, hasMore: last ? page < last : books.length === limit };
}

/** فهرس الكتاب (مسطّح مع مستوى العنوان) لجزء معيّن */
export async function bookIndex(id: number, part = 1): Promise<KetabIndexEntry[]> {
  const j = await get(`books/${id}/index`, { is_recursive: 1, part });
  const out: KetabIndexEntry[] = [];
  const walk = (xs: unknown, level: number) => {
    if (!Array.isArray(xs)) return;
    for (const x of xs as Record<string, unknown>[]) {
      out.push({ id: Number(x.id), title: strip(x.title), page: Number(x.page) || 1, level: Number(x.title_level) || level, partName: strip(x.part_name) || undefined });
      walk(x.children, level + 1);
    }
  };
  walk(j.data, 1);
  return out;
}

export const getRefs = () => getSetting<KetabRef[]>('ketabRefs', []);
export async function saveRef(r: Omit<KetabRef, 'savedAt'>) {
  const refs = await getRefs();
  if (refs.some((x) => x.key === r.key)) return false;
  await setSetting('ketabRefs', [{ ...r, savedAt: Date.now() }, ...refs]);
  return true;
}
export async function updateRef(key: string, patch: Partial<KetabRef>) {
  await setSetting('ketabRefs', (await getRefs()).map((x) => (x.key === key ? { ...x, ...patch } : x)));
}
export async function removeRef(key: string) {
  await setSetting('ketabRefs', (await getRefs()).filter((x) => x.key !== key));
}
export const refText = (r: KetabRef) => `${r.title}${r.author ? ` — ${r.author}` : ''}${r.chapter ? ` — ${r.chapter}` : ''}\n${r.url}`;
