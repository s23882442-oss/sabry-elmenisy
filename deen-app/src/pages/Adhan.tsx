import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import CalcPicker from '../components/CalcPicker';
import Page from '../components/Page';
import Icon from '../components/Icon';
import { db, getSetting, setSetting, type AdhanSettings } from '../db/db';
import { bundledVoices, playSound, soundOptions, unlockAudio, type Playing } from '../lib/audio';
import { arNum, ymd } from '../lib/date';
import { DUBAI, PRAYERS5, PRAYER_AR, detectLocation, getLocation, getMonthTimes, nextPrayer } from '../lib/prayerTimes';
import { DEFAULT_ADHAN, DEFAULT_REMINDERS, ringAdhan, type Reminders } from '../lib/scheduler';
import { DEFAULT_DHIKR_REMINDER, DEFAULT_PHRASES, DEFAULT_SUNNAH, dhikrSlots, getDhikrReminder, getReminders, getSunnah, hijriOf, type SunnahReminders, type DhikrReminder, DEFAULT_DAILY_MSG, getDailyMsg, type DailyMsg } from '../lib/reminders';
import {
  PushError, disablePush, enablePush, isIOS, isStandalone, pushSupported, requestSync, serverInfo, serverStatus, syncPush, testPushLater, testPushNow,
  type PushServerStatus, type ServerInfo,
} from '../lib/push';
import { copyText } from '../lib/share';
import { useTimes } from '../hooks/useTimes';
import { useNow } from '../hooks/useNow';
import workerCode from '../../cloudflare/ketab-proxy.min.js?raw';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
let testing: Playing | null = null;
async function test(sound: string, vol: number) { testing?.stop(); unlockAudio(); testing = await playSound(sound, vol, false); setTimeout(() => testing?.stop(), 10000); }
const hm = (ms: number) => new Date(ms).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
const dayHm = (ms: number) => new Date(ms).toLocaleString('ar-EG', { weekday: 'long', hour: 'numeric', minute: '2-digit' });

export default function Adhan() {
  const [toast, setToast] = useState('');
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 3500); };
  return (
    <Page title="الأذان والتذكير" back actions={<Link to="/alarms" className="btn-ghost !min-h-10 !px-3 text-sm">⏰ المنبّه</Link>}>
      <TodayCard />
      <Setup flash={flash} />
      <AdhanCard />
      <DhikrCard />
      <OtherReminders />
      <SunnahCard />
      <DailyMsgCard />
      {toast && <p className="fixed inset-x-6 bottom-24 z-50 mx-auto max-w-sm rounded-xl bg-slate-900 p-3 text-center text-sm text-white shadow-xl" role="status">{toast}</p>}
    </Page>
  );
}

