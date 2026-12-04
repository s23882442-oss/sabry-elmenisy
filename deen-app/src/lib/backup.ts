import { db } from '../db/db';

export const BACKUP_APP = 'my-daily-deen';
export interface BackupFile { app: string; version: number; exportedAt: string; tables: Record<string, unknown[]> }

function blobToB64(b: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });
}
async function b64ToBlob(dataUrl: string): Promise<Blob> { return (await fetch(dataUrl)).blob(); }

/** تحويل أي Blob داخل الصف إلى نص base64 والعكس */
export async function encodeRow(row: unknown): Promise<unknown> {
  if (row instanceof Blob) return { __blob: await blobToB64(row), type: row.type };
  if (Array.isArray(row)) return Promise.all(row.map(encodeRow));
  if (row && typeof row === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) out[k] = await encodeRow(v);
    return out;
  }
  return row;
}
export async function decodeRow(row: unknown): Promise<unknown> {
  if (row && typeof row === 'object' && !Array.isArray(row) && '__blob' in row) return b64ToBlob((row as { __blob: string }).__blob);
  if (Array.isArray(row)) return Promise.all(row.map(decodeRow));
  if (row && typeof row === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) out[k] = await decodeRow(v);
    return out;
  }
  return row;
}

/** جداول يعيد التطبيق تنزيلها أو حسابها (لا داعي لتكبير ملف النسخة بها) */
export const SKIP_TABLES = ['quran', 'prayerTimes', 'hadithLib'];

export async function exportAll(): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  for (const t of db.tables) if (!SKIP_TABLES.includes(t.name)) tables[t.name] = (await Promise.all((await t.toArray()).map(encodeRow))) as unknown[];
  return { app: BACKUP_APP, version: db.verno, exportedAt: new Date().toISOString(), tables };
}

export async function importAll(data: BackupFile) {
  if (data?.app !== BACKUP_APP || typeof data.tables !== 'object') throw new Error('هذا ليس ملف نسخة احتياطية من التطبيق');
  const decoded: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!db.tables.some((t) => t.name === name)) continue;
    decoded[name] = (await Promise.all((rows as unknown[]).map(decodeRow))) as unknown[];
  }
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      if (SKIP_TABLES.includes(t.name) && !decoded[t.name]) continue; // تبقى كما هي على هذا الجهاز
      await t.clear();
      if (decoded[t.name]?.length) await t.bulkPut(decoded[t.name]);
    }
    // كتب الحديث المسجّلة في الإعدادات ولكنها غير موجودة على هذا الجهاز
    const hb = await db.settings.get('hadithBooks');
    if (hb && hb.value && typeof hb.value === 'object') {
      const v = { ...(hb.value as Record<string, unknown>) };
      for (const b of Object.keys(v)) if (!(await db.hadithLib.where('book').equals(b).count())) delete v[b];
      await db.settings.put({ key: 'hadithBooks', value: v });
    }
  });
}

export async function wipeAll() {
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
}

export async function notesMarkdown() {
  const notes = await db.notes.orderBy('updatedAt').reverse().toArray();
  return notes.map((n) => `# ${n.title || 'بدون عنوان'}\n${n.tags.length ? `الوسوم: ${n.tags.map((t) => `#${t}`).join(' ')}\n` : ''}\n${n.body}\n`).join('\n---\n\n');
}
export async function journalMarkdown() {
  const j = await db.journal.orderBy('date').toArray();
  return j.map((e) => `# ${e.date}${e.mood ? ` ${e.mood}` : ''}\n\n${e.body}\n`).join('\n---\n\n');
}
export async function quotesMarkdown() {
  const q = await db.quotes.orderBy('createdAt').toArray();
  return q.map((x) => `> ${x.text.replace(/\n/g, '\n> ')}\n\n— ${x.sourceLabel}${x.locator ? ` (${x.locator})` : ''}${x.note ? `\n\n${x.note}` : ''}${x.tags.length ? `\n\n${x.tags.map((t) => `#${t}`).join(' ')}` : ''}\n`).join('\n---\n\n');
}
