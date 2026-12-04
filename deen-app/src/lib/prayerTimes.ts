import { CalculationMethod, Coordinates, Madhab, PrayerTimes, type CalculationParameters } from 'adhan';
import { db, getSetting, setSetting, type DayTimes, type PrayerTimesCache } from '../db/db';
import { ymd, parseYmd } from './date';

export const METHOD_DUBAI = 16;

/** طرق حساب المواقيت (رقم Aladhan + نفس الطريقة في مكتبة adhan للحساب بدون إنترنت) */
export const CALC_METHODS = [
  { id: 'dubai', name: 'دبي — الهيئة العامة للشؤون الإسلامية والأوقاف', aladhan: 16, params: () => CalculationMethod.Dubai() },
  { id: 'egypt', name: 'مصر — الهيئة المصرية العامة للمساحة', aladhan: 5, params: () => CalculationMethod.Egyptian() },
  { id: 'ummalqura', name: 'السعودية — تقويم أم القرى', aladhan: 4, params: () => CalculationMethod.UmmAlQura() },
  { id: 'kuwait', name: 'الكويت', aladhan: 9, params: () => CalculationMethod.Kuwait() },
  { id: 'qatar', name: 'قطر', aladhan: 10, params: () => CalculationMethod.Qatar() },
  { id: 'mwl', name: 'رابطة العالم الإسلامي', aladhan: 3, params: () => CalculationMethod.MuslimWorldLeague() },
  { id: 'karachi', name: 'جامعة العلوم الإسلامية بكراتشي', aladhan: 1, params: () => CalculationMethod.Karachi() },
  { id: 'isna', name: 'أمريكا الشمالية (ISNA)', aladhan: 2, params: () => CalculationMethod.NorthAmerica() },
  { id: 'turkey', name: 'تركيا — رئاسة الشؤون الدينية', aladhan: 13, params: () => CalculationMethod.Turkey() },
  { id: 'singapore', name: 'سنغافورة / ماليزيا', aladhan: 11, params: () => CalculationMethod.Singapore() },
] as const;
export type CalcId = (typeof CALC_METHODS)[number]['id'];
export interface Calc { method: CalcId; school: 'shafi' | 'hanafi' }
export const DEFAULT_CALC: Calc = { method: 'dubai', school: 'shafi' };
export async function getCalc(): Promise<Calc> {
  const c = { ...DEFAULT_CALC, ...(await getSetting<Partial<Calc>>('calc', {})) };
  return CALC_METHODS.some((m) => m.id === c.method) ? c : DEFAULT_CALC;
}
const methodOf = (c: Calc) => CALC_METHODS.find((m) => m.id === c.method) ?? CALC_METHODS[0];
/** رمز يميّز الطريقة والمذهب في كاش المواقيت */
export const calcCode = (c: Calc) => methodOf(c).aladhan * 10 + (c.school === 'hanafi' ? 1 : 0);
export function calcParams(c: Calc): CalculationParameters {
  const p = methodOf(c).params();
  p.madhab = c.school === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return p;
}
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

/** حساب مواقيت الشهر محليًا بدون إنترنت (بالطريقة المختارة) */
export function computeMonthLocal(year: number, month0: number, loc: Loc, calc: Calc = DEFAULT_CALC): DayTimes[] {
  const coords = new Coordinates(loc.lat, loc.lng);
  const params = calcParams(calc);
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
export function cacheValid(c: PrayerTimesCache | undefined, month: string, loc: Loc, code = calcCode(DEFAULT_CALC)): boolean {
  return !!c && c.month === month && c.method === code && Math.abs(c.lat - loc.lat) < 0.05 && Math.abs(c.lng - loc.lng) < 0.05;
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
  const calc = await getCalc();
  const code = calcCode(calc);
  const month = monthKey(date);
  const cached = await db.prayerTimes.get(month);
  if (cacheValid(cached, month, loc, code) && cached!.source === 'aladhan') return cached!;
  try {
    const url = `https://api.aladhan.com/v1/calendar/${date.getFullYear()}/${date.getMonth() + 1}?latitude=${loc.lat}&longitude=${loc.lng}&method=${methodOf(calc).aladhan}&school=${calc.school === 'hanafi' ? 1 : 0}`;
    const r = await fetchImpl(url);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const c: PrayerTimesCache = { month, lat: loc.lat, lng: loc.lng, method: code, source: 'aladhan', days: parseAladhan(j.data), fetchedAt: Date.now() };
    await db.prayerTimes.put(c);
    return c;
  } catch {
    if (cacheValid(cached, month, loc, code)) return cached!;
    const c: PrayerTimesCache = { month, lat: loc.lat, lng: loc.lng, method: code, source: 'local', days: computeMonthLocal(date.getFullYear(), date.getMonth(), loc, calc), fetchedAt: Date.now() };
    await db.prayerTimes.put(c);
    return c;
  }
}

export async function getDayTimes(d = new Date()): Promise<DayTimes & { source: string }> {
  const m = await getMonthTimes(d);
  const day = m.days.find((x) => x.date === ymd(d)) ?? computeMonthLocal(d.getFullYear(), d.getMonth(), await getLocation(), await getCalc()).find((x) => x.date === ymd(d))!;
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

/** تغيير طريقة الحساب: يُمسح كاش المواقيت ليُعاد حسابه */
export async function setCalc(p: Partial<Calc>) {
  await setSetting('calc', { ...(await getCalc()), ...p });
  await db.prayerTimes.clear();
  await getMonthTimes();
}

/** اقتراح طريقة الحساب حسب الموقع (تقريبي بحدود الدول) */
export function suggestCalc(lat: number, lng: number): CalcId | null {
  const box = (a: number, b: number, c: number, d: number) => lat >= a && lat <= b && lng >= c && lng <= d;
  if (box(22, 31.8, 24.7, 36.9)) return 'egypt';
  if (box(22.6, 26.1, 51.5, 56.4)) return 'dubai';
  if (box(24.4, 26.2, 50.7, 51.7)) return 'qatar';
  if (box(28.5, 30.1, 46.5, 48.5)) return 'kuwait';
  if (box(16, 32.2, 34.5, 55.7)) return 'ummalqura';
  if (box(36, 42.2, 26, 45)) return 'turkey';
  return null;
}