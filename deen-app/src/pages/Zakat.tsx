import { useEffect, useState } from 'react';
import Page from '../components/Page';
import { getSetting, setSetting } from '../db/db';
import { NISAB_GRAMS, RATE, SOURCE, computeZakat, toKarat21 } from '../lib/zakat';

const fmt = (n: number) => n.toLocaleString('ar-EG', { maximumFractionDigits: 2 });
const num = (s: string) => { const v = parseFloat(s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٬]/g, '').replace('٫', '.')); return Number.isFinite(v) ? v : 0; };

interface Form { price: string; cash: string; g24: string; g21: string; g18: string; inv: string; debts: string; currency: string }
const EMPTY: Form = { price: '', cash: '', g24: '', g21: '', g18: '', inv: '', debts: '', currency: 'ج.م' };

export default function Zakat() {
  const [f, setF] = useState<Form>(EMPTY);
  useEffect(() => { getSetting<Partial<Form>>('zakatForm', {}).then((v) => setF({ ...EMPTY, ...v })); }, []);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => { const v = { ...f, [k]: e.target.value }; setF(v); setSetting('zakatForm', v); };
  const grams21 = toKarat21(num(f.g24), 24) + num(f.g21) + toKarat21(num(f.g18), 18);
  const r = computeZakat({ gold21Price: num(f.price), cash: num(f.cash), goldSavingsGrams21: grams21, investments: num(f.inv), debts: num(f.debts) });
  const c = f.currency;
  const field = (k: keyof Form, label: string, hint?: string) => (
    <label className="block"><span className="label">{label}</span>
      <input className="input" inputMode="decimal" value={f[k]} onChange={set(k)} placeholder="٠" />
      {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}</label>
  );

  return (
    <Page title="حاسبة الزكاة" back>
      <p className="card mb-4 text-sm leading-relaxed">
        تحسب <b>زكاة المال</b> على ما ورد في فتوى <a className="text-teal-700 underline dark:text-teal-400" href={SOURCE.url} target="_blank" rel="noreferrer">دار الإفتاء المصرية</a>:
        النصاب قيمة <b>{fmt(NISAB_GRAMS)} جرامًا من الذهب عيار ٢١</b>، والواجب <b>ربع العشر ({fmt(RATE * 100)}٪)</b> إذا مرّ على المال عام هجري كامل وكان زائدًا عن حاجاتك الأساسية.
      </p>

      <section className="card mb-4 grid gap-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">{field('price', 'سعر جرام الذهب عيار ٢١ اليوم', 'اكتبه من محل ذهب أو موقع أسعار موثوق')}</div>
          <label className="w-24"><span className="label">العملة</span><input className="input" value={f.currency} onChange={set('currency')} aria-label="العملة" /></label>
        </div>
        {r.nisab > 0 && <p className="rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-800/60">النصاب اليوم: <b>{fmt(r.nisab)} {c}</b></p>}
        {field('cash', 'النقود والمدخرات والحسابات البنكية')}
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="label">ذهب مدّخر للادخار أو الاستثمار (بالجرام)</legend>
          {field('g24', 'عيار ٢٤')}{field('g21', 'عيار ٢١')}{field('g18', 'عيار ١٨')}
        </fieldset>
        {field('inv', 'أسهم وشهادات وبضاعة تجارة (بقيمتها الحالية)')}
        {field('debts', 'ديون مستحقة عليك الآن', 'تُخصم من المال')}
      </section>

      <section className={`card mb-4 text-center ${r.reached ? 'ring-2 ring-teal-600' : ''}`} aria-live="polite">
        <p className="text-sm text-slate-500">إجمالي المال الخاضع للحساب</p>
        <p className="text-xl font-bold">{fmt(r.total)} {c}</p>
        {!r.nisab ? <p className="mt-2 text-sm text-slate-500">اكتب سعر جرام الذهب أولًا</p>
          : r.reached ? (<><p className="mt-3 text-sm text-slate-500">الزكاة الواجبة</p><p className="text-3xl font-bold text-teal-700 dark:text-teal-400">{fmt(r.zakat)} {c}</p></>)
            : <p className="mt-2 font-bold">لم يبلغ المال النصاب ({fmt(r.nisab)} {c})</p>}
      </section>

      <p className="text-xs leading-relaxed text-slate-500">
        هذه حاسبة أرقام فقط. حُليّ الزينة الملبوسة، والديون التي لك عند الناس، والأموال المختلطة، وزكاة الزروع والأنعام وزكاة الفطر لها أحكام خاصة؛ اسأل فيها دار الإفتاء أو من تثق في علمه.
        تحويل العيارات حسابي حسب نسبة الذهب الخالص. البيانات تبقى على جهازك.
      </p>
    </Page>
  );
}
