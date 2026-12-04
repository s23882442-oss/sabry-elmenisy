/**
 * الأذان والتذكيرات والتطبيق مغلق: Web Push عبر وسيط Cloudflare الخاص بالتطبيق.
 * الخادم يعرف عنوان إشعارات الجهاز وأوقات التنبيه فقط، ويرسل إشعارًا فارغًا في الموعد؛
 * الـ Service Worker يقرأ نص التنبيه من الجدول المحفوظ على الجهاز (pushSchedule).
 */
import { getSetting, setSetting } from '../db/db';
import { getProxy } from './ketab';
import { buildSchedule, type PushItem } from './reminders';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

export class PushError extends Error { constructor(public kind: 'unsupported' | 'denied' | 'nokv' | 'oldproxy' | 'network' | 'subscribe' | 'server', m: string) { super(m); } }

async function deviceId() {
  let id = await getSetting<string>('pushDevice', '');
  if (!id) {
    id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
    await setSetting('pushDevice', id);
  }
  return id;
}

export interface ServerInfo { reachable: boolean; version: number; push: boolean }
export async function serverInfo(): Promise<ServerInfo> {
  try {
    const r = await fetch(`${await getProxy()}/health`, { cache: 'no-store' });
    const j = await r.json();
    return { reachable: true, version: Number(j?.version) || 1, push: !!j?.push };
  } catch { return { reachable: false, version: 0, push: false }; }
}

async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${await getProxy()}${path}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new PushError('network', 'تعذّر الاتصال بالوسيط على Cloudflare'); }
  let j: Record<string, unknown> = {};
  try { j = await r.json(); } catch { /* */ }
  if (j.error === 'nokv') throw new PushError('nokv', 'لم يُربط مخزن KV باسم PUSH بالوسيط بعد');
  if (r.status === 404 && path.startsWith('/push/key')) throw new PushError('oldproxy', 'كود الوسيط قديم؛ الصق الكود الجديد');
  if (!r.ok) throw new PushError('server', `رد الوسيط برمز ${r.status}${j.error ? ` (${j.error})` : ''}`);
  return j as T;
}

const b64uToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && new Uint8Array(a).length === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

async function registration() {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
  if (!reg) throw new PushError('unsupported', 'التطبيق لم يكتمل تثبيته بعد؛ أعد فتحه ثم حاول');
  return reg;
}

/** تفعيل الإشعارات والتطبيق مغلق */
export async function enablePush() {
  if (!pushSupported()) throw new PushError('unsupported', isIOS() ? 'على آيفون: ثبّت التطبيق على الشاشة الرئيسية أولًا ثم افتحه منها' : 'متصفحك لا يدعم الإشعارات والتطبيق مغلق');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new PushError('denied', 'الإشعارات مرفوضة؛ فعّلها من إعدادات المتصفح لهذا الموقع');
  const { publicKey } = await api<{ publicKey: string }>('/push/key');
  const key = b64uToBytes(publicKey);
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey, key)) { await sub.unsubscribe().catch(() => undefined); sub = null; }
  try { sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); } catch (e) {
    throw new PushError('subscribe', `تعذّر تسجيل الجهاز لاستقبال الإشعارات: ${(e as Error).message}`);
  }
  await setSetting('pushEnabled', true);
  return syncPush({ force: true });
}

export async function disablePush() {
  await setSetting('pushEnabled', false);
  try { const reg = await registration(); await (await reg.pushManager.getSubscription())?.unsubscribe(); } catch { /* */ }
  try { await api('/push/remove', { id: await deviceId() }); } catch { /* */ }
}

const hashOf = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); };

/** يحدّث الجدول على الجهاز ويرسل الأوقات للوسيط (عند التغيير أو كل ٦ ساعات) */
export async function syncPush(opts: { force?: boolean } = {}): Promise<{ ok: boolean; count?: number; next?: number | null; reason?: string }> {
  const extra = (await getSetting<PushItem[]>('pushExtra', [])).filter((i) => i.at > Date.now() - 30 * 60000);
  const items = [...(await buildSchedule()), ...extra].sort((a, b) => a.at - b.at);
  await setSetting('pushSchedule', items); // يقرؤه الـ Service Worker
  if (!pushSupported() || !(await getSetting('pushEnabled', false))) return { ok: false, reason: 'off' };
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return { ok: false, reason: 'nosub' };
  const times = [...new Set(items.map((i) => i.at))];
  const hash = hashOf(sub.endpoint + times.join(','));
  const last = await getSetting<{ hash: string; at: number } | null>('pushSynced', null);
  if (!opts.force && last?.hash === hash && Date.now() - last.at < 6 * 3600000) return { ok: true };
  const r = await api<{ count: number; next: number | null }>('/push/sync', { id: await deviceId(), subscription: sub.toJSON(), times });
  await setSetting('pushSynced', { hash, at: Date.now() });
  return { ok: true, count: r.count, next: r.next };
}

let timer = 0;
/** بعد أي تعديل في الإعدادات */
export function requestSync() {
  clearTimeout(timer);
  timer = window.setTimeout(() => { syncPush().catch((e) => console.warn('push sync', e)); }, 1500);
}

export interface PushServerStatus { registered: boolean; count: number; next: number | null; lastCron: number | null; lastSend: { at: number; status: number } | null }
export async function serverStatus(): Promise<PushServerStatus> {
  return api<PushServerStatus>('/push/status', { id: await deviceId() });
}

async function addExtra(item: PushItem) {
  const extra = (await getSetting<PushItem[]>('pushExtra', [])).filter((i) => i.at > Date.now() - 30 * 60000);
  await setSetting('pushExtra', [...extra, item]);
}

/** إشعار تجريبي فوري من الخادم (يختبر الوصول للجهاز) */
export async function testPushNow() {
  await addExtra({ at: Date.now(), kind: 'test', tag: `test-${Date.now()}`, title: 'تجربة ✓ الإشعارات تصل من الخادم', body: 'سيصلك الأذان بهذه الطريقة والتطبيق مغلق' });
  await syncPush({ force: true });
  return api<{ ok: boolean; status: number }>('/push/test', { id: await deviceId() });
}

/** تجربة كاملة: إشعار بعد دقيقتين عبر المؤقت (اقفل التطبيق وانتظر) */
export async function testPushLater() {
  const at = Math.ceil(Date.now() / 60000) * 60000 + 120000;
  await addExtra({ at, kind: 'test', tag: `test-${at}`, title: 'تجربة الأذان ✓', body: 'وصل الإشعار في موعده والتطبيق مغلق. الأذان سيصلك هكذا إن شاء الله', url: './#/adhan' });
  await syncPush({ force: true });
  return at;
}

export const isIOS = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
