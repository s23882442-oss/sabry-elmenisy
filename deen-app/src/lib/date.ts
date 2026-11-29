/** تاريخ محلي بصيغة YYYY-MM-DD (وليس UTC) */
export function ymd(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
export const arDate = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString('ar-EG', opts);
export const arNum = (n: number) => n.toLocaleString('ar-EG');
