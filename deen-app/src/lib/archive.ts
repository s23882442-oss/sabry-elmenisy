/**
 * أرشيف الإنترنت (archive.org): البحث في الكتب واستيراد ملفات PDF منها، وروابط Wayback للمواقع.
 * يحتاج إنترنت ويُرسَل نص البحث إلى archive.org.
 */
const AS = 'https://archive.org/advancedsearch.php';

export interface IaItem { id: string; title: string; creator?: string; year?: string; downloads?: number; language?: string }
export interface IaFile { name: string; size?: number; format?: string }

export const itemUrl = (id: string) => `https://archive.org/details/${encodeURIComponent(id)}`;
export const thumbUrl = (id: string) => `https://archive.org/services/img/${encodeURIComponent(id)}`;
export const fileUrl = (id: string, name: string) => `https://archive.org/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;
/** أحدث نسخة محفوظة من الموقع، وكل النسخ */
export const waybackLatest = (url: string) => `https://web.archive.org/web/${url}`;
export const waybackAll = (url: string) => `https://web.archive.org/web/*/${url.replace(/^https?:\/\//, '')}*`;

const one = (v: unknown) => (Array.isArray(v) ? v.filter(Boolean).join('، ') : v == null ? undefined : String(v));

export class IaError extends Error { constructor(public kind: 'offline' | 'network' | 'nopdf' | 'big', m: string) { super(m); } }

async function getJson(u: string) {
  if (navigator.onLine === false) throw new IaError('offline', 'لا يوجد اتصال بالإنترنت');
  let r: Response;
  try { r = await fetch(u); } catch { throw new IaError('network', 'تعذّر الاتصال بأرشيف الإنترنت'); }
  if (!r.ok) throw new IaError('network', `رد أرشيف الإنترنت برمز ${r.status}`);
  return r.json();
}

/** بحث في الكتب (mediatype:texts)، مع خيار قصره على العربية */
export async function searchArchive(q: string, page = 1, arabicOnly = true, rows = 24) {
  let query = `(${q}) AND mediatype:texts`;
  if (arabicOnly) query += ' AND (language:ara OR language:arabic OR language:Arabic OR language:العربية)';
  const u = new URL(AS);
  u.searchParams.set('q', query);
  for (const f of ['identifier', 'title', 'creator', 'year', 'downloads', 'language']) u.searchParams.append('fl[]', f);
  u.searchParams.set('sort[]', 'downloads desc');
  u.searchParams.set('rows', String(rows));
  u.searchParams.set('page', String(page));
  u.searchParams.set('output', 'json');
  const j = await getJson(u.toString());
  const docs = (j?.response?.docs ?? []) as Record<string, unknown>[];
  const total = Number(j?.response?.numFound) || 0;
  return {
    total, hasMore: page * rows < total,
    items: docs.map((d) => ({ id: String(d.identifier), title: one(d.title) ?? String(d.identifier), creator: one(d.creator), year: one(d.year), downloads: Number(d.downloads) || undefined, language: one(d.language) })) as IaItem[],
  };
}

/** ملفات PDF في العنصر: الأصلية أولًا ثم الأكبر */
export async function pdfFiles(id: string): Promise<IaFile[]> {
  const j = await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  const files = ((j?.files ?? []) as Record<string, unknown>[])
    .filter((f) => /\.pdf$/i.test(String(f.name)))
    .map((f) => ({ name: String(f.name), size: Number(f.size) || undefined, format: f.format ? String(f.format) : undefined, original: f.source === 'original' }));
  files.sort((a, b) => Number(b.original) - Number(a.original) || (b.size ?? 0) - (a.size ?? 0));
  return files.map(({ name, size, format }) => ({ name, size, format }));
}

export const MAX_PDF = 300 * 1024 * 1024;

/** تنزيل ملف مع نسبة التقدّم */
export async function download(url: string, onProgress?: (done: number, total?: number) => void, signal?: AbortSignal): Promise<Blob> {
  if (navigator.onLine === false) throw new IaError('offline', 'لا يوجد اتصال بالإنترنت');
  let r: Response;
  try { r = await fetch(url, { signal }); } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new IaError('network', 'تعذّر تنزيل الملف من داخل التطبيق');
  }
  if (!r.ok) throw new IaError('network', `تعذّر التنزيل (رمز ${r.status})`);
  const total = Number(r.headers.get('content-length')) || undefined;
  if (total && total > MAX_PDF) throw new IaError('big', 'الملف أكبر من ٣٠٠ ميجا');
  if (!r.body) return r.blob();
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let done = 0;
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    chunks.push(value); done += value.length;
    onProgress?.(done, total);
  }
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export const mb = (n?: number) => (n ? `${(n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1)} م.ب` : '');
