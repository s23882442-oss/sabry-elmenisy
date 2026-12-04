import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page, { Empty } from '../components/Page';
import Icon from '../components/Icon';
import PlatformNote from '../components/PlatformNote';
import { db, getSetting, setSetting, type AdhanSettings, type Alarm, type RepeatRule } from '../db/db';
import { bundledVoices, playSound, soundOptions, unlockAudio, type Playing } from '../lib/audio';
import { WEEKDAYS_AR, describeRule, nextOccurrence } from '../lib/alarmRules';
import { ymd } from '../lib/date';
import { PRAYER_AR, PRAYERS5 } from '../lib/prayerTimes';
import { DEFAULT_ADHAN } from '../lib/scheduler';

const blank = (): Alarm => ({ label: '', time: '05:00', repeatRule: { kind: 'daily' }, enabled: true, sound: 'builtin:chime', volume: 80, snoozeMinutes: 5 });
let testing: Playing | null = null;
async function test(sound: string, vol: number) { testing?.stop(); unlockAudio(); testing = await playSound(sound, vol, false); setTimeout(() => testing?.stop(), 8000); }

export default function Alarms() {
  const alarms = useLiveQuery(() => db.alarms.toArray(), [], [] as Alarm[]);
  const adhan = useLiveQuery(() => getSetting<AdhanSettings>('adhan', DEFAULT_ADHAN), [], DEFAULT_ADHAN);
  const alarmSounds = useLiveQuery(() => soundOptions('alarm'), [], []);
  const voices = useLiveQuery(() => soundOptions('adhan'), [], []);
  const credits = useLiveQuery(() => bundledVoices(), [], []);
  const [form, setForm] = useState<Alarm | null>(null);
  const setAdhan = (p: Partial<AdhanSettings>) => setSetting('adhan', { ...adhan, ...p });

  async function save() {
    if (!form) return;
    const { id, ...rest } = form;
    const data = { ...rest, lastFired: undefined, snoozeUntil: undefined };
    if (id) await db.alarms.update(id, data); else await db.alarms.add(data);
    setForm(null);
  }
  const setRule = (r: RepeatRule) => form && setForm({ ...form, repeatRule: r });

  return (
    <Page title="المنبّه والأذان" back actions={<Link to="/night" className="btn-ghost !min-h-10 !px-3 text-sm">🌙 الوضع الليلي</Link>}>
      <section className="card mb-4">
        <h2 className="mb-3 font-bold">الأذان</h2>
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
        {!voices.some(([k]) => !k.startsWith('builtin:')) && <p className="mb-3 text-sm text-amber-700 dark:text-amber-300">لم تُضَف أصوات أذان بعد. ارفعها من <Link className="underline" to="/settings#files">الإعدادات ← الملفات والتطوير</Link>.</p>}
        <label className="label" htmlFor="avol">مستوى صوت الأذان: {adhan.volume}%</label>
        <input id="avol" type="range" min={10} max={100} value={adhan.volume} className="w-full accent-teal-700" onChange={(e) => setAdhan({ volume: Number(e.target.value) })} />
        <button className="btn-ghost mt-2 w-full" onClick={() => testing?.stop()}>إيقاف التجربة</button>
        {credits.length > 0 && (
          <details className="mt-3 text-xs text-slate-500">
            <summary className="cursor-pointer">مصادر تسجيلات الأذان ورخصها</summary>
            <ul className="mt-2 grid gap-1">
              {credits.map((v) => <li key={v.id}>{v.name} — {v.author ? `${v.author}، ` : ''}<a className="underline" href={v.source} target="_blank" rel="noreferrer">المصدر</a>، رخصة {v.license}</li>)}
            </ul>
          </details>
        )}
      </section>

      <section className="mb-4">
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">المنبّهات</h2><button className="btn-primary !min-h-10" onClick={() => setForm(blank())}><Icon name="plus" />منبّه</button></div>
        {form && (
          <form className="card mb-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label" htmlFor="at">الوقت</label><input id="at" type="time" className="input" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required /></div>
              <div><label className="label" htmlFor="al">الاسم</label><input id="al" className="input" placeholder="مثال: الاستعداد للفجر" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
            </div>
            <div>
              <span className="label">التكرار</span>
              <div className="flex flex-wrap gap-1">
                <button type="button" className={`chip ${form.repeatRule.kind === 'once' ? 'chip-on' : ''}`} onClick={() => setRule({ kind: 'once', date: ymd() })}>مرة واحدة</button>
                <button type="button" className={`chip ${form.repeatRule.kind === 'daily' ? 'chip-on' : ''}`} onClick={() => setRule({ kind: 'daily' })}>يوميًا</button>
                <button type="button" className={`chip ${form.repeatRule.kind === 'weekdays' ? 'chip-on' : ''}`} onClick={() => setRule({ kind: 'weekdays', days: [0, 1, 2, 3, 4] })}>أيام محددة</button>
              </div>
              {form.repeatRule.kind === 'once' && <input type="date" className="input mt-2" value={form.repeatRule.date} aria-label="التاريخ" onChange={(e) => setRule({ kind: 'once', date: e.target.value })} />}
              {form.repeatRule.kind === 'weekdays' && (
                <div className="mt-2 grid grid-cols-4 gap-1">
                  {WEEKDAYS_AR.map((d, i) => { const r = form.repeatRule as { kind: 'weekdays'; days: number[] }; const on = r.days.includes(i); return <button type="button" key={d} className={`chip justify-center ${on ? 'chip-on' : ''}`} onClick={() => setRule({ kind: 'weekdays', days: on ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}>{d}</button>; })}
                </div>
              )}
            </div>
            <div>
              <label className="label" htmlFor="as">الصوت</label>
              <div className="flex gap-2">
                <select id="as" className="input" value={form.sound} onChange={(e) => setForm({ ...form, sound: e.target.value })}>{alarmSounds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <button type="button" className="btn-ghost" onClick={() => test(form.sound, form.volume)} aria-label="تجربة"><Icon name="play" /></button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label" htmlFor="av">مستوى الصوت: {form.volume}%</label><input id="av" type="range" min={10} max={100} value={form.volume} className="w-full accent-teal-700" onChange={(e) => setForm({ ...form, volume: Number(e.target.value) })} /></div>
              <div><label className="label" htmlFor="sn">الغفوة (دقائق)</label><input id="sn" type="number" min={1} max={30} className="input" value={form.snoozeMinutes} onChange={(e) => setForm({ ...form, snoozeMinutes: Number(e.target.value) })} /></div>
            </div>
            <div className="flex gap-2"><button className="btn-primary flex-1" disabled={form.repeatRule.kind === 'weekdays' && !form.repeatRule.days.length}>حفظ</button><button type="button" className="btn-ghost" onClick={() => { testing?.stop(); setForm(null); }}>إلغاء</button></div>
          </form>
        )}
        {alarms.length === 0 && !form ? <Empty title="لا توجد منبّهات" hint="أضف منبّهًا للفجر أو القيام" /> : (
          <ul className="grid gap-2">
            {alarms.map((a) => {
              const n = nextOccurrence(a, new Date());
              return (
                <li key={a.id} className="card flex items-center gap-3 !p-3">
                  <button className="flex-1 text-right" onClick={() => setForm(a)}>
                    <p className={`font-mono text-3xl ${a.enabled ? '' : 'text-slate-400'}`} dir="ltr" style={{ textAlign: 'right' }}>{a.time}</p>
                    <p className="text-sm text-slate-500">{a.label || 'منبّه'} · {describeRule(a.repeatRule)}{n ? '' : a.enabled ? ' · انتهى' : ''}</p>
                  </button>
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input type="checkbox" className="peer sr-only" checked={a.enabled} aria-label="تفعيل" onChange={() => db.alarms.update(a.id!, { enabled: !a.enabled, snoozeUntil: undefined })} />
                    <span className="h-7 w-12 rounded-full bg-slate-300 transition peer-checked:bg-teal-600 dark:bg-slate-700" />
                    <span className="absolute right-1 h-5 w-5 rounded-full bg-white transition peer-checked:-translate-x-5" />
                  </label>
                  <button className="p-2 text-rose-600" aria-label="حذف" onClick={() => confirm('حذف المنبّه؟') && db.alarms.delete(a.id!)}><Icon name="trash" className="h-5 w-5" /></button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <PlatformNote />
    </Page>
  );
}
