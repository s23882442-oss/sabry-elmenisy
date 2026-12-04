/**
 * النسخ الاحتياطي التلقائي:
 *  - مشاركة الملف (Google Drive أو أي تطبيق) بضغطة
 *  - على الأجهزة التي تدعم «الوصول للملفات» (كروم على الكمبيوتر وغيره): كتابة تلقائية في ملف تختاره كل فترة
 *  - تذكير عند تأخر النسخة
 */
import { getSetting, setSetting } from '../db/db';
import { ymd } from './date';
import { exportAll } from './backup';

export interface BackupPrefs { remind: boolean; everyDays: number }
export const DEFAULT_BACKUP: BackupPrefs = { remind: true, everyDays: 7 };
export const getBackupPrefs = async () => ({ ...DEFAULT_BACKUP, ...(await getSetting<Partial<BackupPrefs>>('backupPrefs', {})) });
export const lastBackupAt = () => getSetting<number>('lastBackupAt', 0);
const markDone = () => setSetting('lastBackupAt', Date.now());

export async function backupFile(): Promise<File> {
  const json = JSON.stringify(await exportAll());
  return new File([json], `deen-backup-${ymd()}.json`, { type: 'application/json' });
}

/** يشارك النسخة (يمكن اختيار Google Drive) أو ينزّلها إن لم تتوفر المشاركة */
export async function shareBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const f = await backupFile();
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [f] })) {
    try { await nav.share({ files: [f], title: 'نسخة احتياطية — ديني اليومي' }); await markDone(); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(f);
  const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  await markDone();
  return 'downloaded';
}

type Handle = FileSystemFileHandle & { queryPermission?: (o: { mode: string }) => Promise<PermissionState>; requestPermission?: (o: { mode: string }) => Promise<PermissionState> };
export const autoFileSupported = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window;
export const getAutoHandle = () => getSetting<Handle | null>('backupHandle', null);

/** يختار المستخدم ملفًا تُكتب فيه النسخة تلقائيًا */
export async function chooseAutoFile() {
  const pick = (window as unknown as { showSaveFilePicker: (o: unknown) => Promise<Handle> }).showSaveFilePicker;
  const h = await pick({ suggestedName: 'deen-backup.json', types: [{ description: 'نسخة احتياطية', accept: { 'application/json': ['.json'] } }] });
  await setSetting('backupHandle', h);
  await writeAuto(h);
}
async function writeAuto(h: Handle) {
  const w = await h.createWritable();
  await w.write(await backupFile());
  await w.close();
  await markDone();
}
export async function stopAutoFile() { await setSetting('backupHandle', null); }

export const isDue = (last: number, p: BackupPrefs, now = Date.now()) => now - last >= p.everyDays * 86400000;

/** عند فتح التطبيق: يكتب النسخة تلقائيًا إن حان وقتها وكان الإذن ما زال ممنوحًا */
export async function runAutoBackup(): Promise<'written' | 'needs-permission' | 'skip'> {
  const h = await getAutoHandle();
  if (!h) return 'skip';
  const p = await getBackupPrefs();
  if (!isDue(await lastBackupAt(), { ...p, everyDays: Math.min(p.everyDays, 7) })) return 'skip';
  try {
    if ((await h.queryPermission?.({ mode: 'readwrite' })) !== 'granted') return 'needs-permission';
    await writeAuto(h);
    return 'written';
  } catch { return 'needs-permission'; }
}

/** بعد ضغطة المستخدم: يطلب الإذن مرة أخرى ثم يكتب */
export async function retryAuto() {
  const h = await getAutoHandle();
  if (!h) return false;
  if ((await h.requestPermission?.({ mode: 'readwrite' })) !== 'granted') return false;
  await writeAuto(h);
  return true;
}
