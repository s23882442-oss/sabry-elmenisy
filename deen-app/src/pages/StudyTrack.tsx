import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import Markdown from '../components/Markdown';
import QuoteForm from '../components/QuoteForm';
import { db, getSetting, setSetting } from '../db/db';
import { arDate, arNum } from '../lib/date';

/** محرّك مشترك لدفتري السيرة والفقه: مجلدات ← مداخل ← اقتباسات */
export interface TrackCfg {
  kind: 'seerah' | 'fiqh';
  title: string;
  folderLabel: string;
  defaults: string[];
  customKey: string;
  hint: string;
}
export const SEERAH: TrackCfg = { kind: 'seerah', title: 'السيرة النبوية', folderLabel: 'المرحلة', defaults: ['قبل البعثة', 'العهد المكي', 'العهد المدني'], customKey: 'seerahEras', hint: 'دوّن ما تتعلمه من كتب السيرة ودروسها مع المصدر.' };
export const FIQH: TrackCfg = { kind: 'fiqh', title: 'الفقه', folderLabel: 'الباب', defaults: ['الطهارة', 'الصلاة', 'الصيام', 'الزكاة', 'الحج', 'المعاملات', 'الأسرة'], customKey: 'fiqhTopics', hint: 'دفترك الخاص: اكتب ما تدرسه مع المذهب أو الشيخ والمصدر. التطبيق لا يكتب أحكامًا من عنده.' };

interface Entry { id?: number; folder: string; title: string; body: string; sourceRef?: string; madhhab?: string; createdAt: number }
const table = (k: TrackCfg['kind']) => (k === 'seerah' ? db.seerah : db.fiqh);
async function list(k: TrackCfg['kind']): Promise<Entry[]> {
  if (k === 'seerah') return (await db.seerah.toArray()).map((e) => ({ ...e, folder: e.era }));
  return (await db.fiqh.toArray()).map((e) => ({ ...e, folder: e.topic }));
}
async function saveEntry(k: TrackCfg['kind'], e: Entry) {
  const { folder, ...rest } = e;
  if (k === 'seerah') { const { madhhab: _m, ...r } = rest; void _m; return e.id ? db.seerah.update(e.id, { ...r, era: folder }) : db.seerah.add({ ...r, era: folder }); }
  return e.id ? db.fiqh.update(e.id, { ...rest, topic: folder }) : db.fiqh.add({ ...rest, topic: folder });
}

