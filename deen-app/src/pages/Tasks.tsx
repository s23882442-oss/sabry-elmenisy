import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db, type Task } from '../db/db';
import { addDays, arDate, arNum, parseYmd, ymd } from '../lib/date';
import { carryOverTasks } from '../lib/tasks';

export default function Tasks() {
  const today = ymd();
  const [date, setDate] = useState(today);
  const [title, setTitle] = useState('');
  const [params] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { carryOverTasks(today); }, [today]);
  useEffect(() => { if (params.get('new')) inputRef.current?.focus(); }, [params]);

  const tasks = useLiveQuery(() => db.tasks.where('date').equals(date).sortBy('sortOrder'), [date], [] as Task[]);
  const done = tasks.filter((t) => t.done).length;

  async function add() {
    const v = title.trim();
    if (!v) return;
    setTitle(''); // نفرّغ الحقل فورًا حتى لا يمسح ما يكتبه المستخدم بعد ذلك
    await db.transaction('rw', db.tasks, async () => {
      const max = (await db.tasks.where('date').equals(date).toArray()).reduce((m, t) => Math.max(m, t.sortOrder), -1);
      await db.tasks.add({ title: v, date, done: false, sortOrder: max + 1 });
    });
  }
  async function move(i: number, dir: -1 | 1) {
    const a = tasks[i], b = tasks[i + dir];
    if (!a || !b) return;
    await db.tasks.bulkPut([{ ...a, sortOrder: b.sortOrder }, { ...b, sortOrder: a.sortOrder }]);
  }

  return (
    <Page title="مهام اليوم" back>
      <div className="card mb-4 flex items-center justify-between">
        <button className="btn-ghost !px-3" onClick={() => setDate(addDays(date, -1))}>السابق</button>
        <div className="text-center">
          <p className="font-bold">{date === today ? 'اليوم' : arDate(parseYmd(date), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <p className="text-sm text-slate-500">أُنجز {arNum(done)} من {arNum(tasks.length)}</p>
        </div>
        <button className="btn-ghost !px-3" onClick={() => setDate(addDays(date, 1))}>التالي</button>
      </div>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input ref={inputRef} className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="أضف مهمة..." aria-label="مهمة جديدة" />
        <button className="btn-primary" aria-label="إضافة"><Icon name="plus" /></button>
      </form>
      {tasks.length === 0 ? <Empty title="لا توجد مهام" hint="أضف أول مهمة لهذا اليوم" /> : (
        <ul className="grid gap-2">
          {tasks.map((t, i) => (
            <li key={t.id} className="card flex items-center gap-2 !p-2">
              <button aria-label={t.done ? 'إلغاء الإنجاز' : 'إنجاز'} onClick={() => db.tasks.update(t.id!, { done: !t.done })}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-2 ${t.done ? 'bg-emerald-600 text-white ring-emerald-600' : 'ring-slate-300 dark:ring-slate-600'}`}>
                {t.done && <Icon name="check" className="h-5 w-5" />}
              </button>
              <div className="flex-1">
                <p className={t.done ? 'text-slate-400 line-through' : ''}>{t.title}</p>
                {t.carriedFrom && <p className="text-xs text-amber-600">↩ مُرحّلة من {arDate(parseYmd(t.carriedFrom), { day: 'numeric', month: 'short' })}</p>}
              </div>
              <button className="p-2 text-slate-500 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="لأعلى"><Icon name="up" className="h-5 w-5" /></button>
              <button className="p-2 text-slate-500 disabled:opacity-30" disabled={i === tasks.length - 1} onClick={() => move(i, 1)} aria-label="لأسفل"><Icon name="down" className="h-5 w-5" /></button>
              <button className="p-2 text-rose-600" onClick={() => db.tasks.delete(t.id!)} aria-label="حذف"><Icon name="trash" className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
