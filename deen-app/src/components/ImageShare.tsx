import { useEffect, useState } from 'react';
import { CARD_THEMES, renderCard, shareImage, type CardContent } from '../lib/shareImage';

/** زر «صورة» يفتح معاينة الصورة مع اختيار الخلفية ثم المشاركة */
export default function ImageShareButton({ content, className = 'btn-ghost !min-h-9 !px-3 text-sm' }: { content: CardContent; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>🖼 صورة</button>
      {open && <ImageShareDialog content={content} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImageShareDialog({ content, onClose }: { content: CardContent; onClose: () => void }) {
  const [theme, setTheme] = useState(CARD_THEMES[0]);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let on = true, u = '';
    renderCard(content, theme).then((b) => { if (!on) return; u = URL.createObjectURL(b); setBlob(b); setUrl(u); }).catch(() => setMsg('تعذّر إنشاء الصورة'));
    return () => { on = false; if (u) URL.revokeObjectURL(u); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content.kind, content.text, content.source, theme]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="مشاركة كصورة" onClick={onClose}>
      <div className="card w-full max-w-sm font-ui" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">مشاركة كصورة</h2><button onClick={onClose} aria-label="إغلاق">✕</button></div>
        <div className="mb-3 aspect-[4/5] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
          {url ? <img src={url} alt="معاينة الصورة" className="h-full w-full object-contain" /> : <p className="p-8 text-center text-sm text-slate-500">جارٍ التجهيز…</p>}
        </div>
        <div className="mb-3 flex gap-2">
          {CARD_THEMES.map((t) => (
            <button key={t.id} className={`chip ${t.id === theme.id ? 'chip-on' : ''}`} onClick={() => { setUrl(''); setTheme(t); }}>
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: t.bg[0] }} aria-hidden /> {t.name}
            </button>
          ))}
        </div>
        <button className="btn-primary w-full" disabled={!blob} onClick={async () => { if (!blob) return; const r = await shareImage(blob, content.kind === 'ayah' ? 'ayah.png' : 'hadith.png'); if (r === 'downloaded') setMsg('حُفظت الصورة في التنزيلات ✓'); }}>مشاركة الصورة</button>
        {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-400" role="status">{msg}</p>}
      </div>
    </div>
  );
}
