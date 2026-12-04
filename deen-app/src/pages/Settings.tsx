import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import Icon from '../components/Icon';
import PlatformNote from '../components/PlatformNote';
import { db, getSetting, setSetting, type FileKind } from '../db/db';
import { getFontSize, getTheme, setFontSize, setTheme, type Theme } from '../lib/theme';
import CalcPicker from '../components/CalcPicker';
import BackupCard from '../components/BackupCard';
import { DUBAI, detectLocation, getLocation, getMonthTimes, type Loc } from '../lib/prayerTimes';
import { DEFAULT_REMINDERS, type Reminders } from '../lib/scheduler';
import { requestSync } from '../lib/push';
import { Link } from 'react-router-dom';
import { importQuranMeta, importQuranText, sha256, type QuranMeta, type QuranSource } from '../lib/quran';
import { playSound, unlockAudio, type Playing } from '../lib/audio';
import { exportAll, importAll, journalMarkdown, notesMarkdown, quotesMarkdown, wipeAll } from '../lib/backup';
import { copyText, download } from '../lib/share';
import { arNum, ymd } from '../lib/date';

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return <section id={id} className="card mb-4 scroll-mt-20"><h2 className="mb-3 text-lg font-bold">{title}</h2>{children}</section>;
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span>{label}</span>
      <input type="checkbox" className="h-6 w-6 accent-teal-700" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

let preview: Playing | null = null;

