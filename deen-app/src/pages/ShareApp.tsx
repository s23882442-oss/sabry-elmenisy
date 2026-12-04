import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import Page from '../components/Page';
import { shareText } from '../lib/share';

export const appUrl = () => `${location.origin}${location.pathname}`;

/** شارك التطبيق مع العائلة: كود QR وخطوات التثبيت */
export default function ShareApp() {
  const url = appUrl();
  const [msg, setMsg] = useState('');
  const qr = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createDataURL(8, 2); }, [url]);
  const bip = (window as unknown as { __bip?: Event & { prompt: () => Promise<void> } }).__bip;

  return (
    <Page title="شارك التطبيق" back>
      <section className="card mb-4 text-center">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">خلّي أي حد من العيلة يصوّر الكود بكاميرا موبايله، أو ابعتله الرابط</p>
        <img src={qr} alt="كود QR لرابط التطبيق" className="mx-auto w-56 rounded-xl bg-white p-2" style={{ imageRendering: 'pixelated' }} />
        <p className="mt-2 break-all text-xs text-slate-500" dir="ltr">{url}</p>
        <div className="mt-3 flex justify-center gap-2">
          <button className="btn-primary" onClick={async () => { const r = await shareText(`تطبيق «ديني اليومي»: القرآن والأذان والأذكار، مجاني وبدون حساب وبدون إعلانات\n${url}`); if (r === 'copied') { setMsg('نُسخ الرابط ✓'); setTimeout(() => setMsg(''), 2000); } }}>مشاركة الرابط</button>
          {bip && <button className="btn-ghost" onClick={() => bip.prompt()}>ثبّته على هذا الجهاز</button>}
        </div>
        {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
      </section>

      <section className="card mb-4">
        <h2 className="mb-2 font-bold">📱 التثبيت على أندرويد</h2>
        <ol className="list-decimal space-y-1 pr-5 text-sm">
          <li>افتح الرابط في متصفح <b>Chrome</b>.</li>
          <li>اضغط على النقاط الثلاث ⋮ أعلى الشاشة.</li>
          <li>اختر <b>«تثبيت التطبيق»</b> أو «إضافة إلى الشاشة الرئيسية».</li>
          <li>هتلاقي أيقونة الكعبة على الشاشة الرئيسية، افتحه منها.</li>
        </ol>
      </section>
      <section className="card mb-4">
        <h2 className="mb-2 font-bold">🍎 التثبيت على آيفون</h2>
        <ol className="list-decimal space-y-1 pr-5 text-sm">
          <li>افتح الرابط في <b>Safari</b>.</li>
          <li>اضغط زر المشاركة (المربع اللي فيه سهم ⬆).</li>
          <li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b> ثم «إضافة».</li>
          <li>افتح التطبيق من الأيقونة (ضروري عشان الإشعارات والأذان).</li>
        </ol>
      </section>
      <section className="card text-sm">
        <h2 className="mb-1 font-bold">بعد التثبيت</h2>
        <p>من «الأذان والتذكير» يفعّل الأذان والإشعارات، ومن الإعدادات يختار بلده وطريقة الحساب. كل بيانات كل شخص بتفضل على جهازه هو بس.</p>
      </section>
    </Page>
  );
}
