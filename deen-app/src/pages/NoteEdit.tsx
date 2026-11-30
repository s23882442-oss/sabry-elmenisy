import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Page from '../components/Page';
import Icon from '../components/Icon';
import Markdown from '../components/Markdown';
import TagInput, { parseTags } from '../components/TagInput';
import { db } from '../db/db';

export default function NoteEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const isNew = id === 'new';
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [pinned, setPinned] = useState(false);
  const [preview, setPreview] = useState(false);
  const [loaded, setLoaded] = useState(isNew);

  useEffect(() => {
    if (isNew) return;
    db.notes.get(Number(id)).then((n) => {
      if (n) { setTitle(n.title); setBody(n.body); setTags(n.tags.join('، ')); setPinned(n.pinned); setPreview(true); }
      setLoaded(true);
    });
  }, [id, isNew]);

  async function save() {
    const data = { title: title.trim(), body, tags: parseTags(tags), pinned, updatedAt: Date.now() };
    if (isNew) await db.notes.add(data); else await db.notes.update(Number(id), data);
    nav('/notes', { replace: true });
  }
  async function remove() {
    if (!confirm('حذف الملاحظة؟')) return;
    await db.notes.delete(Number(id));
    nav('/notes', { replace: true });
  }
  if (!loaded) return null;
  return (
    <Page title={isNew ? 'ملاحظة جديدة' : 'تعديل ملاحظة'} back
      actions={<button className={`btn-ghost !min-h-10 !px-3 ${pinned ? 'text-amber-500' : ''}`} onClick={() => setPinned(!pinned)} aria-label="تثبيت"><Icon name="pin" /></button>}>
      <div className="grid gap-3">
        <input className="input text-lg font-bold" placeholder="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="العنوان" />
        <div className="flex gap-2">
          <button className={`chip ${!preview ? 'chip-on' : ''}`} onClick={() => setPreview(false)}>كتابة</button>
          <button className={`chip ${preview ? 'chip-on' : ''}`} onClick={() => setPreview(true)}>معاينة</button>
        </div>
        {preview ? <div className="card min-h-60"><Markdown text={body || '—'} /></div> : (
          <textarea className="input min-h-60" value={body} onChange={(e) => setBody(e.target.value)} aria-label="النص"
            placeholder={'اكتب هنا...\n# عنوان\n- عنصر قائمة\n**عريض**'} />
        )}
        <TagInput value={tags} onChange={setTags} />
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={save}>حفظ</button>
          {!isNew && <button className="btn-danger" onClick={remove}>حذف</button>}
        </div>
      </div>
    </Page>
  );
}
