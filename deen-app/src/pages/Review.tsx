import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import { db, type Rating } from '../db/db';
import { arDate, arNum, parseYmd, ymd } from '../lib/date';
import { getSuras, suraLabel } from '../lib/quran';
import { review } from '../lib/srs';

const RATE: [Rating, string, string][] = [['hard', 'صعب', 'bg-rose-600'], ['good', 'جيد', 'bg-teal-700'], ['easy', 'سهل', 'bg-emerald-600']];

export default function Review() {
  const today = ymd();
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState('');
  const suras = useLiveQuery(() => getSuras(), [], []);
  const data = useLiveQuery(async () => {
    const mem = await db.memItems.where('dueDate').belowOrEqual(today).toArray();
    const plans = await db.memPlans.bulkGet([...new Set(mem.map((m) => m.planId))]);
    const withText = await Promise.all(mem.map(async (m) => {
      const plan = plans.find((p) => p?.id === m.planId);
      const ayahs = plan ? await db.quran.where('sura').equals(plan.surah).filter((a) => a.aya >= m.fromAyah && a.aya <= m.toAyah).sortBy('aya') : [];
      return { m, plan, ayahs };
    }));
    const hadith = await db.hadith.filter((h) => h.memorize && !!h.srs && h.srs.dueDate <= today).toArray();
    return { mem: withText, hadith };
  }, [today]);

  function flash(dueDate: string) { setToast(`المراجعة القادمة: ${arDate(parseYmd(dueDate), { weekday: 'long', day: 'numeric', month: 'long' })}`); setTimeout(() => setToast(''), 2500); }

  if (!data) return null;
  const total = data.mem.length + data.hadith.length;
  return (
    <Page title="مراجعة الحفظ" back>
      {toast && <p className="fixed inset-x-4 top-16 z-30 rounded-xl bg-emerald-600 p-3 text-center text-white shadow">{toast}</p>}
      {total === 0 ? <Empty title="لا توجد مراجعات اليوم" hint="أحسنت! عُد غدًا" /> : (
        <ul className="grid gap-4">
          {data.mem.map(({ m, plan, ayahs }) => {
            const k = `m${m.id}`;
            return (
              <li key={k} className="card">
                <p className="font-bold">{plan ? suraLabel(suras.find((s) => s.index === plan.surah), plan.surah) : ''} · الآيات {arNum(m.fromAyah)}–{arNum(m.toAyah)}</p>
                <p className="mb-2 text-xs text-slate-500">{m.repetitions === 0 ? 'حفظ جديد' : `مراجعة رقم ${arNum(m.repetitions + 1)}`}</p>
                <button className="btn-ghost mb-2 w-full" onClick={() => setShown({ ...shown, [k]: !shown[k] })}>{shown[k] ? 'إخفاء النص (اختبر نفسك)' : 'إظهار النص'}</button>
                <p className={`quran text-2xl transition ${shown[k] ? '' : 'select-none blur-md'}`}>
                  {ayahs.map((a) => <span key={a.idx}>{a.text} <span className="font-ui text-sm text-teal-700">﴿{arNum(a.aya)}﴾</span> </span>)}
                </p>
                <Rate onRate={async (r) => { const s = review(m, r, today); await db.memItems.update(m.id!, s); flash(s.dueDate); }} />
              </li>
            );
          })}
          {data.hadith.map((h) => {
            const k = `h${h.id}`;
            return (
              <li key={k} className="card">
                <p className="font-bold">حديث · {h.source}</p>
                <button className="btn-ghost my-2 w-full" onClick={() => setShown({ ...shown, [k]: !shown[k] })}>{shown[k] ? 'إخفاء النص' : 'إظهار النص'}</button>
                <p className={`whitespace-pre-wrap text-lg leading-loose ${shown[k] ? '' : 'select-none blur-md'}`}>{h.text}</p>
                <Rate onRate={async (r) => { const s = review(h.srs!, r, today); await db.hadith.update(h.id!, { srs: s }); flash(s.dueDate); }} />
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

function Rate({ onRate }: { onRate: (r: Rating) => void }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {RATE.map(([r, l, c]) => <button key={r} className={`btn text-white ${c}`} onClick={() => onRate(r)}>{l}</button>)}
    </div>
  );
}
