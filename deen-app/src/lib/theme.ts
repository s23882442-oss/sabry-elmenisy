export type Theme = 'light' | 'dark' | 'system';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, v: string) {
  try { localStorage.setItem(key, v); } catch { /* تخزين غير متاح */ }
}

export function getTheme(): Theme { return (read('theme') as Theme) || 'system'; }
export function getFontSize(): number { return Number(read('fontSize')) || 16; }

export function applyStoredTheme() {
  const t = getTheme();
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--base-font', `${getFontSize()}px`);
}
export function setTheme(t: Theme) { write('theme', t); applyStoredTheme(); }
export function setFontSize(px: number) { write('fontSize', String(px)); applyStoredTheme(); }
