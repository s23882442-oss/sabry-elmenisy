import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Page, { Empty } from '../components/Page';
import { db } from '../db/db';
import { arNum } from '../lib/date';
import { importPdfBlob } from '../lib/books';
import KetabProxySetup from '../components/KetabProxySetup';
import { IaError, type IaFile, type IaItem, downloadPdf, fileUrl, iaBase, itemUrl, mb, pdfFiles, searchArchive, thumbUrl } from '../lib/archive';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

export default function Archive() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [arabic, setArabic] = useState(true);
  const [items, setItems] = useState<IaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2500); };
  const lastRun = useRef('');
  const [ready, setReady] = useState<boolean | null>(null);
  const [needSetup, setNeedSetup] = useState(false);
  useEffect(() => { iaBase(true).then((b) => setReady(!!b)); }, []);

  async function run(p = 1, text = q) {
    const t = text.trim();
    if (!t) return;
    setBusy(true); setErr('');
    if (p === 1) setParams({ q: t }, { replace: true });
    try {
      const r = await searchArchive(t, p, arabic);
      setItems(p === 1 ? r.items : [...items, ...r.items]); setTotal(r.total); setMore(r.hasMore); setPage(p);
    } catch (e) { setErr(e instanceof IaError ? e.message : 'تعذّر البحث'); if (e instanceof IaError && e.kind === 'needproxy') setNeedSetup(true); if (p === 1) setItems([]); }
    setBusy(false);
  }
  useEffect(() => {
    const u = params.get('q') ?? '';
    if (u && u !== lastRun.current) { lastRun.current = u; setQ(u); run(1, u); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  return (
    <Page title="أرشيف الإنترنت" back>
      <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); lastRun.current = q.trim(); run(1); }}>
        <input type="search" className="input" placeholder="اسم كتاب أو مؤلف..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في أرشيف الإنترنت" />
        <button className="btn-primary" disabled={busy}>بحث</button>
      </form>
      <label className="mb-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={arabic} onChange={(e) => setArabic(e.target.checked)} className="h-5 w-5 accent-teal-700" />الكتب العربية فقط
      </label>
      <p className="mb-4 text-xs leading-6 text-slate-500">
        أرشيف الإنترنت (archive.org) مكتبة عامة مجانية فيها آلاف الكتب الإسلامية بصيغة PDF. «استيراد PDF» ينزّل الكتاب إلى التطبيق لتقرأه بدون إنترنت مع التظليل والعلامات.
        يُرسل نص البحث إلى archive.org. تأكد من موثوقية النسخة والمحقق قبل الاعتماد عليها.
      </p>

      {ready === false && (
        <details className="card mb-3 !p-3" open={needSetup}>
          <summary className="cursor-pointer font-bold text-amber-700 dark:text-amber-300">⚙️ لتنزيل الكتب مباشرة داخل التطبيق: حدّث الوسيط (مرة واحدة)</summary>
          <div className="mt-2"><KetabProxySetup needIa onReady={() => { iaBase(true).then((b) => { setReady(!!b); if (b) { setErr(''); setNeedSetup(false); if (q.trim()) run(1); } }); }} /></div>
        </details>
      )}
      {err && <p className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" role="alert">{err}. <a className="underline" href={`https://archive.org/search?query=${encodeURIComponent(q)}&and[]=mediatype%3A%22texts%22`} {...ext}>ابحث على الموقع ↗</a></p>}
      {busy && items.length === 0 && <p className="text-center text-slate-500">جارٍ البحث...</p>}
      {!busy && !err && items.length === 0 && lastRun.current && <Empty title="لا نتائج" hint={arabic ? 'جرّب إلغاء «الكتب العربية فقط» أو كلمة أخرى.' : 'جرّب كلمة أخرى.'} />}
      {items.length > 0 && <p className="mb-2 text-sm text-slate-500">{arNum(total)} نتيجة</p>}

      <ul className="grid gap-3">{items.map((it) => <Item key={it.id} it={it} flash={flash} onNeed={() => { setReady(false); setNeedSetup(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />)}</ul>
      {more && <button className="btn-ghost mt-3 w-full" disabled={busy} onClick={() => run(page + 1)}>{busy ? 'جارٍ...' : 'المزيد'}</button>}
      {toast && <p className="pointer-events-none fixed inset-x-6 bottom-24 z-50 mx-auto max-w-sm rounded-xl bg-slate-900 p-3 text-center text-sm text-white shadow-xl" role="status">{toast}</p>}
    </Page>
  );
}

function Item({ it, flash, onNeed }: { it: IaItem; flash: (t: string) => void; onNeed: () => void }) {
  const nav = useNavigate();
  const [files, setFiles] = useState<IaFile[] | null>(null);
  const [pick, setPick] = useState(false);
  const [prog, setProg] = useState<{ done: number; total?: number } | null>(null);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);

  async function start() {
    setErr('');
    try {
      const f = files ?? await pdfFiles(it.id);
      setFiles(f);
      if (f.length === 0) { setErr('لا يوجد ملف PDF في هذا العنصر. افتحه على الموقع لرؤية الصيغ الأخرى.'); return; }
      if (f.length === 1 || f.filter((x) => !/_text\.pdf$/i.test(x.name)).length === 1) { get(f.find((x) => !/_text\.pdf$/i.test(x.name)) ?? f[0]); return; }
      if (f.length === 1) get(f[0]); else setPick(true);
    } catch (e) { if (e instanceof IaError && e.kind === 'needproxy') onNeed(); setErr(e instanceof IaError ? e.message : 'تعذّر قراءة ملفات العنصر'); }
  }

  async function get(f: IaFile) {
    setPick(false); setErr('');
    const ac = new AbortController(); abort.current = ac;
    setProg({ done: 0, total: f.size });
    try {
      const blob = await downloadPdf(it.id, f.name, (done, total) => setProg({ done, total: total ?? f.size }), ac.signal);
      setProg(null);
      const id = await importPdfBlob(blob, it.title, { author: it.creator, source: 'archive', sourceUrl: it.id });
      flash('استُورد الكتاب إلى «لم أبدأ بعد» ✓');
      if (confirm('استُورد الكتاب. تفتحه الآن؟')) nav(`/books/${id}`);
    } catch (e) {
      setProg(null);
      if ((e as Error).name === 'AbortError') return;
      if (e instanceof IaError && e.kind === 'needproxy') onNeed();
      setErr(e instanceof IaError ? (e.kind === 'needproxy' ? e.message : `${e.message}.`) : `تعذّر فتح الملف: ${(e as Error).message}`);
    }
  }

  async function addOnline() {
    if (await db.books.filter((b) => b.source === 'archive' && b.sourceUrl === it.id).first()) { flash('الكتاب في مكتبتك من قبل'); return; }
    await db.books.add({ title: it.title, author: it.creator, cover: undefined, totalPages: 0, lastPage: 1, addedAt: Date.now(), kind: 'online', status: 'unread', source: 'archive', sourceUrl: it.id });
    flash('أُضيف إلى «كتبي» لمتابعة قراءته على الموقع ✓');
  }

  const pctv = prog?.total ? Math.round((prog.done / prog.total) * 100) : null;
  return (
    <li className="card flex gap-3 !p-3">
      <img src={thumbUrl(it.id)} alt="" loading="lazy" className="h-28 w-20 shrink-0 rounded-lg bg-slate-200 object-cover dark:bg-slate-800" onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-bold leading-7">{it.title}</p>
        <p className="line-clamp-1 text-sm text-slate-500">{it.creator || 'مؤلف غير مذكور'}{it.year ? ` · ${it.year}` : ''}{it.downloads ? ` · ${arNum(it.downloads)} تنزيل` : ''}</p>
        {!prog && (
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-primary !min-h-10 text-sm" onClick={start}>⬇ استيراد PDF</button>
            <a className="btn-ghost !min-h-10 text-sm" href={itemUrl(it.id)} {...ext}>فتح ↗</a>
            <button className="btn-ghost !min-h-10 text-sm" onClick={addOnline}>📚 أضف لكتبي</button>
          </div>
        )}
        {pick && files && (
          <div className="mt-2 grid gap-1" role="group" aria-label="اختر ملف PDF">
            <p className="text-sm font-bold">هذا العنصر فيه أكثر من ملف (أجزاء أو نسخ):</p>
            {files.map((f) => (
              <button key={f.name} className="chip justify-between text-right" onClick={() => get(f)}>
                <span className="truncate" dir="auto">{f.name}</span><span className="shrink-0 text-xs opacity-70">{mb(f.size)}</span>
              </button>
            ))}
          </div>
        )}
        {prog && (
          <div className="mt-2" role="status">
            <div className="h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-800"><div className={`h-full bg-teal-600 ${pctv === null ? 'w-1/3 animate-pulse' : ''}`} style={pctv !== null ? { width: `${pctv}%` } : undefined} /></div>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
              <span>جارٍ التنزيل {pctv !== null ? `${arNum(pctv)}٪` : ''} · {mb(prog.done)}{prog.total ? ` من ${mb(prog.total)}` : ''}</span>
              <button className="text-rose-600 underline" onClick={() => abort.current?.abort()}>إلغاء</button>
            </div>
          </div>
        )}
        {err && (
          <p className="mt-2 text-sm text-rose-600" role="alert">{err}
            {files?.[0] && <> <a className="underline" href={fileUrl(it.id, files[0].name)} {...ext}>تنزيل الملف ↗</a></>}
          </p>
        )}
      </div>
    </li>
  );
}
