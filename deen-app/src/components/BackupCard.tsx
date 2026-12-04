import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { getSetting, setSetting } from '../db/db';
import { arNum } from '../lib/date';
import { DEFAULT_BACKUP, autoFileSupported, chooseAutoFile, getAutoHandle, getBackupPrefs, isDue, lastBackupAt, retryAuto, shareBackup, stopAutoFile, type BackupPrefs } from '../lib/autoBackup';
import { requestSync } from '../lib/push';

const ago = (t: number) => {
  if (!t) return 'لم تُحفظ نسخة بعد';
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'آخر نسخة: اليوم' : d === 1 ? 'آخر نسخة: أمس' : `آخر نسخة: منذ ${arNum(d)} يوم`;
};

/** إعدادات النسخ الاحتياطي التلقائي (في الإعدادات) */
export default function BackupCard({ flash }: { flash: (t: string) => void }) {
  const last = useLiveQuery(() => lastBackupAt(), [], 0);
  const prefs = useLiveQuery(() => getBackupPrefs(), [], DEFAULT_BACKUP);
  const handle = useLiveQuery(() => getAutoHandle(), [], null);
  const [busy, setBusy] = useState(false);
  const setP = async (p: Partial<BackupPrefs>) => { await setSetting('backupPrefs', { ...(await getBackupPrefs()), ...p }); requestSync(); };
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); flash(ok); } catch (e) { if ((e as Error).name !== 'AbortError') flash('تعذّر الحفظ'); } setBusy(false); };

  return (
    <div className="mb-3 grid gap-2 rounded-xl bg-teal-50 p-3 dark:bg-teal-950/30">
      <p className="text-sm font-bold">{ago(last)}</p>
      <button className="btn-primary" disabled={busy} onClick={() => act(async () => { const r = await shareBackup(); if (r === 'cancelled') throw Object.assign(new Error(), { name: 'AbortError' }); }, 'تم حفظ النسخة الاحتياطية ✓')}>
        ☁ احفظ نسخة الآن (Google Drive أو غيره)
      </button>
      <p className="text-xs text-slate-500">اختر «Drive» من قائمة المشاركة ليُحفظ الملف في حسابك على Google Drive. الملف لا يحتوي على المصحف أو كتب الحديث المنزّلة (تُنزَّل من جديد).</p>
      {autoFileSupported() && (handle
        ? <div className="flex flex-wrap items-center gap-2 text-sm"><span className="flex-1">✓ حفظ تلقائي في الملف «{handle.name}» كل أسبوع عند فتح التطبيق</span><button className="btn-ghost !min-h-9 !px-3" onClick={() => act(stopAutoFile, 'أُوقف الحفظ التلقائي')}>إيقاف</button></div>
        : <button className="btn-ghost" disabled={busy} onClick={() => act(chooseAutoFile, 'سيُحفظ تلقائيًا في هذا الملف كل أسبوع ✓')}>💾 حفظ تلقائي في ملف على هذا الجهاز</button>)}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex flex-1 items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={prefs.remind} onChange={(e) => setP({ remind: e.target.checked })} />ذكّرني بالنسخ الاحتياطي كل</label>
        <select className="input !w-28" value={prefs.everyDays} onChange={(e) => setP({ everyDays: Number(e.target.value) })} aria-label="فترة التذكير">
          {[3, 7, 14, 30].map((n) => <option key={n} value={n}>{arNum(n)} أيام</option>)}
        </select>
      </div>
    </div>
  );
}

/** تنبيه في الرئيسية عند تأخر النسخة الاحتياطية */
export function BackupNudge() {
  const s = useLiveQuery(async () => {
    const p = await getBackupPrefs(); const last = await lastBackupAt();
    const since = last || (await getSetting<number>('installedAt', Date.now()));
    return { due: p.remind && isDue(since, p), last, perm: !!(await getAutoHandle()) };
  }, [], null);
  const [msg, setMsg] = useState('');
  if (!s?.due) return null;
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-2 !p-3 ring-2 ring-amber-400">
      <span className="text-2xl" aria-hidden>☁</span>
      <span className="flex-1 text-sm"><b>حان وقت النسخة الاحتياطية</b><br /><span className="text-slate-500">{ago(s.last)}</span></span>
      <button className="btn-primary !min-h-9 !px-3 text-sm" onClick={async () => { const ok = s.perm ? await retryAuto().catch(() => false) : false; if (!ok) await shareBackup(); setMsg('تم ✓'); }}>احفظ الآن</button>
      <Link to="/settings#backup" className="text-xs underline">الإعدادات</Link>
      {msg && <span className="text-sm text-teal-700">{msg}</span>}
    </div>
  );
}
