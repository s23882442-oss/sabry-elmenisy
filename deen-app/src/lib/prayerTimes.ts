import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';
import { db, getSetting, setSetting, type DayTimes, type PrayerTimesCache } from '../db/db';
import { ymd, parseYmd } from './date';

export const METHOD_DUBAI = 16;
export const DUBAI = { lat: 25.2048, lng: 55.2708, label: 'دبي (افتراضي)' };
export type Loc = typeof DUBAI;

export const PRAYERS5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer5 = (typeof PRAYERS5)[number];
export const PRAYER_AR: Record<string, string> = {
  fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء', qiyam: 'قيام الليل', duha: 'الضحى',
};

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function hijriOffline(d: Date): string {
  try {
    return d.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch { return ''; }
}

/** حساب مواقيت الشهر محليًا بدون إنترنت (طريقة دبي) */
export function computeMonthLocal(year: number, month0: number, loc: Loc): DayTimes[] {
  const coords = new Coordinates(loc.lat, loc.lng);
  const params = CalculationMethod.Dubai();
  const days: DayTimes[] = [];
  const n = new Date(year, month0 + 1, 0).getDate();
  for (let i = 1; i <= n; i++) {
    const date = new Date(year, month0, i);
    const pt = new PrayerTimes(coords, date, params);
    days.push({ date: ymd(date), hijri: hijriOffline(date), fajr: hhmm(pt.fajr), sunrise: hhmm(pt.sunrise), dhuhr: hhmm(pt.dhuhr), asr: hhmm(pt.asr), maghrib: hhmm(pt.maghrib), isha: hhmm(pt.isha) });
  }
  return days;
}

interface AladhanDay {
  timings: Record<string, string>;
  date: { gregorian: { date: string }; hijri: { day: string; year: string; month: { ar: string } } };
}
export function parseAladhan(data: AladhanDay[]): DayTimes[] {
  const t = (s: string) => s.slice(0, 5);
  return data.map((d) => {
    const [dd, mm, yy] = d.date.gregorian.date.split('-');
    return {
      date: `${yy}-${mm}-${dd}`,
      hijri: `${Number(d.date.hijri.day).toLocaleString('ar-EG')} ${d.date.hijri.month.ar} ${Number(d.date.hijri.year).toLocaleString('ar-EG', { useGrouping: false })} هـ`,
      fajr: t(d.timings.Fajr), sunrise: t(d.timings.Sunrise), dhuhr: t(d.timings.Dhuhr), asr: t(d.timings.Asr), maghrib: t(d.timings.Maghrib), isha: t(d.timings.Isha),
    };
  });
}

/** كاش صالح لو نفس الشهر ونفس الموقع تقريبًا (أقل من ~5 كم) ونفس الطريقة */
export function cacheValid(c: PrayerTimesCache | undefined, month: string, loc: Loc): boolean {
  return !!c && c.month === month && c.method === METHOD_DUBAI && Math.abs(c.lat - loc.lat) < 0.05 && Math.abs(c.lng - loc.lng) < 0.05;
}

export async function getLocation(): Promise<Loc> { return getSetting<Loc>('location', DUBAI); }

export function detectLocation(): Promise<Loc> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      async (p) => { const l = { lat: p.coords.latitude, lng: p.coords.longitude, label: 'موقعي الحالي' }; await setSetting('location', l); res(l); },
      rej, { timeout: 15000, maximumAge: 3600_000 },
    );
  });
}

export async function getMonthTimes(date = new Date(), fetchImpl: typeof fetch = fetch): Promise<PrayerTimesCache> {
  const loc = await getLocation();
  const month = monthKey(date);
  const cached = await db.prayerTimes.get(month);
  if (cacheValid(cached, month, loc) && cached!.source === 'aladhan') return cached!;
  try {
    const url = `https://api.aladhan.com/v1/calendar/${date.getFullYear()}/${date.getMonth() + 1}?latitude=${loc.lat}&longitude=${loc.lng}&method=${METHOD_DUBAI}`;
    const r = await fetchImpl(url);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const c: PrayerTimesCache = { month, lat: loc.lat, lng: loc.lng, method: METHOD_DUBAI, source: 'aladhan', days: parseAladhan(j.data), fetchedAt: Date.now() };
    await db.prayerTimes.put(c);
    return c;
  } catch {
    if (cacheValid(cached, month, loc)) return cached!;
    const c: PrayerTimesCache = { month, lat: loc.lat, lng: loc.lng, method: METHOD_DUBAI, source: 'local', days: computeMonthLocal(date.getFullYear(), date.getMonth(), loc), fetchedAt: Date.now() };
    await db.prayerTimes.put(c);
    return c;
  }
}

export async function getDayTimes(d = new Date()): Promise<DayTimes & { source: string }> {
  const m = await getMonthTimes(d);
  const day = m.days.find((x) => x.date === ymd(d)) ?? computeMonthLocal(d.getFullYear(), d.getMonth(), await getLocation()).find((x) => x.date === ymd(d))!;
  return { ...day, source: m.source };
}

export function atTime(dateStr: string, hm: string): Date {
  const d = parseYmd(dateStr);
  const [h, m] = hm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

/** الصلاة القادمة؛ بعد العشاء تكون فجر الغد */
export function nextPrayer(today: DayTimes, tomorrow: DayTimes | undefined, now = new Date()): { name: Prayer5; at: Date } | null {
  for (const p of PRAYERS5) {
    const at = atTime(today.date, today[p]);
    if (at > now) return { name: p, at };
  }
  return tomorrow ? { name: 'fajr', at: atTime(tomorrow.date, tomorrow.fajr) } : null;
}
