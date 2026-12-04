import { db } from '../db/db';

/**
 * الأصوات: builtin:* نغمات مولّدة برمجيًا (لا تحتاج رخصة)،
 * file:<id> ملف رفعه المستخدم، bundled:<path> ملف مضمّن مع التطبيق في public/audio.
 */
export const BUILTIN_SOUNDS: [string, string][] = [['builtin:chime', 'جرس هادئ'], ['builtin:beep', 'تنبيه متقطع'], ['builtin:rise', 'نغمة متصاعدة']];

export interface BundledVoice { id: string; name: string; file: string; author?: string; license: string; source: string }
let bundledCache: BundledVoice[] | null = null;
export async function bundledVoices(): Promise<BundledVoice[]> {
  if (bundledCache) return bundledCache;
  try {
    const r = await fetch('./audio/voices.json');
    bundledCache = r.ok && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() : [];
  } catch { bundledCache = []; }
  return bundledCache!;
}

let ctx: AudioContext | null = null;
function ac() { ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); return ctx; }

/** يجب استدعاؤها عند أول لمسة لأن المتصفحات تمنع الصوت قبل تفاعل المستخدم */
export function unlockAudio() {
  try { ac().resume(); } catch { /* */ }
}

function tonePattern(kind: string, c: AudioContext, gain: GainNode, t0: number) {
  const note = (f: number, at: number, dur: number, type: OscillatorType = 'sine') => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(1, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(gain); o.start(at); o.stop(at + dur + 0.05);
  };
  if (kind === 'beep') { for (let i = 0; i < 4; i++) note(880, t0 + i * 0.25, 0.15, 'square'); return 1.6; }
  if (kind === 'rise') { [523, 659, 784, 1047].forEach((f, i) => note(f, t0 + i * 0.3, 0.5, 'triangle')); return 2; }
  [659, 523, 587, 392].forEach((f, i) => note(f, t0 + i * 0.6, 1.2)); return 3;
}

export interface Playing { stop: () => void }

export async function playSound(sound: string, volume: number, loop: boolean): Promise<Playing> {
  const vol = Math.min(1, Math.max(0, volume / 100));
  if (sound.startsWith('builtin:')) {
    const c = ac();
    c.resume().catch(() => undefined); // لا ننتظر: قد يبقى معلّقًا حتى أول لمسة
    const gain = c.createGain(); gain.gain.value = vol; gain.connect(c.destination);
    let stopped = false; let timer = 0;
    const run = () => { if (stopped) return; const len = tonePattern(sound.slice(8), c, gain, c.currentTime + 0.05); if (loop) timer = window.setTimeout(run, (len + 0.6) * 1000); };
    run();
    return { stop: () => { stopped = true; clearTimeout(timer); gain.disconnect(); } };
  }
  let src = '';
  let revoke = false;
  if (sound.startsWith('file:')) {
    const f = await db.files.get(Number(sound.slice(5)));
    if (!f) return playSound('builtin:chime', volume, loop);
    src = URL.createObjectURL(f.blob); revoke = true;
  } else if (sound.startsWith('bundled:')) src = `./audio/${sound.slice(8)}`;
  else return playSound('builtin:chime', volume, loop);
  const a = new Audio(src);
  a.volume = vol; a.loop = loop;
  try { await Promise.race([a.play(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]); } catch { if (revoke) URL.revokeObjectURL(src); return playSound('builtin:beep', volume, loop); }
  return { stop: () => { a.pause(); if (revoke) URL.revokeObjectURL(src); } };
}

export async function soundOptions(kind: 'adhan' | 'alarm'): Promise<[string, string][]> {
  const files = await db.files.where('kind').equals(kind === 'adhan' ? 'adhan' : 'alarm-sound').toArray();
  const bundled = kind === 'adhan' ? (await bundledVoices()).map((v) => [`bundled:${v.file}`, v.name] as [string, string]) : [];
  const fromFiles = files.map((f) => [`file:${f.id}`, f.name] as [string, string]);
  if (kind === 'adhan') return [...bundled, ...fromFiles, ...BUILTIN_SOUNDS.map(([k, l]) => [k, `${l} (بدل الأذان)`] as [string, string])];
  return [...BUILTIN_SOUNDS, ...fromFiles, ...(await db.files.where('kind').equals('adhan').toArray()).map((f) => [`file:${f.id}`, `أذان: ${f.name}`] as [string, string])];
}
