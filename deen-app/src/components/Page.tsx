import { type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon';

export default function Page({ title, back, actions, children }: { title: string; back?: boolean; actions?: ReactNode; children: ReactNode }) {
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-2xl px-4 pb-28 pt-[max(env(safe-area-inset-top),0.75rem)]">
      <header className="sticky top-0 z-10 -mx-4 mb-4 flex min-h-14 items-center gap-2 bg-stone-50/90 px-4 backdrop-blur dark:bg-slate-950/90">
        {back && (
          <button className="btn-ghost !min-h-10 !px-2" onClick={() => nav(-1)} aria-label="رجوع">
            <Icon name="back" />
          </button>
        )}
        <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>
        {actions}
      </header>
      {children}
    </div>
  );
}

export function Empty({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-lg font-bold">{title}</p>
      {hint && <p className="text-sm text-slate-500 dark:text-slate-400">{hint}</p>}
      {children}
    </div>
  );
}
