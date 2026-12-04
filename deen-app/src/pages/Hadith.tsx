import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import TagInput, { parseTags } from '../components/TagInput';
import { db, type Hadith as H } from '../db/db';
import { ymd } from '../lib/date';
import { newSrs } from '../lib/srs';

const GRADES: [H['grading'], string][] = [['sahih', 'صحيح'], ['hasan', 'حسن'], ['daif', 'ضعيف'], ['other', 'أخرى']];
const gradeAr = (g: H['grading']) => GRADES.find((x) => x[0] === g)![1];
const empty = { text: '', source: '', grading: 'sahih' as H['grading'], gradedBy: '', tags: '', memorize: false };

export default function Hadith() {
  const all = useLiveQuery(() => db.hadith.orderBy('createdAt').reverse().toArray(), [], [] as H[]);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [g, setG] = useState<H['grading'] | ''>('');
  const [form, setForm] = useState<typeof empty & { open: boolean; id?: number }>({ ...empty, open: false });
  const s = q.trim();
  const shown = all.filter((h) => (!g || h.grading === g) && (!s || h.text.includes(s) || h.source.includes(s) || h.tags.some((t) => t.includes(s))));

  async function save() {
    if (!form.text.trim() || !form.source.trim()) return alert('النص والمصدر مطلوبان');
    const prev = form.id ? await db.hadith.get(form.id) : undefined;
    const data = {
      text: form.text.trim(), source: form.source.trim(), grading: form.grading, gradedBy: form.gradedBy.trim() || undefined,
      tags: parseTags(form.tags), memorize: form.memorize, srs: form.memorize ? prev?.srs ?? newSrs(ymd()) : prev?.srs,
    };
    if (form.id) await db.hadith.update(form.id, data); else await db.hadith.add({ ...data, createdAt: Date.now() });
    setForm({ ...empty, open: false });
  }

  return (
    <Page title="الأحاديث" back actions={<><Link to="/hadith/lib" className="btn-ghost !min-h-10 !px-3 text-sm">مكتبة الحديث</Link><button className="btn-primary !min-h-10" aria-label="حديث جديد" onClick={() => setForm({ ...empty, open: true })}><Icon name="plus" /></button></>}>
      {form.open && (
        <form className="card mb-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div><label className="label" htmlFor="ht">نص الحديث (الصقه من مصدره)</label><textarea id="ht" className="input min-h-32" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></div>
          <div><label className="label" htmlFor="hs">المصدر (مثال: صحيح البخاري ١)</label><input id="hs" className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label" htmlFor="hg">الدرجة</label><select id="hg" className="input" value={form.grading} onChange={(e) => setForm({ ...form, grading: e.target.value as H['grading'] })}>{GRADES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div><label className="label" htmlFor="hb">حكم عليه</label><input id="hb" className="input" placeholder="مثال: الألباني" value={form.gradedBy} onChange={(e) => setForm({ ...form, gradedBy: e.target.value })} /></div>
          </div>
          <TagInput id="htags" value={form.tags} onChange={(v) => setForm({ ...form, tags: v })} />
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={form.memorize} onChange={(e) => setForm({ ...form, memorize: e.target.checked })} />أريد حفظه (يدخل في المراجعة المتباعدة)</label>
          <div className="flex gap-2"><button className="btn-primary flex-1">حفظ</button><button type="button" className="btn-ghost" onClick={() => setForm({ ...empty, open: false })}>إلغاء</button></div>
        </form>
      )}
      <input className="input mb-3" placeholder="ابحث في النص أو المصدر أو الوسوم" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={`chip ${!g ? 'chip-on' : ''}`} onClick={() => setG('')}>الكل</button>
        {GRADES.map(([k, l]) => <button key={k} className={`chip ${g === k ? 'chip-on' : ''}`} onClick={() => setG(k)}>{l}</button>)}
      </div>
      {shown.length === 0 ? (
        <Empty title={all.length ? 'لا نتائج' : 'مكتبتك فارغة'} hint={all.length ? undefined : 'أضف الأحاديث التي تدرسها بنصّها ومصدرها ودرجتها. التطبيق لا يضيف أي حديث من عنده.'}>
          {!all.length && <button className="btn-primary mt-2" onClick={() => setForm({ ...empty, open: true })}>أضف أول حديث</button>}
        </Empty>
      ) : (
        <ul className="grid gap-3">
          {shown.map((h) => (
            <li key={h.id} className="card">
              <p className="whitespace-pre-wrap text-lg leading-loose">{h.text}</p>
              <p className="mt-2 text-sm text-slate-500">{h.source} · {gradeAr(h.grading)}{h.gradedBy ? ` (${h.gradedBy})` : ''}{h.memorize ? ' · 🧠 للحفظ' : ''}</p>
              {h.tags.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{h.tags.map((t) => <span key={t} className="chip !py-0.5 text-xs">#{t}</span>)}</p>}
              <div className="mt-2 flex justify-end gap-1">
                <button className="p-2 text-slate-500" aria-label="تعديل" onClick={() => setForm({ open: true, id: h.id, text: h.text, source: h.source, grading: h.grading, gradedBy: h.gradedBy ?? '', tags: h.tags.join('، '), memorize: h.memorize })}><Icon name="edit" className="h-5 w-5" /></button>
                <button className="p-2 text-rose-600" aria-label="حذف" onClick={() => confirm('حذف الحديث؟') && db.hadith.delete(h.id!)}><Icon name="trash" className="h-5 w-5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
