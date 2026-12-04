import { useState } from 'react';
import { arNum } from '../lib/date';

export interface Series { key: string; label: string; color: string }
export interface Point { label: string; full: string; values: Record<string, number> }

/** أعمدة بسيطة (مكدّسة عند تعدد السلاسل) مع قراءة القيمة باللمس/المرور وعرض جدولي */
export default function BarChart({ title, series, data, max, unit = '' }: { title: string; series: Series[]; data: Point[]; max?: number; unit?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const total = (p: Point) => series.reduce((a, s) => a + (p.values[s.key] ?? 0), 0);
  const top = Math.max(1, max ?? Math.max(...data.map(total)));
  const sum = data.reduce((a, p) => a + total(p), 0);
  const shown = active ?? null;
  const caption = shown == null
    ? `المجموع: ${arNum(sum)}${unit}`
    : `${data[shown].full}: ${series.length > 1 ? series.map((s) => `${s.label} ${arNum(data[shown].values[s.key] ?? 0)}`).join(' · ') : `${arNum(total(data[shown]))}${unit}`}`;
  const step = data.length > 14 ? 5 : 1;

  return (
    <section className="card mb-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <button className="text-xs text-teal-700 underline dark:text-teal-400" onClick={() => setTable(!table)}>{table ? 'عرض الرسم' : 'عرض كجدول'}</button>
      </div>
      {series.length > 1 && (
        <ul className="mb-1 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
          {series.map((s) => <li key={s.key} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</li>)}
        </ul>
      )}
      <p className="mb-2 min-h-5 text-sm text-slate-600 dark:text-slate-300" aria-live="polite">{caption}</p>
      {table ? (
        <table className="w-full text-sm">
          <thead><tr className="text-slate-500"><th className="p-1 text-right">اليوم</th>{series.map((s) => <th key={s.key} className="p-1">{s.label}</th>)}</tr></thead>
          <tbody>{data.map((p) => <tr key={p.full} className="border-t border-slate-100 dark:border-slate-800"><td className="p-1">{p.full}</td>{series.map((s) => <td key={s.key} className="p-1 text-center tabular-nums">{arNum(p.values[s.key] ?? 0)}</td>)}</tr>)}</tbody>
        </table>
      ) : (
        <div>
          <div className="relative flex h-36 items-end gap-[2px] border-b border-slate-300 dark:border-slate-700" onMouseLeave={() => setActive(null)}>
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-slate-200 dark:border-slate-800" />
            <span className="pointer-events-none absolute -top-2 left-0 text-[0.65rem] text-slate-400">{arNum(top)}</span>
            {data.map((p, i) => {
              const t = total(p);
              return (
                <button key={p.full} type="button" aria-label={`${p.full}: ${arNum(t)}${unit}`}
                  className={`flex h-full flex-1 flex-col-reverse justify-start rounded-t-sm ${active === i ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                  onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(active === i ? null : i)}>
                  {series.map((s, k) => {
                    const v = p.values[s.key] ?? 0;
                    if (!v) return null;
                    const last = series.slice(k + 1).every((x) => !(p.values[x.key] ?? 0));
                    return <span key={s.key} className={`block w-full ${last ? 'rounded-t' : ''}`} style={{ height: `${(v / top) * 100}%`, background: s.color, marginTop: last ? 0 : 2 }} />;
                  })}
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex gap-[2px] text-center text-[0.65rem] text-slate-500">
            {data.map((p, i) => <span key={p.full} className="flex-1 overflow-hidden whitespace-nowrap">{i % step === 0 ? p.label : ''}</span>)}
          </div>
        </div>
      )}
    </section>
  );
}
