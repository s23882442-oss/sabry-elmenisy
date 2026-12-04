/**
 * التفسير: ملفات مضمّنة مع التطبيق (تُنزَّل أول مرة ثم تعمل بدون إنترنت)
 * المصدر: مشروع fawazahmed0/quran-api (عن Tanzil) — التفاصيل في public/data/README.md
 */
import { getSetting, setSetting } from '../db/db';

export type TafsirId = 'muyassar' | 'jalalayn' | 'en-sahih';
export const TAFSIRS: { id: TafsirId; name: string; by: string; mb: number; ltr?: boolean }[] = [
  { id: 'muyassar', name: 'التفسير الميسّر', by: 'نخبة من العلماء — مجمع الملك فهد لطباعة المصحف الشريف', mb: 2.5 },
  { id: 'jalalayn', name: 'تفسير الجلالين', by: 'جلال الدين المحلي وجلال الدين السيوطي', mb: 1.9 },
  { id: 'en-sahih', name: 'ترجمة المعاني (English)', by: 'Saheeh International — عن Tanzil.net (للاستخدام غير التجاري، دون تعديل)', mb: 0.9, ltr: true },
];
const CACHE = 'tafsir-v1';
const url = (id: TafsirId) => new URL(`./data/tafsir/${id}.json`, location.href).href;
const mem = new Map<TafsirId, string[]>();

export const getTafsirChoice = () => getSetting<TafsirId>('tafsir', 'muyassar');
export const setTafsirChoice = (id: TafsirId) => setSetting('tafsir', id);

export async function isTafsirSaved(id: TafsirId) {
  if (mem.has(id)) return true;
  return 'caches' in window && !!(await (await caches.open(CACHE)).match(url(id)));
}

/** نص التفسير لآية برقمها التسلسلي (0..6235) */
export async function tafsirFor(id: TafsirId, idx: number): Promise<string> {
  let list = mem.get(id);
  if (!list) {
    const c = 'caches' in window ? await caches.open(CACHE) : null;
    let r = await c?.match(url(id));
    if (!r) {
      const net = await fetch(url(id));
      if (!net.ok) throw new Error(String(net.status));
      if (c) await c.put(url(id), net.clone()).catch(() => undefined);
      r = net;
    }
    const j = await r.json();
    if (!Array.isArray(j) || j.length !== 6236) throw new Error('bad tafsir file');
    list = j as string[];
    mem.set(id, list);
  }
  return list[idx] ?? '';
}

export async function clearTafsir() { mem.clear(); if ('caches' in window) await caches.delete(CACHE); }
