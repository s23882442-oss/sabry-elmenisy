/**
 * تلاوة القرآن بالصوت: ملفات آية بآية من everyayah.com (تسمح بالتحميل من المتصفح).
 * كل آية تُسمع تُحفظ تلقائيًا في ذاكرة الجهاز (Cache) فتعمل بعدها بدون إنترنت، ويمكن تنزيل سورة كاملة مسبقًا.
 */
import { getSetting, setSetting } from '../db/db';
import type { QuranMeta } from './quran';

export interface Reciter { id: string; name: string; note?: string }
export const RECITERS: Reciter[] = [
  { id: 'Minshawy_Murattal_128kbps', name: 'محمد صديق المنشاوي (مرتّل)', note: 'مصر' },
  { id: 'Minshawy_Mujawwad_192kbps', name: 'محمد صديق المنشاوي (مجوّد)', note: 'مصر' },
  { id: 'Husary_128kbps', name: 'محمود خليل الحصري (مرتّل)', note: 'مصر' },
  { id: 'Husary_Muallim_128kbps', name: 'الحصري (المصحف المعلّم للحفظ)', note: 'مصر' },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'عبد الباسط عبد الصمد (مرتّل)', note: 'مصر' },
  { id: 'Abdul_Basit_Mujawwad_128kbps', name: 'عبد الباسط عبد الصمد (مجوّد)', note: 'مصر' },
  { id: 'Mustafa_Ismail_48kbps', name: 'مصطفى إسماعيل', note: 'مصر' },
  { id: 'Mahmoud_Ali_Al_Banna_32kbps', name: 'محمود علي البنا', note: 'مصر' },
  { id: 'Alafasy_128kbps', name: 'مشاري راشد العفاسي' },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', name: 'عبد الرحمن السديس' },
  { id: 'Saood_ash-Shuraym_128kbps', name: 'سعود الشريم' },
  { id: 'Maher_AlMuaiqly_64kbps', name: 'ماهر المعيقلي' },
];
export const CACHE = 'quran-audio';
const pad = (n: number) => String(n).padStart(3, '0');
export const ayahUrl = (r: string, s: number, a: number) => `https://everyayah.com/data/${r}/${pad(s)}${pad(a)}.mp3`;

export interface RecSettings { reciter: string; repeat: number; rate: number }
export const DEFAULT_REC: RecSettings = { reciter: RECITERS[0].id, repeat: 1, rate: 1 };
export async function getRec(): Promise<RecSettings> { return { ...DEFAULT_REC, ...(await getSetting<Partial<RecSettings>>('recitation', {})) }; }

export interface Pos { s: number; a: number }
export interface PlayerState {
  active: boolean; playing: boolean; loading: boolean; error: string;
  pos: Pos | null; basmala: boolean; rec: RecSettings; repeatLeft: number;
  /** تكرار مقطع (للحفظ): من آية إلى آية */
  loop: { from: Pos; to: Pos } | null;
  /** إيقاف تلقائي بعد هذه الآية (للمقارنة وركن الأطفال) */
  stopAt?: Pos | null;
}

let meta: QuranMeta | null = null;
const audio: HTMLAudioElement | null = typeof Audio !== 'undefined' ? new Audio() : null;
let blobUrl = '';
let token = 0;
let state: PlayerState = { active: false, playing: false, loading: false, error: '', pos: null, basmala: false, rec: DEFAULT_REC, repeatLeft: 1, loop: null };
const subs = new Set<(s: PlayerState) => void>();
const emit = (p: Partial<PlayerState>) => { state = { ...state, ...p }; subs.forEach((f) => f(state)); };
export const getPlayer = () => state;
export function subscribe(f: (s: PlayerState) => void) { subs.add(f); return () => { subs.delete(f); }; }

const ayasOf = (s: number) => meta?.suras[s - 1]?.ayas ?? 0;
const needsBasmala = (p: Pos) => p.a === 1 && p.s !== 1 && p.s !== 9;
export const cmp = (x: Pos, y: Pos) => x.s - y.s || x.a - y.a;

/** يجلب ملف الآية من الذاكرة أو من الإنترنت (ويحفظه للمرة القادمة) */
async function fetchAyah(url: string): Promise<Blob> {
  const c = 'caches' in window ? await caches.open(CACHE) : null;
  const hit = await c?.match(url);
  if (hit) return hit.blob();
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  if (c) await c.put(url, r.clone()).catch(() => undefined);
  return r.blob();
}

async function playUrl(url: string) {
  if (!audio) return;
  const my = ++token;
  emit({ loading: true, error: '' });
  try {
    const b = await fetchAyah(url);
    if (my !== token) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = URL.createObjectURL(b);
    audio.src = blobUrl;
    audio.playbackRate = state.rec.rate;
    await audio.play();
    emit({ loading: false, playing: true });
    prefetchNext();
  } catch (e) {
    if (my !== token) return;
    emit({ loading: false, playing: false, error: navigator.onLine ? 'تعذّر تشغيل التلاوة، حاول مرة أخرى' : 'لا يوجد إنترنت، وهذه الآية غير محفوظة على الجهاز' });
    void e;
  }
}

function nextPos(p: Pos): Pos | null {
  if (state.loop && cmp(p, state.loop.to) >= 0) return state.loop.from;
  if (p.a < ayasOf(p.s)) return { s: p.s, a: p.a + 1 };
  if (p.s < 114) return { s: p.s + 1, a: 1 };
  return null;
}

