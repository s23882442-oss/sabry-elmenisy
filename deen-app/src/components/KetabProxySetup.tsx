import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { copyText } from '../lib/share';
import { getProxy, normalizeProxy, setProxy, testProxy } from '../lib/ketab';
import workerCode from '../../cloudflare/ketab-proxy.js?raw';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** إعداد وسيط Cloudflare الذي يسمح للتطبيق بالبحث في جامع الكتب من داخله */
export default function KetabProxySetup({ onReady }: { onReady?: () => void }) {
  const proxy = useLiveQuery(() => getProxy(), [], '');
  const [val, setVal] = useState('');
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  async function save() {
    setBusy(true); setState(null);
    // نختبر الرابط أولًا ولا نحفظه إلا إذا عمل، حتى لا يبقى رابط خاطئ محفوظًا
    const v = normalizeProxy(val);
    if (!v) { setState({ ok: false, message: 'الرابط غير صحيح، يجب أن يبدأ بـ https://' }); setBusy(false); return; }
    const t = await testProxy(v);
    setState(t);
    if (t.ok) { await setProxy(v); setEditing(false); setVal(''); onReady?.(); }
    setBusy(false);
  }

  if (proxy && !editing) {
    return (
      <div className="grid gap-2 text-sm">
        <p>الوسيط: <span dir="ltr" className="break-all font-mono text-xs">{proxy}</span></p>
        {state && <p className={state.ok ? 'text-emerald-600' : 'text-rose-600'} role="status">{state.message}</p>}
        <div className="flex gap-2">
          <button className="btn-ghost !min-h-10 flex-1" disabled={busy} onClick={async () => { setBusy(true); setState(await testProxy(proxy)); setBusy(false); }}>{busy ? 'جارٍ الاختبار...' : 'اختبار'}</button>
          <button className="btn-ghost !min-h-10 flex-1" onClick={() => { setEditing(true); setVal(proxy); setState(null); }}>تغيير</button>
          <button className="btn-ghost !min-h-10 flex-1 text-rose-600" onClick={() => setProxy('')}>إزالة</button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3 text-sm leading-7">
      <p>موقع جامع الكتب لا يسمح للتطبيقات بقراءة نتائجه مباشرة، لذلك نحتاج «وسيطًا» صغيرًا مجانيًا على حسابك في Cloudflare. يتم الإعداد مرة واحدة (حوالي ١٠ دقائق):</p>
      <ol className="list-decimal space-y-1 pr-5">
        <li>افتح <a className="underline" href="https://dash.cloudflare.com/sign-up" {...ext}>dash.cloudflare.com</a> وأنشئ حسابًا مجانيًا وأكّد بريدك.</li>
        <li>من القائمة اختر <b>Workers &amp; Pages</b> (قد تكون تحت <b>Compute</b>) ثم <b>Create</b> ← <b>Create Worker</b> (أو Start with Hello World).</li>
        <li>سمّه <b dir="ltr">ketab-proxy</b> واضغط <b>Deploy</b>.</li>
        <li>اضغط <b>Edit code</b>، امسح كل الكود الموجود، والصق كود الوسيط:
          <button className="btn-primary mt-1 w-full" onClick={async () => setState({ ok: await copyText(workerCode), message: 'نُسخ كود الوسيط، الصقه في Cloudflare' })}>نسخ كود الوسيط</button>
        </li>
        <li>اضغط <b>Deploy</b>، ثم انسخ رابط الـ Worker (ينتهي بـ <span dir="ltr">workers.dev</span>) والصقه هنا:</li>
      </ol>
      <div className="flex gap-2">
        <input className="input" dir="ltr" placeholder="https://ketab-proxy.xxxx.workers.dev" value={val} onChange={(e) => setVal(e.target.value)} aria-label="رابط الوسيط" />
        <button className="btn-primary" disabled={busy || !val.trim()} onClick={save}>{busy ? '...' : 'حفظ'}</button>
      </div>
      {state && <p className={state.ok ? 'text-emerald-600' : 'text-rose-600'} role="status">{state.message}</p>}
      {editing && <button className="btn-ghost" onClick={() => { setEditing(false); setState(null); }}>إلغاء</button>}
      <p className="text-xs text-slate-500">الوسيط يمرّر البحث والفهارس فقط، ويقبل الطلبات من موقع تطبيقك وحده، ولا يحفظ أي بيانات عنك. الخطة المجانية تكفي (١٠٠ ألف طلب يوميًا).</p>
    </div>
  );
}
