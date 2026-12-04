/**
 * مكتبة الحديث: الكتب الستة وموطأ مالك والأربعون النووية والقدسية
 * المصدر: مشروع fawazahmed0/hadith-api (ملكية عامة) عبر jsDelivr، تُنزَّل عند الطلب وتُحفظ على الجهاز.
 * النص والأحكام كما في المصدر؛ تُترجم مصطلحات الحكم وأسماء المحكّمين فقط.
 */
import { db, getSetting, setSetting, type LibHadith } from '../db/db';
import { normalizeArabic } from './arabic';

export interface LibBook { id: string; name: string; author: string; mb: number }
export const LIB_BOOKS: LibBook[] = [
  { id: 'bukhari', name: 'صحيح البخاري', author: 'الإمام محمد بن إسماعيل البخاري', mb: 9.4 },
  { id: 'muslim', name: 'صحيح مسلم', author: 'الإمام مسلم بن الحجاج', mb: 8.3 },
  { id: 'abudawud', name: 'سنن أبي داود', author: 'الإمام أبو داود السجستاني', mb: 6.6 },
  { id: 'tirmidhi', name: 'جامع الترمذي', author: 'الإمام أبو عيسى الترمذي', mb: 6.6 },
  { id: 'nasai', name: 'سنن النسائي', author: 'الإمام أحمد بن شعيب النسائي', mb: 6.4 },
  { id: 'ibnmajah', name: 'سنن ابن ماجه', author: 'الإمام محمد بن يزيد ابن ماجه', mb: 5 },
  { id: 'malik', name: 'موطأ مالك', author: 'الإمام مالك بن أنس', mb: 2 },
  { id: 'nawawi', name: 'الأربعون النووية', author: 'الإمام يحيى بن شرف النووي', mb: 0.05 },
  { id: 'qudsi', name: 'الأحاديث القدسية الأربعون', author: 'مجموعة مختارة', mb: 0.06 },
];
const SOURCES = (id: string) => [
  `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-${id}.min.json`,
  `https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions/ara-${id}.min.json`,
];

export interface BookInfo { count: number; sections: Record<string, string>; ranges: Record<string, [number, number]>; at: number }
export const getBooksInfo = () => getSetting<Record<string, BookInfo>>('hadithBooks', {});

const GRADE: Record<string, string> = {
  sahih: 'صحيح', hasan: 'حسن', daif: 'ضعيف', 'very daif': 'ضعيف جدًا', mawdu: 'موضوع', shadh: 'شاذ', munkar: 'منكر',
  isnaad: 'إسناده', isnad: 'إسناده', lighairihi: 'لغيره', maqtu: 'مقطوع', mauquf: 'موقوف', muquf: 'موقوف', mawquf: 'موقوف', marfu: 'مرفوع', hadith: '',
  'agreed upon': 'متفق عليه', 'sahih muslim': 'صحيح مسلم', 'sahih bukhari': 'صحيح البخاري', 'bukhari and muslim': 'البخاري ومسلم',
};
/** ترجمة مصطلح الحكم (مثل Hasan Sahih → حسن صحيح، Isnaad Sahih → إسناده صحيح)؛ غير المعروف يبقى كما هو */
export function gradeAr(g: string): string {
  const t = g.trim().toLowerCase();
  if (GRADE[t] !== undefined) return GRADE[t];
  const parts = t.split(/\s*-\s*/);
  if (parts.length > 1) { const xs = parts.map((x) => gradeAr(x)); return xs.join(' — '); }
  const words = t.split(/\s+/);
  if (words[0] === 'very' && words[1] === 'daif') return ['ضعيف جدًا', ...words.slice(2).map((w) => GRADE[w] ?? w)].join(' ');
  const out = words.map((w) => GRADE[w]);
  if (out.some((x) => x === undefined)) return g;
  // «Isnaad Sahih» و«Sahih Isnaad» → «إسناده صحيح»
  const i = words.findIndex((w) => w === 'isnaad' || w === 'isnad');
  if (i >= 0) { const rest = words.filter((_, k) => k !== i).map((w) => GRADE[w]).filter(Boolean); return ['إسناده', ...rest].join(' '); }
  return out.filter(Boolean).join(' ');
}
const GRADERS: Record<string, string> = {
  'Al-Albani': 'الألباني', 'Zubair Ali Zai': 'زبير علي زئي', 'Muhammad Muhyi Al-Din Abdul Hamid': 'محمد محيي الدين عبد الحميد',
  'Shuaib Al Arnaut': 'شعيب الأرناؤوط', 'Ahmad Muhammad Shakir': 'أحمد محمد شاكر', 'Bashar Awad Maarouf': 'بشار عواد معروف',
  'Abu Ghuddah': 'عبد الفتاح أبو غدة', 'Muhammad Fouad Abd al-Baqi': 'محمد فؤاد عبد الباقي', Darussalam: 'دار السلام',
};
export const graderAr = (n: string) => GRADERS[n] ?? n;

