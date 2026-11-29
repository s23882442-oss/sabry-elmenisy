import { db, getSetting, setSetting, type QuranAyah } from '../db/db';

export const TOTAL_AYAHS = 6236;
export const TOTAL_SURAS = 114;

export interface SuraMeta { index: number; ayas: number; start: number; name?: string; type?: string }
export interface QuranMeta { suras: SuraMeta[]; juzs: { sura: number; aya: number }[]; pages: { sura: number; aya: number }[] }
export interface QuranSource { fileName: string; sha256: string; importedAt: number; ayahs: number }

export async function sha256(buf: ArrayBuffer): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** يقرأ ملف Tanzil بصيغة sura|aya|text ويتحقق من سلامة البنية دون أي تعديل على النص */
export function parseTanzilText(text: string): QuranAyah[] {
  const out: QuranAyah[] = [];
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i1 = line.indexOf('|'), i2 = line.indexOf('|', i1 + 1);
    if (i1 < 0 || i2 < 0) throw new Error('صيغة الملف غير صحيحة: اختر صيغة "Text (with aya numbers)" من Tanzil');
    const sura = Number(line.slice(0, i1)), aya = Number(line.slice(i1 + 1, i2));
    if (!Number.isInteger(sura) || !Number.isInteger(aya)) throw new Error(`سطر غير صالح: ${line.slice(0, 20)}`);
    out.push({ idx: out.length, sura, aya, text: line.slice(i2 + 1) });
  }
  if (out.length !== TOTAL_AYAHS) throw new Error(`عدد الآيات ${out.length} وليس ${TOTAL_AYAHS}؛ الملف ناقص أو غير صحيح`);
  let prevS = 0, prevA = 0;
  for (const a of out) {
    const ok = (a.sura === prevS && a.aya === prevA + 1) || (a.sura === prevS + 1 && a.aya === 1);
    if (!ok) throw new Error(`ترتيب غير صحيح عند سورة ${a.sura} آية ${a.aya}`);
    prevS = a.sura; prevA = a.aya;
  }
  if (prevS !== TOTAL_SURAS) throw new Error('عدد السور غير صحيح');
  return out;
}

/** يقرأ ملف quran-data.xml من Tanzil (أسماء السور وحدود الأجزاء والصفحات) */
export function parseTanzilMeta(xml: string): QuranMeta {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const num = (e: Element, k: string) => Number(e.getAttribute(k));
  const suras = [...doc.querySelectorAll('suras > sura')].map((e) => ({ index: num(e, 'index'), ayas: num(e, 'ayas'), start: num(e, 'start'), name: e.getAttribute('name') ?? undefined, type: e.getAttribute('type') ?? undefined }));
  const juzs = [...doc.querySelectorAll('juzs > juz')].map((e) => ({ sura: num(e, 'sura'), aya: num(e, 'aya') }));
  const pages = [...doc.querySelectorAll('pages > page')].map((e) => ({ sura: num(e, 'sura'), aya: num(e, 'aya') }));
  if (suras.length !== TOTAL_SURAS) throw new Error('ملف البيانات غير صحيح: اختر quran-data.xml من Tanzil');
  return { suras, juzs, pages };
}

export async function importQuranText(file: Blob, fileName: string) {
  const buf = await file.arrayBuffer();
  const ayahs = parseTanzilText(new TextDecoder('utf-8').decode(buf));
  const hash = await sha256(buf);
  await db.transaction('rw', db.quran, db.settings, async () => {
    await db.quran.clear();
    await db.quran.bulkAdd(ayahs);
    await setSetting('quranSource', { fileName, sha256: hash, importedAt: Date.now(), ayahs: ayahs.length } satisfies QuranSource);
  });
  return hash;
}

export async function importQuranMeta(file: Blob) {
  const meta = parseTanzilMeta(await file.text());
  await setSetting('quranMeta', meta);
  return meta;
}

/** لو الملفات مضمّنة مع التطبيق في مجلد data تُستورد تلقائيًا أول مرة */
export async function autoLoadBundled() {
  if ((await db.quran.count()) === 0) {
    try {
      const r = await fetch('./data/quran-uthmani.txt');
      if (r.ok && (r.headers.get('content-type') ?? '').includes('text/plain')) await importQuranText(await r.blob(), 'quran-uthmani.txt (مضمّن)');
    } catch { /* غير مضمّن */ }
  }
  if (!(await getSetting<QuranMeta | null>('quranMeta', null))) {
    try {
      const r = await fetch('./data/quran-data.xml');
      if (r.ok && (r.headers.get('content-type') ?? '').includes('xml')) await importQuranMeta(await r.blob());
    } catch { /* غير مضمّن */ }
  }
}

/** بيانات السور: من ملف Tanzil إن وُجد، وإلا تُشتق أعداد الآيات من النص نفسه */
export async function getSuras(): Promise<SuraMeta[]> {
  const meta = await getSetting<QuranMeta | null>('quranMeta', null);
  if (meta) return meta.suras;
  const all = await db.quran.toArray();
  const out: SuraMeta[] = [];
  for (const a of all) {
    if (a.aya === 1) out.push({ index: a.sura, ayas: 0, start: a.idx });
    out[out.length - 1].ayas++;
  }
  return out;
}

export const suraLabel = (s: SuraMeta | undefined, n: number) => (s?.name ? `سورة ${s.name}` : `سورة رقم ${n.toLocaleString('ar-EG')}`);

/** رقم الصفحة (حسب مصحف المدينة في بيانات Tanzil) لآية معينة */
export function pageOf(meta: QuranMeta | null, sura: number, aya: number): number | null {
  if (!meta?.pages.length) return null;
  let p = 1;
  meta.pages.forEach((x, i) => { if (x.sura < sura || (x.sura === sura && x.aya <= aya)) p = i + 1; });
  return p;
}
