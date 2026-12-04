/** تسجيلات تلاوتي: تُحفظ على الجهاز فقط (جدول الملفات) ولا تُرسل لأي مكان */
import { db, type UserFile } from '../db/db';

export const recKey = (s: number, a: number) => `rec:${s}:${a}`;
export const recordSupported = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

export async function recordingsFor(s: number, a: number): Promise<UserFile[]> {
  return (await db.files.where('kind').equals('recitation').toArray()).filter((f) => f.sourceUrl === recKey(s, a)).sort((x, y) => y.addedAt - x.addedAt);
}
export async function allRecordings(): Promise<UserFile[]> {
  return (await db.files.where('kind').equals('recitation').toArray()).sort((x, y) => y.addedAt - x.addedAt);
}
export const parseRecKey = (k?: string) => { const m = /^rec:(\d+):(\d+)$/.exec(k ?? ''); return m ? { s: +m[1], a: +m[2] } : null; };

export interface Recorder { stop: () => Promise<Blob> }
export async function startRecording(): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t));
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  mr.start();
  return {
    stop: () => new Promise((res) => {
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' })); };
      mr.stop();
    }),
  };
}

export async function saveRecording(s: number, a: number, label: string, blob: Blob) {
  return db.files.add({ kind: 'recitation', name: label, blob, sourceUrl: recKey(s, a), addedAt: Date.now() });
}

/** يشغّل ملفًا ويرجع وعدًا ينتهي بانتهائه */
let cur: HTMLAudioElement | null = null;
export function playBlob(b: Blob): Promise<void> {
  cur?.pause();
  const url = URL.createObjectURL(b);
  const el = new Audio(url); cur = el;
  return new Promise((res) => {
    const done = () => { URL.revokeObjectURL(url); res(); };
    el.onended = done; el.onerror = done; el.onpause = () => { if (!el.ended) done(); };
    el.play().catch(done);
  });
}
export function stopBlob() { cur?.pause(); cur = null; }