function prefetchNext() {
  if (state.stopAt && state.pos && cmp(state.pos, state.stopAt) >= 0 && !state.loop) return;
  const n = state.pos && nextPos(state.pos);
  if (n) fetchAyah(ayahUrl(state.rec.reciter, n.s, n.a)).catch(() => undefined);
}

async function start(p: Pos, withBasmala = true) {
  const b = withBasmala && needsBasmala(p);
  emit({ active: true, pos: p, basmala: b, repeatLeft: state.rec.repeat });
  media(p);
  await playUrl(b ? ayahUrl(state.rec.reciter, 1, 1) : ayahUrl(state.rec.reciter, p.s, p.a));
}

if (audio) {
  audio.addEventListener('ended', () => {
    const p = state.pos; if (!p) return;
    if (state.basmala) { emit({ basmala: false }); playUrl(ayahUrl(state.rec.reciter, p.s, p.a)); return; }
    if (state.repeatLeft > 1) { emit({ repeatLeft: state.repeatLeft - 1 }); audio.currentTime = 0; audio.play(); return; }
    if (state.stopAt && cmp(p, state.stopAt) >= 0 && !state.loop) { emit({ playing: false, stopAt: null }); return; }
    const n = nextPos(p);
    if (!n) { emit({ playing: false }); return; }
    start(n);
  });
  audio.addEventListener('pause', () => { if (!audio.ended) emit({ playing: false }); });
  audio.addEventListener('play', () => emit({ playing: true }));
}

function media(p: Pos) {
  const ms = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession;
  if (!ms || typeof MediaMetadata === 'undefined') return;
  const name = meta?.suras[p.s - 1]?.name;
  ms.metadata = new MediaMetadata({ title: `سورة ${name ?? p.s} · آية ${p.a}`, artist: RECITERS.find((r) => r.id === state.rec.reciter)?.name ?? '', album: 'ديني اليومي' });
  ms.setActionHandler('play', () => resume());
  ms.setActionHandler('pause', () => pause());
  ms.setActionHandler('nexttrack', () => skip(1));
  ms.setActionHandler('previoustrack', () => skip(-1));
}

/** يبدأ التلاوة من آية */
export async function playFrom(s: number, a: number, loop: PlayerState['loop'] = null) {
  meta ??= await getSetting<QuranMeta | null>('quranMeta', null);
  emit({ rec: await getRec(), loop, stopAt: null });
  await start({ s, a });
}
/** تشغيل مقطع مرة واحدة ثم التوقف */
export async function playRange(from: Pos, to: Pos) {
  meta ??= await getSetting<QuranMeta | null>('quranMeta', null);
  emit({ rec: await getRec(), loop: null, stopAt: to });
  await start(from);
}
export function pause() { audio?.pause(); emit({ playing: false }); }
export function resume() { if (!state.pos) return; if (audio?.src && !state.error) { audio.play().catch(() => start(state.pos!)); } else start(state.pos); }
export function stop() { token++; audio?.pause(); if (audio) audio.removeAttribute('src'); emit({ active: false, playing: false, loading: false, pos: null, loop: null, error: '' }); }
export function skip(d: 1 | -1) {
  const p = state.pos; if (!p) return;
  let n: Pos | null;
  if (d === 1) n = nextPos(p);
  else n = p.a > 1 ? { s: p.s, a: p.a - 1 } : p.s > 1 ? { s: p.s - 1, a: ayasOf(p.s - 1) } : p;
  if (n) start(n, false);
}
export async function updateRec(p: Partial<RecSettings>) {
  const r = { ...(await getRec()), ...p };
  await setSetting('recitation', r);
  emit({ rec: r, repeatLeft: p.repeat ?? state.repeatLeft });
  if (audio && p.rate) audio.playbackRate = p.rate;
  if (p.reciter && state.active && state.pos) start(state.pos, false);
}
export function setLoop(loop: PlayerState['loop']) { emit({ loop }); }

/** تنزيل سورة كاملة للاستماع بدون إنترنت */
export async function downloadSura(reciter: string, s: number, ayas: number, onProgress: (done: number) => void, signal?: AbortSignal) {
  const urls = Array.from({ length: ayas }, (_, i) => ayahUrl(reciter, s, i + 1));
  if (s !== 1 && s !== 9) urls.unshift(ayahUrl(reciter, 1, 1));
  let done = 0, i = 0;
  const worker = async () => {
    while (i < urls.length) {
      if (signal?.aborted) throw new Error('aborted');
      const u = urls[i++];
      await fetchAyah(u);
      onProgress(++done / urls.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

export async function isSuraCached(reciter: string, s: number, ayas: number) {
  if (!('caches' in window)) return false;
  const c = await caches.open(CACHE);
  for (const a of [1, Math.ceil(ayas / 2), ayas]) if (!(await c.match(ayahUrl(reciter, s, a)))) return false;
  return true;
}

export async function audioCacheInfo(): Promise<{ files: number }> {
  if (!('caches' in window)) return { files: 0 };
  return { files: (await (await caches.open(CACHE)).keys()).length };
}
export async function clearAudioCache() { if ('caches' in window) await caches.delete(CACHE); }
