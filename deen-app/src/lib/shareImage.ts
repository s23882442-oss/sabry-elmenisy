/**
 * مشاركة آية أو حديث كصورة: تُرسم على Canvas داخل الجهاز (لا يُرفع شيء لأي خادم)
 */
export interface CardTheme { id: string; name: string; bg: [string, string]; fg: string; accent: string }
export const CARD_THEMES: CardTheme[] = [
  { id: 'teal', name: 'أخضر', bg: ['#0f766e', '#134e4a'], fg: '#ffffff', accent: '#fcd34d' },
  { id: 'night', name: 'ليلي', bg: ['#0f172a', '#1e293b'], fg: '#f8fafc', accent: '#5eead4' },
  { id: 'paper', name: 'ورقي', bg: ['#fdf6e3', '#f3e7c4'], fg: '#3f2d14', accent: '#0f766e' },
];

export interface CardContent { kind: 'ayah' | 'hadith'; text: string; source: string }

/** يقسم النص إلى أسطر بعرض أقصى */
export function wrapLines(measure: (s: string) => number, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (measure(t) <= maxW || !line) line = t; else { out.push(line); line = w; }
    }
    if (line) out.push(line);
  }
  return out;
}

const W = 1080, H = 1350, PAD = 96;

export async function renderCard(c: CardContent, theme: CardTheme = CARD_THEMES[0]): Promise<Blob> {
  const quranFont = c.kind === 'ayah' ? 'Amiri' : 'Cairo';
  try { await Promise.all([document.fonts.load(`64px ${quranFont}`, 'بسم'), document.fonts.load('bold 36px Cairo', 'ديني')]); } catch { /* */ }
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, theme.bg[0]); g.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // إطار زخرفي بسيط
  ctx.strokeStyle = theme.accent; ctx.globalAlpha = 0.55; ctx.lineWidth = 4;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.lineWidth = 1.5; ctx.strokeRect(56, 56, W - 112, H - 112);
  ctx.globalAlpha = 1;
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  const body = c.kind === 'ayah' ? `﴿${c.text}﴾` : c.text;
  // أكبر خط يسمح بدخول النص في المساحة
  const maxW = W - PAD * 2, maxH = H - 420;
  let size = c.kind === 'ayah' ? 64 : 50, lines: string[] = [], lh = 0;
  for (; size >= 22; size -= 2) {
    ctx.font = `${size}px ${quranFont}, serif`;
    lines = wrapLines((s) => ctx.measureText(s).width, body, maxW);
    lh = size * (c.kind === 'ayah' ? 1.9 : 1.75);
    if (lines.length * lh <= maxH) break;
  }
  if (lines.length * lh > maxH) { const n = Math.floor(maxH / lh); lines = lines.slice(0, n); lines[n - 1] += ' …'; }

  ctx.fillStyle = theme.accent; ctx.font = 'bold 34px Cairo, sans-serif';
  ctx.fillText(c.kind === 'ayah' ? 'قال الله تعالى' : 'قال رسول الله ﷺ', W / 2, 150);
  const top = 190 + (maxH - lines.length * lh) / 2 + lh / 2;
  ctx.fillStyle = theme.fg; ctx.font = `${size}px ${quranFont}, serif`;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + i * lh));
  ctx.fillStyle = theme.accent; ctx.font = 'bold 34px Cairo, sans-serif';
  const src = wrapLines((s) => ctx.measureText(s).width, c.source, maxW).slice(0, 2);
  src.forEach((l, i) => ctx.fillText(l, W / 2, H - 200 + i * 46));
  ctx.globalAlpha = 0.7; ctx.fillStyle = theme.fg; ctx.font = '26px Cairo, sans-serif';
  ctx.fillText('ديني اليومي', W / 2, H - 92);
  ctx.globalAlpha = 1;
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
}

/** مشاركة الصورة (واتساب وغيره) أو تنزيلها إن لم تدعم المشاركة */
export async function shareImage(blob: Blob, name = 'deen.png'): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
