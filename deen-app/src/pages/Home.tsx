import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import Icon from '../components/Icon';
import { db, getSetting, type PrayerName } from '../db/db';
import { getQuranView } from '../lib/quranNav';
import { useTimes } from '../hooks/useTimes';
import { useNow } from '../hooks/useNow';
import { arDate, arNum, ymd } from '../lib/date';
import { PRAYERS5, PRAYER_AR, atTime, nextPrayer } from '../lib/prayerTimes';
import { setPrayer } from '../lib/prayerLog';
import DailyHadithCard from '../components/DailyHadithCard';
import DailyAyahCard from '../components/DailyAyahCard';
import { BackupNudge } from '../components/BackupCard';
import RamadanCard from '../components/RamadanCard';

function greeting(h: number) {
  if (h < 5) return 'ليلة طيبة';
  if (h < 12) return 'صباح الخير';
  if (h < 17) return 'نهارك سعيد';
  return 'مساء الخير';
}

function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h, m, sec].map((x) => String(x).padStart(2, '0')).join(':');
}

export default function Home() {
  const now = useNow();
  const today = ymd(now);
  const { today: t, tomorrow } = useTimes();
  const next = t ? nextPrayer(t, tomorrow, now) : null;

  const readTo = useLiveQuery(async () => {
    const [view, page, meta, last] = await Promise.all([getQuranView(), getSetting<number | null>('lastMushafPage', null), getSetting('quranMeta', null), getSetting<{ sura: number; aya: number } | null>('lastRead', null)]);
    if (view === 'pages' && meta) return `/quran/page?p=${page ?? 1}`;
    return last ? `/quran/read?s=${last.sura}&a=${last.aya}` : '/quran/read';
  }, [], '/quran/read');
  const summary = useLiveQuery(async () => {
    const [logs, reads, dhikr, tasks, journal, dueMem, dueHadith] = await Promise.all([
      db.prayerLogs.where('date').equals(today).toArray(),
      db.readingLogs.where('date').equals(today).toArray(),
      db.dhikrLogs.where('date').equals(today).toArray(),
      db.tasks.where('date').equals(today).toArray(),
      db.journal.get(today),
      db.memItems.where('dueDate').belowOrEqual(today).count(),
      db.hadith.filter((h) => h.memorize && !!h.srs && h.srs.dueDate <= today).count(),
    ]);
    const fast = await db.fasts.get(today);
    return {
      logs,
      prayed: logs.filter((l) => PRAYERS5.includes(l.prayer as never) && (l.status === 'ontime' || l.status === 'late')).length,
      pages: reads.reduce((a, r) => a + r.pages, 0),
      dhikr: dhikr.reduce((a, r) => a + r.count, 0),
      tasksDone: tasks.filter((x) => x.done).length,
      tasksTotal: tasks.length,
      journal: !!journal?.body.trim(),
      due: dueMem + dueHadith,
      fasting: !!fast,
    };
  }, [today]);

  const pushOn = useLiveQuery(() => getSetting('pushEnabled', false), [], null as boolean | null);
  const statusOf = (p: PrayerName) => summary?.logs.find((l) => l.prayer === p)?.status;

  return (
    <Page title="ديني اليومي" actions={<>
      <Link to="/search" className="btn-ghost !min-h-10 !px-2" aria-label="البحث"><Icon name="search" /></Link>
      <Link to="/settings" className="btn-ghost !min-h-10 !px-3 text-sm">الإعدادات</Link>
    </>}>
      <section className="mb-4 rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 p-5 text-white shadow">
        <p className="text-2xl font-bold">{greeting(now.getHours())}</p>
        <p className="mt-1 opacity-90">{arDate(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <p className="opacity-90">{t?.hijri}</p>
        {next && (
          <div className="mt-4 rounded-xl bg-white/10 p-3">
            <p className="text-sm opacity-90">الصلاة القادمة</p>
            <p className="flex items-baseline justify-between">
              <span className="text-2xl font-bold">{PRAYER_AR[next.name]}</span>
              <span className="font-mono text-2xl tabular-nums" dir="ltr">{countdown(next.at.getTime() - now.getTime())}</span>
            </p>
          </div>
        )}
      </section>

      <BackupNudge />
      <RamadanCard now={now} />
      <DailyAyahCard now={now} />
      <DailyHadithCard now={now} />

      {pushOn === false && (
        <Link to="/adhan" className="card mb-4 flex items-center gap-3 !p-3 ring-2 ring-teal-600">
          <span className="text-2xl" aria-hidden>🕌</span>
          <span className="flex-1 text-sm"><b>فعّل الأذان والتذكير بذكر الله</b><br /><span className="text-slate-500">ليصلك الأذان في موعده حتى والتطبيق مغلق</span></span>
          <span aria-hidden>←</span>
        </Link>
      )}

      {t && (
        <section className="card mb-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">مواقيت اليوم</h2>
            <span className="text-xs text-slate-500">{t.source === 'aladhan' ? 'المصدر: Aladhan' : 'محسوبة على الجهاز'}</span>
          </div>
          <ul className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
            {(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((p) => {
              const isNext = next?.name === p && atTime(t.date, t[p]).getTime() === next.at.getTime();
              const st = p === 'sunrise' ? undefined : statusOf(p);
              return (
                <li key={p} className={`rounded-xl p-2 ${isNext ? 'bg-teal-700 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  <p className="text-sm font-semibold">{PRAYER_AR[p]}</p>
                  <p className="font-mono tabular-nums" dir="ltr">{t[p]}</p>
                  {p !== 'sunrise' && (
                    <button
                      className={`mt-1 w-full rounded-lg py-1 text-xs font-bold ${st === 'ontime' || st === 'late' ? 'bg-emerald-600 text-white' : 'bg-white/70 text-slate-700 dark:bg-slate-700 dark:text-slate-100'}`}
                      onClick={() => setPrayer(today, p, st === 'ontime' || st === 'late' ? 'none' : 'ontime')}
                    >
                      {st === 'ontime' || st === 'late' ? '✓ صلّيت' : 'سجّل'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {summary && (
        <section className="card mb-4">
          <h2 className="mb-3 font-bold">ملخص اليوم</h2>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            <Stat to="/prayers" label="الصلوات" value={`${arNum(summary.prayed)} / ٥`} />
            <Stat to="/quran" label="صفحات القرآن" value={arNum(summary.pages)} />
            <Stat to="/dhikr" label="الأذكار" value={arNum(summary.dhikr)} />
            <Stat to="/tasks" label="المهام" value={`${arNum(summary.tasksDone)} / ${arNum(summary.tasksTotal)}`} />
            <Stat to="/journal" label="اليوميات" value={summary.journal ? 'كُتبت ✓' : 'لم تُكتب'} />
            <Stat to="/review" label="مراجعات مستحقة" value={arNum(summary.due)} />
            <Stat to="/fasting" label="صيام اليوم" value={summary.fasting ? 'صائم ✓' : '—'} />
          </ul>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3">
        <Link to="/prayers" className="btn-primary"><Icon name="prayer" />سجّل صلاة</Link>
        <Link to={readTo} className="btn-primary"><Icon name="quran" />ورد اليوم</Link>
        <Link to="/tasks?new=1" className="btn-ghost"><Icon name="plus" />مهمة جديدة</Link>
        <Link to="/notes/new" className="btn-ghost"><Icon name="plus" />ملاحظة جديدة</Link>
        <Link to="/qibla" className="btn-ghost">🧭 القبلة</Link>
        <Link to="/reports" className="btn-ghost">📊 التقارير</Link>
        <Link to="/calendar" className="btn-ghost">📅 التقويم الهجري</Link>
        <Link to="/zakat" className="btn-ghost">🧮 الزكاة</Link>
      </section>
    </Page>
  );
}

function Stat({ to, label, value }: { to: string; label: string; value: string }) {
  return (
    <li>
      <Link to={to} className="flex flex-col rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
        <span className="text-slate-500 dark:text-slate-400">{label}</span>
        <span className="text-lg font-bold">{value}</span>
      </Link>
    </li>
  );
}
