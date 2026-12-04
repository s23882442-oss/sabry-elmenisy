import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Page from '../components/Page';
import { getSetting, setSetting } from '../db/db';
import { arNum, ymd } from '../lib/date';
import { getSuras } from '../lib/quran';
import { PRAYERS5, PRAYER_AR } from '../lib/prayerTimes';
import { playFrom, playRange, stop } from '../lib/recitation';
import { useRecitation } from '../hooks/useRecitation';

export interface Kid { id: string; name: string; suras: number[]; prayers: Record<string, string[]> }
const KEY = 'kids';
const KID_SURAS = [1, ...Array.from({ length: 22 }, (_, i) => 114 - i)]; // الفاتحة وقصار السور (من الناس إلى الضحى)
const BADGES = [5, 10, 25, 50, 100, 200];

export const kidStars = (k: Kid) => k.suras.length * 5 + Object.values(k.prayers).reduce((a, l) => a + l.length, 0);

export default function Kids() {
  const kids = useLiveQuery(() => getSetting<Kid[]>(KEY, []), [], [] as Kid[]);
  const suras = useLiveQuery(() => getSuras(), [], []);
  const [cur, setCur] = useState('');
  const [name, setName] = useState('');
  const [cheer, setCheer] = useState('');
  const rec = useRecitation();
  const kid = kids.find((k) => k.id === cur) ?? kids[0];
  const today = ymd();

  async function save(next: Kid[], before?: Kid) {
    await setSetting(KEY, next);
    const after = before && next.find((k) => k.id === before.id);
    if (before && after) {
      const b = BADGES.find((x) => kidStars(before) < x && kidStars(after) >= x);
      if (b) { setCheer(`🎉 ما شاء الله يا ${after.name}! وصلت ${arNum(b)} ${b <= 10 ? 'نجوم' : 'نجمة'}`); setTimeout(() => setCheer(''), 4000); }
    }
  }
  const update = (fn: (k: Kid) => Kid) => kid && save(kids.map((k) => (k.id === kid.id ? fn({ ...k }) : k)), kid);

  return (
    <Page title="ركن الأطفال" back>
      <section className="card mb-4">
        <div className="mb-2 flex flex-wrap gap-2">
          {kids.map((k) => <button key={k.id} className={`chip ${kid?.id === k.id ? 'chip-on' : ''}`} onClick={() => setCur(k.id)}>{k.name} ⭐{arNum(kidStars(k))}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = name.trim(); if (!n) return; const id = `${Date.now()}`; await save([...kids, { id, name: n, suras: [], prayers: {} }]); setCur(id); setName(''); }}>
          <input className="input" placeholder="اسم الطفل" value={name} onChange={(e) => setName(e.target.value)} aria-label="اسم الطفل" />
          <button className="btn-primary">إضافة</button>
        </form>
      </section>

      {cheer && <p className="card mb-4 text-center text-lg font-bold text-amber-600" role="status">{cheer}</p>}

      {kid && (
        <>
          <section className="mb-4 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-4 text-center text-white shadow">
            <p className="text-lg font-bold">{kid.name}</p>
            <p className="text-5xl font-bold">⭐ {arNum(kidStars(kid))}</p>
            <p className="mt-1 text-sm">{BADGES.filter((b) => kidStars(kid) >= b).map((b) => `🏅${arNum(b)}`).join(' ') || 'أول وسام عند ٥ نجوم'}</p>
          </section>

          <section className="card mb-4">
            <h2 className="mb-2 font-bold">صلوات اليوم (نجمة لكل صلاة)</h2>
            <div className="grid grid-cols-5 gap-1">
              {PRAYERS5.map((p) => {
                const on = (kid.prayers[today] ?? []).includes(p);
                return <button key={p} className={`rounded-xl p-2 text-sm font-bold ${on ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
                  onClick={() => update((k) => { const l = new Set(k.prayers[today] ?? []); if (l.has(p)) l.delete(p); else l.add(p); return { ...k, prayers: { ...k.prayers, [today]: [...l] } }; })}>{on ? '⭐' : '☆'}<br />{PRAYER_AR[p]}</button>;
              })}
            </div>
          </section>

          <section className="card mb-4">
            <h2 className="mb-1 font-bold">قصار السور</h2>
            <p className="mb-2 text-xs text-slate-500">استمع مع طفلك وكرّر، وعند الحفظ اضغط ⭐ (٥ نجوم لكل سورة)</p>
            <ul className="grid gap-2">
              {KID_SURAS.map((n) => {
                const s = suras[n - 1];
                if (!s) return null;
                const done = kid.suras.includes(n);
                const playing = rec.active && rec.pos?.s === n;
                return (
                  <li key={n} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
                    <span className="flex-1 font-bold">{s.name ?? arNum(n)} <span className="text-xs font-normal text-slate-500">({arNum(s.ayas)} آيات)</span></span>
                    {playing ? <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={stop}>⏹</button> : <>
                      <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => playRange({ s: n, a: 1 }, { s: n, a: s.ayas })} aria-label={`استمع ${s.name}`}>▶</button>
                      <button className="btn-ghost !min-h-9 !px-3 text-sm" onClick={() => playFrom(n, 1, { from: { s: n, a: 1 }, to: { s: n, a: s.ayas } })} aria-label={`كرر ${s.name}`}>🔁</button>
                    </>}
                    <button className={`btn !min-h-9 !px-3 text-sm ${done ? 'bg-amber-500 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700'}`}
                      onClick={() => update((k) => ({ ...k, suras: done ? k.suras.filter((x) => x !== n) : [...k.suras, n] }))} aria-label={`حفظ ${s.name}`}>{done ? '⭐ حفظها' : '☆ حفظ'}</button>
                  </li>
                );
              })}
            </ul>
          </section>
          <button className="btn-ghost w-full text-rose-600" onClick={async () => { if (confirm(`حذف ${kid.name}؟`)) { await save(kids.filter((k) => k.id !== kid.id)); setCur(''); } }}>حذف {kid.name}</button>
        </>
      )}
    </Page>
  );
}
