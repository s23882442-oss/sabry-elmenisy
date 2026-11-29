import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import Icon from '../components/Icon';
import QuoteForm from '../components/QuoteForm';
import { db, type MediaItem } from '../db/db';
import { STATUS_AR, TYPE_AR, safeUrl } from './Media';

export default function MediaDetail() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const m = useLiveQuery(() => db.media.get(id), [id]);
  const quotes = useLiveQuery(() => db.quotes.where('sourceType').equals('media').filter((q) => q.sourceId === id).toArray(), [id], []);
  const [note, setNote] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [edit, setEdit] = useState(false);
  if (!m) return null;
  const upd = (p: Partial<MediaItem>) => db.media.update(id, p);

  return (
    <Page title={m.title} back>
      <div className="card mb-3">
        {edit ? (
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const url = safeUrl(String(f.get('url'))); if (!url) return alert('الرابط غير صحيح'); upd({ url, title: String(f.get('title')).trim() || url, series: String(f.get('series')).trim() || undefined, type: f.get('type') as MediaItem['type'] }); setEdit(false); }}>
            <input name="title" className="input" defaultValue={m.title} aria-label="العنوان" />
            <input name="url" className="input" dir="ltr" defaultValue={m.url} aria-label="الرابط" />
            <input name="series" className="input" defaultValue={m.series} placeholder="السلسلة" aria-label="السلسلة" />
            <select name="type" className="input" defaultValue={m.type} aria-label="النوع"><option value="video">فيديو</option><option value="podcast">بودكاست</option></select>
            <button className="btn-primary">حفظ</button>
          </form>
        ) : (
          <>
            <p className="text-sm text-slate-500">{TYPE_AR[m.type]}{m.series ? ` · ${m.series}` : ''}</p>
            <p className="break-all text-xs text-slate-400" dir="ltr">{m.url}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={m.url} target="_blank" rel="noreferrer" className="btn-primary" onClick={() => m.status === 'todo' && upd({ status: 'listening' })}><Icon name="play" />تشغيل</a>
              <button className="btn-ghost" onClick={() => setEdit(true)}><Icon name="edit" />تعديل</button>
            </div>
          </>
        )}
        <div className="mt-3 grid grid-cols-3 gap-1">
          {(Object.keys(STATUS_AR) as MediaItem['status'][]).map((k) => <button key={k} className={`chip justify-center ${m.status === k ? 'chip-on' : ''}`} onClick={() => upd({ status: k })}>{STATUS_AR[k]}</button>)}
        </div>
      </div>

      <div className="card mb-3">
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">ملاحظاتي</h2>{note === null && <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => setNote(m.note ?? '')}>تعديل</button>}</div>
        {note === null ? <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">{m.note || 'لا توجد ملاحظات بعد.'}</p> : (
          <>
            <textarea className="input min-h-32" value={note} onChange={(e) => setNote(e.target.value)} aria-label="الملاحظات" />
            <button className="btn-primary mt-2 w-full" onClick={async () => { await upd({ note }); setNote(null); }}>حفظ الملاحظات</button>
          </>
        )}
      </div>

      <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">اقتباسات</h2><button className="btn-primary !min-h-10" onClick={() => setQuoting(true)}><Icon name="plus" />اقتباس</button></div>
      {quoting && <div className="mb-3"><QuoteForm sourceType="media" sourceId={id} sourceLabel={m.title} locatorLabel="التوقيت (مثال 12:45)" onDone={() => setQuoting(false)} /></div>}
      <ul className="grid gap-2">
        {quotes.map((q) => <li key={q.id} className="card !p-3"><p>«{q.text}»</p>{q.locator && <p className="text-xs text-slate-500" dir="ltr" style={{ textAlign: 'right' }}>⏱ {q.locator}</p>}</li>)}
        {!quotes.length && !quoting && <li className="text-sm text-slate-500">لا توجد اقتباسات. أضف ما سمعته مع توقيته.</li>}
      </ul>
      <button className="btn-danger mt-6 w-full" onClick={async () => { if (confirm('حذف هذا العنصر؟')) { await db.media.delete(id); nav('/media', { replace: true }); } }}>حذف</button>
    </Page>
  );
}
