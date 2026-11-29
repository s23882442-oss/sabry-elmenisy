import { useState } from 'react';
import TagInput, { parseTags } from './TagInput';
import { db, type QuoteSource } from '../db/db';

/** نموذج موحّد لحفظ اقتباس من أي مصدر */
export default function QuoteForm({ sourceType, sourceId, sourceLabel, locatorLabel, initialText = '', initialLocator = '', onDone }: {
  sourceType: QuoteSource; sourceId?: number; sourceLabel: string; locatorLabel?: string; initialText?: string; initialLocator?: string; onDone: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [locator, setLocator] = useState(initialLocator);
  const [note, setNote] = useState('');
  const [tags, setTags] = useState('');
  return (
    <form className="card grid gap-3 ring-2 ring-teal-600" onSubmit={async (e) => {
      e.preventDefault();
      if (!text.trim()) return;
      await db.quotes.add({ sourceType, sourceId, sourceLabel, locator: locator.trim() || undefined, text: text.trim(), note: note.trim() || undefined, tags: parseTags(tags), createdAt: Date.now() });
      onDone();
    }}>
      <p className="font-bold">اقتباس جديد من: {sourceLabel}</p>
      <div><label className="label" htmlFor="qt">النص</label><textarea id="qt" className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} /></div>
      {locatorLabel && <div><label className="label" htmlFor="ql">{locatorLabel}</label><input id="ql" className="input" value={locator} onChange={(e) => setLocator(e.target.value)} /></div>}
      <div><label className="label" htmlFor="qn">تعليقك (اختياري)</label><input id="qn" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <TagInput id="qtags" value={tags} onChange={setTags} />
      <div className="flex gap-2"><button className="btn-primary flex-1">حفظ الاقتباس</button><button type="button" className="btn-ghost" onClick={onDone}>إلغاء</button></div>
    </form>
  );
}
