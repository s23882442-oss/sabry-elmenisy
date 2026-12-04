import { db } from '../db/db';
import { firstUrl, youtubeInfo, youtubeTitle } from './youtube';

/**
 * المشاركة من تطبيق آخر (Web Share Target): يصل الرابط في عنوان الصفحة ?title=&text=&url=
 * فيديو يوتيوب يُحفظ ويُفتح مباشرة داخل التطبيق؛ وغيره يفتح نموذج الإضافة جاهزًا.
 * يعيد المسار الذي يجب الانتقال إليه، أو null إن لم تكن هناك مشاركة.
 */
export async function takeShare(loc: Location = location): Promise<string | null> {
  const q = new URLSearchParams(loc.search);
  if (!q.has('url') && !q.has('text') && !q.has('title')) return null;
  history.replaceState(null, '', loc.pathname + loc.hash); // لا تُعاد المعالجة عند التحديث
  const title = (q.get('title') ?? '').trim();
  const url = firstUrl(q.get('url'), q.get('text'), title);
  if (!url) return '/media';
  const yt = youtubeInfo(url);
  if (!yt) return `/media?${new URLSearchParams({ add: url, title })}`;
  // نفس الفيديو محفوظ من قبل؟ افتحه
  const all = await db.media.toArray();
  const same = all.find((m) => { const o = youtubeInfo(m.url); return o && o.id === yt.id && o.list === yt.list; });
  if (same) return `/media/${same.id}`;
  const name = (title && !/^https?:/.test(title) ? title : '') || (await youtubeTitle(url)) || url;
  const id = await db.media.add({ url, title: name, type: 'video', status: 'todo', addedAt: Date.now() });
  return `/media/${id}`;
}
