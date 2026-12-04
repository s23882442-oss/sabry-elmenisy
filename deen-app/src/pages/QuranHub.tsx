import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import { db, getSetting, setSetting } from '../db/db';
import { getQuranView, readLink } from '../lib/quranNav';
import { addDays, arNum, ymd } from '../lib/date';
import { autoLoadBundled, getSuras, suraLabel, type QuranMeta } from '../lib/quran';

export function readingStreak(dates: string[], today: string) {
  const set = new Set(dates);
  let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export default function QuranHub() {
  const today = ymd();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'sura' | 'juz'>('sura');
  const [pages, setPages] = useState('');
  useEffect(() => { autoLoadBundled(); }, []);
  const count = useLiveQuery(() => db.quran.count(), [], -1);
  const suras = useLiveQuery(() => getSuras(), [count], []);
  const meta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], null);
  const view = useLiveQuery(() => getQuranView(), [], 'pages');
  const lastPage = useLiveQuery(() => getSetting<number | null>('lastMushafPage', null), [], null);
  const bookmark = useLiveQuery(() => getSetting<number | null>('mushafBookmark', null), [], null);
  const last = useLiveQuery(() => getSetting<{ sura: number; aya: number } | null>('lastRead', null), [], null);
  const logs = useLiveQuery(() => db.readingLogs.toArray(), [], []);
  const due = useLiveQuery(() => db.memItems.where('dueDate').belowOrEqual(today).count(), [today], 0);
  const khatma = useLiveQuery(() => db.khatmas.filter((k) => !k.finishedAt).last(), [], undefined);
  const todayPages = logs.filter((l) => l.date === today).reduce((a, l) => a + l.pages, 0);

  if (count === -1) return null;
  if (count === 0) {
    return (
      <Page title="القرآن الكريم">
        <Empty title="لم يُضَف نص المصحف بعد" hint="التطبيق لا يكتب أي آية من عنده. أضف ملف المصحف الموثّق من موقع Tanzil.">
          <ol className="mt-2 list-decimal pr-5 text-right text-sm leading-7">
            <li>افتح tanzil.net/download</li>
            <li>اختر Uthmani وصيغة Text (with aya numbers) ثم نزّل الملف</li>
            <li>(اختياري) نزّل ملف quran-data.xml لأسماء السور والأجزاء والصفحات</li>
            <li>ارفع الملفين من الإعدادات ← الملفات والتطوير</li>
          </ol>
          <Link to="/settings#files" className="btn-primary mt-3">رفع ملف المصحف</Link>
        </Empty>
      </Page>
    );
  }

  const filtered = suras.filter((s) => !q || (s.name ?? '').includes(q) || String(s.index) === q);
  const lastSura = last ? suras.find((s) => s.index === last.sura) : undefined;
  return (
    <Page title="القرآن الكريم" actions={<Link to="/quran/plans" className="btn-ghost !min-h-10 !px-3 text-sm">الحفظ</Link>}>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Link to={view === 'pages' && meta ? `/quran/page?p=${lastPage ?? 1}` : last ? `/quran/read?s=${last.sura}&a=${last.aya}` : '/quran/read?s=1&a=1'} className="card">
          <p className="text-sm text-slate-500">متابعة القراءة</p>
          <p className="font-bold">{view === 'pages' && meta ? (lastPage ? `صفحة ${arNum(lastPage)}` : 'ابدأ من الفاتحة') : last ? `${suraLabel(lastSura, last.sura)} - آية ${arNum(last.aya)}` : 'ابدأ من الفاتحة'}</p>
        </Link>
        <Link to="/review" className="card">
          <p className="text-sm text-slate-500">مراجعة الحفظ</p>
          <p className="font-bold">{due ? `${arNum(due)} مستحقة اليوم` : 'لا مراجعات اليوم'}</p>
        </Link>
      </div>

      {meta && (
        <section className="card mb-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold">طريقة القراءة</span>
            <div className="flex gap-2" role="group" aria-label="طريقة القراءة">
              <button className={`chip ${view === 'pages' ? 'chip-on' : ''}`} aria-pressed={view === 'pages'} onClick={() => setSetting('quranView', 'pages')}>صفحات المصحف</button>
              <button className={`chip ${view === 'sura' ? 'chip-on' : ''}`} aria-pressed={view === 'sura'} onClick={() => setSetting('quranView', 'sura')}>سورة متصلة</button>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Link to={`/quran/page?p=${lastPage ?? 1}`} className="btn-primary flex-1">📖 فتح المصحف</Link>
            {bookmark && <Link to={`/quran/page?p=${bookmark}`} className="btn-ghost flex-1">🔖 العلامة: صفحة {arNum(bookmark)}</Link>}
          </div>
        </section>
      )}

      <Link to="/quran/khatma" className="card mb-4 flex items-center justify-between">
        <span><b>ختمة القرآن</b><br /><span className="text-sm text-slate-500">{khatma ? `أنجزت ${arNum(Math.round((khatma.position / 6236) * 100))}٪` : 'ابدأ خطة ختمة بعدد أيام تحدده'}</span></span>
        <span className="text-2xl">📖</span>
      </Link>
      <Link to="/quran/recordings" className="card mb-4 flex items-center justify-between">
        <span><b>تسجيلات تلاوتي</b><br /><span className="text-sm text-slate-500">سجّل تلاوتك لأي آية وقارنها بصوت القارئ</span></span>
        <span className="text-2xl">🎙</span>
      </Link>

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">ورد اليوم</h2>
        <p className="mb-2 text-sm">قرأت اليوم <b>{arNum(todayPages)}</b> صفحة · السلسلة <b>{arNum(readingStreak(logs.map((l) => l.date), today))}</b> يوم</p>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = Number(pages); if (n > 0) { await db.readingLogs.add({ date: today, fromAyah: 0, toAyah: 0, pages: n }); setPages(''); } }}>
          <input className="input" type="number" min={1} inputMode="numeric" placeholder="عدد الصفحات" value={pages} onChange={(e) => setPages(e.target.value)} aria-label="عدد الصفحات" />
          <button className="btn-primary">سجّل</button>
        </form>
        <p className="mt-1 text-xs text-slate-500">أو اضغط «سجّل ما قرأته» داخل القارئ ليُحسب تلقائيًا.</p>
      </section>

      <div className="mb-3 flex gap-2">
        <button className={`chip ${tab === 'sura' ? 'chip-on' : ''}`} onClick={() => setTab('sura')}>السور</button>
        {meta && <button className={`chip ${tab === 'juz' ? 'chip-on' : ''}`} onClick={() => setTab('juz')}>الأجزاء</button>}
      </div>
      {tab === 'sura' ? (
        <>
          <input className="input mb-3" placeholder="ابحث باسم السورة أو رقمها" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث السور" />
          <ul className="grid grid-cols-2 gap-2">
            {filtered.map((s) => (
              <li key={s.index}>
                <Link to={readLink(meta ? view : 'sura', s.index)} className="card flex items-center gap-2 !p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-700 text-sm text-white">{arNum(s.index)}</span>
                  <span className="flex-1"><b>{s.name ?? `سورة ${arNum(s.index)}`}</b><br /><span className="text-xs text-slate-500">{arNum(s.ayas)} آية</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {meta!.juzs.map((j, i) => (
            <li key={i}><Link to={readLink(view, j.sura, j.aya)} className="card block !p-3 text-center font-bold">الجزء {arNum(i + 1)}</Link></li>
          ))}
        </ul>
      )}
    </Page>
  );
}