export function TrackHome({ cfg }: { cfg: TrackCfg }) {
  const entries = useLiveQuery(() => list(cfg.kind), [cfg.kind], [] as Entry[]);
  const custom = useLiveQuery(() => getSetting<string[]>(cfg.customKey, []), [cfg.customKey], []);
  const [folder, setFolder] = useState('');
  const [q, setQ] = useState('');
  const folders = [...new Set([...cfg.defaults, ...custom, ...entries.map((e) => e.folder)])];
  const s = q.trim();
  const shown = entries.filter((e) => (!folder || e.folder === folder) && (!s || e.title.includes(s) || e.body.includes(s) || (e.sourceRef ?? '').includes(s) || (e.madhhab ?? '').includes(s))).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <Page title={cfg.title} back actions={<Link to={`/${cfg.kind}/new${folder ? `?folder=${encodeURIComponent(folder)}` : ''}`} className="btn-primary !min-h-10" aria-label="مدخل جديد"><Icon name="plus" /></Link>}>
      <p className="mb-3 text-sm text-slate-500">{cfg.hint}</p>
      <input className="input mb-3" placeholder="ابحث في المداخل" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <button className={`card !p-3 text-right ${!folder ? 'ring-2 ring-teal-600' : ''}`} onClick={() => setFolder('')}>📚 الكل <span className="text-xs text-slate-500">({arNum(entries.length)})</span></button>
        {folders.map((f) => (
          <button key={f} className={`card !p-3 text-right ${folder === f ? 'ring-2 ring-teal-600' : ''}`} onClick={() => setFolder(f)}>
            📁 {f} <span className="text-xs text-slate-500">({arNum(entries.filter((e) => e.folder === f).length)})</span>
          </button>
        ))}
        <button className="card !p-3 text-right text-teal-700 dark:text-teal-400" onClick={async () => { const n = prompt(`اسم ${cfg.folderLabel} الجديد`); if (n?.trim()) await setSetting(cfg.customKey, [...custom, n.trim()]); }}>＋ {cfg.folderLabel} جديد</button>
      </div>
      {shown.length === 0 ? <Empty title="لا توجد مداخل" hint="ابدأ بتدوين أول درس"><Link className="btn-primary mt-2" to={`/${cfg.kind}/new${folder ? `?folder=${encodeURIComponent(folder)}` : ''}`}>مدخل جديد</Link></Empty> : (
        <ul className="grid gap-2">
          {shown.map((e) => (
            <li key={e.id}><Link to={`/${cfg.kind}/${e.id}`} className="card block !p-3">
              <p className="font-bold">{e.title}</p>
              <p className="line-clamp-2 text-sm text-slate-500">{e.body}</p>
              <p className="mt-1 text-xs text-slate-400">📁 {e.folder}{e.madhhab ? ` · ${e.madhhab}` : ''} · {arDate(new Date(e.createdAt), { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            </Link></li>
          ))}
        </ul>
      )}
    </Page>
  );
}

export function TrackEntry({ cfg }: { cfg: TrackCfg }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const isNew = id === 'new';
  const custom = useLiveQuery(() => getSetting<string[]>(cfg.customKey, []), [cfg.customKey], []);
  const quotes = useLiveQuery(() => isNew ? [] : db.quotes.where('sourceType').equals(cfg.kind).filter((q) => q.sourceId === Number(id)).toArray(), [id], []);
  const [e, setE] = useState<Entry | null>(isNew ? { folder: params.get('folder') || cfg.defaults[0], title: '', body: '', createdAt: Date.now() } : null);
  const [editing, setEditing] = useState(isNew);
  const [quoting, setQuoting] = useState(false);
  const folders = [...new Set([...cfg.defaults, ...custom])];

  useEffect(() => {
    if (isNew) return;
    list(cfg.kind).then((all) => setE(all.find((x) => x.id === Number(id)) ?? null));
  }, [id, isNew, cfg.kind, editing]);

  if (!e) return null;
  const set = (p: Partial<Entry>) => setE({ ...e, ...p });

  if (editing) return (
    <Page title={isNew ? 'مدخل جديد' : 'تعديل'} back>
      <form className="grid gap-3" onSubmit={async (ev) => {
        ev.preventDefault();
        if (!e.title.trim()) return alert('العنوان مطلوب');
        const r = await saveEntry(cfg.kind, { ...e, title: e.title.trim() });
        setEditing(false);
        if (isNew) nav(`/${cfg.kind}/${r}`, { replace: true });
      }}>
        <div><label className="label" htmlFor="f">{cfg.folderLabel}</label><select id="f" className="input" value={e.folder} onChange={(x) => set({ folder: x.target.value })}>{[...new Set([...folders, e.folder])].map((f) => <option key={f}>{f}</option>)}</select></div>
        <div><label className="label" htmlFor="t">العنوان</label><input id="t" className="input" value={e.title} onChange={(x) => set({ title: x.target.value })} /></div>
        <div><label className="label" htmlFor="b">ملاحظاتي (يدعم Markdown)</label><textarea id="b" className="input min-h-60" value={e.body} onChange={(x) => set({ body: x.target.value })} /></div>
        {cfg.kind === 'fiqh' && <div><label className="label" htmlFor="m">المذهب أو الشيخ</label><input id="m" className="input" placeholder="مثال: المذهب الشافعي" value={e.madhhab ?? ''} onChange={(x) => set({ madhhab: x.target.value || undefined })} /></div>}
        <div><label className="label" htmlFor="s">المصدر (كتاب/درس/رابط)</label><input id="s" className="input" value={e.sourceRef ?? ''} onChange={(x) => set({ sourceRef: x.target.value || undefined })} /></div>
        <div className="flex gap-2"><button className="btn-primary flex-1">حفظ</button>{!isNew && <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>إلغاء</button>}</div>
      </form>
    </Page>
  );

  return (
    <Page title={e.title} back actions={<button className="btn-ghost !min-h-10 !px-3" aria-label="تعديل" onClick={() => setEditing(true)}><Icon name="edit" /></button>}>
      <p className="mb-2 text-sm text-slate-500">📁 {e.folder}{e.madhhab ? ` · ${e.madhhab}` : ''}</p>
      <div className="card mb-3"><Markdown text={e.body || '—'} /></div>
      {e.sourceRef && <p className="mb-3 text-sm">📖 المصدر: {/^https?:\/\//.test(e.sourceRef) ? <a className="underline" href={e.sourceRef} target="_blank" rel="noreferrer">{e.sourceRef}</a> : e.sourceRef}</p>}
      <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">اقتباسات</h2><button className="btn-primary !min-h-10" onClick={() => setQuoting(true)}><Icon name="plus" />اقتباس</button></div>
      {quoting && <div className="mb-3"><QuoteForm sourceType={cfg.kind} sourceId={e.id} sourceLabel={`${cfg.title}: ${e.title}`} locatorLabel="المرجع (صفحة/دقيقة)" initialLocator={e.sourceRef ?? ''} onDone={() => setQuoting(false)} /></div>}
      <ul className="grid gap-2">{quotes.map((q) => <li key={q.id} className="card !p-3">«{q.text}»</li>)}</ul>
      <button className="btn-danger mt-6 w-full" onClick={async () => { if (confirm('حذف المدخل؟')) { await table(cfg.kind).delete(e.id!); nav(`/${cfg.kind}`, { replace: true }); } }}>حذف</button>
    </Page>
  );
}
