import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db, type Dhikr as D } from '../db/db';
import { arNum, ymd } from '../lib/date';

const DEFAULT_SETS = ['أذكار الصباح', 'أذكار المساء', 'بعد الصلاة', 'عام'];

/** داخل معاملة واحدة حتى لا تضيع ضغطات سريعة متتالية */
function bump(date: string, dhikrId: number, delta: number | 'reset') {
  return db.transaction('rw', db.dhikrLogs, async () => {
    const row = await db.dhikrLogs.where('[date+dhikrId]').equals([date, dhikrId]).first();
    const count = delta === 'reset' ? 0 : Math.max(0, (row?.count ?? 0) + delta);
    if (row) await db.dhikrLogs.update(row.id!, { count }); else await db.dhikrLogs.add({ date, dhikrId, count });
  });
}

export default function DhikrPage() {
  const today = ymd();
  const list = useLiveQuery(() => db.dhikr.orderBy('sortOrder').toArray(), [], [] as D[]);
  const logs = useLiveQuery(() => db.dhikrLogs.where('date').equals(today).toArray(), [today], []);
  const sets = [...new Set([...DEFAULT_SETS, ...list.map((d) => d.set)])];
  const [set, setSet] = useState(sets[0]);
  const [active, setActive] = useState<D | null>(null);
  const [form, setForm] = useState<{ open: boolean; text: string; target: number; source: string; set: string; id?: number }>({ open: false, text: '', target: 33, source: '', set: sets[0] });
  const fileRef = useRef<HTMLInputElement>(null);
  const countOf = (id: number) => logs.find((l) => l.dhikrId === id)?.count ?? 0;
  const total = logs.reduce((a, l) => a + l.count, 0);
  const shown = list.filter((d) => d.set === set);

  async function save() {
    if (!form.text.trim()) return;
    const data = { text: form.text.trim(), target: Math.max(1, form.target), source: form.source.trim() || undefined, set: form.set.trim() || 'عام' };
    if (form.id) await db.dhikr.update(form.id, data);
    else await db.dhikr.add({ ...data, sortOrder: list.length });
    setSet(data.set);
    setForm({ open: false, text: '', target: 33, source: '', set: data.set });
  }
  async function importFile(f: File) {
    try {
      const arr = JSON.parse(await f.text());
      if (!Array.isArray(arr)) throw new Error();
      const rows = arr.filter((x) => typeof x?.text === 'string' && x.text.trim()).map((x, i) => ({ text: String(x.text), target: Number(x.target) || 1, source: x.source ? String(x.source) : undefined, set: String(x.set || 'عام'), sortOrder: list.length + i }));
      await db.dhikr.bulkAdd(rows);
      alert(`تم استيراد ${arNum(rows.length)} ذكر`);
    } catch { alert('الملف غير صالح. المطلوب ملف JSON: [{"text": "...", "target": 33, "source": "...", "set": "أذكار الصباح"}]'); }
  }

  if (active) {
    const c = countOf(active.id!);
    const done = c >= active.target;
    return (
      <Page title="التسبيح" back={false} actions={<button className="btn-ghost !min-h-10" onClick={() => setActive(null)}>رجوع</button>}>
        <div className="card mb-4"><p className="whitespace-pre-wrap text-xl leading-loose">{active.text}</p>{active.source && <p className="mt-2 text-sm text-slate-500">المصدر: {active.source}</p>}</div>
        <button aria-label="عدّ" onClick={() => { bump(today, active.id!, 1); try { navigator.vibrate?.(c + 1 === active.target ? [80, 60, 80] : 15); } catch { /* */ } }}
          className={`mx-auto flex aspect-square w-full max-w-xs flex-col items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 ${done ? 'bg-emerald-600' : 'bg-teal-700'}`}>
          <span className="text-6xl font-bold tabular-nums">{arNum(c)}</span>
          <span className="mt-2 text-lg opacity-90">من {arNum(active.target)}</span>
          {done && <span className="mt-1">✓ أتممت العدد</span>}
        </button>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => bump(today, active.id!, -1)}>تراجع (−١)</button>
          <button className="btn-danger" onClick={() => confirm('تصفير العداد؟') && bump(today, active.id!, 'reset')}>تصفير</button>
        </div>
      </Page>
    );
  }

  return (
    <Page title="الأذكار" back actions={<button className="btn-primary !min-h-10" aria-label="ذكر جديد" onClick={() => setForm({ open: true, text: '', target: 33, source: '', set })}><Icon name="plus" /></button>}>
      <p className="card mb-3 text-center">مجموع أذكار اليوم: <b>{arNum(total)}</b></p>
      <div className="mb-3 flex flex-wrap gap-2">{sets.map((s) => <button key={s} className={`chip ${s === set ? 'chip-on' : ''}`} onClick={() => setSet(s)}>{s}</button>)}</div>
      {form.open && (
        <form className="card mb-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div><label className="label" htmlFor="dt">نص الذكر (من مصدر موثوق)</label><textarea id="dt" className="input min-h-24" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label" htmlFor="dn">العدد المستهدف</label><input id="dn" type="number" min={1} className="input" value={form.target} onChange={(e) => setForm({ ...form, target: Number(e.target.value) })} /></div>
            <div><label className="label" htmlFor="ds">المجموعة</label><input id="ds" list="sets" className="input" value={form.set} onChange={(e) => setForm({ ...form, set: e.target.value })} /><datalist id="sets">{sets.map((s) => <option key={s} value={s} />)}</datalist></div>
          </div>
          <div><label className="label" htmlFor="dsrc">المصدر (مثال: حصن المسلم، رقم ٧٥)</label><input id="dsrc" className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
          <div className="flex gap-2"><button className="btn-primary flex-1">حفظ</button><button type="button" className="btn-ghost" onClick={() => setForm({ ...form, open: false })}>إلغاء</button></div>
        </form>
      )}
      {shown.length === 0 ? (
        <Empty title="لا توجد أذكار في هذه المجموعة" hint="أضف الأذكار بنفسك من كتاب موثوق، أو استوردها من ملف JSON فيه النص والمصدر.">
          <button className="btn-ghost mt-2" onClick={() => fileRef.current?.click()}>استيراد من ملف</button>
        </Empty>
      ) : (
        <ul className="grid gap-2">
          {shown.map((d) => {
            const c = countOf(d.id!);
            return (
              <li key={d.id} className="card flex items-center gap-2 !p-3">
                <button className="flex-1 text-right" onClick={() => setActive(d)}>
                  <p className="line-clamp-2">{d.text}</p>
                  <p className={`text-sm ${c >= d.target ? 'text-emerald-600' : 'text-slate-500'}`}>{arNum(c)} / {arNum(d.target)}{d.source ? ` · ${d.source}` : ''}</p>
                </button>
                <button className="p-2 text-slate-500" aria-label="تعديل" onClick={() => setForm({ open: true, id: d.id, text: d.text, target: d.target, source: d.source ?? '', set: d.set })}><Icon name="edit" className="h-5 w-5" /></button>
                <button className="p-2 text-rose-600" aria-label="حذف" onClick={() => confirm('حذف الذكر؟') && db.dhikr.delete(d.id!)}><Icon name="trash" className="h-5 w-5" /></button>
              </li>
            );
          })}
        </ul>
      )}
      <button className="btn-ghost mt-4 w-full" onClick={() => fileRef.current?.click()}>استيراد أذكار من ملف JSON</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
    </Page>
  );
}
