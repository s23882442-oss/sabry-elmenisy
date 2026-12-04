import { db } from '../db/db';
import { normalizeArabic, rasmKey, snippet } from './arabic';
import { getSuras, suraLabel } from './quran';

export type ResultKind = 'quran' | 'note' | 'hadith' | 'quote' | 'seerah' | 'fiqh' | 'journal' | 'media' | 'book' | 'task' | 'dhikr';
export interface Result { kind: ResultKind; title: string; text: string; to: string }
export const KIND_AR: Record<ResultKind, string> = {
  quran: 'القرآن الكريم', note: 'الملاحظات', hadith: 'الأحاديث', quote: 'الاقتباسات', seerah: 'السيرة', fiqh: 'الفقه',
  journal: 'اليوميات', media: 'فيديوهات وبودكاست', book: 'الكتب', task: 'المهام', dhikr: 'الأذكار',
};

let quranIndex: { idx: number; sura: number; aya: number; text: string; norm: string; rasm: string }[] | null = null;
let quranCount = -1;
async function quranRows() {
  const n = await db.quran.count();
  if (!quranIndex || n !== quranCount) {
    quranIndex = (await db.quran.toArray()).map((a) => ({ ...a, norm: normalizeArabic(a.text), rasm: rasmKey(a.text) }));
    quranCount = n;
  }
  return quranIndex;
}

export const QURAN_LIMIT = 50;

/** بحث في كل أقسام التطبيق؛ المطابقة على نص موحّد (بدون تشكيل) */
export async function searchAll(raw: string): Promise<{ results: Result[]; quranTotal: number }> {
  const q = normalizeArabic(raw);
  if (q.length < 2) return { results: [], quranTotal: 0 };
  const has = (...xs: (string | undefined)[]) => xs.some((x) => x && normalizeArabic(x).includes(q));
  const out: Result[] = [];

  const [notes, hadith, quotes, seerah, fiqh, journal, media, books, highlights, tasks, dhikr] = await Promise.all([
    db.notes.toArray(), db.hadith.toArray(), db.quotes.toArray(), db.seerah.toArray(), db.fiqh.toArray(), db.journal.toArray(),
    db.media.toArray(), db.books.toArray(), db.highlights.toArray(), db.tasks.toArray(), db.dhikr.toArray(),
  ]);
  for (const n of notes) if (has(n.title, n.body, n.tags.join(' '))) out.push({ kind: 'note', title: n.title || 'بدون عنوان', text: snippet(n.body, raw), to: `/notes/${n.id}` });
  for (const h of hadith) if (has(h.text, h.source, h.tags.join(' '))) out.push({ kind: 'hadith', title: h.source, text: snippet(h.text, raw), to: `/hadith?q=${encodeURIComponent(raw)}` });
  for (const x of quotes) if (has(x.text, x.sourceLabel, x.note, x.tags.join(' '))) out.push({ kind: 'quote', title: x.sourceLabel, text: snippet(x.text, raw), to: `/quotes?q=${encodeURIComponent(raw)}` });
  for (const e of seerah) if (has(e.title, e.body, e.sourceRef)) out.push({ kind: 'seerah', title: e.title, text: snippet(e.body, raw), to: `/seerah/${e.id}` });
  for (const e of fiqh) if (has(e.title, e.body, e.sourceRef, e.madhhab)) out.push({ kind: 'fiqh', title: e.title, text: snippet(e.body, raw), to: `/fiqh/${e.id}` });
  for (const j of journal) if (has(j.body, j.mood)) out.push({ kind: 'journal', title: j.date, text: snippet(j.body, raw), to: `/journal?date=${j.date}` });
  for (const m of media) if (has(m.title, m.series, m.note)) out.push({ kind: 'media', title: m.title, text: snippet(m.note ?? m.series ?? '', raw), to: `/media/${m.id}` });
  for (const b of books) if (has(b.title)) out.push({ kind: 'book', title: b.title, text: '', to: `/books/${b.id}` });
  for (const h of highlights) if (has(h.text)) {
    const b = books.find((x) => x.id === h.bookId);
    out.push({ kind: 'book', title: `${b?.title ?? 'كتاب'} · صفحة ${h.page}`, text: snippet(h.text, raw), to: `/books/${h.bookId}` });
  }
  for (const t of tasks) if (has(t.title)) out.push({ kind: 'task', title: t.title, text: t.date, to: '/tasks' });
  for (const d of dhikr) if (has(d.text, d.source)) out.push({ kind: 'dhikr', title: d.set, text: snippet(d.text, raw), to: '/dhikr' });

  const rows = await quranRows();
  // تطابق حرفي أولًا، ثم تطابق بالرسم (يتجاهل فروق الألف بين الإملاء والرسم العثماني)
  const exact = rows.filter((a) => a.norm.includes(q));
  const rq = rasmKey(raw);
  const seen = new Set(exact.map((a) => a.idx));
  const hits = rq.length >= 3 ? [...exact, ...rows.filter((a) => !seen.has(a.idx) && a.rasm.includes(rq))] : exact;
  if (hits.length) {
    const suras = await getSuras();
    for (const a of hits.slice(0, QURAN_LIMIT)) {
      out.push({ kind: 'quran', title: `${suraLabel(suras.find((s) => s.index === a.sura), a.sura)} · آية ${a.aya.toLocaleString('ar-EG')}`, text: a.text, to: `/quran/read?s=${a.sura}&a=${a.aya}` });
    }
  }
  return { results: out, quranTotal: hits.length };
}
