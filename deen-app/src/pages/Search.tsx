import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Page, { Empty } from '../components/Page';
import { arNum } from '../lib/date';
import { KIND_AR, QURAN_LIMIT, searchAll, type Result, type ResultKind } from '../lib/search';

export default function Search() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [res, setRes] = useState<{ results: Result[]; quranTotal: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      setParams(q ? { q } : {}, { replace: true });
      if (q.trim().length < 2) { setRes(null); return; }
      setBusy(true);
      const r = await searchAll(q);
      setRes(r); setBusy(false);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const groups = new Map<ResultKind, Result[]>();
  for (const r of res?.results ?? []) groups.set(r.kind, [...(groups.get(r.kind) ?? []), r]);
  const order: ResultKind[] = ['quran', 'note', 'hadith', 'quote', 'seerah', 'fiqh', 'journal', 'media', 'book', 'task', 'dhikr'];

  return (
    <Page title="البحث" back>
      <input autoFocus type="search" className="input mb-2 text-lg" placeholder="ابحث في كل التطبيق..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث شامل" />
      <p className="mb-4 text-xs text-slate-500">يبحث في القرآن والملاحظات والأحاديث والاقتباسات والسيرة والفقه واليوميات والفيديوهات والكتب والمهام والأذكار، ويتجاهل التشكيل.</p>
      {busy && !res && <p className="text-center text-slate-500">جارٍ البحث...</p>}
      {res && res.results.length === 0 && <Empty title="لا نتائج" hint="جرّب كلمة أخرى أو جزءًا من الكلمة" />}
      {res && res.results.length > 0 && (
        <>
          <p className="mb-3 text-sm text-slate-500">{arNum(res.results.length - Math.min(res.quranTotal, QURAN_LIMIT) + res.quranTotal)} نتيجة</p>
          {order.filter((k) => groups.has(k)).map((k) => (
            <section key={k} className="mb-5">
              <h2 className="mb-2 font-bold">{KIND_AR[k]} <span className="text-sm font-normal text-slate-500">({arNum(k === 'quran' ? res.quranTotal : groups.get(k)!.length)})</span></h2>
              <ul className="grid gap-2">
                {groups.get(k)!.map((r, i) => (
                  <li key={i}>
                    <Link to={r.to} className="card block !p-3">
                      <p className="font-bold">{r.title}</p>
                      {r.text && <p className={`line-clamp-3 text-slate-600 dark:text-slate-300 ${k === 'quran' ? 'quran text-xl' : 'text-sm'}`}>{r.text}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
              {k === 'quran' && res.quranTotal > QURAN_LIMIT && <p className="mt-2 text-sm text-slate-500">تُعرض أول {arNum(QURAN_LIMIT)} آية من {arNum(res.quranTotal)}. حدّد البحث بكلمات أكثر.</p>}
            </section>
          ))}
        </>
      )}
      {q.trim().length >= 2 && (
        <Link to={`/ketab?q=${encodeURIComponent(q.trim())}`} className="card mt-2 flex items-center justify-between !p-3">
          <span><b>ابحث عن «{q.trim()}» في جامع الكتب الإسلامية</b><br /><span className="text-xs text-slate-500">مرجع خارجي (ketabonline.com) · يحتاج إنترنت</span></span>
          <span aria-hidden>📚</span>
        </Link>
      )}
      {q.trim().length >= 2 && (
        <Link to={`/sites?q=${encodeURIComponent(q.trim())}`} className="card mt-2 flex items-center justify-between !p-3">
          <span><b>ابحث عن «{q.trim()}» في المواقع المرجعية</b><br /><span className="text-xs text-slate-500">الدرر السنية، الإسلام سؤال وجواب، الشبكة الإسلامية... · يحتاج إنترنت</span></span>
          <span aria-hidden>🌐</span>
        </Link>
      )}
      {q.trim().length >= 2 && (
        <Link to={`/archive?q=${encodeURIComponent(q.trim())}`} className="card mt-2 flex items-center justify-between !p-3">
          <span><b>ابحث عن «{q.trim()}» في أرشيف الإنترنت</b><br /><span className="text-xs text-slate-500">كتب PDF يمكن استيرادها للتطبيق (archive.org) · يحتاج إنترنت</span></span>
          <span aria-hidden>🏛️</span>
        </Link>
      )}
    </Page>
  );
}
