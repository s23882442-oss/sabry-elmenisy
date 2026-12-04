import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { copyText } from '../lib/share';
import { DEFAULT_PROXY, getProxy, normalizeProxy, setProxy, testProxy } from '../lib/ketab';
// نسخة من سطر واحد: محرر Cloudflare على الموبايل يفسد الكود متعدد الأسطر عند اللصق
import workerCode from '../../cloudflare/ketab-proxy.min.js?raw';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
type Status = { ok: boolean; message: string; ia?: boolean } | null;

/** حالة وسيط Cloudflare وخطوات تشغيله؛ رابط الوسيط مضبوط مسبقًا ويمكن تغييره */
export default function KetabProxySetup({ onReady, needIa }: { onReady?: () => void; needIa?: boolean }) {
  const proxy = useLiveQuery(() => getProxy(), [], '');
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');

  const outdated = !!(needIa && status?.ok && !status.ia);
  async function check(base = proxy, notify = false) {
    if (!base) return;
    setBusy(true);
    const t = await testProxy(base);
    setStatus(t); setBusy(false);
    if (t.ok && (!needIa || t.ia) && notify) onReady?.();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (proxy) check(proxy); }, [proxy]);

  async function saveCustom() {
    const v = normalizeProxy(val);
    if (!v) { setNote('الرابط غير صحيح، يجب أن يبدأ بـ https://'); return; }
    setBusy(true);
    const t = await testProxy(v);
    setBusy(false);
    if (!t.ok) { setNote(t.message); return; }
    await setProxy(v); setEditing(false); setVal(''); setNote(''); onReady?.();
  }

  return (
    <div className="grid gap-3 text-sm leading-7">
      <p>الوسيط: <span dir="ltr" className="break-all font-mono text-xs">{proxy}</span></p>
      <p className={busy ? 'text-slate-500' : status?.ok ? 'font-bold text-emerald-600' : 'font-bold text-amber-700 dark:text-amber-300'} role="status">
        {busy ? 'جارٍ فحص الوسيط...' : outdated ? 'الوسيط يعمل لكنه إصدار قديم لا يدعم تنزيل كتب أرشيف الإنترنت' : status?.ok ? 'الوسيط يعمل ✓' : 'الوسيط لم يُجهَّز بعد'}
      </p>

      {!busy && status && (!status.ok || outdated) && (
        <>
          <p>{outdated
            ? 'المتصفح يمنع التطبيق من تنزيل الكتب من أرشيف الإنترنت مباشرة، فيمرّ التنزيل عبر وسيطك على Cloudflare. حدّث كوده مرة واحدة (يُفضّل من الكمبيوتر):'
            : 'موقع جامع الكتب لا يسمح للتطبيقات بقراءة نتائجه مباشرة، لذا يمرّ البحث عبر وسيطك على Cloudflare. بقيت خطوة واحدة: لصق كود الوسيط.'}</p>
          <ol className="list-decimal space-y-1 pr-5">
            <li>اضغط: <button className="btn-primary !min-h-10 mt-1 w-full" onClick={async () => setNote((await copyText(workerCode)) ? 'نُسخ كود الوسيط ✓ الصقه في Cloudflare' : 'تعذّر النسخ')}>نسخ كود الوسيط</button></li>
            <li>افتح <a className="underline" href="https://dash.cloudflare.com/?to=/:account/workers-and-pages" {...ext}>Cloudflare ← Workers &amp; Pages</a> واختر <b dir="ltr">ketab-proxy</b>.</li>
            <li>اضغط أيقونة <b dir="ltr">&lt;/&gt;</b> أو <b>تحرير التعليمات البرمجية</b> (Edit code).</li>
            <li>حدّد كل الكود الموجود وامسحه، والصق الكود المنسوخ.</li>
            <li>اضغط <b>نشر</b> (Deploy)، ثم ارجع هنا واضغط «جرّب الآن».</li>
          </ol>
        </>
      )}
      {note && <p className="text-emerald-700 dark:text-emerald-400" role="status">{note}</p>}

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary !min-h-10 flex-1" disabled={busy} onClick={() => check(proxy, true)}>{status?.ok && !outdated ? 'إعادة الفحص' : 'جرّب الآن'}</button>
        <button className="btn-ghost !min-h-10 flex-1" onClick={() => { setEditing((v) => !v); setVal(proxy); setNote(''); }}>تغيير الرابط</button>
        {proxy !== DEFAULT_PROXY && <button className="btn-ghost !min-h-10 flex-1" onClick={() => setProxy('')}>الرابط الافتراضي</button>}
      </div>
      {editing && (
        <div className="flex gap-2">
          <input className="input" dir="ltr" placeholder="https://ketab-proxy.xxxx.workers.dev" value={val} onChange={(e) => setVal(e.target.value)} aria-label="رابط الوسيط" />
          <button className="btn-primary" disabled={busy || !val.trim()} onClick={saveCustom}>حفظ</button>
        </div>
      )}
      <p className="text-xs text-slate-500">الوسيط يمرّر البحث والفهارس وتنزيل ملفات PDF من أرشيف الإنترنت فقط، ويقبل الطلبات من موقع تطبيقك وحده، ولا يحفظ أي بيانات عنك.</p>
    </div>
  );
}
