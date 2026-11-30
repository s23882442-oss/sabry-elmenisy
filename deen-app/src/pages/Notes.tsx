import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db } from '../db/db';
import { arDate } from '../lib/date';

export default function Notes() {
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().toArray(), [], []);
  const tags = [...new Set(notes.flatMap((n) => n.tags))];
  const s = q.trim();
  const shown = notes
    .filter((n) => (!tag || n.tags.includes(tag)) && (!s || n.title.includes(s) || n.body.includes(s) || n.tags.some((t) => t.includes(s))))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return (
    <Page title="الملاحظات" back actions={<Link to="/notes/new" className="btn-primary !min-h-10" aria-label="ملاحظة جديدة"><Icon name="plus" /></Link>}>
      <input className="input mb-3" placeholder="ابحث في الملاحظات..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          <button className={`chip ${!tag ? 'chip-on' : ''}`} onClick={() => setTag('')}>الكل</button>
          {tags.map((t) => <button key={t} className={`chip ${tag === t ? 'chip-on' : ''}`} onClick={() => setTag(t)}>#{t}</button>)}
        </div>
      )}
      {shown.length === 0 ? (
        <Empty title={notes.length ? 'لا نتائج' : 'لا توجد ملاحظات بعد'} hint={notes.length ? 'جرّب كلمة أخرى' : 'اكتب أول ملاحظة'}>
          {!notes.length && <Link to="/notes/new" className="btn-primary mt-2">ملاحظة جديدة</Link>}
        </Empty>
      ) : (
        <ul className="grid gap-3">
          {shown.map((n) => (
            <li key={n.id}>
              <Link to={`/notes/${n.id}`} className="card block">
                <p className="flex items-center gap-2 font-bold">{n.pinned && <Icon name="pin" className="h-4 w-4 text-amber-500" />}{n.title || 'بدون عنوان'}</p>
                <p className="line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">{arDate(new Date(n.updatedAt), { day: 'numeric', month: 'short', year: 'numeric' })} {n.tags.map((t) => ` #${t}`)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
