import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import { db, type RefSite } from '../db/db';
import { normalizeArabic } from '../lib/arabic';
import { arNum } from '../lib/date';
import { waybackAll, waybackLatest } from '../lib/archive';
import { SITE_CATEGORIES, domainOf, findSiteLink, normalizeUrl, seedSites, siteSearchLink } from '../lib/sites';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
const blank = (): RefSite => ({ name: '', url: '', category: 'عام', note: '', sortOrder: 0 });

export default function Sites() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [cat, setCat] = useState<string>('الكل');
  const [form, setForm] = useState<RefSite | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { seedSites(); }, []);
  useEffect(() => { setParams(q ? { q } : {}, { replace: true }); }, [q, setParams]);
  const sites = useLiveQuery(() => db.sites.orderBy('sortOrder').toArray(), [], [] as RefSite[]);

  const used = SITE_CATEGORIES.filter((c) => sites.some((s) => s.category === c));
  const shown = sites.filter((s) => cat === 'الكل' || s.category === cat);
  const nq = normalizeArabic(q);
  const nameHits = nq ? shown.filter((s) => normalizeArabic(`${s.name} ${s.note ?? ''} ${s.url ?? ''}`).includes(nq)) : [];
  const missing = sites.filter((s) => !s.url).length;

  async function save() {
    if (!form) return;
    const name = form.name.trim();
    if (!name) { setErr('اكتب اسم الموقع'); return; }
    const url = normalizeUrl(form.url ?? '');
    if (url === null) { setErr('الرابط غير صحيح، مثال: dorar.net'); return; }
    const row = { ...form, name, url: url || undefined, note: form.note?.trim() || undefined };
    if (row.id) await db.sites.put(row);
    else {
      const max = sites.reduce((m, s) => Math.max(m, s.sortOrder), -1);
      const { id: _id, ...rest } = row;
      await db.sites.add({ ...rest, sortOrder: max + 1, builtin: false });
    }
    setForm(null); setErr('');
  }

  return (
    <Page title="المواقع المرجعية" back actions={<button className="btn-primary !min-h-10 !px-3 text-sm" onClick={() => { setForm(blank()); setErr(''); }}><Icon name="plus" />موقع</button>}>
      <input type="search" className="input mb-2" placeholder="ابحث في كل المواقع عن موضوع أو مسألة..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في المواقع" />
      <p className="mb-3 text-xs leading-6 text-slate-500">
        اكتب موضوعًا ثم اضغط «ابحث فيه» على أي موقع لعرض نتائجه من محرك DuckDuckGo. المواقع تُفتح في المتصفح وتحتاج إنترنت، والتطبيق يحفظ الروابط فقط. إن تعطّل موقع أو حُذفت صفحة، افتح «أرشيف الإنترنت» لترى نسخة محفوظة منه.
        تأكد دائمًا من المصدر ودرجة الحديث من الموقع نفسه.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {['الكل', ...used].map((c) => (
          <button key={c} className={`chip ${cat === c ? 'chip-on' : ''}`} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>

      {form && (
        <section className="card mb-4 grid gap-2 ring-2 ring-teal-600">
          <h2 className="font-bold">{form.id ? 'تعديل الموقع' : 'موقع جديد'}</h2>
          <input className="input" placeholder="اسم الموقع" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="اسم الموقع" />
          <input className="input" dir="ltr" placeholder="https://example.com" value={form.url ?? ''} onChange={(e) => setForm({ ...form, url: e.target.value })} aria-label="رابط الموقع" />
          <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label="التصنيف">
            {SITE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input className="input" placeholder="ملاحظة (اختياري)" value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.target.value })} aria-label="ملاحظة" />
          {err && <p className="text-sm text-rose-600" role="alert">{err}</p>}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={save}>حفظ</button>
            <button className="btn-ghost flex-1" onClick={() => { setForm(null); setErr(''); }}>إلغاء</button>
          </div>
        </section>
      )}

      {q.trim() && nameHits.length > 0 && <p className="mb-2 text-sm text-slate-500">مواقع يطابق اسمها بحثك: {nameHits.map((s) => s.name).join('، ')}</p>}
      {missing > 0 && cat === 'الكل' && !q && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{arNum(missing)} مواقع بدون رابط لأننا لم نتأكد من عنوانها. اضغط «ابحث عن الموقع» ثم «أضف الرابط».</p>}

      {shown.length === 0 ? <Empty title="لا مواقع في هذا التصنيف" /> : (
        <ul className="grid gap-2">
          {shown.map((s) => (
            <li key={s.id} className="card !p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-7">{s.name}</p>
                  <p className="text-xs text-slate-500">{s.category}{s.url ? <> · <span dir="ltr">{domainOf(s.url)}</span></> : ' · بدون رابط'}</p>
                  {s.note && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{s.note}</p>}
                </div>
                <button className="p-2 text-slate-500" aria-label={`تعديل ${s.name}`} onClick={() => { setForm({ ...s, url: s.url ?? '', note: s.note ?? '' }); setErr(''); window.scrollTo({ top: 0 }); }}><Icon name="edit" className="h-5 w-5" /></button>
                <button className="p-2 text-rose-600" aria-label={`حذف ${s.name}`} onClick={() => { if (confirm(`حذف «${s.name}»؟`)) db.sites.delete(s.id!); }}><Icon name="trash" className="h-5 w-5" /></button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {s.url ? (
                  <>
                    <a className="btn-ghost !min-h-10 text-sm" href={s.url} {...ext}>فتح الموقع ↗</a>
                    {q.trim() && <a className="btn-primary !min-h-10 text-sm" href={siteSearchLink(s.url, q.trim())} {...ext}>ابحث فيه عن «{q.trim()}» ↗</a>}
                    {/archive\.org/.test(s.url) ? (
                      <Link className="btn-primary !min-h-10 text-sm" to={q.trim() ? `/archive?q=${encodeURIComponent(q.trim())}` : '/archive'}>ابحث في كتبه من التطبيق</Link>
                    ) : (
                      <details className="w-full text-sm">
                        <summary className="cursor-pointer py-1 text-slate-500">أرشيف الإنترنت</summary>
                        <div className="mt-1 flex flex-wrap gap-2">
                          <a className="btn-ghost !min-h-10 text-sm" href={waybackLatest(s.url)} {...ext}>نسخة أرشيفية ↗</a>
                          <a className="btn-ghost !min-h-10 text-sm" href={waybackAll(s.url)} {...ext}>كل النسخ المحفوظة ↗</a>
                        </div>
                      </details>
                    )}
                  </>
                ) : (
                  <>
                    <a className="btn-ghost !min-h-10 text-sm" href={findSiteLink(s.name)} {...ext}>ابحث عن الموقع ↗</a>
                    <button className="btn-primary !min-h-10 text-sm" onClick={() => { setForm({ ...s, url: '', note: s.note ?? '' }); setErr(''); window.scrollTo({ top: 0 }); }}>أضف الرابط</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
