import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import QuoteForm from '../components/QuoteForm';
import { db, type Quote, type QuoteSource } from '../db/db';
import { arDate } from '../lib/date';
import { copyText, shareText } from '../lib/share';

export const SOURCE_AR: Record<QuoteSource, string> = { book: 'كتاب', media: 'فيديو/بودكاست', seerah: 'السيرة', fiqh: 'الفقه', note: 'ملاحظة', other: 'أخرى' };
const LINK: Partial<Record<QuoteSource, (id: number) => string>> = { book: (id) => `/books/${id}`, media: (id) => `/media/${id}`, seerah: (id) => `/seerah/${id}`, fiqh: (id) => `/fiqh/${id}` };

export function formatQuote(q: Quote) {
  return `«${q.text}»\n— ${q.sourceLabel}${q.locator ? ` (${q.sourceType === 'book' ? 'ص ' : ''}${q.locator})` : ''}`;
}

export default function Quotes() {
  const all = useLiveQuery(() => db.quotes.orderBy('createdAt').reverse().toArray(), [], [] as Quote[]);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [type, setType] = useState<QuoteSource | ''>('');
  const [tag, setTag] = useState('');
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState('');
  const tags = [...new Set(all.flatMap((x) => x.tags))];
  const s = q.trim();
  const shown = all.filter((x) => (!type || x.sourceType === type) && (!tag || x.tags.includes(tag)) && (!s || x.text.includes(s) || x.sourceLabel.includes(s) || (x.note ?? '').includes(s)));
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 1800); };

  return (
    <Page title="الاقتباسات" back actions={<button className="btn-primary !min-h-10" aria-label="اقتباس جديد" onClick={() => setAdding(true)}><Icon name="plus" /></button>}>
      {toast && <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow">{toast}</p>}
      {adding && <div className="mb-3"><QuoteForm sourceType="other" sourceLabel="اقتباس عام" locatorLabel="المرجع (اختياري)" onDone={() => setAdding(false)} /></div>}
      <input className="input mb-3" placeholder="ابحث في الاقتباسات" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      <div className="mb-2 flex flex-wrap gap-2">
        <button className={`chip ${!type ? 'chip-on' : ''}`} onClick={() => setType('')}>كل المصادر</button>
        {(Object.keys(SOURCE_AR) as QuoteSource[]).map((k) => <button key={k} className={`chip ${type === k ? 'chip-on' : ''}`} onClick={() => setType(k)}>{SOURCE_AR[k]}</button>)}
      </div>
      {tags.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{tags.map((t) => <button key={t} className={`chip ${tag === t ? 'chip-on' : ''}`} onClick={() => setTag(tag === t ? '' : t)}>#{t}</button>)}</div>}
      {shown.length === 0 ? <Empty title={all.length ? 'لا نتائج' : 'لا توجد اقتباسات بعد'} hint={all.length ? undefined : 'احفظ اقتباسات من الكتب والفيديوهات والسيرة والفقه، وستظهر كلها هنا.'} /> : (
        <ul className="grid gap-3">
          {shown.map((x) => (
            <li key={x.id} className="card">
              <p className="whitespace-pre-wrap text-lg leading-loose">«{x.text}»</p>
              <p className="mt-2 text-sm text-slate-500">
                {SOURCE_AR[x.sourceType]} · {x.sourceId && LINK[x.sourceType] ? <Link className="underline" to={LINK[x.sourceType]!(x.sourceId)}>{x.sourceLabel}</Link> : x.sourceLabel}
                {x.locator && ` · ${x.sourceType === 'book' ? 'صفحة' : x.sourceType === 'media' ? 'الدقيقة' : ''} ${x.locator}`}
              </p>
              {x.note && <p className="mt-1 text-sm">💭 {x.note}</p>}
              <div className="mt-2 flex items-center gap-1">
                <span className="flex-1 text-xs text-slate-400">{arDate(new Date(x.createdAt), { day: 'numeric', month: 'short', year: 'numeric' })}{x.tags.map((t) => ` #${t}`)}</span>
                <button className="p-2 text-slate-500" aria-label="نسخ" onClick={async () => flash((await copyText(formatQuote(x))) ? 'تم النسخ ✓' : 'تعذّر النسخ')}><Icon name="copy" className="h-5 w-5" /></button>
                <button className="p-2 text-slate-500" aria-label="مشاركة" onClick={async () => { const r = await shareText(formatQuote(x)); if (r === 'copied') flash('تم النسخ ✓'); }}><Icon name="share" className="h-5 w-5" /></button>
                <button className="p-2 text-rose-600" aria-label="حذف" onClick={() => confirm('حذف الاقتباس؟') && db.quotes.delete(x.id!)}><Icon name="trash" className="h-5 w-5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
