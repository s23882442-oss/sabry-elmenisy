import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import { db, getSetting, type Khatma as K } from '../db/db';
import { arDate, arNum, parseYmd, ymd } from '../lib/date';
import { getSuras, suraLabel, TOTAL_AYAHS, type QuranMeta } from '../lib/quran';
import { khatmaStatus, unitStarts } from '../lib/khatma';
import { getQuranView, readLink } from '../lib/quranNav';

export async function activeKhatma(): Promise<K | undefined> {
  return (await db.khatmas.orderBy('createdAt').reverse().toArray()).find((k) => !k.finishedAt);
}

/** يُستدعى من القارئ عند تسجيل القراءة: يتقدم موضع الختمة ولا يرجع للخلف */
export async function advanceKhatma(toIdxInclusive: number) {
  const k = await activeKhatma();
  if (!k || toIdxInclusive + 1 <= k.position) return;
  const position = Math.min(TOTAL_AYAHS, toIdxInclusive + 1);
  await db.khatmas.update(k.id!, { position, ...(position >= TOTAL_AYAHS ? { finishedAt: ymd() } : {}) });
}

export default function Khatma() {
  const today = ymd();
  const count = useLiveQuery(() => db.quran.count(), [], -1);
  const view = useLiveQuery(() => getQuranView(), [], 'pages');
  const meta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], null);
  const suras = useLiveQuery(() => getSuras(), [count], []);
  const all = useLiveQuery(() => db.khatmas.orderBy('createdAt').reverse().toArray(), [], [] as K[]);
  const active = all.find((k) => !k.finishedAt);
  const [days, setDays] = useState(30);
  const ref = useLiveQuery(async () => {
    if (!active) return null;
    const st = khatmaStatus(active, unitStarts(meta), today);
    const ids = st.portion ? [st.portion.from, st.portion.to] : [];
    const [from, to] = await db.quran.bulkGet(ids);
    const pos = active.position < TOTAL_AYAHS ? await db.quran.get(active.position) : undefined;
    return { st, from, to, pos };
  }, [active?.id, active?.position, meta, today]);

  if (count === -1) return null;
  if (count === 0) return (
    <Page title="ختمة القرآن" back>
      <Empty title="أضف نص المصحف أولًا" hint="من الإعدادات ← الملفات والتطوير"><Link className="btn-primary mt-2" to="/settings#files">رفع الملف</Link></Empty>
    </Page>
  );

  const name = (s?: number) => suraLabel(suras.find((x) => x.index === s), s ?? 0);
  const finished = all.filter((k) => k.finishedAt);

  return (
    <Page title="ختمة القرآن" back>
      {active && ref ? (
        <section className="card mb-4">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="font-bold">ختمتك الحالية</h2>
            <span className="text-sm text-slate-500">{arNum(active.days)} يوم · تنتهي {arDate(parseYmd(ref.st.endDate), { day: 'numeric', month: 'long' })}</span>
          </div>
          <div className="my-2 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={ref.st.pct} aria-valuemin={0} aria-valuemax={100} aria-label="تقدم الختمة">
            <div className="h-full rounded-full bg-teal-600" style={{ width: `${ref.st.pct}%` }} />
          </div>
          <p className="text-sm">أنجزت <b>{arNum(ref.st.pct)}٪</b>{ref.pos ? <> · وصلت إلى {name(ref.pos.sura)} آية {arNum(ref.pos.aya)}</> : null}</p>

          {ref.st.portion && ref.from && ref.to ? (
            <div className="mt-3 rounded-xl bg-teal-50 p-3 dark:bg-teal-950/40">
              <p className="text-sm text-slate-500">ورد اليوم {arNum(ref.st.day + 1)} من {arNum(active.days)}</p>
              <p className="font-bold">من {name(ref.from.sura)} آية {arNum(ref.from.aya)} إلى {name(ref.to.sura)} آية {arNum(ref.to.aya)}</p>
              {ref.st.behind > 0
                ? <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">متبقٍ لإكمال ورد اليوم: {arNum(ref.st.behind)} آية</p>
                : <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">✓ أنهيت ورد اليوم</p>}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link className="btn-primary" to={ref.pos ? readLink(meta ? view : 'sura', ref.pos.sura, ref.pos.aya) : readLink(meta ? view : 'sura', ref.from.sura, ref.from.aya)}>اقرأ الآن</Link>
                <button className="btn-ghost" disabled={ref.st.behind === 0} onClick={() => advanceKhatma(ref.st.portion!.to)}>أنهيت ورد اليوم</button>
              </div>
            </div>
          ) : ref.st.day < 0 ? <p className="mt-2 text-sm">تبدأ الختمة {arDate(parseYmd(active.startDate), { day: 'numeric', month: 'long' })}</p>
            : <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">انتهت مدة الخطة. أكمل القراءة وستُحسب الختمة عند الوصول لآخر المصحف.</p>}

          <p className="mt-3 text-xs text-slate-500">يتقدّم موضعك تلقائيًا عند الضغط على «سجّل ما قرأته» داخل القارئ.</p>
          <button className="btn-ghost mt-2 w-full" onClick={async () => {
            const last = await getSetting<{ sura: number; aya: number } | null>('lastRead', null);
            const a = last && await db.quran.where('[sura+aya]').equals([last.sura, last.aya]).first();
            if (a) await advanceKhatma(a.idx); else alert('لا يوجد موضع قراءة محفوظ بعد');
          }}>تحديث من آخر موضع قراءة</button>
          <button className="mt-3 w-full text-sm text-rose-600 underline" onClick={() => confirm('إلغاء الختمة الحالية؟') && db.khatmas.delete(active.id!)}>إلغاء الختمة</button>
        </section>
      ) : (
        <form className="card mb-4 grid gap-3" onSubmit={async (e) => { e.preventDefault(); await db.khatmas.add({ startDate: today, days: Math.max(1, days), position: 0, createdAt: Date.now() }); }}>
          <h2 className="font-bold">ابدأ ختمة جديدة</h2>
          <div className="flex flex-wrap gap-2">
            {[7, 15, 30, 60].map((d) => <button type="button" key={d} className={`chip ${days === d ? 'chip-on' : ''}`} onClick={() => setDays(d)}>{arNum(d)} يوم</button>)}
          </div>
          <div><label className="label" htmlFor="kd">أو حدّد عدد الأيام</label><input id="kd" type="number" min={1} max={730} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))} /></div>
          <p className="text-sm text-slate-500">
            {meta ? `الورد اليومي حوالي ${arNum(Math.ceil(meta.pages.length / Math.max(1, days)))} صفحة.` : `الورد اليومي حوالي ${arNum(Math.ceil(TOTAL_AYAHS / Math.max(1, days)))} آية. ارفع quran-data.xml لتقسيم الورد بالصفحات.`}
          </p>
          <button className="btn-primary">ابدأ الختمة من اليوم</button>
        </form>
      )}

      <h2 className="mb-2 font-bold">الختمات المكتملة ({arNum(finished.length)})</h2>
      {finished.length === 0 ? <p className="text-sm text-slate-500">لم تكتمل ختمة بعد.</p> : (
        <ul className="grid gap-2">
          {finished.map((k) => <li key={k.id} className="card !p-3 text-sm">🌟 من {arDate(parseYmd(k.startDate), { day: 'numeric', month: 'short', year: 'numeric' })} إلى {arDate(parseYmd(k.finishedAt!), { day: 'numeric', month: 'short', year: 'numeric' })}</li>)}
        </ul>
      )}
    </Page>
  );
}
