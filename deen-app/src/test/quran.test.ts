import { describe, expect, it } from 'vitest';
import { parseTanzilText, TOTAL_AYAHS } from '../lib/quran';
import { decodeRow, encodeRow } from '../lib/backup';

// ملف اصطناعي بنفس بنية Tanzil (نص "x" وليس قرآنًا) لاختبار التحقق فقط
function synthetic(counts: number[]) {
  const lines = ['# comment'];
  counts.forEach((n, s) => { for (let a = 1; a <= n; a++) lines.push(`${s + 1}|${a}|x`); });
  return lines.join('\n');
}
const valid = () => { const c = Array(114).fill(54); c[0] = TOTAL_AYAHS - 54 * 113; return c; };

describe('Tanzil text validation', () => {
  it('accepts a well-formed 6236-ayah / 114-sura file and keeps text untouched', () => {
    const a = parseTanzilText(synthetic(valid()));
    expect(a).toHaveLength(TOTAL_AYAHS);
    expect(a[0]).toEqual({ idx: 0, sura: 1, aya: 1, text: 'x' });
  });
  it('rejects a truncated file', () => {
    const c = valid(); c[113] -= 1;
    expect(() => parseTanzilText(synthetic(c))).toThrow(/6235/);
  });
  it('rejects out-of-order ayahs', () => {
    const t = synthetic(valid()).replace('\n1|2|x\n', '\n1|3|x\n');
    expect(() => parseTanzilText(t)).toThrow(/ترتيب/);
  });
  it('rejects the wrong export format', () => {
    expect(() => parseTanzilText('بسم\nالحمد')).toThrow(/صيغة/);
  });
});

describe('backup encoding', () => {
  it('round-trips nested values unchanged', async () => {
    const row = { id: 1, tags: ['a', 'b'], srs: { dueDate: '2026-01-01', ease: 2.5 }, n: null };
    expect(await decodeRow(await encodeRow(row))).toEqual(row);
  });
});