function TodayCard() {
  const now = useNow();
  const { today: t, tomorrow } = useTimes();
  const loc = useLiveQuery(() => getLocation(), [], DUBAI);
  const next = t ? nextPrayer(t, tomorrow, now) : null;
  const left = next ? Math.max(0, next.at.getTime() - now.getTime()) : 0;
  return (
    <section className="card mb-4 bg-gradient-to-l from-teal-700 to-teal-900 text-white">
      {next && <p className="text-sm opacity-90">الصلاة القادمة</p>}
      {next && <p className="text-2xl font-bold">{PRAYER_AR[next.name]} بعد {arNum(Math.floor(left / 3600000))} س {arNum(Math.floor((left % 3600000) / 60000))} د</p>}
      {t && (
        <div className="mt-3 grid grid-cols-5 gap-1 text-center text-sm">
          {PRAYERS5.map((p) => (
            <div key={p} className={`rounded-lg py-1 ${next?.name === p ? 'bg-white/25 font-bold' : 'bg-white/10'}`}><p className="text-xs">{PRAYER_AR[p]}</p><p dir="ltr">{t[p]}</p></div>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs opacity-80">المواقيت حسب: {loc.label}</p>
    </section>
  );
}

function Step({ ok, warn, n, title, children }: { ok: boolean; warn?: boolean; n: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${ok ? 'bg-emerald-600 text-white' : warn ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700'}`} aria-hidden>{ok ? '✓' : arNum(n)}</span>
      <div className="min-w-0 flex-1"><p className="font-bold">{title}</p><div className="mt-1 text-sm leading-7">{children}</div></div>
    </li>
  );
}

type BIP = Event & { prompt: () => Promise<void> };

function Setup({ flash }: { flash: (t: string) => void }) {
  const loc = useLiveQuery(() => getLocation(), [], DUBAI);
  const enabled = useLiveQuery(() => getSetting('pushEnabled', false), [], false);
  const [perm0, setPerm] = useState<NotificationPermission | 'unsupported'>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  // بعد نجاح التفعيل يكون الإذن ممنوحًا حتى لو لم تُحدَّث القيمة بعد
  const perm = enabled && perm0 !== 'unsupported' ? 'granted' : perm0;
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [st, setSt] = useState<PushServerStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [later, setLater] = useState<number | null>(null);
  const [bip, setBip] = useState<BIP | null>(() => (window as unknown as { __bip?: BIP }).__bip ?? null);
  const standalone = isStandalone();

  async function refresh() {
    const i = await serverInfo();
    setInfo(i);
    if (i.push && (await getSetting('pushEnabled', false))) { try { setSt(await serverStatus()); } catch { setSt(null); } }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); const h = (e: Event) => { e.preventDefault(); setBip(e as BIP); }; window.addEventListener('beforeinstallprompt', h); return () => window.removeEventListener('beforeinstallprompt', h); }, [enabled]);

  async function act(label: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(label); setErr('');
    try { await fn(); if (done) flash(done); } catch (e) { setErr(e instanceof PushError || e instanceof Error ? e.message : String(e)); }
    setBusy(''); refresh();
  }

  const pushOk = !!enabled && !!st?.registered;
  const cronOk = !!st?.lastCron && Date.now() - st.lastCron < 2 * 3600000;
  const needCode = info?.reachable && info.version < 3;
  const needKv = info?.reachable && info.version >= 3 && !info.push;

  return (
    <section className="card mb-4">
      <h2 className="mb-1 text-lg font-bold">إعداد الأذان خطوة بخطوة</h2>
      <p className="mb-2 text-sm text-slate-500">التطبيق المفتوح يؤذّن بصوت المؤذن كاملًا. ولكي يصلك الأذان والتذكير والتطبيق مغلق، أكمل الخطوات حتى تظهر كل العلامات ✓.</p>
      <ol>
        <Step n={1} ok title={`الموقع: ${loc.label}`}>
          <button className="btn-ghost !min-h-9 text-sm" disabled={!!busy} onClick={() => act('loc', async () => { await detectLocation(); await db.prayerTimes.clear(); await getMonthTimes(); requestSync(); }, 'تم تحديد موقعك وتحديث المواقيت ✓')}>
            {busy === 'loc' ? 'جارٍ...' : '📍 حدّد موقعي بدقة'}
          </button>
          <details className="mt-2"><summary className="cursor-pointer text-sm text-teal-700 dark:text-teal-400">طريقة حساب المواقيت (مصر، السعودية، الإمارات...)</summary><div className="mt-2"><CalcPicker /></div></details>
        </Step>
        <Step n={2} ok={perm === 'granted'} warn={perm === 'denied'} title="السماح بالإشعارات">
          {perm === 'granted' ? 'مسموحة ✓' : perm === 'denied' ? 'مرفوضة: افتح إعدادات المتصفح ← إعدادات الموقع ← الإشعارات، واسمح لهذا الموقع.' : perm === 'unsupported'
            ? (isIOS() ? 'على آيفون: ثبّت التطبيق على الشاشة الرئيسية (الخطوة ٣) ثم افتحه من أيقونته.' : 'متصفحك لا يدعم الإشعارات.')
            : <button className="btn-primary !min-h-9 text-sm" onClick={async () => { unlockAudio(); setPerm(await Notification.requestPermission()); }}>اسمح بالإشعارات</button>}
        </Step>
        <Step n={3} ok={standalone} title="تثبيت التطبيق على الشاشة الرئيسية">
          {standalone ? 'مثبّت ✓' : (
            <>
              {bip && <button className="btn-primary !min-h-9 mb-1 text-sm" onClick={async () => { await bip.prompt(); setBip(null); }}>📲 ثبّت التطبيق الآن</button>}
              <p>{isIOS() ? 'في Safari: زر المشاركة ⬆️ ← «إضافة إلى الشاشة الرئيسية»، ثم افتح التطبيق من أيقونته.' : 'في Chrome: القائمة ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». المثبّت يعمل أفضل في الخلفية.'}</p>
            </>
          )}
        </Step>
        <Step n={4} ok={pushOk && cronOk} warn={pushOk && !cronOk} title="الأذان والتذكير والتطبيق مغلق">
          {!pushSupported() ? <p>{isIOS() ? 'يعمل على آيفون (iOS 16.4 أو أحدث) بعد تثبيت التطبيق على الشاشة الرئيسية وفتحه منها.' : 'متصفحك لا يدعم ذلك. استخدم Chrome.'}</p>
            : !info ? <p className="text-slate-500">جارٍ فحص الخادم...</p>
            : !info.reachable ? <p className="text-rose-600">تعذّر الوصول للوسيط على Cloudflare. تأكد من الإنترنت.</p>
            : needCode || needKv ? <CloudflareGuide needCode={!!needCode} onCheck={() => act('check', refresh)} busy={busy === 'check'} />
            : !enabled ? (
              <>
                <p>الخادم جاهز ✓. فعّل الإشعارات لهذا الجهاز:</p>
                <button className="btn-primary mt-1 w-full" disabled={!!busy} onClick={() => act('enable', async () => { await enablePush(); setPerm('granted'); }, 'تم التفعيل ✓ جرّب «إشعار تجريبي الآن»')}>{busy === 'enable' ? 'جارٍ التفعيل...' : '🔔 فعّل الأذان والتطبيق مغلق'}</button>
              </>
            ) : (
              <>
                <p className={pushOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700'}>{pushOk ? `مفعّل على هذا الجهاز ✓${st?.next ? ` · التنبيه القادم: ${dayHm(st.next)}` : ''}` : 'مفعّل لكن الجهاز غير مسجّل على الخادم. اضغط «إعادة المزامنة».'}</p>
                <p className={cronOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}>{cronOk ? 'مؤقت الخادم يعمل كل دقيقة ✓' : 'لم يعمل مؤقت الخادم (Cron) بعد: تأكد أنك أضفته «كل دقيقة»، ثم انتظر دقيقة واضغط «فحص».'}</p>
                {st?.lastSend && st.lastSend.status >= 400 && <p className="text-rose-600">آخر إرسال فشل (رمز {st.lastSend.status}). أوقف التفعيل ثم فعّله من جديد.</p>}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button className="btn-primary !min-h-10 text-sm" disabled={!!busy} onClick={() => act('now', testPushNow, 'أُرسل إشعار تجريبي، يجب أن يظهر خلال ثوانٍ')}>إشعار تجريبي الآن</button>
                  <button className="btn-ghost !min-h-10 text-sm" disabled={!!busy} onClick={() => act('later', async () => setLater(await testPushLater()))}>تجربة والتطبيق مغلق</button>
                  <button className="btn-ghost !min-h-10 text-sm" disabled={!!busy} onClick={() => act('sync', () => syncPush({ force: true }), 'تمت المزامنة ✓')}>إعادة المزامنة / فحص</button>
                  <button className="btn-ghost !min-h-10 text-sm text-rose-600" disabled={!!busy} onClick={() => confirm('إيقاف الإشعارات والتطبيق مغلق على هذا الجهاز؟') && act('off', disablePush, 'تم الإيقاف')}>إيقاف</button>
                </div>
                {later && <p className="mt-2 rounded-lg bg-teal-50 p-2 dark:bg-teal-950/40" role="status">اقفل التطبيق الآن تمامًا (أزله من التطبيقات المفتوحة) وانتظر. سيصلك إشعار «تجربة الأذان» الساعة {hm(later)}.</p>}
              </>
            )}
        </Step>
        <Step n={5} ok={false} title="جرّب صوت الأذان">
          <button className="btn-ghost !min-h-9 text-sm" onClick={() => { unlockAudio(); ringAdhan('dhuhr', 'تجربة'); }}>🕌 شغّل شاشة الأذان الآن</button>
        </Step>
      </ol>
      {busy && busy !== 'loc' && <p className="text-sm text-slate-500" role="status">جارٍ...</p>}
      {err && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" role="alert">{err}</p>}
      <details className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-bold">ماذا يحدث والتطبيق مغلق؟</summary>
        <ul className="list-disc pr-5">
          <li>يصلك إشعار باسم الصلاة مع اهتزاز في موعدها تمامًا. اضغط عليه فيُفتح التطبيق ويبدأ الأذان بصوت المؤذن.</li>
          <li>أنظمة الموبايل لا تسمح لأي تطبيق ويب بتشغيل ملف صوت كامل والتطبيق مغلق؛ لذلك صوت الإشعار هو نغمة إشعارات الموبايل. يمكنك اختيار نغمة إشعارات مميزة لـChrome من إعدادات الموبايل.</li>
          <li>وضع توفير الطاقة قد يؤخر الإشعار قليلًا: استثنِ Chrome من «تحسين البطارية» في إعدادات الموبايل.</li>
          <li>للفجر: «الوضع الليلي» من صفحة المنبّه يُبقي التطبيق مفتوحًا ليؤذّن بالصوت الكامل.</li>
          <li>الخصوصية: الخادم (حسابك على Cloudflare) يعرف أوقات التنبيه وعنوان إشعارات جهازك فقط، ولا يعرف نصوصها ولا اسمك.</li>
        </ul>
      </details>
    </section>
  );
}

function CloudflareGuide({ needCode, onCheck, busy }: { needCode: boolean; onCheck: () => void; busy: boolean }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="grid gap-2">
      <p className="font-bold text-amber-700 dark:text-amber-300">{needCode ? 'كود الوسيط على Cloudflare قديم.' : 'الكود جديد ✓ بقي ربط مخزن الإشعارات والمؤقت.'} الإعداد مرة واحدة (الأفضل من الكمبيوتر):</p>
      <ol className="list-decimal space-y-2 pr-5">
        <li>في <a className="underline" href="https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces" {...ext}>Cloudflare ← Storage &amp; Databases ← KV</a> اضغط <b>Create</b> واكتب الاسم <b dir="ltr">deen-push</b>.</li>
        <li>افتح <a className="underline" href="https://dash.cloudflare.com/?to=/:account/workers-and-pages" {...ext}>Workers &amp; Pages</a> ← <b dir="ltr">ketab-proxy</b> ← <b>Settings</b> ← <b>Bindings</b> ← <b>Add</b> ← <b>KV namespace</b>. اسم المتغير (Variable name): <b dir="ltr">PUSH</b> بالحروف الكبيرة، واختر <b dir="ltr">deen-push</b>، ثم احفظ.</li>
        <li>في نفس الإعدادات: <b>Trigger events</b> (أو Triggers) ← <b>Add</b> ← <b>Cron Triggers</b> ← اختر <b>كل دقيقة</b> أو اكتب <b dir="ltr">* * * * *</b> ← <b>Add</b>.</li>
        <li>
          <button className="btn-primary !min-h-9 my-1 w-full text-sm" onClick={async () => setCopied((await copyText(workerCode)) ? 'نُسخ كود الوسيط ✓' : 'تعذّر النسخ')}>نسخ كود الوسيط (الإصدار ٣)</button>
          ثم <b>Edit code</b> ← امسح كل الكود ← الصق ← <b>Deploy</b>.
          {copied && <span className="block text-emerald-700 dark:text-emerald-400">{copied}</span>}
        </li>
        <li>ارجع هنا واضغط «فحص».</li>
      </ol>
      <p className="text-xs text-slate-500">قد تختلف أسماء القوائم قليلًا حسب لغة لوحة Cloudflare. الخطة المجانية تكفي.</p>
      <button className="btn-ghost w-full" disabled={busy} onClick={onCheck}>{busy ? 'جارٍ الفحص...' : 'فحص'}</button>
    </div>
  );
}

function AdhanCard() {
  const adhan = useLiveQuery(() => getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN), [], DEFAULT_ADHAN);
  const rem = useLiveQuery(async () => ({ ...DEFAULT_REMINDERS, ...(await getSetting<Partial<Reminders>>('reminders', {})) }), [], DEFAULT_REMINDERS);
  const voices = useLiveQuery(() => soundOptions('adhan'), [], []);
  const credits = useLiveQuery(() => bundledVoices(), [], []);
  const setAdhan = async (p: Partial<AdhanSettings>) => { const cur = await getSetting<AdhanSettings>('adhan', adhan); await setSetting('adhan', { ...cur, ...p }); requestSync(); };
  const setRem = async (p: Partial<Reminders>) => { await setSetting('reminders', { ...(await getReminders()), ...p }); requestSync(); };
  return (
    <section className="card mb-4">
      <h2 className="mb-3 text-lg font-bold">الأذان</h2>
      <p className="label">الصلوات التي يُؤذَّن لها</p>
      <div className="mb-3 grid grid-cols-5 gap-1">
        {PRAYERS5.map((p) => (
          <button key={p} className={`chip min-h-11 justify-center ${adhan.perPrayer[p] ? 'chip-on' : ''}`} aria-pressed={adhan.perPrayer[p]}
            onClick={() => setAdhan({ perPrayer: { ...adhan.perPrayer, [p]: !adhan.perPrayer[p] } })}>{PRAYER_AR[p]}</button>
        ))}
      </div>
      <label className="label" htmlFor="voice">صوت المؤذن</label>
      <div className="mb-3 flex gap-2">
        <select id="voice" className="input" value={adhan.muezzinVoice} onChange={(e) => setAdhan({ muezzinVoice: e.target.value })}>
          {voices.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="btn-ghost" onClick={() => test(adhan.muezzinVoice, adhan.volume)} aria-label="تجربة الصوت"><Icon name="play" /></button>
      </div>
      <label className="label" htmlFor="fvoice">صوت أذان الفجر</label>
      <div className="mb-3 flex gap-2">
        <select id="fvoice" className="input" value={adhan.fajrVoice ?? ''} onChange={(e) => setAdhan({ fajrVoice: e.target.value || undefined })}>
          <option value="">نفس صوت المؤذن</option>
          {voices.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="btn-ghost" onClick={() => test(adhan.fajrVoice || adhan.muezzinVoice, adhan.volume)} aria-label="تجربة صوت الفجر"><Icon name="play" /></button>
      </div>
      <label className="label" htmlFor="avol">مستوى صوت الأذان: {arNum(adhan.volume)}٪</label>
      <input id="avol" type="range" min={10} max={100} value={adhan.volume} className="w-full accent-teal-700" onChange={(e) => setAdhan({ volume: Number(e.target.value) })} />
      <button className="btn-ghost mt-2 w-full" onClick={() => testing?.stop()}>إيقاف التجربة</button>
      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <label className="flex flex-1 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={rem.prayerBefore.enabled} onChange={(e) => setRem({ prayerBefore: { ...rem.prayerBefore, enabled: e.target.checked } })} />تنبيه قبل الأذان بـ</label>
        <input type="number" min={1} max={60} className="input !w-20" value={rem.prayerBefore.minutes} aria-label="دقائق قبل الأذان" onChange={(e) => setRem({ prayerBefore: { ...rem.prayerBefore, minutes: Number(e.target.value) || 10 } })} /><span className="text-sm">دقيقة</span>
      </div>
      <AddVoice onAdded={(key, fajr) => setAdhan(fajr ? { fajrVoice: key } : { muezzinVoice: key })} />
      {credits.length > 0 && (
        <details className="mt-2 text-xs text-slate-500">
          <summary className="cursor-pointer">مصادر تسجيلات الأذان ورخصها</summary>
          <ul className="mt-2 grid gap-1">
            {credits.map((v) => <li key={v.id}>{v.name} — {v.author ? `${v.author}، ` : ''}<a className="underline" href={v.source} target="_blank" rel="noreferrer">المصدر</a>، رخصة {v.license}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

const EVERY: [number, string][] = [[30, 'كل نصف ساعة'], [60, 'كل ساعة'], [90, 'كل ساعة ونصف'], [120, 'كل ساعتين'], [180, 'كل ٣ ساعات'], [240, 'كل ٤ ساعات']];

function DhikrCard() {
  const r = useLiveQuery(async () => ({ ...DEFAULT_DHIKR_REMINDER, ...(await getSetting<Partial<DhikrReminder>>('dhikrReminder', {})) }), [], DEFAULT_DHIKR_REMINDER);
  const myCount = useLiveQuery(() => db.dhikr.count(), [], 0);
  const [text, setText] = useState<string | null>(null);
  const set = async (p: Partial<DhikrReminder>) => { await setSetting('dhikrReminder', { ...(await getDhikrReminder()), ...p }); requestSync(); };
  const slots = dhikrSlots(r);
  const valid = r.to > r.from;
  return (
    <section className="card mb-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">التذكير بذكر الله</h2>
        <label className="relative inline-flex cursor-pointer items-center">
          <input type="checkbox" className="peer sr-only" checked={r.enabled} aria-label="تفعيل التذكير بذكر الله" onChange={(e) => set({ enabled: e.target.checked })} />
          <span className="h-7 w-12 rounded-full bg-slate-300 transition peer-checked:bg-teal-600 dark:bg-slate-700" />
          <span className="absolute right-1 h-5 w-5 rounded-full bg-white transition peer-checked:-translate-x-5" />
        </label>
      </div>
      <p className="mb-3 text-sm text-slate-500">رسالة لطيفة على فترات خلال اليوم تذكّرك بذكر الله، بعبارة مختلفة كل مرة.</p>
      <div className="grid gap-3">
        <div>
          <label className="label" htmlFor="every">التكرار</label>
          <select id="every" className="input" value={r.every} onChange={(e) => set({ every: Number(e.target.value) })}>
            {EVERY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor="dfrom">من الساعة</label><input id="dfrom" type="time" className="input" value={r.from} onChange={(e) => set({ from: e.target.value })} /></div>
          <div><label className="label" htmlFor="dto">إلى الساعة</label><input id="dto" type="time" className="input" value={r.to} onChange={(e) => set({ to: e.target.value })} /></div>
        </div>
        {!valid && <p className="text-sm text-rose-600" role="alert">وقت النهاية يجب أن يكون بعد وقت البداية.</p>}
        {valid && <p className="text-sm text-slate-500">{arNum(slots.length)} تذكيرات يوميًا: {slots.slice(0, 8).join('، ')}{slots.length > 8 ? '…' : ''}</p>}
        <div>
          <label className="label" htmlFor="phr">عبارات التذكير (عبارة في كل سطر)</label>
          <textarea id="phr" className="input min-h-36 leading-8" value={text ?? r.phrases.join('\n')} onChange={(e) => setText(e.target.value)}
            onBlur={() => { if (text !== null) { set({ phrases: text.split('\n').map((x) => x.trim()).filter(Boolean) }); setText(null); } }} />
          <button className="mt-1 text-xs underline" onClick={() => { setText(null); set({ phrases: DEFAULT_PHRASES }); }}>استرجاع العبارات الافتراضية</button>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={r.useMyDhikr} onChange={(e) => set({ useMyDhikr: e.target.checked })} />
          أضف أذكاري المحفوظة ({arNum(myCount)}) <Link className="underline" to="/dhikr">الأذكار</Link></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={r.silent} onChange={(e) => set({ silent: e.target.checked })} />إشعار صامت (بدون صوت أو اهتزاز)</label>
      </div>
    </section>
  );
}

function OtherReminders() {
  const rem = useLiveQuery(async () => ({ ...DEFAULT_REMINDERS, ...(await getSetting<Partial<Reminders>>('reminders', {})) }), [], DEFAULT_REMINDERS);
  const setRem = async (p: Partial<Reminders>) => { await setSetting('reminders', { ...(await getReminders()), ...p }); requestSync(); };
  return (
    <section className="card mb-4">
      <h2 className="mb-2 text-lg font-bold">أذكار الصباح والمساء</h2>
      {([['morning', 'تذكير بأذكار الصباح'], ['evening', 'تذكير بأذكار المساء']] as const).map(([k, l]) => (
        <div key={k} className="flex min-h-12 items-center gap-2">
          <label className="flex flex-1 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={rem[k].enabled} onChange={(e) => setRem({ [k]: { ...rem[k], enabled: e.target.checked } })} />{l}</label>
          <input type="time" className="input !w-32" value={rem[k].time} aria-label={`وقت ${l}`} onChange={(e) => setRem({ [k]: { ...rem[k], time: e.target.value } })} />
        </div>
      ))}
    </section>
  );
}

/** إضافة صوت أذان من الجهاز (مثل أذان مصري تحبه) ويُختار فورًا */
function AddVoice({ onAdded }: { onAdded: (key: string, fajr: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<{ file: File; name: string; source: string; fajr: boolean } | null>(null);
  const [msg, setMsg] = useState('');
  async function save() {
    if (!f) return;
    const name = f.name.trim() || f.file.name;
    const id = await db.files.add({ kind: 'adhan', name, blob: f.file, sourceUrl: f.source.trim() || undefined, addedAt: Date.now() });
    onAdded(`file:${id}`, f.fajr);
    setMsg(`تمت إضافة «${name}» واختياره ${f.fajr ? 'لأذان الفجر' : 'صوتًا للمؤذن'} ✓`);
    setF(null);
  }
  return (
    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <input ref={ref} type="file" accept="audio/*" hidden aria-label="ملف الأذان"
        onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; setMsg(''); if (x) setF({ file: x, name: x.name.replace(/\.[^.]+$/, ''), source: '', fajr: false }); }} />
      {!f ? (
        <>
          <button className="btn-ghost w-full" onClick={() => ref.current?.click()}><Icon name="plus" />أضف صوت أذان من جهازك</button>
          <p className="mt-1 text-xs text-slate-500">مثل أذان الشيخ محمد رفعت أو عبد الباسط أو النقشبندي: نزّل الملف (mp3) على جهازك ثم أضفه هنا. يُحفظ على جهازك فقط. وتجد كل الملفات في <Link className="underline" to="/settings#files">الإعدادات ← الملفات</Link>.</p>
        </>
      ) : (
        <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="label" htmlFor="vname">اسم الصوت</label>
          <input id="vname" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثال: أذان الشيخ محمد رفعت" />
          <input className="input" dir="ltr" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="رابط المصدر (اختياري)" aria-label="رابط المصدر" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={f.fajr} onChange={(e) => setF({ ...f, fajr: e.target.checked })} />استخدمه لأذان الفجر فقط</label>
          <div className="flex gap-2"><button className="btn-primary flex-1">حفظ واختيار</button><button type="button" className="btn-ghost" onClick={() => setF(null)}>إلغاء</button></div>
        </form>
      )}
      {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
    </div>
  );
}

/** تذكيرات السنن الأسبوعية والمناسبات الهجرية */
function SunnahCard() {
  const s = useLiveQuery(() => getSunnah(), [], DEFAULT_SUNNAH);
  const set = async (p: Partial<SunnahReminders>) => { await setSetting('sunnahReminders', { ...(await getSunnah()), ...p }); requestSync(); };
  const h = hijriOf(ymd(new Date()), s.hijriOffset);
  const row = (checked: boolean, label: string, hint: string, on: (v: boolean) => void, extra?: ReactNode) => (
    <div className="flex min-h-12 items-center gap-2 border-b border-slate-100 py-1 last:border-0 dark:border-slate-800">
      <label className="flex flex-1 items-start gap-2"><input type="checkbox" className="mt-1 h-5 w-5 accent-teal-700" checked={checked} onChange={(e) => on(e.target.checked)} /><span>{label}<span className="block text-xs text-slate-500">{hint}</span></span></label>
      {extra}
    </div>
  );
  return (
    <section className="card mb-4">
      <h2 className="mb-1 text-lg font-bold">تذكيرات السنن والمناسبات</h2>
      <p className="mb-2 text-sm text-slate-500">تصلك حتى والتطبيق مغلق (بعد تفعيل الإشعارات بالأعلى).</p>
      {row(s.friday.enabled, 'يوم الجمعة', 'سورة الكهف والإكثار من الصلاة على النبي ﷺ', (v) => set({ friday: { ...s.friday, enabled: v } }),
        <input type="time" className="input !w-32" value={s.friday.time} aria-label="وقت تذكير الجمعة" onChange={(e) => set({ friday: { ...s.friday, time: e.target.value } })} />)}
      {row(s.monThu, 'صيام الاثنين والخميس', 'تذكير مساء الأحد والأربعاء', (v) => set({ monThu: v }))}
      {row(s.whiteDays, 'الأيام البيض', 'تذكير مساء يوم ١٢ من كل شهر هجري', (v) => set({ whiteDays: v }))}
      {row(s.occasions, 'المناسبات الهجرية', 'رمضان والعيدان والعشر من ذي الحجة وعرفة وعاشوراء ورأس السنة', (v) => set({ occasions: v }))}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-sm">وقت تذكيرات «غدًا»<input type="time" className="input mt-1" value={s.eveTime} onChange={(e) => set({ eveTime: e.target.value })} /></label>
        <label className="text-sm">تعديل التاريخ الهجري
          <select className="input mt-1" value={s.hijriOffset} onChange={(e) => set({ hijriOffset: Number(e.target.value) })}>
            {[-2, -1, 0, 1, 2].map((n) => <option key={n} value={n}>{n === 0 ? 'بدون تعديل' : `${n > 0 ? '+' : '−'}${arNum(Math.abs(n))} يوم`}</option>)}
          </select>
        </label>
      </div>
      {h && <p className="mt-2 text-xs text-slate-500">اليوم حسب الإعداد: {arNum(h.d)} {h.monthAr} {arNum(h.y)} هـ (تقويم أم القرى). عدّله إن اختلف عن إعلان بلدك.</p>}
    </section>
  );
}

function DailyMsgCard() {
  const m = useLiveQuery(() => getDailyMsg(), [], DEFAULT_DAILY_MSG);
  const set = async (p: Partial<DailyMsg>) => { await setSetting('dailyMsg', { ...(await getDailyMsg()), ...p }); requestSync(); };
  return (
    <section className="card mb-4">
      <h2 className="mb-1 text-lg font-bold">رسالة الصباح</h2>
      <p className="mb-2 text-sm text-slate-500">إشعار كل يوم بآية اليوم وحديث اليوم (نفس ما يظهر في الرئيسية).</p>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={m.ayah} onChange={(e) => set({ ayah: e.target.checked })} /> آية اليوم</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={m.hadith} onChange={(e) => set({ hadith: e.target.checked })} /> حديث اليوم</label>
      <label className="mt-1 flex items-center gap-2 text-sm">الوقت<input type="time" className="input !w-32" value={m.time} aria-label="وقت رسالة الصباح" onChange={(e) => set({ time: e.target.value })} /></label>
    </section>
  );
}
