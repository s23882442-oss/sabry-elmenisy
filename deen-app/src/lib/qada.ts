/** قضاء الصلوات الفائتة: عدّاد لكل صلاة (البيانات على الجهاز فقط) */
import { db, getSetting, setSetting } from '../db/db';
import { PRAYERS5, type Prayer5 } from './prayerTimes';
import { ymd } from './date';

export type Counts = Record<Prayer5, number>;
export interface Qada { owed: Counts; done: Counts; log: { at: number; p: Prayer5; n: number }[]; imported: string[]; remind: { enabled: boolean; time: string } }
const zero = (): Counts => ({ fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });
export const DEFAULT_QADA: Qada = { owed: zero(), done: zero(), log: [], imported: [], remind: { enabled: false, time: '21:30' } };

export async function getQada(): Promise<Qada> {
  const v = await getSetting<Partial<Qada>>('qadaPrayers', {});
  return { ...DEFAULT_QADA, ...v, owed: { ...zero(), ...v.owed }, done: { ...zero(), ...v.done }, remind: { ...DEFAULT_QADA.remind, ...v.remind } };
}
export const saveQada = (q: Qada) => setSetting('qadaPrayers', q);

export const remaining = (q: Qada, p: Prayer5) => Math.max(0, q.owed[p] - q.done[p]);
export const totals = (q: Qada) => {
  const owed = PRAYERS5.reduce((a, p) => a + q.owed[p], 0);
  const done = PRAYERS5.reduce((a, p) => a + Math.min(q.done[p], q.owed[p]), 0);
  return { owed, done, left: owed - done, pct: owed ? Math.round((done / owed) * 100) : 0 };
};

/** تسجيل قضاء صلاة (أو التراجع بـ n = -1) */
export async function markDone(p: Prayer5, n = 1) {
  const q = await getQada();
  const v = Math.max(0, Math.min(q.owed[p], q.done[p] + n));
  if (v === q.done[p]) return q;
  q.done[p] = v;
  q.log = [{ at: Date.now(), p, n }, ...q.log].slice(0, 200);
  await saveQada(q);
  return q;
}

/** إضافة فوائت: عدد أيام كاملة (كل الصلوات) أو صلاة بعينها */
export async function addOwed(add: Partial<Counts>) {
  const q = await getQada();
  for (const p of PRAYERS5) q.owed[p] = Math.max(0, q.owed[p] + (add[p] ?? 0));
  for (const p of PRAYERS5) q.done[p] = Math.min(q.done[p], q.owed[p]);
  await saveQada(q);
  return q;
}

/** الصلوات المسجّلة «فاتت» في سجل الصلاة ولم تُضف للقضاء بعد */
export async function missedNotImported(): Promise<{ key: string; p: Prayer5 }[]> {
  const q = await getQada();
  const seen = new Set(q.imported);
  const logs = await db.prayerLogs.filter((l) => l.status === 'missed' && (PRAYERS5 as readonly string[]).includes(l.prayer)).toArray();
  return logs.map((l) => ({ key: `${l.date}|${l.prayer}`, p: l.prayer as Prayer5 })).filter((x) => !seen.has(x.key) && x.key.split('|')[0] < ymd(new Date(Date.now() + 86400000)));
}
export async function importMissed() {
  const list = await missedNotImported();
  if (!list.length) return 0;
  const add = zero();
  for (const x of list) add[x.p]++;
  const q = await addOwed(add);
  q.imported = [...q.imported, ...list.map((x) => x.key)].slice(-2000);
  await saveQada(q);
  return list.length;
}