/** تنزيل كتاب وحفظه على الجهاز */
export async function downloadBook(id: string, onProgress: (f: number | null) => void, signal?: AbortSignal) {
  let r: Response | null = null;
  for (const u of SOURCES(id)) { try { r = await fetch(u, { signal }); if (r.ok) break; } catch (e) { if (signal?.aborted) throw e; } r = null; }
  if (!r) throw new Error('net');
  const total = Number(r.headers.get('Content-Length')) || (LIB_BOOKS.find((b) => b.id === id)?.mb ?? 0) * 1e6;
  let text: string;
  if (r.body && total) {
    const rd = r.body.getReader(); const chunks: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onProgress(Math.min(0.95, got / total)); }
    const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    text = new TextDecoder().decode(all);
  } else { onProgress(null); text = await r.text(); }
  const j = JSON.parse(text) as { metadata: { sections: Record<string, string>; section_details: Record<string, { hadithnumber_first: number; hadithnumber_last: number }> }; hadiths: { hadithnumber: number; text: string; grades: { name: string; grade: string }[]; reference: { book: number } }[] };
  const rows: LibHadith[] = j.hadiths.filter((h) => h.text?.trim()).map((h) => ({
    book: id, n: h.hadithnumber, sec: h.reference?.book ?? 0,
    t: h.text.replace(/\s*<br\s*\/?>\s*/g, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').trim(),
    ...(h.grades?.length ? { g: h.grades } : {}),
  }));
  await db.transaction('rw', db.hadithLib, async () => { await db.hadithLib.where('book').equals(id).delete(); await db.hadithLib.bulkPut(rows); });
  const ranges: Record<string, [number, number]> = {};
  for (const [k, v] of Object.entries(j.metadata.section_details ?? {})) ranges[k] = [v.hadithnumber_first, v.hadithnumber_last];
  const info = await getBooksInfo();
  info[id] = { count: rows.length, sections: j.metadata.sections ?? {}, ranges, at: Date.now() };
  await setSetting('hadithBooks', info);
  onProgress(1);
  return rows.length;
}

export async function deleteBook(id: string) {
  await db.hadithLib.where('book').equals(id).delete();
  const info = await getBooksInfo(); delete info[id]; await setSetting('hadithBooks', info);
}

/** بحث في الكتب المنزّلة (يتجاهل التشكيل والهمزات) */
export async function searchLib(q: string, books: string[], limit = 60): Promise<LibHadith[]> {
  const nq = normalizeArabic(q).trim();
  if (nq.length < 2) return [];
  const words = nq.split(/\s+/);
  const out: LibHadith[] = [];
  for (const b of books) {
    await db.hadithLib.where('book').equals(b).until(() => out.length >= limit).each((h) => {
      const nt = normalizeArabic(h.t);
      if (words.every((w) => nt.includes(w))) out.push(h);
    });
    if (out.length >= limit) break;
  }
  return out;
}

export const bookName = (id: string) => LIB_BOOKS.find((b) => b.id === id)?.name ?? id;
export const citation = (h: LibHadith) => `${bookName(h.book)}، رقم ${h.n}`;
