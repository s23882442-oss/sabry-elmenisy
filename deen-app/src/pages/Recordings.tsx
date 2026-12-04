import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import Page, { Empty } from '../components/Page';
import { db } from '../db/db';
import { arNum } from '../lib/date';
import { allRecordings, parseRecKey, playBlob } from '../lib/recordings';
import { playRange, stop } from '../lib/recitation';

/** كل تسجيلات تلاوتي */
export default function Recordings() {
  const list = useLiveQuery(() => allRecordings(), [], []);
  return (
    <Page title="تسجيلات تلاوتي" back>
      <p className="mb-3 text-sm text-slate-500">لتسجيل تلاوتك: افتح المصحف ودُس على أي آية ← «🎙 سجّل تلاوتك». التسجيلات على جهازك فقط.</p>
      {!list.length ? <Empty title="لا توجد تسجيلات بعد" /> : (
        <ul className="grid gap-2">
          {list.map((f) => {
            const k = parseRecKey(f.sourceUrl);
            return (
              <li key={f.id} className="card flex flex-wrap items-center gap-2 !p-3">
                <div className="flex-1">
                  <p className="font-bold">{f.name.replace(/^تلاوتي — /, '')}</p>
                  <p className="text-xs text-slate-500">{new Date(f.addedAt).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {arNum(Math.round(f.blob.size / 1024))} ك.ب</p>
                </div>
                <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => { stop(); playBlob(f.blob); }}>▶</button>
                {k && <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={async () => { stop(); await playBlob(f.blob); await playRange(k, k); }}>⇆ قارن</button>}
                {k && <Link className="btn-ghost !min-h-9 !px-3 text-sm" to={`/quran/read?s=${k.s}&a=${k.a}`}>الآية</Link>}
                <button className="text-sm text-rose-600" onClick={() => confirm('حذف التسجيل؟') && db.files.delete(f.id!)}>حذف</button>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