export default function Settings() {
  const loc = useLocation();
  const [theme, setT] = useState<Theme>(getTheme());
  const [font, setF] = useState(getFontSize());
  const [msg, setMsg] = useState('');
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  const place = useLiveQuery(() => getLocation(), [], DUBAI);
  const timesCache = useLiveQuery(() => db.prayerTimes.toArray(), [], []);
  const trackDuha = useLiveQuery(() => getSetting('trackDuha', true), [], true);
  const rem = useLiveQuery(async () => ({ ...DEFAULT_REMINDERS, ...(await getSetting<Partial<Reminders>>('reminders', {})) }), [], DEFAULT_REMINDERS);
  const qSrc = useLiveQuery(() => getSetting<QuranSource | null>('quranSource', null), [], null);
  const qMeta = useLiveQuery(() => getSetting<QuranMeta | null>('quranMeta', null), [], null);
  const files = useLiveQuery(() => db.files.toArray(), [], []);
  const devReqs = useLiveQuery(() => db.devRequests.orderBy('createdAt').reverse().toArray(), [], []);
  const [manual, setManual] = useState({ lat: '', lng: '' });
  const [audioForm, setAudioForm] = useState<{ kind: FileKind; file: File; name: string; license: string; sourceUrl: string } | null>(null);
  const [req, setReq] = useState('');
  const quranRef = useRef<HTMLInputElement>(null);
  const metaRef = useRef<HTMLInputElement>(null);
  const adhanRef = useRef<HTMLInputElement>(null);
  const alarmRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (loc.hash) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 100); }, [loc.hash]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3500); };
  const setRem = async (p: Partial<Reminders>) => { await setSetting('reminders', { ...rem, ...p }); requestSync(); };
  const themes: [Theme, string][] = [['system', 'حسب الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']];
  const monthSrc = timesCache.find((c) => c.month === ymd().slice(0, 7));

  async function useLoc(l: Loc) { await setSetting('location', l); await db.prayerTimes.clear(); await getMonthTimes(); flash('تم تحديث الموقع والمواقيت ✓'); }
  async function run(label: string, f: () => Promise<unknown>) {
    try { await f(); flash(`${label} ✓`); } catch (e) { flash(`خطأ: ${e instanceof Error ? e.message : String(e)}`); }
  }

  return (
    <Page title="الإعدادات" back>
      {msg && <p role="status" className="fixed inset-x-4 top-16 z-30 rounded-xl bg-slate-900 p-3 text-center text-white shadow">{msg}</p>}

      <Section title="المظهر">
        <div className="flex gap-2">
          {themes.map(([k, l]) => <button key={k} className={`chip min-h-11 flex-1 justify-center ${theme === k ? 'chip-on' : ''}`} onClick={() => { setTheme(k); setT(k); }}>{l}</button>)}
        </div>
        <label className="label mt-4" htmlFor="font">حجم الخط: {arNum(font)}</label>
        <input id="font" type="range" min={14} max={22} value={font} className="w-full accent-teal-700" onChange={(e) => { const v = Number(e.target.value); setFontSize(v); setF(v); }} />
      </Section>

      <Section title="الموقع ومواقيت الصلاة">
        <p className="mb-2 text-sm">الموقع الحالي: <b>{place.label}</b> <span dir="ltr" className="text-xs text-slate-500">({place.lat.toFixed(3)}, {place.lng.toFixed(3)})</span></p>
        <div className="mb-3"><CalcPicker /></div>
        {monthSrc && <p className="mb-3 text-sm text-slate-500">مواقيت هذا الشهر محفوظة ({monthSrc.source === 'aladhan' ? 'من Aladhan' : 'محسوبة على الجهاز'}).</p>}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary" onClick={() => run('تم تحديد موقعك', async () => { await detectLocation(); await db.prayerTimes.clear(); await getMonthTimes(); })}>حدّد موقعي</button>
          <button className="btn-ghost" onClick={() => useLoc(DUBAI)}>استخدم دبي</button>
        </div>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const lat = Number(manual.lat), lng = Number(manual.lng); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && manual.lat && manual.lng) useLoc({ lat, lng, label: 'موقع يدوي' }); }}>
          <input className="input" dir="ltr" placeholder="Lat" value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} aria-label="خط العرض" />
          <input className="input" dir="ltr" placeholder="Lng" value={manual.lng} onChange={(e) => setManual({ ...manual, lng: e.target.value })} aria-label="خط الطول" />
          <button className="btn-ghost">حفظ</button>
        </form>
        <button className="btn-ghost mt-2 w-full" onClick={() => run('تم تحديث المواقيت', async () => { await db.prayerTimes.clear(); await getMonthTimes(); })}>تحديث مواقيت الشهر</button>
        <div className="mt-2"><Toggle label="متابعة صلاة الضحى" on={trackDuha} onChange={(v) => setSetting('trackDuha', v)} /></div>
      </Section>

      <Section title="التنبيهات">
        <Link to="/adhan" className="btn-primary mb-3 w-full">🕌 إعداد الأذان والتذكير بذكر الله</Link>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-sm">حالة الإشعارات: <b>{perm === 'granted' ? 'مسموحة ✓' : perm === 'denied' ? 'مرفوضة' : 'لم تُطلب'}</b></span>
          {perm !== 'granted' && <button className="btn-primary !min-h-10" onClick={async () => { unlockAudio(); if (typeof Notification === 'undefined') return flash('متصفحك لا يدعم الإشعارات. على آيفون: ثبّت التطبيق على الشاشة الرئيسية أولًا.'); setPerm(await Notification.requestPermission()); }}>اسمح بالإشعارات</button>}
        </div>
        {perm === 'denied' && <p className="mb-2 text-sm text-rose-600">الإشعارات مرفوضة. فعّلها من إعدادات المتصفح للموقع، والتذكيرات ستعمل داخل التطبيق فقط.</p>}
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <div className="flex-1"><Toggle label="تذكير قبل الصلاة" on={rem.prayerBefore.enabled} onChange={(v) => setRem({ prayerBefore: { ...rem.prayerBefore, enabled: v } })} /></div>
            <input type="number" min={1} max={60} className="input !w-20" value={rem.prayerBefore.minutes} aria-label="دقائق قبل الصلاة" onChange={(e) => setRem({ prayerBefore: { ...rem.prayerBefore, minutes: Number(e.target.value) || 10 } })} /><span className="text-sm">د</span>
          </div>
          {([['morning', 'أذكار الصباح'], ['evening', 'أذكار المساء'], ['review', 'مراجعة الحفظ المستحقة'], ['journal', 'تذكير اليوميات']] as const).map(([k, l]) => (
            <div key={k} className="flex items-center gap-2">
              <div className="flex-1"><Toggle label={l} on={rem[k].enabled} onChange={(v) => setRem({ [k]: { ...rem[k], enabled: v } })} /></div>
              <input type="time" className="input !w-32" value={rem[k].time} aria-label={`وقت ${l}`} onChange={(e) => setRem({ [k]: { ...rem[k], time: e.target.value } })} />
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-2 w-full" onClick={async () => {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (Notification.permission !== 'granted') return flash('اسمح بالإشعارات أولًا');
          await (reg ? reg.showNotification('تجربة', { body: 'الإشعارات تعمل ✓', icon: './icons/icon-192.png' }) : new Notification('تجربة', { body: 'الإشعارات تعمل ✓' }));
        }}>تجربة إشعار</button>
        <div className="mt-3"><PlatformNote /></div>
      </Section>

      <Section id="files" title="الملفات والتطوير">
        <h3 className="mb-1 font-bold">📖 نص المصحف</h3>
        {qSrc ? (
          <div className="mb-2 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
            <p>✓ تم استيراد {arNum(qSrc.ayahs)} آية من «{qSrc.fileName}» والتحقق من البنية (١١٤ سورة).</p>
            <p className="mt-1 break-all text-xs" dir="ltr">SHA-256: {qSrc.sha256}</p>
            <button className="mt-1 text-xs underline" onClick={async () => flash((await copyText(qSrc.sha256)) ? 'نُسخ الرمز' : '')}>نسخ الرمز للمقارنة</button>
          </div>
        ) : <p className="mb-2 text-sm text-slate-500">نزّل من tanzil.net/download: نص Uthmani بصيغة Text (with aya numbers).</p>}
        <button className="btn-primary mb-1 w-full" onClick={() => quranRef.current?.click()}>{qSrc ? 'استبدال ملف المصحف' : 'رفع ملف المصحف (txt)'}</button>
        <input ref={quranRef} type="file" accept=".txt,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run('تم استيراد المصحف', () => importQuranText(f, f.name)); }} />
        <p className="mb-1 mt-2 text-sm">{qMeta ? `✓ بيانات السور والأجزاء (${arNum(qMeta.suras.length)} سورة، ${arNum(qMeta.juzs.length)} جزء، ${arNum(qMeta.pages.length)} صفحة)` : 'بيانات أسماء السور والأجزاء والصفحات: ملف quran-data.xml من Tanzil (اختياري لكن مُستحسن).'}</p>
        <button className="btn-ghost mb-4 w-full" onClick={() => metaRef.current?.click()}>{qMeta ? 'استبدال quran-data.xml' : 'رفع quran-data.xml'}</button>
        <input ref={metaRef} type="file" accept=".xml,text/xml,application/xml" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run('تم استيراد بيانات السور', () => importQuranMeta(f)); }} />

        <h3 className="mb-1 font-bold">🔊 أصوات الأذان والمنبّه</h3>
        <p className="mb-2 text-sm text-slate-500">ارفع تسجيلات مرخّصة للاستخدام (مثل تسجيلات ويكيميديا كومنز)، واكتب الرخصة ورابط المصدر ليبقى موثّقًا.</p>
        <div className="mb-2 grid grid-cols-2 gap-2">
          <button className="btn-primary" onClick={() => adhanRef.current?.click()}>رفع صوت أذان</button>
          <button className="btn-ghost" onClick={() => alarmRef.current?.click()}>رفع نغمة منبّه</button>
        </div>
        {(['adhan', 'alarm-sound'] as const).map((k) => (
          <input key={k} ref={k === 'adhan' ? adhanRef : alarmRef} type="file" accept="audio/*" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setAudioForm({ kind: k, file: f, name: f.name.replace(/\.[^.]+$/, ''), license: '', sourceUrl: '' }); }} />
        ))}
        {audioForm && (
          <form className="mb-3 grid gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60" onSubmit={async (e) => {
            e.preventDefault();
            const buf = await audioForm.file.arrayBuffer();
            await db.files.add({ kind: audioForm.kind, name: audioForm.name.trim() || audioForm.file.name, blob: audioForm.file, license: audioForm.license.trim() || undefined, sourceUrl: audioForm.sourceUrl.trim() || undefined, sha256: await sha256(buf), addedAt: Date.now() });
            setAudioForm(null); flash('تم حفظ الملف ✓');
          }}>
            <p className="text-sm font-bold">{audioForm.kind === 'adhan' ? 'صوت أذان' : 'نغمة منبّه'}: {audioForm.file.name}</p>
            <input className="input" placeholder="الاسم (مثال: أذان مكة)" value={audioForm.name} onChange={(e) => setAudioForm({ ...audioForm, name: e.target.value })} aria-label="الاسم" />
            <input className="input" placeholder="الرخصة (مثال: CC BY-SA 4.0)" value={audioForm.license} onChange={(e) => setAudioForm({ ...audioForm, license: e.target.value })} aria-label="الرخصة" />
            <input className="input" dir="ltr" placeholder="https://commons.wikimedia.org/..." value={audioForm.sourceUrl} onChange={(e) => setAudioForm({ ...audioForm, sourceUrl: e.target.value })} aria-label="رابط المصدر" />
            <div className="flex gap-2"><button className="btn-primary flex-1">حفظ</button><button type="button" className="btn-ghost" onClick={() => setAudioForm(null)}>إلغاء</button></div>
          </form>
        )}
        <ul className="mb-4 grid gap-2">
          {files.filter((f) => f.kind === 'adhan' || f.kind === 'alarm-sound').map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-sm dark:bg-slate-800/60">
              <div className="flex-1">
                <p className="font-bold">{f.kind === 'adhan' ? '🕌' : '⏰'} {f.name}</p>
                <p className="text-xs text-slate-500">{f.license ? `الرخصة: ${f.license}` : 'لم تُحدد الرخصة'}{f.sourceUrl ? ' · ' : ''}{f.sourceUrl && <a className="underline" href={f.sourceUrl} target="_blank" rel="noreferrer">المصدر</a>} · {arNum(Math.round(f.blob.size / 1024))} ك.ب</p>
              </div>
              <button className="p-2" aria-label="تشغيل" onClick={async () => { preview?.stop(); unlockAudio(); preview = await playSound(`file:${f.id}`, 80, false); }}><Icon name="play" className="h-5 w-5" /></button>
              <button className="p-2 text-rose-600" aria-label="حذف" onClick={() => confirm('حذف الملف؟') && db.files.delete(f.id!)}><Icon name="trash" className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>

        <h3 className="mb-1 font-bold">🛠️ طلبات تطوير التطبيق</h3>
        <p className="mb-2 text-sm text-slate-500">اكتب أي فكرة أو مشكلة تلاحظها، ثم انسخ القائمة كلها والصقها في Claude Code ليطوّر التطبيق.</p>
        <form className="mb-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (req.trim()) { await db.devRequests.add({ text: req.trim(), done: false, createdAt: Date.now() }); setReq(''); } }}>
          <input className="input" placeholder="مثال: أريد زر لمشاركة الآية" value={req} onChange={(e) => setReq(e.target.value)} aria-label="طلب تطوير" />
          <button className="btn-primary" aria-label="إضافة"><Icon name="plus" /></button>
        </form>
        <ul className="mb-2 grid gap-1">
          {devReqs.map((r) => (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-teal-700" checked={r.done} onChange={() => db.devRequests.update(r.id!, { done: !r.done })} aria-label="تم" />
              <span className={`flex-1 ${r.done ? 'text-slate-400 line-through' : ''}`}>{r.text}</span>
              <button className="p-1 text-rose-600" aria-label="حذف" onClick={() => db.devRequests.delete(r.id!)}><Icon name="trash" className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
        {devReqs.some((r) => !r.done) && (
          <button className="btn-ghost mb-3 w-full" onClick={async () => {
            const t = `طلبات تطوير لتطبيق «ديني اليومي» (مجلد deen-app):\n${devReqs.filter((r) => !r.done).map((r, i) => `${i + 1}. ${r.text}`).join('\n')}`;
            flash((await copyText(t)) ? 'نُسخت الطلبات. الصقها في Claude Code' : 'تعذّر النسخ');
          }}><Icon name="copy" className="h-5 w-5" />نسخ الطلبات لـ Claude Code</button>
        )}
        <button className="btn-ghost w-full" onClick={() => run('تم البحث عن تحديث', async () => {
          const reg = await navigator.serviceWorker?.getRegistration();
          await reg?.update();
          if (reg?.waiting || reg?.installing) { flash('يوجد تحديث، جارٍ التثبيت...'); setTimeout(() => location.reload(), 1500); }
        })}>البحث عن تحديث للتطبيق</button>
        <p className="mt-2 text-center text-xs text-slate-400">الإصدار {__APP_VERSION__}</p>
      </Section>

      <Section id="backup" title="النسخ الاحتياطي">
        <p className="mb-2 text-sm text-slate-500">كل بياناتك محفوظة على هذا الجهاز فقط. احفظ نسخة احتياطية بانتظام حتى لا تفقدها إن غيّرت هاتفك.</p>
        <BackupCard flash={flash} />
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => run('تم تصدير النسخة الاحتياطية', async () => { download(`deen-backup-${ymd()}.json`, JSON.stringify(await exportAll()), 'application/json'); await setSetting('lastBackupAt', Date.now()); })}>تنزيل ملف النسخة</button>
          <button className="btn-ghost" onClick={() => backupRef.current?.click()}>استعادة من ملف</button>
        </div>
        <input ref={backupRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (f && confirm('الاستعادة ستستبدل كل البيانات الحالية بمحتوى الملف. متابعة؟')) run('تمت الاستعادة', async () => importAll(JSON.parse(await f.text())));
        }} />
        <p className="mb-1 mt-3 text-sm font-bold">تصدير كنص (Markdown)</p>
        <div className="grid grid-cols-3 gap-2">
          <button className="btn-ghost" onClick={async () => download(`notes-${ymd()}.md`, await notesMarkdown())}>الملاحظات</button>
          <button className="btn-ghost" onClick={async () => download(`journal-${ymd()}.md`, await journalMarkdown())}>اليوميات</button>
          <button className="btn-ghost" onClick={async () => download(`quotes-${ymd()}.md`, await quotesMarkdown())}>الاقتباسات</button>
        </div>
        <button className="btn-danger mt-4 w-full" onClick={() => {
          if (confirm('سيتم حذف كل بياناتك نهائيًا من هذا الجهاز. هل صدّرت نسخة احتياطية؟') && prompt('اكتب كلمة: حذف') === 'حذف') run('تم مسح البيانات', wipeAll);
        }}>مسح كل البيانات</button>
      </Section>
    </Page>
  );
}
