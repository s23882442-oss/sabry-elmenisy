import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { arNum } from '../lib/date';
import { DUBAI, getLocation } from '../lib/prayerTimes';
import { angleDiff, compassName, distanceToKaabaKm, qiblaBearing } from '../lib/qibla';

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number };
type PermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

export default function Qibla() {
  const loc = useLiveQuery(() => getLocation(), [], DUBAI);
  const bearing = qiblaBearing(loc.lat, loc.lng);
  const km = distanceToKaabaKm(loc.lat, loc.lng);
  const [heading, setHeading] = useState<number | null>(null);
  const [state, setState] = useState<'idle' | 'on' | 'denied' | 'unsupported'>('idle');
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (state !== 'on') return;
    let got = false;
    const onAbs = (e: DeviceOrientationEvent) => { if (e.alpha != null) { got = true; setHeading((360 - e.alpha) % 360); } };
    const onRel = (e: OrientationEvt) => {
      if (e.webkitCompassHeading != null) { got = true; setHeading(e.webkitCompassHeading); }
      else if (e.absolute && e.alpha != null) { got = true; setHeading((360 - e.alpha) % 360); }
    };
    window.addEventListener('deviceorientationabsolute', onAbs as EventListener);
    window.addEventListener('deviceorientation', onRel as EventListener);
    const t = setTimeout(() => { if (!got) setState(refused ? 'denied' : 'unsupported'); }, 3000);
    return () => {
      clearTimeout(t);
      window.removeEventListener('deviceorientationabsolute', onAbs as EventListener);
      window.removeEventListener('deviceorientation', onRel as EventListener);
    };
  }, [state, refused]);

  async function start() {
    const api = (window.DeviceOrientationEvent as unknown as PermissionApi | undefined);
    if (!window.DeviceOrientationEvent) return setState('unsupported');
    // بعض المتصفحات تُرجع «مرفوض» دون سؤال المستخدم، لذا نستمع على أي حال ولا نُظهر الرفض إلا إن لم تصل قراءات
    if (api?.requestPermission) {
      try { setRefused((await api.requestPermission()) !== 'granted'); } catch { setRefused(true); }
    }
    setState('on');
  }

  // دوران قرص البوصلة: الشمال يتحرك عكس اتجاه الجهاز، ومؤشر القبلة ثابت على اتجاهها من الشمال
  const dialRot = heading == null ? 0 : -heading;
  const diff = heading == null ? null : angleDiff(bearing, heading);
  const aligned = diff != null && Math.abs(diff) <= 5;

  return (
    <Page title="اتجاه القبلة" back>
      <section className="card mb-4 text-center">
        <p className="text-sm text-slate-500">من: {loc.label}</p>
        <p className="mt-1 text-4xl font-bold tabular-nums">{arNum(Math.round(bearing))}°</p>
        <p className="text-slate-600 dark:text-slate-300">نحو {compassName(bearing)}، من الشمال باتجاه عقارب الساعة</p>
        <p className="mt-1 text-sm text-slate-500">المسافة إلى مكة المكرمة: {arNum(Math.round(km))} كم</p>
      </section>

      <section className={`card mb-4 flex flex-col items-center ${aligned ? 'ring-4 ring-emerald-500' : ''}`}>
        <div className="relative my-2 aspect-square w-full max-w-[18rem]" role="img"
          aria-label={heading == null ? `القبلة على ${Math.round(bearing)} درجة من الشمال` : `انحرف ${Math.round(Math.abs(diff!))} درجة ${diff! > 0 ? 'يمينًا' : 'يسارًا'}`}>
          <div className="absolute inset-0 rounded-full border-4 border-slate-200 bg-slate-50 transition-transform duration-200 dark:border-slate-700 dark:bg-slate-800/60" style={{ transform: `rotate(${dialRot}deg)` }}>
            {[['ش', 0], ['شر', 90], ['ج', 180], ['غ', 270]].map(([l, a]) => (
              <span key={l} className={`absolute left-1/2 top-1/2 -ml-3 -mt-3 flex h-6 w-6 items-center justify-center text-sm font-bold ${a === 0 ? 'text-rose-600' : 'text-slate-500'}`}
                style={{ transform: `rotate(${a}deg) translateY(-7.6rem) rotate(${-(a as number)}deg)` }}>{l}</span>
            ))}
            <div className="absolute inset-0" style={{ transform: `rotate(${bearing}deg)` }} data-testid="qibla-needle">
              <div className="absolute bottom-1/2 left-1/2 h-[38%] w-1 -translate-x-1/2 rounded bg-teal-700 dark:bg-teal-400" />
              <div className="absolute left-1/2 top-[4%] -translate-x-1/2 text-3xl" style={{ transform: `translateX(-50%) rotate(${-bearing - dialRot}deg)` }}>🕋</div>
            </div>
            <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-700 dark:bg-teal-400" />
          </div>
          <div className="absolute left-1/2 top-0 -ml-2 h-0 w-0 border-x-8 border-b-[14px] border-x-transparent border-b-slate-900 dark:border-b-white" aria-hidden />
        </div>
        {heading == null ? (
          <p className="text-center text-sm text-slate-600 dark:text-slate-300">القرص موجّه على أن الأعلى هو الشمال. وجّه أعلى الموبايل نحو الشمال لترى القبلة، أو شغّل البوصلة.</p>
        ) : (
          <p className={`text-center text-lg font-bold ${aligned ? 'text-emerald-600' : ''}`}>
            {aligned ? 'أنت باتجاه القبلة ✓' : `استدر ${arNum(Math.round(Math.abs(diff!)))}° ${diff! > 0 ? 'يمينًا' : 'يسارًا'}`}
          </p>
        )}
        {state !== 'on' && <button className="btn-primary mt-3 w-full" onClick={start}>تشغيل البوصلة</button>}
        {state === 'denied' && <p className="mt-2 text-sm text-rose-600">رُفض الوصول لحساس الاتجاه. اسمح به من إعدادات المتصفح ثم حاول مجددًا.</p>}
        {state === 'unsupported' && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">لم يُعثر على بوصلة في هذا الجهاز أو المتصفح. استخدم الدرجة المكتوبة أعلاه مع بوصلة أخرى.</p>}
      </section>

      <p className="text-sm leading-7 text-slate-500">
        للحصول على اتجاه دقيق: ابعد الموبايل عن المعادن والمغناطيس، وإن بدت البوصلة غير مستقرة حرّك الموبايل في الهواء على شكل رقم ٨ لمعايرتها.
        الحساب يعتمد على موقعك المحفوظ؛ يمكنك تحديثه من <Link to="/settings" className="underline">الإعدادات</Link>.
      </p>
    </Page>
  );
}
