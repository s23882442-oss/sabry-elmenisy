import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db, type MediaItem } from '../db/db';
import { fmtTime, youtubeInfo, youtubeTitle } from '../lib/youtube';

export const STATUS_AR: Record<MediaItem['status'], string> = { todo: 'للمشاهدة/الاستماع', listening: 'جارٍ', done: 'انتهيت' };
export const TYPE_AR: Record<MediaItem['type'], string> = { video: '🎬 فيديو', podcast: '🎧 بودكاست' };
const blank = { url: '', title: '', type: 'video' as MediaItem['type'], series: '' };

export function safeUrl(u: string): string | null {
  try { const x = new URL(u.trim()); return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : null; } catch { return null; }
}

export default function Media() {
  const all = useLiveQuery(() => db.media.orderBy('addedAt').reverse().toArray(), [], [] as MediaItem[]);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<MediaItem['status'] | ''>('');
  const [type, setType] = useState<MediaItem['type'] | ''>('');
  const [saving, setSaving] = useState(false);
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  // رابط مُشارك من تطبيق آخر (غير يوتيوب): افتح النموذج جاهزًا
  useEffect(() => {
    const add = sp.get('add');
    if (add) { setForm({ ...blank, url: add, title: sp.get('title') ?? '' }); setSp({}, { replace: true }); }
  }, [sp, setSp]);
  const s = q.trim();
  const shown = all.filter((m) => (!status || m.status === status) && (!type || m.type === type) && (!s || m.title.includes(s) || (m.series ?? '').includes(s) || (m.note ?? '').includes(s)));
  const groups = new Map<string, MediaItem[]>();
  for (const m of shown) { const k = m.series || ''; groups.set(k, [...(groups.get(k) ?? []), m]); }
  const series = [...new Set(all.map((m) => m.series).filter(Boolean))] as string[];

  async function save() {
    if (!form) return;
    const url = safeUrl(form.url);
    if (!url) return alert('الرابط غير صحيح. يجب أن يبدأ بـ https://');
    const yt = youtubeInfo(url);
    setSaving(true);
    const title = form.title.trim() || (yt ? await youtubeTitle(url) : '') || url;
    const id = await db.media.add({ url, title, type: yt ? 'video' : form.type, series: form.series.trim() || undefined, status: 'todo', addedAt: Date.now() });
    setSaving(false); setForm(null);
    if (yt) nav(`/media/${id}`);
  }

  return (
    <Page title="فيديوهات وبودكاست" back actions={<button className="btn-primary !min-h-10" aria-label="إضافة رابط" onClick={() => setForm(blank)}><Icon name="plus" /></button>}>
      {form && (
        <form className="card mb-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div><label className="label" htmlFor="mu">الرابط</label><input id="mu" className="input" dir="ltr" inputMode="url" placeholder="https://youtube.com/..." value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></div>
          {youtubeInfo(form.url) && <p className="-mt-1 text-xs text-teal-700 dark:text-teal-400">▶ فيديو يوتيوب: سيُشغَّل داخل التطبيق{form.title ? '' : '، والعنوان يُجلب تلقائيًا'}</p>}
          <div><label className="label" htmlFor="mt">العنوان</label><input id="mt" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label" htmlFor="mty">النوع</label><select id="mty" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MediaItem['type'] })}><option value="video">فيديو</option><option value="podcast">بودكاست</option></select></div>
            <div><label className="label" htmlFor="ms">السلسلة (اختياري)</label><input id="ms" list="series" className="input" value={form.series} onChange={(e) => setForm({ ...form, series: e.target.value })} /><datalist id="series">{series.map((x) => <option key={x} value={x} />)}</datalist></div>
          </div>
          <div className="flex gap-2"><button className="btn-primary flex-1" disabled={saving}>{saving ? 'جارٍ الحفظ...' : 'حفظ'}</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>إلغاء</button></div>
        </form>
      )}
      <input className="input mb-3" placeholder="ابحث بالعنوان أو السلسلة أو الملاحظات" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={`chip ${!type ? 'chip-on' : ''}`} onClick={() => setType('')}>الكل</button>
        {(['video', 'podcast'] as const).map((k) => <button key={k} className={`chip ${type === k ? 'chip-on' : ''}`} onClick={() => setType(type === k ? '' : k)}>{TYPE_AR[k]}</button>)}
        <span className="w-full" />
        {(Object.keys(STATUS_AR) as MediaItem['status'][]).map((k) => <button key={k} className={`chip ${status === k ? 'chip-on' : ''}`} onClick={() => setStatus(status === k ? '' : k)}>{STATUS_AR[k]}</button>)}
      </div>
      {shown.length === 0 ? <Empty title={all.length ? 'لا نتائج' : 'لا توجد روابط بعد'} hint={all.length ? undefined : 'احفظ روابط الدروس والبودكاست مع ملاحظاتك. فيديوهات يوتيوب تُشغَّل داخل التطبيق، ويمكنك مشاركتها مباشرة من تطبيق يوتيوب ← «ديني اليومي».'} /> : (
        [...groups.entries()].map(([g, items]) => (
          <section key={g} className="mb-4">
            {g && <h2 className="mb-2 font-bold">📂 {g}</h2>}
            <ul className="grid gap-2">
              {items.map((m) => (
                <li key={m.id} className="card flex items-center gap-2 !p-3">
                  <Link to={`/media/${m.id}`} className="flex-1">
                    <p className="font-bold">{m.title}</p>
                    <p className="text-xs text-slate-500">{youtubeInfo(m.url) ? '▶ يوتيوب' : TYPE_AR[m.type]} · {STATUS_AR[m.status]}{m.pos ? ` · توقفت عند ${fmtTime(m.pos)}` : ''}</p>
                  </Link>
                  {youtubeInfo(m.url)
                    ? <Link to={`/media/${m.id}`} className="btn-ghost !min-h-10 !px-3" aria-label="تشغيل"><Icon name="play" className="h-5 w-5" /></Link>
                    : <a href={m.url} target="_blank" rel="noreferrer" className="btn-ghost !min-h-10 !px-3" aria-label="تشغيل"><Icon name="external" className="h-5 w-5" /></a>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </Page>
  );
}
