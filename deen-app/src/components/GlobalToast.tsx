import { useEffect, useState } from 'react';

/** تنبيه لطيف أعلى الشاشة (التذكير بالذكر وأذكار الصباح والمساء والتطبيق مفتوح) */
export default function GlobalToast() {
  const [msg, setMsg] = useState<{ text: string; title?: string } | null>(null);
  useEffect(() => {
    let t = 0;
    const on = (e: Event) => { setMsg((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setMsg(null), 12000); };
    window.addEventListener('deen-toast', on);
    return () => { window.removeEventListener('deen-toast', on); clearTimeout(t); };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] mx-auto max-w-md">
      <button className="flex w-full items-start gap-3 rounded-2xl bg-teal-800 p-4 text-right text-white shadow-2xl" onClick={() => setMsg(null)} aria-label="إغلاق التذكير">
        <span className="text-2xl" aria-hidden>📿</span>
        <span className="flex-1">{msg.title && <span className="block text-xs opacity-80">{msg.title}</span>}<span className="text-lg font-bold leading-8">{msg.text}</span></span>
      </button>
    </div>
  );
}
