import { useState } from 'react';
import Page from '../components/Page';
import { getFontSize, getTheme, setFontSize, setTheme, type Theme } from '../lib/theme';

export default function Settings() {
  const [theme, setT] = useState<Theme>(getTheme());
  const [font, setF] = useState(getFontSize());
  const themes: [Theme, string][] = [['system', 'حسب الجهاز'], ['light', 'فاتح'], ['dark', 'داكن']];
  return (
    <Page title="الإعدادات" back>
      <section className="card mb-4">
        <h2 className="mb-3 font-bold">المظهر</h2>
        <div className="flex gap-2">
          {themes.map(([k, l]) => (
            <button key={k} className={`chip min-h-11 flex-1 justify-center ${theme === k ? 'chip-on' : ''}`} onClick={() => { setTheme(k); setT(k); }}>{l}</button>
          ))}
        </div>
        <label className="label mt-4" htmlFor="font">حجم الخط: {font}</label>
        <input id="font" type="range" min={14} max={22} value={font} className="w-full accent-teal-700"
          onChange={(e) => { const v = Number(e.target.value); setFontSize(v); setF(v); }} />
      </section>
    </Page>
  );
}
